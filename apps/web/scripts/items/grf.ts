/**
 * Minimal read-only GRF (0x200 / 0x300) reader for the item build script.
 * File names are kept as latin1 strings so the raw CP949 bytes survive
 * untouched and can be matched against itemInfo resource names.
 */
import { closeSync, openSync, readSync } from "node:fs";
import { inflateSync } from "node:zlib";

const HEADER = 46;
const FLAG_FILE = 0x01;
const FLAG_ENCRYPTED = 0x02 | 0x04;

/** ASCII-only lower-case (CP949 lead bytes must stay as they are) and backslashes. */
export const grfKey = (name: string) => name.replace(/[A-Z]/g, (c) => c.toLowerCase()).replace(/\//g, "\\");

export interface GrfEntry {
  /** lower-cased, backslash-separated, latin1 (raw bytes) */
  name: string;
  compSize: number;
  alignedSize: number;
  size: number;
  flags: number;
  offset: number;
}

export class Grf {
  readonly entries = new Map<string, GrfEntry>();
  private fd: number;

  constructor(readonly path: string) {
    this.fd = openSync(path, "r");
    const h = this.read(0, HEADER);
    if (!["Master of Magic", "Event Horizon"].some((m) => h.toString("latin1", 0, m.length) === m)) throw new Error(`${path}: not a GRF`);
    const version = h.readUInt32LE(42);
    if (version !== 0x200 && version !== 0x300) throw new Error(`${path}: GRF version 0x${version.toString(16)} not supported (only 0x200 and 0x300)`);
    // 0x300: 64-bit offsets, and 4 more bytes in front of the file table
    const v3 = version === 0x300;
    const tableOffset = v3 ? Number(h.readBigUInt64LE(30)) : h.readUInt32LE(30);

    const th = this.read(HEADER + tableOffset, 12);
    const table = inflateSync(this.read(HEADER + tableOffset + (v3 ? 12 : 8), th.readUInt32LE(v3 ? 4 : 0)));
    let p = 0;
    while (p < table.length) {
      const end = table.indexOf(0, p);
      if (end < 0) break;
      const name = grfKey(table.toString("latin1", p, end));
      p = end + 1;
      const e: GrfEntry = {
        name,
        compSize: table.readUInt32LE(p),
        alignedSize: table.readUInt32LE(p + 4),
        size: table.readUInt32LE(p + 8),
        flags: table[p + 12],
        offset: v3 ? Number(table.readBigUInt64LE(p + 13)) : table.readUInt32LE(p + 13),
      };
      p += v3 ? 21 : 17;
      if (e.flags & FLAG_FILE) this.entries.set(name, e);
    }
  }

  private read(pos: number, len: number): Buffer {
    const buf = Buffer.alloc(len);
    readSync(this.fd, buf, 0, len, pos);
    return buf;
  }

  /** Raw file contents, or null if missing / encrypted (DES-encrypted entries are skipped). */
  get(name: string): Buffer | null {
    const e = this.entries.get(grfKey(name));
    if (!e || e.flags & FLAG_ENCRYPTED) return null;
    const raw = this.read(HEADER + e.offset, e.alignedSize);
    if (e.compSize === e.size) return raw.subarray(0, e.size);
    return inflateSync(raw.subarray(0, e.compSize));
  }

  isEncrypted(name: string): boolean {
    const e = this.entries.get(grfKey(name));
    return !!e && !!(e.flags & FLAG_ENCRYPTED);
  }

  close() {
    closeSync(this.fd);
  }
}

/** Looks a file up in several GRFs; earlier ones win (put private.grf first). */
export class GrfSet {
  constructor(readonly grfs: Grf[]) {}
  get(name: string): Buffer | null {
    for (const g of this.grfs) if (g.entries.has(grfKey(name))) return g.get(name);
    return null;
  }
  close() {
    for (const g of this.grfs) g.close();
  }
}
