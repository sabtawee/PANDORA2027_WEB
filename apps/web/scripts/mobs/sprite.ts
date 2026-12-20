/**
 * Reads RO client sprites (.spr pictures + .act animation) and draws one frame
 * of one action to RGBA, for the monster pictures on the web database.
 */
import type { Rgba } from "../items/bmp";

// ───────────────────────────── SPR ─────────────────────────────

export interface Spr {
  /** frames as RGBA; indexed frames first, then true-colour ones (ACT sprType picks the list) */
  indexed: Rgba[];
  rgba: Rgba[];
}

export function parseSpr(buf: Buffer): Spr | null {
  if (buf.length < 8 || buf.toString("latin1", 0, 2) !== "SP") return null;
  const ver = buf.readUInt16LE(2);
  const major = ver >> 8;
  const minor = ver & 0xff;
  const palCount = buf.readUInt16LE(4);
  let p = 6;
  let rgbaCount = 0;
  if (major >= 2) {
    rgbaCount = buf.readUInt16LE(6);
    p = 8;
  }
  const palette = buf.subarray(buf.length - 1024);
  const rle = major > 2 || (major === 2 && minor >= 1);

  const indexed: Rgba[] = [];
  for (let n = 0; n < palCount; n++) {
    const w = buf.readUInt16LE(p);
    const h = buf.readUInt16LE(p + 2);
    p += 4;
    const px = Buffer.alloc(w * h);
    if (rle) {
      const size = buf.readUInt16LE(p);
      p += 2;
      const end = p + size;
      let o = 0;
      while (p < end && o < px.length) {
        const c = buf[p++];
        if (c === 0) {
          const run = buf[p++];
          o += run === 0 ? 1 : run;
        } else px[o++] = c;
      }
      p = end;
    } else {
      buf.copy(px, 0, p, p + w * h);
      p += w * h;
    }
    const data = Buffer.alloc(w * h * 4);
    for (let i = 0; i < px.length; i++) {
      const c = px[i];
      if (c === 0) continue;
      data[i * 4] = palette[c * 4];
      data[i * 4 + 1] = palette[c * 4 + 1];
      data[i * 4 + 2] = palette[c * 4 + 2];
      data[i * 4 + 3] = 255;
    }
    indexed.push({ width: w, height: h, data });
  }

  // True-colour frames: ABGR, stored bottom-up.
  const rgba: Rgba[] = [];
  for (let n = 0; n < rgbaCount; n++) {
    const w = buf.readUInt16LE(p);
    const h = buf.readUInt16LE(p + 2);
    p += 4;
    const data = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const s = p + ((h - 1 - y) * w + x) * 4;
        const d = (y * w + x) * 4;
        data[d] = buf[s + 3];
        data[d + 1] = buf[s + 2];
        data[d + 2] = buf[s + 1];
        data[d + 3] = buf[s];
      }
    }
    p += w * h * 4;
    rgba.push({ width: w, height: h, data });
  }
  return { indexed, rgba };
}

// ───────────────────────────── ACT ─────────────────────────────

export interface ActLayer {
  x: number;
  y: number;
  sprNo: number;
  mirror: boolean;
  color: [number, number, number, number];
  scaleX: number;
  scaleY: number;
  angle: number;
  sprType: number;
}

/** actions[action][frame] = layers */
export type Act = ActLayer[][][];

export function parseAct(buf: Buffer): Act | null {
  if (buf.length < 16 || buf.toString("latin1", 0, 2) !== "AC") return null;
  const ver = buf.readUInt16LE(2);
  const v = (ver >> 8) + (ver & 0xff) / 10;
  const actionCount = buf.readUInt16LE(4);
  let p = 16;
  const actions: Act = [];
  for (let a = 0; a < actionCount; a++) {
    const frameCount = buf.readUInt32LE(p);
    p += 4;
    const frames: ActLayer[][] = [];
    for (let f = 0; f < frameCount; f++) {
      p += 32; // two unused rectangles
      const layerCount = buf.readUInt32LE(p);
      p += 4;
      const layers: ActLayer[] = [];
      for (let l = 0; l < layerCount; l++) {
        const layer: ActLayer = {
          x: buf.readInt32LE(p),
          y: buf.readInt32LE(p + 4),
          sprNo: buf.readInt32LE(p + 8),
          mirror: buf.readUInt32LE(p + 12) !== 0,
          color: [255, 255, 255, 255],
          scaleX: 1,
          scaleY: 1,
          angle: 0,
          sprType: 0,
        };
        p += 16;
        if (v >= 2) {
          layer.color = [buf[p], buf[p + 1], buf[p + 2], buf[p + 3]];
          layer.scaleX = layer.scaleY = buf.readFloatLE(p + 4);
          p += 8;
          if (v >= 2.4) {
            layer.scaleY = buf.readFloatLE(p);
            p += 4;
          }
          layer.angle = buf.readInt32LE(p);
          layer.sprType = buf.readInt32LE(p + 4);
          p += 8;
          if (v >= 2.5) p += 8; // width, height
        }
        layers.push(layer);
      }
      if (v >= 2) p += 4; // sound event id
      if (v >= 2.3) {
        const attach = buf.readUInt32LE(p);
        p += 4 + attach * 16;
      }
      frames.push(layers);
    }
    actions.push(frames);
  }
  return actions;
}

