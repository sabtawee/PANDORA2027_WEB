import "server-only";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { itemAssetDir, itemImageUrl } from "@/modules/items/catalog";

/**
 * Monster and item databases for /database, built offline into ITEM_ASSET_DIR:
 *   mobs/mobs.json, mobs/drops.json  by `npm run mobs:build -w web`  (scripts/mobs/build.ts)
 *   items/index.json                 by `npm run items:build -w web` (scripts/items/build.ts)
 * Kept in memory and reloaded when the files are rebuilt.
 */

export interface MobDrop {
  id: number;
  /** final chance in 1/10000 */
  rate: number;
  noSteal?: boolean;
}

export interface MobSpawn {
  map: string;
  mapName?: string;
  /** minimap key: map/<key>.png */
  img?: string;
  count: number;
  delay: number;
}

export interface Mob {
  id: number;
  aegis: string;
  name: string;
  lv: number;
  hp: number;
  sp: number;
  baseExp: number;
  jobExp: number;
  mvpExp: number;
  atk1: number;
  atk2: number;
  def: number;
  mdef: number;
  str: number;
  agi: number;
  vit: number;
  int: number;
  dex: number;
  luk: number;
  range: number;
  skillRange: number;
  chaseRange: number;
  size: string;
  race: string;
  raceGroups?: string[];
  element: string;
  elementLv: number;
  walkSpeed: number;
  attackDelay: number;
  attackMotion: number;
  damageMotion: number;
  ai: string;
  class: string;
  modes: string[];
  mvp: boolean;
  boss: boolean;
  drops: MobDrop[];
  mvpDrops: MobDrop[];
  spawns: MobSpawn[];
  img?: string;
  hidden?: boolean;
}

/** One row of items/index.json: [id, name, type, subType, slots, iconKey] */
type ItemRow = [number, string, string, string, number, string];

export interface ItemListEntry {
  id: number;
  name: string;
  type: string;
  subType: string;
  slots: number;
  icon: string | null;
}

const RECHECK_MS = 60_000;

/** Reads a JSON file once and again only when its mtime changes (checked at most once a minute). */
function cachedJson<T>(rel: string, empty: T) {
  let value: Promise<T> | null = null;
  let stamp = "";
  let checkedAt = 0;
  return async (): Promise<T> => {
    if (!value || Date.now() - checkedAt > RECHECK_MS) {
      checkedAt = Date.now();
      const file = path.join(itemAssetDir(), rel);
      const s = await stat(file).then((x) => String(x.mtimeMs)).catch(() => "");
      if (!value || s !== stamp) {
        stamp = s;
        value = s
          ? readFile(file, "utf8")
              .then((t) => JSON.parse(t) as T)
              .catch(() => empty)
          : Promise.resolve(empty);
      }
    }
    return value;
  };
}

const mobFile = cachedJson<{ builtAt?: string; mobs: Mob[] }>(path.join("mobs", "mobs.json"), { mobs: [] });
const dropFile = cachedJson<Record<string, [number, number, number][]>>(path.join("mobs", "drops.json"), {});
const itemIndexFile = cachedJson<ItemRow[]>(path.join("items", "index.json"), []);

let mobIndex: { src: Mob[]; byId: Map<number, Mob> } | null = null;
async function mobs() {
  const { mobs } = await mobFile();
  if (mobIndex?.src !== mobs) mobIndex = { src: mobs, byId: new Map(mobs.map((m) => [m.id, m])) };
  return mobIndex;
}

export const mobImageUrl = (key: string) => `/item-img/mob/${key}.png`;
export const mapImageUrl = (key: string) => `/item-img/map/${key}.png`;

export async function getMob(id: number): Promise<Mob | null> {
  return (await mobs()).byId.get(id) ?? null;
}

export async function getMobsByIds(ids: Iterable<number>): Promise<Map<number, Mob>> {
  const { byId } = await mobs();
  const out = new Map<number, Mob>();
  for (const id of ids) {
    const m = byId.get(id);
    if (m) out.set(id, m);
  }
  return out;
}

// ───────────────────────────── monster search ─────────────────────────────

export const MOB_SORTS = ["id", "name", "lv", "hp", "baseExp", "jobExp"] as const;
export type MobSort = (typeof MOB_SORTS)[number];
export type MobKind = "" | "normal" | "boss" | "mvp";

export interface MobQuery {
  q?: string;
  race?: string;
  element?: string;
  size?: string;
  kind?: MobKind;
  lvMin?: number;
  lvMax?: number;
  sort?: MobSort;
  desc?: boolean;
  page?: number;
  perPage?: number;
}

