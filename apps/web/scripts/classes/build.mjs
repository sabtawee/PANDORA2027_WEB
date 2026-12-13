// Downloads the official class artwork from iRO Wiki and cuts away the white
// backdrop (flood fill from the image border, so whites inside the figure stay).
// Output: public/classes/<key>.png (transparent, max 600px tall).
//
//   node apps/web/scripts/classes/build.mjs
//
// Artwork © Gravity Co., Ltd. — mirrored here so the site does not hotlink.
import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const BASE = "https://irowiki.org/w/images/";
const SOURCES = {
  swordman: "b/bc/SwordsmanATK.jpeg",
  mage: "b/be/MageATK.jpeg",
  merchant: "b/b2/MechantATK.jpeg",
  acolyte: "f/f9/AcolyteATK.jpeg",
  thief: "a/a2/ThiefATK.gif",
  archer: "2/2c/ArcherATK1.jpeg",
  knight: "6/67/Knight.jpg",
  wizard: "f/fe/Wizard.jpg",
  blacksmith: "e/eb/Blacksmith.jpg",
  priest: "b/b6/Priest.jpg",
  assassin: "4/48/Assassin.jpg",
  hunter: "2/2a/Hunter.jpg",
  // Not on the home page; used for character cards.
  novice: "d/d5/Novice_class_art.png",
  supernovice: "f/fc/Super_Novice_Artwork.png",
  crusader: "c/c4/Crusader_art.png",
  monk: "3/33/Monk.jpg",
  sage: "7/70/Sage.jpg",
  rogue: "f/f6/Rogue.jpg",
  alchemist: "2/22/Alchemist.jpg",
  bard: "e/ee/Bard.jpg",
  dancer: "8/8a/Dancer.jpg",
};

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../public/classes");
const HARD = 238; // >= this on every channel counts as backdrop
const SOFT = 205; // between SOFT and HARD: partial alpha (anti-aliased edge)

const HOLE_MIN = 80; // enclosed white patches at least this many px are backdrop too (gaps between legs)
const KEEP_HOLES = new Set(["wizard"]); // white = glowing magic orb, not backdrop

function cutBackground(data, w, h, holes = true) {
  const min = (i) => Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  const max = (i) => Math.max(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  const seen = new Uint8Array(w * h);
  const shadowTop = h * 0.72;
  const push = (stack, i) => {
    const x = i % w, y = (i / w) | 0;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (y > 0) stack.push(i - w);
    if (y < h - 1) stack.push(i + w);
  };

  const stack = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop();
    if (seen[i]) continue;
    const v = min(i);
    // Grey ground shadow under the feet: turn it into a soft black shadow.
    if (i / w >= shadowTop && max(i) - v <= 14 && v >= 140 && v < HARD) {
      seen[i] = 1;
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = 0;
      data[i * 4 + 3] = Math.round((HARD - v) * 1.1);
      push(stack, i);
      continue;
    }
    if (v < SOFT) continue;
    seen[i] = 1;
    // Fully remove near-white, fade the light fringe.
    data[i * 4 + 3] = v >= HARD ? 0 : Math.round(255 * (HARD - v) / (HARD - SOFT));
    if (v >= HARD) push(stack, i); // don't flood past the fringe into the figure
  }

  // Enclosed near-white pockets the border flood could not reach.
  if (!holes) return;
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || min(s) < HARD) continue;
    const comp = [];
    const st = [s];
    while (st.length) {
      const i = st.pop();
      if (seen[i] || min(i) < HARD) continue;
      seen[i] = 1;
      comp.push(i);
      push(st, i);
    }
    if (comp.length >= HOLE_MIN) for (const i of comp) data[i * 4 + 3] = 0;
  }
}

await mkdir(OUT, { recursive: true });
for (const [key, file] of Object.entries(SOURCES)) {
  const res = await fetch(BASE + file, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(`${key}: HTTP ${res.status}`);
  const input = Buffer.from(await res.arrayBuffer());
  const { data, info } = await sharp(input, { animated: false }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  cutBackground(data, info.width, info.height, !KEEP_HOLES.has(key));
  const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .trim({ threshold: 0 })
    .resize({ height: 600, withoutEnlargement: true })
    .png({ compressionLevel: 9, palette: false })
    .toBuffer();
  await writeFile(path.join(OUT, `${key}.png`), png);
  console.log(key, info.width + "x" + info.height, (png.length / 1024).toFixed(0) + " KB");
}