// ───────────────────────────── draw ─────────────────────────────

/** Draws one frame (all its layers, in order) onto a canvas just big enough for it. */
export function drawFrame(spr: Spr, layers: ActLayer[]): Rgba | null {
  type Placed = { img: Rgba; l: ActLayer; cos: number; sin: number; sx: number; sy: number };
  const placed: Placed[] = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const l of layers) {
    if (l.sprNo < 0) continue;
    const img = (l.sprType === 1 ? spr.rgba : spr.indexed)[l.sprNo];
    if (!img || !img.width || !img.height || l.scaleX === 0 || l.scaleY === 0) continue;
    const rad = (l.angle * Math.PI) / 180;
    const p: Placed = { img, l, cos: Math.cos(rad), sin: Math.sin(rad), sx: l.scaleX * (l.mirror ? -1 : 1), sy: l.scaleY };
    placed.push(p);
    for (const [u, v] of [
      [0, 0],
      [img.width, 0],
      [0, img.height],
      [img.width, img.height],
    ]) {
      const lx = (u - img.width / 2) * p.sx;
      const ly = (v - img.height / 2) * p.sy;
      const x = l.x + lx * p.cos - ly * p.sin;
      const y = l.y + lx * p.sin + ly * p.cos;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  if (!placed.length) return null;

  const ox = Math.floor(minX);
  const oy = Math.floor(minY);
  const width = Math.ceil(maxX) - ox;
  const height = Math.ceil(maxY) - oy;
  if (width <= 0 || height <= 0 || width > 2048 || height > 2048) return null;
  const out = new Float32Array(width * height * 4);

  for (const { img, l, cos, sin, sx, sy } of placed) {
    const [cr, cg, cb, ca] = l.color;
    for (let py = 0; py < height; py++) {
      for (let px = 0; px < width; px++) {
        // Inverse transform: canvas pixel centre → source pixel.
        const dx = ox + px + 0.5 - l.x;
        const dy = oy + py + 0.5 - l.y;
        const lx = dx * cos + dy * sin;
        const ly = -dx * sin + dy * cos;
        const u = Math.floor(lx / sx + img.width / 2);
        const v = Math.floor(ly / sy + img.height / 2);
        if (u < 0 || v < 0 || u >= img.width || v >= img.height) continue;
        const s = (v * img.width + u) * 4;
        const a = (img.data[s + 3] / 255) * (ca / 255);
        if (a <= 0) continue;
        const d = (py * width + px) * 4;
        const da = out[d + 3];
        const na = a + da * (1 - a);
        out[d] = ((img.data[s] * cr) / 255 * a + out[d] * da * (1 - a)) / na;
        out[d + 1] = ((img.data[s + 1] * cg) / 255 * a + out[d + 1] * da * (1 - a)) / na;
        out[d + 2] = ((img.data[s + 2] * cb) / 255 * a + out[d + 2] * da * (1 - a)) / na;
        out[d + 3] = na;
      }
    }
  }

  const data = Buffer.alloc(width * height * 4);
  let visible = 0;
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = Math.round(out[i * 4]);
    data[i * 4 + 1] = Math.round(out[i * 4 + 1]);
    data[i * 4 + 2] = Math.round(out[i * 4 + 2]);
    data[i * 4 + 3] = Math.round(out[i * 4 + 3] * 255);
    if (data[i * 4 + 3]) visible++;
  }
  return visible ? trim({ width, height, data }) : null;
}

/** Crops fully transparent rows and columns. */
function trim(img: Rgba): Rgba {
  const { width, height, data } = img;
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3]) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  if (w === width && h === height) return img;
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) data.copy(out, y * w * 4, ((y + y0) * width + x0) * 4, ((y + y0) * width + x0 + w) * 4);
  return { width: w, height: h, data: out };
}

/**
 * The picture for a monster: standing (action 0), facing the camera, first frame.
 * Falls back to later frames / the walk action when that frame draws nothing.
 */
export function standingPicture(spr: Spr, act: Act): Rgba | null {
  for (const a of [0, 8, 16]) {
    for (const frame of act[a] ?? []) {
      const img = drawFrame(spr, frame);
      if (img) return img;
    }
  }
  return null;
}
