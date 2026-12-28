import "server-only";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/core/db/prisma";
import { Prisma } from "@/generated/prisma/client";

/**
 * Item names, stats, descriptions and icon keys, built offline by
 * `npm run items:build -w web` (scripts/items/build.ts) into ITEM_ASSET_DIR:
 *   items/<floor(id/1000)>.json   icon/<key>.png   collection/<key>.png
 */
export interface ItemInfo {
  name: string;
  unName?: string;
  type: string;
  subType?: string;
  slots: number;
  /** in 0.1 units, like rAthena */
  weight: number;
  atk?: number;
  matk?: number;
  def?: number;
  range?: number;
  eLv?: number;
  wLv?: number;
  aLv?: number;
  refine?: boolean;
  loc?: string[];
  costume?: boolean;
  desc?: string[];
  /** Thai description */
  th?: string[];
  icon?: string;
  big?: string;
}

const SHARD = 1000;
const RECHECK_MS = 60_000;

export const itemAssetDir = () => path.resolve(process.env.ITEM_ASSET_DIR || path.join(process.cwd(), "item-assets"));

type Shard = Record<string, ItemInfo>;
const shards = new Map<number, Promise<Shard>>();
let builtAt = "";
let checkedAt = 0;

/** Drop the cache when the assets were rebuilt (meta.json changes). */
async function freshen() {
  if (Date.now() - checkedAt < RECHECK_MS) return;
  checkedAt = Date.now();
  try {
    const s = await stat(path.join(itemAssetDir(), "items", "meta.json"));
    const stamp = String(s.mtimeMs);
    if (stamp !== builtAt) {
      builtAt = stamp;
      shards.clear();
    }
  } catch {
    shards.clear();
  }
}

function loadShard(n: number): Promise<Shard> {
  let p = shards.get(n);
  if (!p) {
    p = readFile(path.join(itemAssetDir(), "items", `${n}.json`), "utf8")
      .then((t) => JSON.parse(t) as Shard)
      .catch(() => ({}));
    shards.set(n, p);
  }
  return p;
}

/** Info for the given item ids; ids missing from the catalog are left out. */
export async function getItemInfos(ids: Iterable<number>): Promise<Map<number, ItemInfo>> {
  await freshen();
  const unique = [...new Set(ids)].filter((id) => id > 0);
  const byShard = new Map<number, number[]>();
  for (const id of unique) {
    const s = Math.floor(id / SHARD);
    byShard.set(s, [...(byShard.get(s) ?? []), id]);
  }
  const out = new Map<number, ItemInfo>();
  await Promise.all(
    [...byShard].map(async ([s, list]) => {
      const shard = await loadShard(s);
      for (const id of list) if (shard[id]) out.set(id, shard[id]);
    }),
  );
  const ovs = await liveOverrides();
  for (const [id, info] of out) {
    const ov = ovs.get(id);
    if (ov) out.set(id, withOverride(info, ov));
  }
  return out;
}

// ───────────── Item DB editor overrides (/admin/item-db) ─────────────

type Fields = Record<string, unknown>;
let ovCache: { at: number; map: Promise<Map<number, Fields>> } | null = null;

/** Published web edits, so stats shown on the site match the game after a publish. Cached 60 s. */
function liveOverrides(): Promise<Map<number, Fields>> {
  if (!ovCache || Date.now() - ovCache.at > RECHECK_MS) {
    const map = prisma.itemDbOverride
      .findMany({ where: { NOT: { published: { equals: Prisma.DbNull } } }, select: { itemId: true, published: true } })
      .then((rows) => new Map(rows.filter((r) => r.published && typeof r.published === "object").map((r) => [r.itemId, r.published as Fields])))
      .catch(() => new Map<number, Fields>());
    ovCache = { at: Date.now(), map };
  }
  return ovCache.map;
}

const num = (v: unknown) => (typeof v === "number" ? v : undefined);

/** Server-side stats only: names, descriptions and pictures come from the client. */
function withOverride(info: ItemInfo, ov: Fields): ItemInfo {
  const out = { ...info };
  if (num(ov.Weight) !== undefined) out.weight = num(ov.Weight)!;
  if (num(ov.Slots) !== undefined) out.slots = num(ov.Slots)!;
  if (num(ov.Attack) !== undefined) out.atk = num(ov.Attack);
  if (num(ov.MagicAttack) !== undefined) out.matk = num(ov.MagicAttack);
  if (num(ov.Defense) !== undefined) out.def = num(ov.Defense);
  if (num(ov.Range) !== undefined) out.range = num(ov.Range);
  if (num(ov.EquipLevelMin) !== undefined) out.eLv = num(ov.EquipLevelMin);
  if (num(ov.WeaponLevel) !== undefined) out.wLv = num(ov.WeaponLevel);
  if (num(ov.ArmorLevel) !== undefined) out.aLv = num(ov.ArmorLevel);
  if (typeof ov.Refineable === "boolean") out.refine = ov.Refineable;
  return out;
}

/** Public URL of an item picture (served by app/item-img/[kind]/[file]/route.ts). */
export const itemImageUrl = (kind: "icon" | "collection", key: string) => `/item-img/${kind}/${key}.png`;
