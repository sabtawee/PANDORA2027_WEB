/**
 * Builds the monster database the web shows at /database/monsters.
 *
 *   npm run mobs:build -w web -- --server D:/Github/PANDORA2027_RA --client D:/RO/Game_20261112 --out ./item-assets
 *   (add --no-images to refresh only the data and keep the pictures already in --out)
 *
 * Reads:
 *   - rAthena mob_db / item_db / mob_avail / mob_item_ratio YAML (renewal or pre-renewal,
 *     read from src/config/renewal.hpp unless --renewal / --prerenewal is given)
 *   - battle config (drop rates), the same way the map server adjusts drops at start-up
 *   - monster spawns from npc/(pre-)re/scripts_main.conf
 *   - client data.grf / private.grf: monster sprites (.spr + .act), mapnametable.txt,
 *     npcidentity / jobname (which sprite a monster id uses)
 * Writes to --out (upload with item-assets to ITEM_ASSET_DIR on the server):
 *   mobs/mobs.json   every monster: stats, drops (final rates), spawns, picture key
 *   mobs/drops.json  item id → monsters that drop it
 *   mob/<key>.png    standing picture
 *   mobs/world.json  name + minimap key of every map on the world map (and every spawn map)
 *   map/<key>.png    minimap of each spawn map and world-map map
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { decodeBmp } from "../items/bmp";
import { Grf, GrfSet } from "../items/grf";
import { confNum, loadConf, loadYamlDb, resolveMode } from "../lib/rathena";
import { luaAssignments } from "./luac";
import { parseAct, parseSpr, standingPicture } from "./sprite";
import { worldMapNames } from "../../src/modules/database/world-layout";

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
  console.error("usage: mobs:build -- --server <rAthena dir> --client <RO client dir> [--out ./item-assets] [--no-images] [--renewal|--prerenewal]");
  process.exit(1);
}
const SERVER = path.resolve(args.server);
const CLIENT = path.resolve(args.client);
const OUT = path.resolve(args.out!);
const PRERE = resolveMode(SERVER, args);

// ───────────────────────────── YAML shapes ─────────────────────────────

interface YamlDrop {
  Item: string;
  Rate: number;
  StealProtected?: boolean;
  RandomOptionGroup?: string;
  Index?: number;
}

interface YamlMob {
  Id: number;
  AegisName: string;
  Name: string;
  JapaneseName?: string;
  Level?: number;
  Hp?: number;
  Sp?: number;
  BaseExp?: number;
  JobExp?: number;
  MvpExp?: number;
  Attack?: number;
  Attack2?: number;
  Defense?: number;
  MagicDefense?: number;
  Str?: number;
  Agi?: number;
  Vit?: number;
  Int?: number;
  Dex?: number;
  Luk?: number;
  AttackRange?: number;
  SkillRange?: number;
  ChaseRange?: number;
  Size?: string;
  Race?: string;
  RaceGroups?: Record<string, boolean>;
  Element?: string;
  ElementLevel?: number;
  WalkSpeed?: number;
  AttackDelay?: number;
  AttackMotion?: number;
  DamageMotion?: number;
  Ai?: string | number;
  Class?: string;
  Modes?: Record<string, boolean>;
  MvpDrops?: YamlDrop[];
  Drops?: YamlDrop[];
}

interface YamlItem {
  Id: number;
  AegisName?: string;
  Type?: string;
}

interface YamlAvail {
  Mob: string;
  Sprite?: string;
}

interface YamlRatio {
  Item: string;
  Ratio?: number;
  List?: Record<string, boolean>;
}

// ───────────────────────────── output shape (read by src/modules/database/mobs.ts) ─────────────────────────────

export interface MobDropJson {
  /** item id */
  id: number;
  /** final chance in 1/10000, after the server's drop-rate settings (0.5 = 0.005%, MVP cards) */
  rate: number;
  noSteal?: boolean;
}

export interface MobSpawnJson {
  map: string;
  mapName?: string;
  /** minimap key: map/<key>.png */
  img?: string;
  count: number;
  /** respawn delay in ms */
  delay: number;
}

export interface MobJson {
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
  drops: MobDropJson[];
  mvpDrops: MobDropJson[];
  spawns: MobSpawnJson[];
  /** picture key: mob/<key>.png */
  img?: string;
  /** no spawn and no picture: kept out of the list, still reachable by id */
  hidden?: boolean;
}

