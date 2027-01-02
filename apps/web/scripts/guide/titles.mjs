/**
 * Refreshes the numbers and pictures of the title guide (/guide/titles) from the game server (PANDORA2027_RA) and the client patch.
 *
 *   npm run guide:titles -w web -- --server D:/Github/PANDORA2027_RA --patch D:/Github/PANDORA2027_SV/client_patch/client_20261216
 *
 * Reads db/import/hunter_title_db.yml + killer_title_db.yml, the rules in src/pandora/hunter_title.cpp, the fees in
 * npc/pandora/addon/systems/title_points.txt and the status icons of the patch (also those of Party Bonus and Party PvP).
 * Writes src/modules/guide/titles.json and public/guide/ui/*.png (commit all). English names of the titles are in content.ts.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import sharp from "sharp";
import yaml from "js-yaml";

const { values: args } = parseArgs({ options: { server: { type: "string" }, patch: { type: "string" } } });
if (!args.server || !args.patch) {
  console.error("usage: guide:titles -- --server <PANDORA2027_RA> --patch <client_patch/client_20261216>");
  process.exit(1);
}
const web = path.resolve(import.meta.dirname, "../..");
const read = (file) => readFileSync(path.join(args.server, file), "latin1");
const find = (text, re, what) => {
  const m = re.exec(text);
  if (!m) throw new Error(`${what} not found`);
  return m[1];
};

const tiers = (file) =>
  yaml.load(readFileSync(path.join(args.server, "db/import", file), "utf8")).Body.map((t) => ({ name: t.Name, points: t.Points, bonus: t.Bonus, announce: t.Announce ?? false }));

const code = read("src/pandora/hunter_title.cpp");
const rule = (key) => Number(find(code, new RegExp(`${key} = (\\d+);`), key));

const npc = read("npc/pandora/addon/systems/title_points.txt");
const list = (key) => find(npc, new RegExp(`setarray \\.${key}\\[0\\], ([\\d, ]+);`), key).split(",").map(Number);
const [line, points, fee] = [list("Line"), list("Points"), list("Fee")];
const [, x, y] = /^morocc,(\d+),(\d+),\d+\tscript/m.exec(npc);

const data = {
  hunter: tiers("hunter_title_db.yml"),
  killer: tiers("killer_title_db.yml"),
  mvp: rule("HUNTER_MVP_RATE"),
  party: rule("HUNTER_PARTY_BONUS"),
  perVictim: rule("KILLER_MAX"),
  broker: { x: Number(x), y: Number(y), max: Number(find(npc, /\.Max = (\d+);/, ".Max")) },
  items: points.map((p, i) => ({ kind: line[i] ? "killer" : "hunter", points: p, fee: fee[i] })),
};
writeFileSync(path.join(web, "src/modules/guide/titles.json"), JSON.stringify(data, null, 2) + "\n");

// Status icons: 32x32 TGA, 32 bit BGRA, bottom row first
for (const [name, n] of [["title-hunter", 41], ["title-killer", 43], ["party", 44], ["pvp", 50]]) {
  const tga = readFileSync(path.join(args.patch, `grf/data/texture/effect/efst_contents_${n}.tga`)), rgba = Buffer.alloc(32 * 32 * 4);
  for (let row = 0; row < 32; row++) for (let col = 0; col < 32; col++) {
    const from = 18 + ((31 - row) * 32 + col) * 4;
    rgba.set([tga[from + 2], tga[from + 1], tga[from], tga[from + 3]], (row * 32 + col) * 4);
  }
  await sharp(rgba, { raw: { width: 32, height: 32, channels: 4 } }).png().toFile(path.join(web, "public/guide/ui", `${name}.png`));
}
console.log(`titles.json: ${data.hunter.length} + ${data.killer.length} titles, ${data.items.length} items`);
