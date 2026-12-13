/**
 * Decodes the BMPs the RO client uses (8-bit paletted or 24/32-bit, bottom-up)
 * to RGBA. Pure magenta (255,0,255) is the client's transparent colour.
 */
export interface Rgba {
  width: number;
  height: number;
  data: Buffer;
}

const isMagenta = (r: number, g: number, b: number) => r >= 0xf8 && g <= 0x08 && b >= 0xf8;

export function decodeBmp(buf: Buffer): Rgba | null {
  if (buf.length < 54 || buf.toString("latin1", 0, 2) !== "BM") return null;
  const dataOffset = buf.readUInt32LE(10);
  const headerSize = buf.readUInt32LE(14);
  const width = buf.readInt32LE(18);
  const rawHeight = buf.readInt32LE(22);
  const bpp = buf.readUInt16LE(28);
  const compression = buf.readUInt32LE(30);
  if (width <= 0 || width > 4096 || rawHeight === 0 || Math.abs(rawHeight) > 4096 || compression !== 0) return null;
  const height = Math.abs(rawHeight);
  const bottomUp = rawHeight > 0;
  const stride = Math.ceil((width * bpp) / 32) * 4;

  let palette: Buffer | null = null;
  if (bpp === 8) {
    const colours = buf.readUInt32LE(46) || 256;
    palette = buf.subarray(14 + headerSize, 14 + headerSize + colours * 4);
  } else if (bpp !== 24 && bpp !== 32) return null;

  const out = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    const row = dataOffset + (bottomUp ? height - 1 - y : y) * stride;
    if (row + stride > buf.length + 4) return null;
    for (let x = 0; x < width; x++) {
      let r: number, g: number, b: number;
      if (palette) {
        const i = buf[row + x] * 4;
        [b, g, r] = [palette[i], palette[i + 1], palette[i + 2]];
      } else {
        const p = row + x * (bpp / 8);
        [b, g, r] = [buf[p], buf[p + 1], buf[p + 2]];
      }
      const o = (y * width + x) * 4;
      out[o] = r;
      out[o + 1] = g;
      out[o + 2] = b;
      out[o + 3] = isMagenta(r, g, b) ? 0 : 255;
    }
  }
  return { width, height, data: out };
}