// ───────────────────────────── drop rates (rAthena mob_drop_ratio_adjust) ─────────────────────────────

const battle = loadConf(SERVER, "conf/battle_athena.conf");
const bc = (k: string, def: number) => confNum(battle, k, def);
const logDrops = bc("item_logarithmic_drops", 0) === 1;
const rateIncrease = bc("drop_rateincrease", 0) === 1;

function adjust(base: number, adj: number, min: number, max: number) {
  let rate = base;
  if (logDrops && adj > 0 && adj !== 100 && base > 0) rate = rate * Math.pow(5 - Math.log10(rate), Math.log(adj / 100) / Math.log(5)) + 0.5;
  else rate = (rate * adj) / 100;
  return Math.floor(Math.min(max, Math.max(min, rate)));
}

type Group = "heal" | "use" | "equip" | "card" | "common";
function groupOf(type: string | undefined): Group {
  switch ((type ?? "").toLowerCase()) {
    case "healing":
      return "heal";
    case "usable":
    case "cash":
      return "use";
    case "weapon":
    case "armor":
    case "petarmor":
      return "equip";
    case "card":
      return "card";
    default:
      return "common";
  }
}

/** Drop lists of a later file change single places (Index) or add to the list, like MobDatabase::parseDropNode. */
function mergeMob(old: YamlMob | undefined, next: YamlMob): YamlMob {
  const list = (a: YamlDrop[] = [], b: YamlDrop[] = []) => {
    const out = [...a];
    for (const d of b) {
      if (d.Index === undefined) out.push(d);
      else if (d.Index <= out.length) out[d.Index] = d;
    }
    return out;
  };
  return { ...old, ...next, Drops: list(old?.Drops, next.Drops), MvpDrops: list(old?.MvpDrops, next.MvpDrops) };
}

// ───────────────────────────── spawns ─────────────────────────────

const SPAWN_RE = /^([\w@.-]+),\d+,\d+(?:,\d+,\d+)?\s+(?:monster|boss_monster|miniboss_monster)\s+[^\t]*\t\s*(\d+),(\d+)(?:,(\d+))?/;

function loadSpawns(): Map<number, Map<string, { count: number; delay: number }>> {
  const out = new Map<number, Map<string, { count: number; delay: number }>>();
  const loadScript = (rel: string) => {
    const file = path.join(SERVER, rel);
    if (!existsSync(file)) return;
    let inComment = false;
    for (const raw of readFileSync(file, "latin1").split(/\r?\n/)) {
      let line = raw;
      if (inComment) {
        const e = line.indexOf("*/");
        if (e < 0) continue;
        line = line.slice(e + 2);
        inComment = false;
      }
      const s = line.indexOf("/*");
      if (s >= 0 && line.indexOf("*/", s) < 0) {
        inComment = true;
        line = line.slice(0, s);
      }
      if (line.trimStart().startsWith("//")) continue;
      const m = SPAWN_RE.exec(line);
      if (!m) continue;
      const map = m[1];
      const mob = Number(m[2]);
      const count = Number(m[3]);
      // Like npc_parse_mob: 5 seconds when the line has no delay, or one below mob_respawn_time
      let delay = Number(m[4] ?? 5000);
      if (delay < 1000) delay = 5000;
      if (!mob || !count) continue;
      const maps = out.get(mob) ?? new Map();
      const prev = maps.get(map);
      maps.set(map, { count: (prev?.count ?? 0) + count, delay: prev ? Math.min(prev.delay, delay) : delay });
      out.set(mob, maps);
    }
  };
  // The final list is made first, like the map server does: "npc: clear" drops everything listed before it, "delnpc" one file
  const seen = new Set<string>();
  const scripts = new Set<string>();
  const loadConfFile = (rel: string) => {
    const file = path.join(SERVER, rel);
    if (seen.has(file) || !existsSync(file)) return;
    seen.add(file);
    for (const raw of readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = /^\s*(npc|delnpc|import)\s*:\s*(\S+)/.exec(raw);
      if (!m) continue;
      if (m[1] === "import") loadConfFile(m[2]);
      else if (m[2].toLowerCase() === "clear" || m[2].toLowerCase() === "all") scripts.clear();
      else if (m[1] === "delnpc") scripts.delete(m[2]);
      else scripts.add(m[2]);
    }
  };
  loadConfFile(`npc/${PRERE ? "pre-re" : "re"}/scripts_main.conf`);
  for (const rel of scripts) loadScript(rel);
  return out;
}