export async function searchMobs(query: MobQuery) {
  const { src } = await mobs();
  const q = query.q?.trim().toLowerCase() ?? "";
  const qId = /^\d+$/.test(q) ? Number(q) : null;
  let list = src.filter((m) => {
    if (qId !== null) return m.id === qId;
    if (m.hidden) return false;
    if (q && !m.name.toLowerCase().includes(q) && !m.aegis.toLowerCase().includes(q)) return false;
    if (query.race && m.race !== query.race) return false;
    if (query.element && m.element !== query.element) return false;
    if (query.size && m.size !== query.size) return false;
    if (query.kind === "mvp" && !m.mvp) return false;
    if (query.kind === "boss" && !m.boss) return false;
    if (query.kind === "normal" && (m.mvp || m.boss)) return false;
    if (query.lvMin && m.lv < query.lvMin) return false;
    if (query.lvMax && m.lv > query.lvMax) return false;
    return true;
  });
  const sort = query.sort ?? "id";
  const dir = query.desc ? -1 : 1;
  list = [...list].sort((a, b) => {
    const r = sort === "name" ? a.name.localeCompare(b.name) : (a[sort] as number) - (b[sort] as number);
    return (r || a.id - b.id) * dir;
  });
  return paginate(list, query.page, query.perPage ?? 50);
}

/** Values that occur in the data, for the filter dropdowns. */
export async function mobFilterOptions() {
  const { src } = await mobs();
  const uniq = (f: (m: Mob) => string) => [...new Set(src.filter((m) => !m.hidden).map(f))].sort();
  return { races: uniq((m) => m.race), elements: uniq((m) => m.element), sizes: uniq((m) => m.size) };
}

// ───────────────────────────── items ─────────────────────────────

let itemIndex: { src: ItemRow[]; list: ItemListEntry[] } | null = null;
async function items(): Promise<ItemListEntry[]> {
  const rows = await itemIndexFile();
  if (itemIndex?.src !== rows) {
    itemIndex = {
      src: rows,
      list: rows.map(([id, name, type, subType, slots, icon]) => ({ id, name, type, subType, slots, icon: icon ? itemImageUrl("icon", icon) : null })),
    };
  }
  return itemIndex.list;
}

export const ITEM_SORTS = ["id", "name"] as const;
export type ItemSort = (typeof ITEM_SORTS)[number];

export interface ItemQuery {
  q?: string;
  type?: string;
  subType?: string;
  slots?: number;
  dropped?: boolean;
  sort?: ItemSort;
  desc?: boolean;
  page?: number;
  perPage?: number;
}

export async function searchItems(query: ItemQuery) {
  const all = await items();
  const drops = query.dropped ? await dropFile() : null;
  const q = query.q?.trim().toLowerCase() ?? "";
  const qId = /^\d+$/.test(q) ? Number(q) : null;
  let list = all.filter((it) => {
    if (qId !== null) return it.id === qId;
    if (q && !it.name.toLowerCase().includes(q)) return false;
    if (query.type && it.type !== query.type) return false;
    if (query.subType && it.subType !== query.subType) return false;
    if (query.slots !== undefined && it.slots !== query.slots) return false;
    if (drops && !drops[it.id]) return false;
    return true;
  });
  if (query.sort === "name" || query.desc) {
    const dir = query.desc ? -1 : 1;
    list = [...list].sort((a, b) => ((query.sort === "name" ? a.name.localeCompare(b.name) : 0) || a.id - b.id) * dir);
  }
  return paginate(list, query.page, query.perPage ?? 60);
}

export async function itemFilterOptions() {
  const all = await items();
  const types = [...new Set(all.map((i) => i.type))].sort();
  const subTypes: Record<string, string[]> = {};
  for (const i of all) if (i.subType) (subTypes[i.type] ??= []).push(i.subType);
  for (const k of Object.keys(subTypes)) subTypes[k] = [...new Set(subTypes[k])].sort();
  return { types, subTypes };
}

/** Monsters that drop an item, best chance first. */
export async function getDroppedBy(itemId: number): Promise<{ mob: Mob; rate: number; mvp: boolean }[]> {
  const [drops, { byId }] = await Promise.all([dropFile(), mobs()]);
  return (drops[itemId] ?? [])
    .map(([mobId, rate, mvp]) => ({ mob: byId.get(mobId)!, rate, mvp: mvp === 1 }))
    .filter((d) => d.mob);
}

/** True once the offline builds have been run (the database has data to show). */
export async function databaseReady() {
  const [{ src }, list] = await Promise.all([mobs(), items()]);
  return { mobs: src.length > 0, items: list.length > 0 };
}

function paginate<T>(list: T[], page = 1, perPage = 50) {
  const pages = Math.max(1, Math.ceil(list.length / perPage));
  const p = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  return { total: list.length, page: p, pages, rows: list.slice((p - 1) * perPage, p * perPage) };
}
