/**
 * Builds the item catalog + icons the web shows for character items.
 *
 *   npm run items:build -w web -- --server D:/Github/PANDORA2027_RA --client D:/RO/RO-FREE-2026-12-16/RO-FREE-2026-12-16/Client --out ./item-assets
 *   (add --no-images to refresh only names/stats and keep the pictures already in --out)
 *
 * Reads:
 *   - rAthena item_db YAML (follows Footer.Imports from db/item_db.yml; pre-renewal or renewal as the server is built)
 *   - client SystemEN/LuaFiles514/itemInfo.lua + itemInfo_C.lua + itemInfo_TH.lua (Thai descriptions), or System/itemInfo*.lub of older clients
 *   - client GRFs in the order of DATA.INI (icons and collection images; the first one wins)
 * Writes to --out (upload this folder to ITEM_ASSET_DIR on the server):
 *   items/<shard>.json   item info, 1000 ids per shard
 *   icon/<key>.png       small inventory icon
 *   collection/<key>.png large picture
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import yaml from "js-yaml";
import sharp from "sharp";
import { decodeBmp } from "./bmp";
import { Grf, GrfSet } from "./grf";
import { resolveMode } from "../lib/rathena";

const { values: args } = parseArgs({
  options: {
    server: { type: "string" },
    client: { type: "string" },
    out: { type: "string", default: "./item-assets" },
    renewal: { type: "boolean", default: false },
    prerenewal: { type: "boolean", default: false },
    "no-images": { type: "boolean", default: false },
  },
});
if (!args.server || !args.client) {
  console.error("usage: items:build -- --server <rAthena dir> --client <RO client dir> [--out ./item-assets] [--no-images] [--renewal|--prerenewal]");
  process.exit(1);
}
const SERVER = path.resolve(args.server);
const CLIENT = path.resolve(args.client);
const OUT = path.resolve(args.out!);
/** Pre-renewal or renewal item_db: read from the server's src/config/renewal.hpp unless --renewal / --prerenewal is given. */
const PRERE = resolveMode(SERVER, args);
export const SHARD = 1000;

// ───────────────────────────── rAthena YAML ─────────────────────────────

interface YamlItem {
  Id: number;
  AegisName?: string;
  Name?: string;
  Type?: string;
  SubType?: string;
  Weight?: number;
  Attack?: number;
  MagicAttack?: number;
  Defense?: number;
  Range?: number;
  Slots?: number;
  EquipLevelMin?: number;
  WeaponLevel?: number;
  ArmorLevel?: number;
  Refineable?: boolean;
  Locations?: Record<string, boolean>;
}

const serverItems = new Map<number, YamlItem>();

function loadYaml(rel: string, seen = new Set<string>()) {
  const file = path.join(SERVER, rel);
  if (seen.has(file) || !existsSync(file)) return;
  seen.add(file);
  const doc = yaml.load(readFileSync(file, "utf8")) as { Body?: YamlItem[]; Footer?: { Imports?: { Path: string; Mode?: string }[] } } | null;
  for (const it of doc?.Body ?? []) {
    if (typeof it?.Id !== "number") continue;
    // Later files (import/) override field by field, like rAthena does.
    serverItems.set(it.Id, { ...serverItems.get(it.Id), ...it });
  }
  for (const imp of doc?.Footer?.Imports ?? []) {
    if (imp.Mode && imp.Mode.toLowerCase() !== (PRERE ? "prerenewal" : "renewal")) continue;
    loadYaml(imp.Path, seen);
  }
}

// ───────────────────────────── client itemInfo ─────────────────────────────

interface ClientItem {
  name?: string;
  unName?: string;
  /** latin1 string holding raw CP949 bytes */
  res?: string;
  desc: string[];
  /** Thai description (latin1 string holding raw CP874 bytes) */
  th?: string[];
  slots?: number;
  costume?: boolean;
}

type LuaValue = string | number | boolean | LuaTable;
interface LuaTable {
  keyed: Map<string | number, LuaValue>;
  list: LuaValue[];
}