// ───────────────────────────── build ─────────────────────────────

const keyOf = (res: string) => createHash("sha1").update(Buffer.from(res, "latin1")).digest("hex").slice(0, 16);
const SPRITE_DIRS = ["data\\sprite\\" + Buffer.from("b8f3bdbac5cd", "hex").toString("latin1") + "\\", "data\\sprite\\npc\\"]; // 몬스터, then npc (treasure boxes, guardians, emperium)

async function main() {
  const t0 = Date.now();
  console.log("mode:", PRERE ? "pre-renewal" : "renewal");

  const mobs = loadYamlDb<YamlMob>(SERVER, "db/mob_db.yml", PRERE, (m) => (typeof m.Id === "number" ? m.Id : undefined), mergeMob) as Map<number, YamlMob>;
  const items = loadYamlDb<YamlItem>(SERVER, "db/item_db.yml", PRERE, (i) => (typeof i.Id === "number" ? i.Id : undefined)) as Map<number, YamlItem>;
  const avail = loadYamlDb<YamlAvail>(SERVER, "db/mob_avail.yml", PRERE, (a) => a.Mob);
  const ratios = loadYamlDb<YamlRatio>(SERVER, "db/mob_item_ratio.yml", PRERE, (r) => r.Item);
  console.log(`server: ${mobs.size} monsters, ${items.size} items, ${avail.size} mob_avail, ${ratios.size} item ratios`);

  const itemByAegis = new Map<string, YamlItem>();
  for (const it of items.values()) if (it.AegisName != null) itemByAegis.set(String(it.AegisName).toLowerCase(), it);
  const mobByAegis = new Map<string, YamlMob>();
  for (const m of mobs.values()) if (m.AegisName != null) mobByAegis.set(String(m.AegisName).toLowerCase(), m);

  const spawns = loadSpawns();
  console.log("spawned monsters:", spawns.size);

  const grfs = new GrfSet(["private.grf", "data.grf"].map((f) => path.join(CLIENT, f)).filter(existsSync).map((f) => new Grf(f)));
  const decode = new TextDecoder("euc-kr");
  const mapNames = new Map<string, string>();
  const mnt = grfs.get("data\\mapnametable.txt");
  if (mnt)
    for (const line of decode.decode(mnt).split(/\r?\n/)) {
      const m = /^([^#\s]+)\.rsw#([^#]*)#/.exec(line.trim());
      if (m && m[2].trim()) mapNames.set(m[1].toLowerCase(), m[2].trim());
    }
  const identity = luaAssignments(grfs.get("data\\luafiles514\\lua files\\datainfo\\npcidentity.lub"));
  const jobname = luaAssignments(grfs.get("data\\luafiles514\\lua files\\datainfo\\jobname.lub"));
  const spriteById = new Map<number, string>();
  for (const [jt, id] of identity) {
    const name = jobname.get(jt);
    if (typeof name === "string" && typeof id === "number") spriteById.set(id, name);
  }
  console.log(`client: ${mapNames.size} map names, ${spriteById.size} sprite names`);

  /** Sprite file candidates for a monster, best first. */
  const spriteCandidates = (m: YamlMob): string[] => {
    let target = m;
    const av = avail.get(m.AegisName)?.Sprite;
    if (av) {
      const other = mobByAegis.get(av.toLowerCase());
      if (other) target = other;
      else return [av];
    }
    return [spriteById.get(target.Id), target.AegisName].filter((s): s is string => !!s);
  };

  rmSync(path.join(OUT, "mobs"), { recursive: true, force: true });
  mkdirSync(path.join(OUT, "mobs"), { recursive: true });
  mkdirSync(path.join(OUT, "mob"), { recursive: true });

  const pictures = new Map<string, string | null>(); // sprite name → key (null = none)
  const picture = async (sprite: string): Promise<string | null> => {
    const name = sprite.toLowerCase();
    if (pictures.has(name)) return pictures.get(name)!;
    const key = keyOf(name);
    const file = path.join(OUT, "mob", `${key}.png`);
    let ok = false;
    if (args["no-images"]) ok = existsSync(file);
    else {
      const dir = SPRITE_DIRS.find((d) => grfs.get(`${d}${name}.act`) !== null) ?? SPRITE_DIRS[0];
      const sprBuf = grfs.get(`${dir}${name}.spr`);
      const actBuf = grfs.get(`${dir}${name}.act`);
      const spr = sprBuf && parseSpr(sprBuf);
      const act = actBuf && parseAct(actBuf);
      const img = spr && act ? standingPicture(spr, act) : null;
      if (img) {
        await sharp(img.data, { raw: { width: img.width, height: img.height, channels: 4 } }).png({ compressionLevel: 9 }).toFile(file);
        ok = true;
      }
    }
    pictures.set(name, ok ? key : null);
    return ok ? key : null;
  };

  // Minimaps: data\texture\유저인터페이스\map\<map>.bmp (512×512, magenta = outside the map).
  mkdirSync(path.join(OUT, "map"), { recursive: true });
  const MINIMAP_DIR = "data\\texture\\" + Buffer.from("c0afc0fac0cec5cdc6e4c0ccbdba", "hex").toString("latin1") + "\\map\\";
  const minimaps = new Map<string, string | null>(); // map name → key (null = none)
  const mapPicture = async (map: string): Promise<string | null> => {
    const name = map.toLowerCase();
    if (minimaps.has(name)) return minimaps.get(name)!;
    const key = keyOf(`map:${name}`);
    const file = path.join(OUT, "map", `${key}.png`);
    let ok = false;
    if (args["no-images"]) ok = existsSync(file);
    else {
      const bmp = grfs.get(`${MINIMAP_DIR}${name}.bmp`);
      const img = bmp && decodeBmp(bmp);
      if (img) {
        await sharp(img.data, { raw: { width: img.width, height: img.height, channels: 4 } })
          .resize(256, 256, { fit: "inside", kernel: "lanczos3" })
          .png({ compressionLevel: 9, palette: true })
          .toFile(file);
        ok = true;
      }
    }
    minimaps.set(name, ok ? key : null);
    return ok ? key : null;
  };

  const ratioFor = (item: YamlItem, mob: YamlMob, fallback: number) => {
    const r = item.AegisName ? ratios.get(item.AegisName) : undefined;
    if (!r || r.Ratio === undefined) return fallback;
    const list = Object.entries(r.List ?? {}).filter(([, on]) => on).map(([k]) => k.toLowerCase());
    return list.length === 0 || list.includes(mob.AegisName.toLowerCase()) ? r.Ratio : fallback;
  };

  const out: MobJson[] = [];
  const dropsByItem: Record<number, [number, number, number][]> = {};
  let unknownItems = 0;
  let noPicture = 0;

  for (const m of [...mobs.values()].sort((a, b) => a.Id - b.Id)) {
    const modes = Object.entries(m.Modes ?? {}).filter(([, on]) => on).map(([k]) => k);
    const mvp = modes.includes("Mvp");
    const boss = !mvp && (m.Class ?? "").toLowerCase() === "boss";
    const raceGroups = Object.entries(m.RaceGroups ?? {}).filter(([, on]) => on).map(([k]) => k);
    const treasure = raceGroups.some((g) => g.toLowerCase() === "treasure");
    const tier = mvp ? "_mvp" : boss ? "_boss" : "";

    const drops: MobDropJson[] = [];
    for (const d of m.Drops ?? []) {
      const item = itemByAegis.get(String(d.Item).toLowerCase());
      if (!item) {
        unknownItems++;
        continue;
      }
      let base = d.Rate;
      if (!base) continue;
      if (rateIncrease && base < 5000) base++;
      let adj: number;
      let min: number;
      let max: number;
      if (treasure) {
        adj = bc("item_rate_treasure", 100);
        min = bc("item_drop_treasure_min", 1);
        max = bc("item_drop_treasure_max", 10000);
      } else {
        const g = groupOf(item.Type);
        adj = bc(`item_rate_${g}${tier}`, 100);
        min = bc(`item_drop_${g}_min`, 1);
        max = bc(`item_drop_${g}_max`, 10000);
      }
      adj = ratioFor(item, m, adj);
      if (adj === 0) continue;
      let rate = adjust(base, adj, min, max);
      // MVP cards: the server rolls the part below 0.01% too (src/pandora/drops.cpp)
      if (mvp && !treasure && !logDrops && min === 1 && groupOf(item.Type) === "card" && base * adj < 100) rate = (base * adj) / 100;
      drops.push({ id: item.Id, rate, noSteal: d.StealProtected || undefined });
    }

    const mvpDrops: MobDropJson[] = [];
    for (const d of m.MvpDrops ?? []) {
      const item = itemByAegis.get(String(d.Item).toLowerCase());
      if (!item) {
        unknownItems++;
        continue;
      }
      if (!d.Rate) continue;
      const adj = ratioFor(item, m, bc("item_rate_mvp", 100));
      if (adj === 0) continue;
      mvpDrops.push({ id: item.Id, rate: adjust(d.Rate, adj, bc("item_drop_mvp_min", 1), bc("item_drop_mvp_max", 10000)) });
    }

    let img: string | null = null;
    for (const s of spriteCandidates(m)) if ((img = await picture(s))) break;
    if (!img) noPicture++;

    const sp: MobSpawnJson[] = [];
    for (const [map, s] of spawns.get(m.Id) ?? []) {
      sp.push({ map, mapName: mapNames.get(map.toLowerCase()), img: (await mapPicture(map)) ?? undefined, count: s.count, delay: s.delay });
    }
    sp.sort((a, b) => b.count - a.count || a.map.localeCompare(b.map));

    const mob: MobJson = {
      id: m.Id,
      aegis: m.AegisName,
      name: m.Name || m.AegisName,
      lv: m.Level ?? 1,
      hp: m.Hp ?? 1,
      sp: m.Sp ?? 1,
      baseExp: m.BaseExp ?? 0,
      jobExp: m.JobExp ?? 0,
      mvpExp: m.MvpExp ?? 0,
      atk1: m.Attack ?? 0,
      atk2: m.Attack2 ?? 0,
      def: m.Defense ?? 0,
      mdef: m.MagicDefense ?? 0,
      str: m.Str ?? 1,
      agi: m.Agi ?? 1,
      vit: m.Vit ?? 1,
      int: m.Int ?? 1,
      dex: m.Dex ?? 1,
      luk: m.Luk ?? 1,
      range: m.AttackRange ?? 0,
      skillRange: m.SkillRange ?? 0,
      chaseRange: m.ChaseRange ?? 0,
      size: m.Size ?? "Small",
      race: m.Race ?? "Formless",
      raceGroups: raceGroups.length ? raceGroups : undefined,
      element: m.Element ?? "Neutral",
      elementLv: m.ElementLevel ?? 1,
      walkSpeed: m.WalkSpeed ?? 150,
      attackDelay: m.AttackDelay ?? 0,
      attackMotion: m.AttackMotion ?? 0,
      damageMotion: m.DamageMotion ?? 0,
      ai: String(m.Ai ?? "06").padStart(2, "0"),
      class: m.Class ?? "Normal",
      modes,
      mvp,
      boss,
      drops,
      mvpDrops,
      spawns: sp,
      img: img ?? undefined,
      hidden: !sp.length && !img ? true : undefined,
    };
    out.push(mob);

    for (const d of drops) (dropsByItem[d.id] ??= []).push([m.Id, d.rate, 0]);
    for (const d of mvpDrops) (dropsByItem[d.id] ??= []).push([m.Id, d.rate, 1]);
  }
  // World map: every map of the board and its dungeon list, plus every spawn map.
  const world: Record<string, { name?: string; img?: string }> = {};
  const worldMaps = new Set([...worldMapNames(), ...[...spawns.values()].flatMap((m) => [...m.keys()])].map((m) => m.toLowerCase()));
  for (const map of worldMaps) world[map] = { name: mapNames.get(map), img: (await mapPicture(map)) ?? undefined };
  writeFileSync(path.join(OUT, "mobs", "world.json"), JSON.stringify(world));

  grfs.close();
  for (const list of Object.values(dropsByItem)) list.sort((a, b) => b[1] - a[1]);

  writeFileSync(path.join(OUT, "mobs", "mobs.json"), JSON.stringify({ builtAt: new Date().toISOString(), prerenewal: PRERE, mobs: out }));
  writeFileSync(path.join(OUT, "mobs", "drops.json"), JSON.stringify(dropsByItem));

  const shown = out.filter((m) => !m.hidden).length;
  console.log(
    `monsters: ${out.length} (${shown} listed) · pictures: ${[...pictures.values()].filter(Boolean).length} · minimaps: ${[...minimaps.values()].filter(Boolean).length}/${minimaps.size} · without picture: ${noPicture} · unknown drop items: ${unknownItems} · ${((Date.now() - t0) / 1000).toFixed(1)}s`,
  );
  console.log("output:", OUT);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
