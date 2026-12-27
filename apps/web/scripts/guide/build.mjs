/**
 * Refreshes the data and pictures of the player guides (/guide) from the game server and client.
 *
 *   npm run guide:build -w web -- --server D:/Github/PANDORA2027_SV --client "D:/RO/.../Client" [--cards http://127.0.0.1:8888]
 *
 * Reads:
 *   - Kafra Membership: <server>/client_patch/client_20261216/tools/km_data.js
 *   - Set Card Collection: the running web-server of the game (what the window in the game shows right now)
 *   - pictures: <server>/web_ui/cardcol/img and the GRF files of the client (named in DATA.INI)
 * Writes src/modules/guide/data.json and public/guide/** (commit both).
 */
import { copyFileSync, mkdirSync, openSync, readFileSync, readSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { parseArgs } from "node:util";
import { inflateSync } from "node:zlib";
import sharp from "sharp";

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

/** BMP (8 / 24 / 32 bit) to PNG, magenta becomes transparent. */
async function savePng(bmp, file) {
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
  await sharp(out, { raw: { width: w, height: h, channels: 4 } }).png().toFile(file);
}

const itemText = ["SystemEN/itemInfo_C.lua", "SystemEN/LuaFiles514/itemInfo.lua"].map((f) => readFileSync(path.join(args.client, f), "latin1"));
function clientItem(id) {
  for (const s of itemText) {
    const m = new RegExp(`^\\s*\\[${id}\\]\\s*=\\s*\\{`, "m").exec(s);
    if (!m) continue;
    const part = s.slice(m.index, m.index + 6000);
    const field = (k) => new RegExp(`[^n]${k}\\s*=\\s*"([^"]*)"`).exec(part)?.[1];
    return { name: field("identifiedDisplayName"), res: field("identifiedResourceName") };
  }
  return null;
}

// ───────────── build ─────────────

rmSync(pub, { recursive: true, force: true });
for (const d of ["cards", "items", "ui"]) mkdirSync(path.join(pub, d), { recursive: true });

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

const wanted = new Set([...membership.basic, ...membership.special, ...membership.shop].map((r) => r.item));
for (const id of [membership.key, ...Object.values(boxes)]) wanted.add(id);
for (const id of [...wanted].sort((a, b) => a - b)) {
  const it = clientItem(id);
  let image = null;
  for (const dir of ["collection", "item"]) {
    const bmp = it?.res && fromClient(`${UI}${dir}\\${it.res}.bmp`);
    if (!bmp) continue;
    image = `${id}.png`;
    await savePng(bmp, path.join(pub, "items", image));
    break;
  }
  if (!it?.name || !image) console.warn(`item ${id}: ${it ? "" : "not in itemInfo "}${image ? "" : "no picture"}`);
  items[id] = { name: it?.name ?? `#${id}`, image };
}

for (const [file, name] of [["membership", "nc_kaframembership"], ["card", "nc_cardcollection"]]) {
  const bmp = fromClient(`${UI}kaframembership\\${name}.bmp`);
  if (!bmp) throw new Error(`${name}.bmp not found in the client`);
  await savePng(bmp, path.join(pub, "ui", `${file}.png`));
}

const sets = live.sets;
for (const s of sets) for (const c of s.cards) {
  const from = path.join(args.server, "web_ui/cardcol/img", `${c.id}.jpg`);
  if (statSync(from, { throwIfNoEntry: false })) copyFileSync(from, path.join(pub, "cards", `${c.id}.jpg`));
  else console.warn(`card ${c.id}: no picture`);
}
writeFileSync(path.join(web, "src/modules/guide/data.json"), JSON.stringify({ sets, membership, items }, null, 1) + "\n");
console.log(`guide: ${sets.length} card sets, ${Object.values(membership.missions).flat().length} missions, ${Object.keys(items).length} items`);