/** Tiny parser for the data-only Lua table in itemInfo (strings stay latin1 = raw bytes). */
function parseLuaTable(src: string, start: number): LuaTable {
  let i = start;
  const ws = () => {
    for (;;) {
      while (i < src.length && /\s/.test(src[i])) i++;
      if (src.startsWith("--", i)) {
        if (src.startsWith("--[[", i)) i = src.indexOf("]]", i) + 2;
        else while (i < src.length && src[i] !== "\n") i++;
      } else return;
    }
  };
  const str = (): string => {
    const q = src[i++];
    let out = "";
    while (i < src.length && src[i] !== q) {
      if (src[i] === "\\") {
        const c = src[i + 1];
        out += c === "n" ? "\n" : c === "t" ? "\t" : c;
        i += 2;
      } else out += src[i++];
    }
    i++;
    return out;
  };
  const value = (): LuaValue => {
    ws();
    const c = src[i];
    if (c === "{") return table();
    if (c === '"' || c === "'") return str();
    const m = /^(-?(?:0x[0-9a-f]+|\d+(?:\.\d+)?)|true|false|nil|[A-Za-z_][\w.]*)/i.exec(src.slice(i, i + 64));
    if (!m) throw new Error(`itemInfo parse error at ${i}: ${JSON.stringify(src.slice(i, i + 40))}`);
    i += m[0].length;
    if (m[0] === "true") return true;
    if (m[0] === "false" || m[0] === "nil") return false;
    const n = Number(m[0]);
    return Number.isNaN(n) ? m[0] : n;
  };
  const table = (): LuaTable => {
    i++; // {
    const t: LuaTable = { keyed: new Map(), list: [] };
    for (;;) {
      ws();
      if (src[i] === "}") {
        i++;
        return t;
      }
      if (src[i] === "[") {
        i++;
        const k = value();
        ws();
        i++; // ]
        ws();
        i++; // =
        t.keyed.set(k as string | number, value());
      } else {
        const m = /^([A-Za-z_]\w*)\s*=(?!=)/.exec(src.slice(i, i + 80));
        if (m) {
          i += m[0].length;
          t.keyed.set(m[1], value());
        } else t.list.push(value());
      }
      ws();
      if (src[i] === "," || src[i] === ";") i++;
    }
  };
  i = start;
  ws();
  return table();
}

/** "name = {...}" of a Lua file of the client, or null. */
function luaTable(rel: string, name: string): LuaTable | null {
  const file = path.join(CLIENT, rel);
  if (!existsSync(file)) return null;
  const text = readFileSync(file).toString("latin1");
  const start = text.search(new RegExp(`^(?:local\\s+)?${name}\\s*=\\s*\\{`, "m"));
  return start < 0 ? null : parseLuaTable(text, text.indexOf("{", start));
}

/** Clients from 2026-12 on: SystemEN/itemInfo.lua merges several files, so they are merged the same way here. */
function loadItemTable(): LuaTable {
  const main = luaTable("SystemEN/LuaFiles514/itemInfo.lua", "tbl");
  if (!main) return loadOldItemTable();
  console.log("itemInfo: SystemEN/LuaFiles514/itemInfo.lua");
  for (const [id, v] of luaTable("SystemEN/itemInfo_C.lua", "tbl_custom")?.keyed ?? []) if (!main.keyed.has(id)) main.keyed.set(id, v);
  for (const [id, v] of luaTable("SystemEN/itemInfo_C.lua", "tbl_override")?.keyed ?? []) main.keyed.set(id, v);
  return main;
}

