/**
 * Refreshes the data and pictures of the player guides (/guide) from the game server and client.
 *
 *   npm run guide:build -w web -- --server D:/Github/PANDORA2027_SV --client "D:/RO/.../Client" [--cards http://127.0.0.1:8888]
 *
 * Reads:
 *   - Kafra Membership: <server>/client_patch/client_20261216/tools/km_data.js
 *   - Set Card Collection: the running web-server of the game (what the window in the game shows right now)
 *   - Runes: <server>/db/pre-re/rune_db.yml + runebook_db.yml, names and bonus texts from <client>/System/Rune/*.lub
 *   - Enchant Grade: <server>/db/pre-re/enchantgrade.yml + item_grade.yml + refine.yml
 *   - Laphine Upgrade: <server>/client_patch/client_20261216/tools/laphine_data.js (items: same list as Enchant Grade)
 *   - Item Reform: <server>/client_patch/client_20261216/tools/reform_data.js (through gen_reform.js)
 *   - Party Bonus: <server>/conf/battle/party.conf + inter_athena.conf, icon from the client
 *   - Party PvP: <server>/npc/addon/systems/party_pvp3.txt (settings in OnInit) + conf/battle/party.conf, icon from the client
 *   - pictures: <server>/web_ui/cardcol/img and the GRF files of the client (named in DATA.INI)
 *   - item details: descriptions from the client (Thai: <server>/client_patch/client_20261216/iteminfo/itemInfo_TH.lua), weight, defense and slots from <server>/db/item_db.yml
 *   - Second job quests: questions and answers from <server>/npc/jobs/2-1 (job-quiz.mjs)
 * Writes src/modules/guide/data.json, src/modules/guide/job-quiz.json, src/modules/guide/item-info.json and public/guide/** (commit all).
 */
import { copyFileSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { parseArgs } from "node:util";
import { inflateSync } from "node:zlib";
import sharp from "sharp";
import yaml from "js-yaml";
import { jobQuiz } from "./job-quiz.mjs";

const { values: args } = parseArgs({
  options: { server: { type: "string" }, client: { type: "string" }, cards: { type: "string", default: "http://127.0.0.1:8888" } },
});
if (!args.server || !args.client) {
  console.error('usage: guide:build -- --server <server dir> --client <client dir> [--cards http://127.0.0.1:8888]');
  process.exit(1);
}
const web = path.resolve(import.meta.dirname, "../..");
const pub = path.join(web, "public/guide");

// ───────────── client files ─────────────

/** Read-only GRF 0x200 / 0x300. Names stay latin1, so the raw CP949 bytes survive. */
function openGrf(file) {
  const fd = openSync(file, "r");
  const read = (pos, len) => {
    const b = Buffer.alloc(len);
    readSync(fd, b, 0, len, pos);
    return b;
  };
  const h = read(0, 46);
  const v3 = h.readUInt32LE(42) === 0x300;
  const at = (v3 ? Number(h.readBigUInt64LE(30)) : h.readUInt32LE(30)) + 46;
  const th = read(at, 12);
  const table = inflateSync(read(at + (v3 ? 12 : 8), v3 ? th.readUInt32LE(4) : th.readUInt32LE(0)));
  const files = new Map();
  for (let i = 0; i < table.length; ) {
    const end = table.indexOf(0, i);
    if (end < 0) break;
    const name = table.toString("latin1", i, end).replace(/[A-Z]/g, (c) => c.toLowerCase()).replace(/\//g, "\\");
    const p = end + 1;
    if (table[p + 12] === 1)
      files.set(name, { comp: table.readUInt32LE(p), offset: v3 ? Number(table.readBigUInt64LE(p + 13)) : table.readUInt32LE(p + 13) });
    i = p + (v3 ? 21 : 17);
  }
  return (name) => {
    const f = files.get(name);
    return f ? inflateSync(read(f.offset + 46, f.comp)) : null;
  };
}

const grfs = [...readFileSync(path.join(args.client, "DATA.INI"), "latin1").matchAll(/^\d+=(.+?)\r?$/gm)].map((m) => openGrf(path.join(args.client, m[1].trim())));
const UI = "data\\texture\\\xc0\xaf\xc0\xfa\xc0\xce\xc5\xcd\xc6\xe4\xc0\xcc\xbd\xba\\";
const fromClient = (name) => {
  for (const get of grfs) {
    const b = get(name.replace(/[A-Z]/g, (c) => c.toLowerCase()));
    if (b) return b;
  }
  return null;
};

/** BMP (8 / 24 / 32 bit) to PNG or WebP (by file name), magenta becomes transparent. */
async function savePicture(bmp, file) {
  const w = bmp.readInt32LE(18), rawH = bmp.readInt32LE(22), h = Math.abs(rawH), bpp = bmp.readUInt16LE(28), data = bmp.readUInt32LE(10);
  const pal = 14 + bmp.readUInt32LE(14), stride = Math.ceil((w * bpp) / 32) * 4, out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const row = data + (rawH > 0 ? h - 1 - y : y) * stride;
      const p = bpp === 8 ? pal + bmp[row + x] * 4 : row + (x * bpp) / 8;
      const [b, g, r] = [bmp[p], bmp[p + 1], bmp[p + 2]], o = (y * w + x) * 4;
      if (r >= 0xf8 && g <= 8 && b >= 0xf8) continue;
      out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = 255;
    }
  await sharp(out, { raw: { width: w, height: h, channels: 4 } }).toFile(file);
}

const itemText = ["SystemEN/itemInfo_C.lua", "SystemEN/LuaFiles514/itemInfo.lua"].map((f) => new TextDecoder("windows-874").decode(readFileSync(path.join(args.client, f))));
/** Picture names are CP949, the other texts Thai: back to the raw bytes, as the GRF lists them */
const thai = new Map(Array.from({ length: 256 }, (_, i) => [new TextDecoder("windows-874").decode(Uint8Array.of(i)), String.fromCharCode(i)]));
const textBytes = (s) => s?.replace(/[^\x00-\x7f]/g, (c) => thai.get(c) ?? c);
function clientItem(id) {
  for (const s of itemText) {
    const m = new RegExp(`^\\s*\\[${id}\\]\\s*=\\s*\\{`, "m").exec(s);
    if (!m) continue;
    const part = s.slice(m.index, m.index + 8000);
    const field = (k) => new RegExp(`[^n]${k}\\s*=\\s*"([^"]*)"`).exec(part)?.[1];
    // The list of text lines, a "}" inside a line does not end it
    const lines = /[^n]identifiedDescriptionName\s*=\s*\{((?:\s*"(?:[^"\\]|\\.)*"\s*,?|\s*--[^\n]*)*)\s*\}/.exec(part)?.[1] ?? "";
    const desc = [...lines.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((x) => x[1].replace(/\\(.)/g, "$1").replace(/[\x80-\x9f]/g, ""));
    return { name: field("identifiedDisplayName"), res: textBytes(field("identifiedResourceName")), desc };
  }
  return null;
}

// ───────────── build ─────────────

rmSync(pub, { recursive: true, force: true });
for (const d of ["cards", "items", "runes", "ui"]) mkdirSync(path.join(pub, d), { recursive: true });

const answer = await fetch(`${args.cards}/cardcol/api/data`);
if (!answer.ok) throw new Error(`card collection data: HTTP ${answer.status}`);
const { live } = await answer.json();

const km = createRequire(import.meta.url)(path.resolve(args.server, "client_patch/client_20261216/tools/km_data.js"));
const items = {};
const aegis = { KM_E1_Goods: 1003094, KM_E1_Skey: 1003372 };
const idOf = (v) => (typeof v === "string" ? aegis[v] : v);
const track = (t) => Object.entries(t).map(([level, [item, amount]]) => ({ level: Number(level), item: idOf(item), amount }));
const membership = {
  begin: km.begin, reward: km.reward, expire: km.expire,
  unlockLevel: km.unlockLevel, weeklyExpLimit: km.weeklyExpLimit, dailyShown: km.dailyShown,
  rerollPerDay: km.rerollPerDay, rerollCost: km.rerollCost,
  totalExp: km.exp.reduce((a, b) => a + b, 0), maxLevel: km.exp.length,
  ticket: idOf(km.currency), key: idOf(km.specialKey),
  missions: Object.fromEntries(
    Object.entries(km.missions).map(([tab, list]) => [tab.toLowerCase(), list.map((m) => ({ id: m.id, name: m.name, text: m.conditions.length > 1 ? m.conditions.map((c) => c.text).join(", ") : m.text.join(" "), exp: m.kexp, party: m.conditions.some((c) => c.party) }))]),
  ),
  basic: track(km.basic), special: track(km.special),
  shop: km.shop.map(([item, price]) => ({ item: idOf(item), price })),
};
// What is inside the two level 50 boxes (db/import/kafra_membership_items.yml)
const boxes = {};
for (const m of readFileSync(path.join(args.server, "db/import/kafra_membership_items.yml"), "utf8").matchAll(/- Id: (\d+)[\s\S]*?(?=\n {2}- Id:|$)/g)) {
  const g = /getitem (\d+),/.exec(m[0]);
  if (g) boxes[m[1]] = Number(g[1]);
}
membership.boxes = boxes;

// ── Runes ──
const runeYml = (name) => yaml.load(readFileSync(path.join(args.server, "db/pre-re", name), "utf8")).Body;
const runeLua = (name) => new TextDecoder("windows-874").decode(readFileSync(path.join(args.client, "System/Rune", name)));
const [runeDesc, runeInfo, setDesc, setInfo] = ["rune_desc.lub", "rune_info.lub", "runeset_desc.lub", "runeset_info.lub"].map(runeLua);
const find = (text, re, what) => {
  const m = re.exec(text);
  if (!m) throw new Error(`rune client data: ${what} not found`);
  return m[1];
};
const books = new Map(runeYml("runebook_db.yml").map((b) => [b.Name, b]));
const runeSets = runeYml("rune_db.yml").flatMap((tag) => tag.Set);

// Aegis names used by the rune files -> item id
const names = new Set([...books.values()].flatMap((b) => b.Materials.map((m) => m.Material)));
for (const s of runeSets) for (const n of [...s.Activation, ...s.Upgrades.flatMap((u) => u.Materials)]) names.add(n.Material);
for (const s of runeSets) for (const n of s.Rewards) names.add(n.Item);
const ids = {};
for (const dir of ["db/pre-re", "db/import"])
  for (const f of readdirSync(path.join(args.server, dir)).filter((f) => /^item_.*\.yml$/.test(f)))
    for (const m of readFileSync(path.join(args.server, dir, f), "latin1").matchAll(/^ {2}- Id: (\d+)\r?\n\s+AegisName: (\S+)/gm)) if (names.has(m[2])) ids[m[2]] = Number(m[1]);
for (const n of names) if (!ids[n]) throw new Error(`rune item ${n} is not in the item db`);
const cost = (list) => list.map((m) => ({ item: ids[m.Material], amount: m.Amount }));

const runePicture = async (dir, res, file) => {
  const bmp = fromClient(`${UI}runesystem\\${dir}\\${res}.bmp`);
  if (!bmp) throw new Error(`${res}.bmp not found in the client`);
  await savePicture(bmp, path.join(pub, "runes", file));
};
const runes = [];
for (const s of runeSets) {
  const texts = find(setDesc, new RegExp(`\\.${s.Name}\\] = \\{([\\s\\S]*?)\\n\\t\\t\\}`), s.Name);
  const upgrades = [];
  for (const u of s.Upgrades) {
    const step = { from: u.Grade + 1, to: u.Grade + 1, chance: u.Chance / 1000, perFail: u.ChancePerFail / 1000, cost: cost(u.Materials) };
    const last = upgrades.at(-1);
    if (last && last.chance === step.chance && JSON.stringify(last.cost) === JSON.stringify(step.cost)) last.to = step.to;
    else upgrades.push(step);
  }
  await runePicture("runeset", find(setInfo, new RegExp(`\\.${s.Name}\\] = \\{\\s*RuneSetRes = "(.+?)"`), s.Name), `${s.Id}.webp`);
  const list = [];
  for (const { Name } of s.Books) {
    const b = books.get(Name);
    await runePicture("rune", find(runeInfo, new RegExp(`\\.${Name}\\] = \\{ Rune_Res = "(.+?)"`), Name), `${b.Id}.webp`);
    list.push({ id: b.Id, name: find(runeDesc, new RegExp(`\\.${Name}\\] = \\{ Rune_DisplayName = "(.+?)"`), Name), cost: cost(b.Materials) });
  }
  runes.push({
    id: s.Id,
    name: find(texts, /RuneSetDisplayName = "(.+?)"/, "set name"),
    bonuses: [...texts.matchAll(/\[(\d+)\] = \{ (.+?) \}/g)].map((m) => ({ runes: Number(m[1]), text: [...m[2].matchAll(/"(.+?)"/g)].map((t) => t[1]) })),
    runes: list,
    unlock: cost(s.Activation),
    upgrades,
    rewards: s.Rewards.map((w) => ({ slot: w.Slot, item: ids[w.Item] })),
  });
}
await sharp(path.join(pub, "runes", `${runes[0].id}.webp`)).trim().resize(86, 86, { fit: "contain", background: "#0000" }).png().toFile(path.join(pub, "ui", "rune.png"));

// Enchant Grade: "None" in the file is the step from no grade to D
const serverDb = (f) => yaml.load(readFileSync(path.join(args.server, "db/pre-re", f), "latin1")).Body;
const itemId = (name) => {
  const id = { Oridecon: 984, Elunium: 985, Star_Crumb: 1000 }[name];
  if (!id) throw new Error(`enchant grade material ${name} is not known here`);
  return id;
};
const refineAtk = serverDb("refine.yml").find((g) => g.Group === "Weapon").Levels.find((l) => l.Level === 4).RefineLevels.find((r) => r.Level === 10).Bonus / 100;
const gradeGear = serverDb("enchantgrade.yml").flatMap((t) =>
  t.Levels.map((l) => ({
    type: t.Type.toLowerCase(),
    level: l.Level,
    grades: l.Grades.map((g) => {
      const [normal, safe] = g.Options;
      return {
        to: { None: "D", D: "C", C: "B", B: "A" }[g.Grade],
        chances: g.Chances.map((c) => ({ refine: c.Refine, chance: c.Chance / 100 })),
        bonus: g.Bonus,
        catalyst: { item: itemId(g.Catalyst.Item), max: g.Catalyst.MaximumSteps, chance: g.Catalyst.ChanceIncrease / 100 },
        normal: { item: itemId(normal.Item), amount: normal.Amount, zeny: normal.Zeny },
        safe: { item: itemId(safe.Item), amount: safe.Amount, zeny: safe.Zeny, refineLoss: safe.DowngradeAmount },
      };
    }),
  })),
);

// Items that can be graded, grouped as players look for them
const equip = new Map(serverDb("item_db_equip.yml").map((x) => [x.Id, x]));
const WEAPON_GROUPS = { "1hSword": "sword", "2hSword": "sword2", Dagger: "dagger", Katar: "katar", "1hAxe": "axe", "2hAxe": "axe", "1hSpear": "spear", "2hSpear": "spear", Mace: "mace", Book: "mace", Staff: "staff", "2hStaff": "staff", Bow: "bow" };
const ARMOR_GROUPS = { Armor: "body", Left_Hand: "shield", Garment: "garment", Shoes: "shoes", Head_Top: "head" };
const gradeItems = {};
for (const { Id, Gradable } of serverDb("item_grade.yml")) {
  if (!Gradable) continue;
  const x = equip.get(Id);
  const group = x && (x.Type === "Weapon" ? WEAPON_GROUPS[x.SubType] : ARMOR_GROUPS[Object.keys(ARMOR_GROUPS).find((l) => x.Locations?.[l])]);
  if (!group || !x.Refineable) throw new Error(`grade item ${Id} is not refineable gear of a known kind`);
  const list = (gradeItems[group] ??= []), slots = x.Slots ?? 0;
  // Two items can look the same to players (Lance 1410 and 1411), show them once
  if (list.some((y) => y.slots === slots && clientItem(y.item)?.name === clientItem(Id)?.name)) continue;
  list.push({ item: Id, slots, ...(x.Type === "Weapon" && { level: x.WeaponLevel }) });
}
const grade = { refineAtk, gear: gradeGear, items: Object.entries(gradeItems).map(([group, list]) => ({ group, list })) };

// Laphine Upgrade: every stone takes a part of the grade list
const lap = createRequire(import.meta.url)(path.resolve(args.server, "client_patch/client_20261216/tools/laphine_data.js"));
const laphine = {
  refine: lap.minRefine,
  stones: lap.stones.map((s) => {
    const total = s.options.reduce((n, o) => n + o[3], 0);
    return {
      item: s.id,
      zeny: s.zeny,
      cost: s.cost.map(([item, amount]) => ({ item, amount })),
      groups: grade.items.filter((g) => s.target(equip.get(g.list[0].item))).map((g) => g.group),
      options: s.options.map(([key, min, max, weight, text]) => ({ key, min, max, chance: Math.round((1000 * weight) / total) / 10, text })),
    };
  }),
};

// Item Reform: items of the grade list that also exist with one slot less
const ref = createRequire(import.meta.url)(path.resolve(args.server, "client_patch/client_20261216/tools/gen_reform.js"));
const amounts = (list) => list.map(([item, amount]) => ({ item, amount }));
const reform = {
  hammers: ref.hammers.map((h) => ({
    item: h.id,
    zeny: h.zeny,
    cost: amounts([h.cost]),
    weapon: amounts(h.weapon),
    armor: amounts(h.armor),
    groups: grade.items
      .map(({ group, list }) => ({ group, list: list.flatMap((x) => h.pairs.filter((p) => p.to.Id === x.item).map((p) => ({ item: x.item, from: p.from.Slots, to: p.to.Slots }))) }))
      .filter((g) => g.list.length),
  })),
};
if (reform.hammers.flatMap((h) => h.groups.flatMap((g) => g.list)).length !== ref.pairs.length) throw new Error("item reform: an item is missing in the grade list");

// Party Bonus: the same settings the map-server reads
const conf = (file, key) => {
  const m = new RegExp(`^${key}: *(\\d+)`, "m").exec(readFileSync(path.join(args.server, "conf", file), "latin1"));
  if (!m) throw new Error(`${key} not found in ${file}`);
  return Number(m[1]);
};
const party = {
  levelRange: conf("inter_athena.conf", "party_share_level"),
  jobs: conf("battle/party.conf", "party_bonus_jobs"),
  idleSeconds: conf("battle/party.conf", "idle_no_share"),
  tiers: [1, 2, 3, 4].map((i) => ({ members: conf("battle/party.conf", `party_bonus_members_${i}`), exp: conf("battle/party.conf", `party_bonus_exp_${i}`), drop: conf("battle/party.conf", `party_bonus_drop_${i}`) })),
};
// Party PvP 3v3: the settings at the top of the event script
const pvpScript = readFileSync(path.join(args.server, "npc/addon/systems/party_pvp3.txt"), "latin1");
const pvpSet = (key) => {
  const m = new RegExp(`^\\t\\.${key} = (\\d+);`, "m").exec(pvpScript);
  if (!m) throw new Error(`.${key} not found in party_pvp3.txt`);
  return Number(m[1]);
};
const pvp = {
  minLevel: pvpSet("MinLevel"), maxGap: pvpSet("MaxGap"), cooldown: pvpSet("Cooldown") / 60, buff: pvpSet("BuffTime") / 60, buffMax: pvpSet("BuffMax"),
  count: pvpSet("Count"), prep: pvpSet("Prep"), close: pvpSet("Close"), fight: pvpSet("Fight") / 60, drain: pvpSet("Drain"),
  exp: conf("battle/party.conf", "pvp3_win_exp"), drop: conf("battle/party.conf", "pvp3_win_drop"),
};
for (const [file, n] of [["party", 44], ["pvp", 50]]) {
  // Status icon: 32x32 TGA, 32 bit BGRA, bottom row first
  const tga = fromClient(`data\\texture\\effect\\efst_contents_${n}.tga`), rgba = Buffer.alloc(32 * 32 * 4);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const from = 18 + ((31 - y) * 32 + x) * 4, to = (y * 32 + x) * 4;
    rgba.set([tga[from + 2], tga[from + 1], tga[from], tga[from + 3]], to);
  }
  await sharp(rgba, { raw: { width: 32, height: 32, channels: 4 } }).png().toFile(path.join(pub, "ui", `${file}.png`));
}

// Items of the job change guides. The quest facts themselves are kept by hand in job-change.json and job-change-2.json
const job = JSON.parse(readFileSync(path.join(web, "src/modules/guide/job-change.json"), "utf8"));
const job2 = JSON.parse(readFileSync(path.join(web, "src/modules/guide/job-change-2.json"), "utf8"));
// Icons: head of the Novice on the left of the artwork, and of the Knight behind
const novice = sharp(path.join(web, "public/classes/novice.png"));
const art = await novice.metadata();
await novice.extract({ left: 0, top: Math.round(art.height * 0.13), width: Math.round(art.width * 0.41), height: Math.round(art.width * 0.41) }).resize(86, 86).png().toFile(path.join(pub, "ui", "job.png"));
const knight = path.join(web, "public/classes/knight.png");
const { width: kw } = await sharp(knight).metadata();
await sharp(knight).extract({ left: Math.round(kw * 0.39), top: 0, width: Math.round(kw * 0.27), height: Math.round(kw * 0.27) }).resize(86, 86).png().toFile(path.join(pub, "ui", "job2.png"));
const jobItems = [
  ...job.archer.trunks.map((x) => x.item), job.archer.bow, job.archer.arrow, job.mage.tube,
  ...job.mage.solutions.flatMap((s) => [s.item, ...s.cost.map(([id]) => id), ...(s.water ? [s.water] : [])]),
  ...job.thief.mushrooms.map((x) => x.item), job.merchant.ticket,
  ...Object.values(job2.gifts).flatMap((g) => [...g.quest, ...(g.better ?? [])].map(([id]) => id).concat(g.skip)),
  ...Object.values(job2.sets).flat(2).map(([id]) => id), job2.clam, ...job2.keep,
];

const wanted = new Set([...membership.basic, ...membership.special, ...membership.shop].map((r) => r.item));
for (const id of [984, 985, 1000, ...laphine.stones.flatMap((s) => [s.item, ...s.cost.map((c) => c.item)]), ...reform.hammers.flatMap((h) => [h.item, ...[...h.cost, ...h.weapon, ...h.armor].map((c) => c.item)]), membership.key, ...Object.values(boxes), ...Object.values(ids), ...grade.items.flatMap((g) => g.list.map((x) => x.item)), ...jobItems]) wanted.add(id);
for (const id of [...wanted].sort((a, b) => a - b)) {
  const it = clientItem(id);
  let image = null;
  for (const dir of ["collection", "item"]) {
    const bmp = it?.res && fromClient(`${UI}${dir}\\${it.res}.bmp`);
    if (!bmp) continue;
    image = `${id}.png`;
    await savePicture(bmp, path.join(pub, "items", image));
    break;
  }
  if (!it?.name || !image) console.warn(`item ${id}: ${it ? "" : "not in itemInfo "}${image ? "" : "no picture"}`);
  items[id] = { name: it?.name ?? `#${id}`, image };
}

for (const [file, name] of [["membership", "nc_kaframembership"], ["card", "nc_cardcollection"]]) {
  const bmp = fromClient(`${UI}kaframembership\\${name}.bmp`);
  if (!bmp) throw new Error(`${name}.bmp not found in the client`);
  await savePicture(bmp, path.join(pub, "ui", `${file}.png`));
}

// The small item icon has a see-through background, the big picture does not
const gradeIcon = path.join(pub, "ui", "grade.png");
await savePicture(fromClient(`${UI}item\\${clientItem(984).res}.bmp`), gradeIcon);
writeFileSync(gradeIcon, await sharp(gradeIcon).trim().resize(86, 86, { fit: "contain", background: "#0000", kernel: "nearest" }).png().toBuffer());

for (const [name, id] of [["laphine", laphine.stones[0].item], ["reform", reform.hammers[0].item]]) {
  const icon = path.join(pub, "ui", `${name}.png`);
  await savePicture(fromClient(`${UI}item\\${clientItem(id).res}.bmp`), icon);
  writeFileSync(icon, await sharp(icon).trim().resize(86, 86, { fit: "contain", background: "#0000", kernel: "nearest" }).png().toBuffer());
}

const sets = live.sets;

// Item details for the tooltip. The client texts carry renewal numbers, the server decides weight and defense.
const serverItems = new Map();
(function load(rel) {
  const file = path.join(args.server, rel);
  if (!existsSync(file)) return;
  const doc = yaml.load(readFileSync(file, "latin1"));
  for (const x of doc?.Body ?? []) serverItems.set(x.Id, { ...serverItems.get(x.Id), ...x });
  for (const i of doc?.Footer?.Imports ?? []) if (!i.Mode || i.Mode === "Prerenewal") load(i.Path);
})("db/item_db.yml");
const itemInfo = {};
// Thai texts of the same lines, made by <server>/client_patch/client_20261216/tools/gen_iteminfo.js
const thaiDesc = new Map();
for (const m of new TextDecoder("windows-874").decode(readFileSync(path.join(args.server, "client_patch/client_20261216/iteminfo/itemInfo_TH.lua"))).matchAll(/^\[(\d+)\]=\{(.*)\},$/gm))
  thaiDesc.set(Number(m[1]), [...m[2].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((x) => x[1].replace(/\\(.)/g, "$1")));
const setStat = (line, label, value) => line.replace(new RegExp(`^((?:\\^[0-9a-f]{6})*${label}\\s*:\\s*(?:\\^[0-9a-f]{6})*\\s*)[\\d.]+`, "i"), `$1${value}`);
for (const id of new Set([...Object.keys(items).map(Number), ...sets.flatMap((s) => s.cards.map((c) => c.id))])) {
  const it = clientItem(id), db = serverItems.get(id);
  if (!it?.desc.length || !db) {
    console.warn(`item ${id}: no details`);
    continue;
  }
  itemInfo[id] = {
    name: it.name,
    slots: db.Slots ?? 0,
    image: items[id] ? items[id].image && `items/${items[id].image}` : `cards/${id}.jpg`,
    desc: it.desc.map((l) => setStat(setStat(l, "Weight", (db.Weight ?? 0) / 10), "Defense", db.Defense ?? 0)),
    ...(thaiDesc.has(id) && { th: thaiDesc.get(id) }),
  };
}
for (const s of sets) for (const c of s.cards) {
  const from = path.join(args.server, "web_ui/cardcol/img", `${c.id}.jpg`);
  if (statSync(from, { throwIfNoEntry: false })) copyFileSync(from, path.join(pub, "cards", `${c.id}.jpg`));
  else console.warn(`card ${c.id}: no picture`);
}
writeFileSync(path.join(web, "src/modules/guide/data.json"), JSON.stringify({ sets, membership, runes, grade, laphine, reform, party, pvp, items }, null, 1) + "\n");
writeFileSync(path.join(web, "src/modules/guide/job-quiz.json"), JSON.stringify(jobQuiz(args.server), null, 1) + "\n");
writeFileSync(path.join(web, "src/modules/guide/item-info.json"), JSON.stringify(itemInfo, null, 1) + "\n");
console.log(`guide: ${sets.length} card sets, ${Object.values(membership.missions).flat().length} missions, ${runes.length} rune sets, ${Object.keys(items).length} items`);
