/**
 * Reads `t[key] = value` assignments out of compiled Lua 5.1 chunks (.lub), such as
 * npcidentity (`JT_PORING = 1002`) and jobname (`[jobtbl.JT_PORING] = "PORING"`).
 *
 * Only follows what those data files do: LOADK / GETGLOBAL / GETTABLE into registers,
 * then SETTABLE (and SETLIST-free table constructors with named keys).
 */

type K = string | number | boolean | null;
/** A register holds a constant, or "the value of some table's field <name>". */
type Reg = { k: K } | { field: string } | undefined;

interface Proto {
  code: number[];
  consts: K[];
  protos: Proto[];
}

function parse(buf: Buffer): Proto | null {
  if (buf.length < 12 || buf.toString("latin1", 0, 4) !== "\x1bLua" || buf[4] !== 0x51) return null;
  const le = buf[6] === 1;
  const intSize = buf[7];
  const sizeT = buf[8];
  const numSize = buf[10];
  if (!le || intSize !== 4 || buf[9] !== 4 || numSize !== 8) return null;
  let p = 12;
  // Some client builds end the root chunk early (no trailing debug counts): read past the end as 0.
  const int = () => {
    if (p + 4 > buf.length) return 0;
    const v = buf.readInt32LE(p);
    p += 4;
    return v;
  };
  const size = () => {
    if (p + sizeT > buf.length) return 0;
    const v = sizeT === 8 ? Number(buf.readBigUInt64LE(p)) : buf.readUInt32LE(p);
    p += sizeT;
    return v;
  };
  const str = (): string | null => {
    const n = size();
    if (!n) return null;
    const s = buf.toString("latin1", p, p + n - 1);
    p += n;
    return s;
  };
  const fn = (): Proto => {
    str(); // source
    p += 8; // linedefined, lastlinedefined
    p += 4; // nups, numparams, is_vararg, maxstacksize
    const code: number[] = [];
    for (let i = int(); i > 0; i--) code.push(int() >>> 0);
    const consts: K[] = [];
    for (let i = int(); i > 0; i--) {
      const t = buf[p++];
      if (t === 0) consts.push(null);
      else if (t === 1) consts.push(buf[p++] !== 0);
      else if (t === 3) {
        consts.push(buf.readDoubleLE(p));
        p += 8;
      } else if (t === 4) consts.push(str());
      else throw new Error(`luac: constant type ${t}`);
    }
    const protos: Proto[] = [];
    for (let i = int(); i > 0; i--) protos.push(fn());
    p += int() * 4; // lineinfo
    for (let i = int(); i > 0; i--) {
      str();
      p += 8;
    }
    for (let i = int(); i > 0; i--) str();
    return { code, consts, protos };
  };
  return fn();
}

/** Every `x[key] = value` where key is a string (or a field read like jobtbl.JT_X) and value a constant. */
export function luaAssignments(buf: Buffer | null): Map<string, K> {
  const out = new Map<string, K>();
  if (!buf) return out;
  let root: Proto | null;
  try {
    root = parse(buf);
  } catch (e) {
    console.warn("luac:", (e as Error).message);
    return out;
  }
  const walk = (f: Proto) => {
    const regs: Reg[] = [];
    const rk = (x: number): Reg => (x >= 256 ? { k: f.consts[x - 256] } : regs[x]);
    for (const ins of f.code) {
      const op = ins & 0x3f;
      const a = (ins >>> 6) & 0xff;
      const c = (ins >>> 14) & 0x1ff;
      const b = (ins >>> 23) & 0x1ff;
      const bx = ins >>> 14;
      switch (op) {
        case 1: // LOADK
          regs[a] = { k: f.consts[bx] };
          break;
        case 0: // MOVE
          regs[a] = regs[b];
          break;
        case 5: // GETGLOBAL
          regs[a] = { field: String(f.consts[bx]) };
          break;
        case 6: {
          // GETTABLE R(A) = R(B)[RK(C)]
          const key = rk(c);
          regs[a] = key && "k" in key && typeof key.k === "string" ? { field: key.k } : undefined;
          break;
        }
        case 9: {
          // SETTABLE R(A)[RK(B)] = RK(C)
          const key = rk(b);
          const val = rk(c);
          const name = key && ("field" in key ? key.field : typeof key.k === "string" ? key.k : undefined);
          if (name && val && "k" in val) out.set(name, val.k);
          break;
        }
        default:
          // Any other op may overwrite R(A).
          regs[a] = undefined;
      }
    }
    for (const p of f.protos) walk(p);
  };
  if (root) walk(root);
  return out;
}