function loadOldItemTable(): LuaTable {
  const candidates = ["System/itemInfo_true.lub", "System/itemInfo.lub", "System/itemInfo.lua", "SystemEN/itemInfo_true.lub", "SystemEN/itemInfo.lua"];
  const file = candidates.map((c) => path.join(CLIENT, c)).find((f) => existsSync(f) && readFileSync(f).subarray(0, 4).toString("latin1") !== "\x1bLua");
  if (!file) throw new Error("No readable (text) itemInfo found in the client folder");
  console.log("itemInfo:", file);
  const text = readFileSync(file).toString("latin1");
  const start = text.search(/\btbl\s*=\s*\{/);
  if (start < 0) throw new Error(`${file}: no "tbl = {" found`);
  return parseLuaTable(text, text.indexOf("{", start));
}

function loadItemInfo(): Map<number, ClientItem> {
  const tbl = loadItemTable();
  const thai = luaTable("SystemEN/itemInfo_TH.lua", "th");
  const lines = (v: LuaValue | undefined) => (typeof v === "object" ? v.list.filter((l): l is string => typeof l === "string") : []);
  const out = new Map<number, ClientItem>();
  const s = (t: LuaTable, k: string) => (typeof t.keyed.get(k) === "string" ? (t.keyed.get(k) as string) : undefined);
  for (const [id, v] of tbl.keyed) {
    if (typeof id !== "number" || typeof v !== "object") continue;
    const desc = v.keyed.get("identifiedDescriptionName");
    const slots = v.keyed.get("slotCount");
    out.set(id, {
      name: s(v, "identifiedDisplayName"),
      unName: s(v, "unidentifiedDisplayName"),
      res: s(v, "identifiedResourceName"),
      desc: lines(desc),
      th: thai?.keyed.has(id) ? lines(thai.keyed.get(id)) : undefined,
      slots: typeof slots === "number" ? slots : undefined,
      costume: v.keyed.get("costume") === true,
    });
  }
  return out;
}

// ───────────────────────────── build ─────────────────────────────

/** Compact JSON shape the web reads (see src/modules/items/catalog.ts). */
export interface ItemInfoJson {
  name: string;
  unName?: string;
  type: string;
  subType?: string;
  slots: number;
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
  th?: string[];
  icon?: string;
  big?: string;
}

const UI_DIR = "data\\texture\\" + Buffer.from("c0afc0fac0cec5cdc6e4c0ccbdba", "hex").toString("latin1") + "\\"; // 유저인터페이스
const keyOf = (res: string) => createHash("sha1").update(Buffer.from(res, "latin1")).digest("hex").slice(0, 16);

async function writePng(buf: Buffer | null, file: string): Promise<boolean> {
  if (!buf) return false;
  const img = decodeBmp(buf);
  if (!img) return false;
  await sharp(img.data, { raw: { width: img.width, height: img.height, channels: 4 } })
    .png({ compressionLevel: 9, palette: true })
    .toFile(file);
  return true;
}

async function main() {
  const t0 = Date.now();
  console.log("mode:", PRERE ? "pre-renewal" : "renewal");
  loadYaml("db/item_db.yml");
  console.log("server items:", serverItems.size);
  const client = loadItemInfo();
  console.log("client items:", client.size);

  // Latin1 → readable: client text is CP949 for Korean, plain ASCII for English.
  const decode = new TextDecoder("euc-kr");
  const text = (s: string | undefined) => (s === undefined ? undefined : decode.decode(Buffer.from(s, "latin1")));

  const thaiDecoder = new TextDecoder("windows-874");
  const thaiText = (s: string) => thaiDecoder.decode(Buffer.from(s, "latin1"));
  const ini = path.join(CLIENT, "DATA.INI");
  const grfNames = existsSync(ini) ? [...readFileSync(ini, "latin1").matchAll(/^\s*\d+\s*=\s*(.+?)\s*$/gm)].map((m) => m[1]) : ["private.grf", "data.grf"];

  const grfs = args["no-images"]
    ? null
    : new GrfSet(grfNames.map((f) => path.join(CLIENT, f)).filter(existsSync).map((f) => new Grf(f)));

  rmSync(path.join(OUT, "items"), { recursive: true, force: true });
  for (const d of ["items", "icon", "collection"]) mkdirSync(path.join(OUT, d), { recursive: true });

  const done = new Map<string, { icon: boolean; big: boolean }>();
  const shards = new Map<number, Record<number, ItemInfoJson>>();
  let icons = 0;
  let bigs = 0;
  let missingIcon = 0;

  for (const [id, s] of serverItems) {
    const c = client.get(id);
    const info: ItemInfoJson = {
      // YAML reads a name such as 1234 as a number
      name: text(c?.name) || String(s.Name ?? s.AegisName ?? `Item #${id}`),
      unName: text(c?.unName) || undefined,
      type: s.Type ?? "Etc",
      subType: s.SubType,
      slots: s.Slots ?? c?.slots ?? 0,
      weight: s.Weight ?? 0,
      atk: s.Attack,
      matk: s.MagicAttack,
      def: s.Defense,
      range: s.Range,
      eLv: s.EquipLevelMin,
      wLv: s.WeaponLevel,
      aLv: s.ArmorLevel,
      refine: s.Refineable,
      loc: s.Locations ? Object.keys(s.Locations).filter((k) => s.Locations![k]) : undefined,
      costume: c?.costume || undefined,
      desc: c?.desc.length ? c.desc.map((l) => text(l)!) : undefined,
      th: c?.th?.length ? c.th.map(thaiText) : undefined,
    };

    if (c?.res) {
      const key = keyOf(c.res);
      const iconFile = path.join(OUT, "icon", `${key}.png`);
      const bigFile = path.join(OUT, "collection", `${key}.png`);
      let got = done.get(key);
      if (!got) {
        // --no-images: only refresh names/stats and keep pictures already in --out.
        got = grfs
          ? {
              icon: await writePng(grfs.get(`${UI_DIR}item\\${c.res}.bmp`), iconFile),
              big: await writePng(grfs.get(`${UI_DIR}collection\\${c.res}.bmp`), bigFile),
            }
          : { icon: existsSync(iconFile), big: existsSync(bigFile) };
        done.set(key, got);
        icons += +got.icon;
        bigs += +got.big;
      }
      if (got.icon) info.icon = key;
      else missingIcon++;
      if (got.big) info.big = key;
    } else missingIcon++;

    const shard = Math.floor(id / SHARD);
    const map = shards.get(shard) ?? {};
    map[id] = info;
    shards.set(shard, map);
  }
  grfs?.close();

  for (const [shard, map] of shards) writeFileSync(path.join(OUT, "items", `${shard}.json`), JSON.stringify(map));
  // Search index for /database/items: [id, name, type, subType, slots, iconKey]
  const index: [number, string, string, string, number, string][] = [];
  for (const map of shards.values()) for (const [id, it] of Object.entries(map)) index.push([Number(id), it.name, it.type, it.subType ?? "", it.slots, it.icon ?? ""]);
  index.sort((a, b) => a[0] - b[0]);
  writeFileSync(path.join(OUT, "items", "index.json"), JSON.stringify(index));
  writeFileSync(path.join(OUT, "items", "meta.json"), JSON.stringify({ builtAt: new Date().toISOString(), prerenewal: PRERE, items: serverItems.size, shard: SHARD }));

  console.log(
    `items: ${serverItems.size} in ${shards.size} shards · icons: ${icons} · collection: ${bigs} · items without icon: ${missingIcon} · ${((Date.now() - t0) / 1000).toFixed(1)}s`,
  );
  console.log("output:", OUT);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
