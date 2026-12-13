import type { ItemDbFields } from "@pandora/shared/item-db";

/** Short display of one item_db value. */
export function fmtValue(v: unknown): string {
  if (v === undefined) return "—";
  if (v === null) return "null";
  if (typeof v === "string") return v === "" ? '""' : v;
  if (typeof v === "object") {
    return Object.entries(v as Record<string, unknown>)
      .map(([k, x]) => (x === true ? k : x === false ? `!${k}` : `${k}=${String(x)}`))
      .join(", ");
  }
  return String(v);
}

function Value({ v, k }: { v: unknown; k: string }) {
  const text = fmtValue(v);
  if (k.endsWith("Script") && typeof v === "string" && v.includes("\n")) {
    return <pre className="max-h-40 overflow-auto rounded bg-bg-sunken p-2 text-xs whitespace-pre-wrap">{text}</pre>;
  }
  return <span className="font-mono text-xs break-all">{text}</span>;
}

/**
 * What one item's override changes: server value → live web value → new value.
 * `before`/`after` are override keys (null = no override).
 */
export function ItemDiff({ base, before, after }: { base: ItemDbFields | null; before: ItemDbFields | null; after: ItemDbFields | null }) {
  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])];
  if (!keys.length) return <p className="text-xs text-faint">ไม่มีการเปลี่ยนแปลง</p>;
  return (
    <table className="w-full text-sm">
      <thead className="text-left text-xs text-faint">
        <tr>
          <th className="w-36 pb-1 font-normal">field</th>
          <th className="pb-1 font-normal">เซิร์ฟเวอร์</th>
          <th className="pb-1 font-normal">ใช้อยู่ (เว็บ)</th>
          <th className="pb-1 font-normal">ใหม่</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line align-top">
        {keys.map((k) => {
          const removed = after === null || !(k in after);
          return (
            <tr key={k}>
              <td className="py-1 pr-2 font-mono text-xs">{k}</td>
              <td className="py-1 pr-2 text-muted">
                <Value k={k} v={base?.[k]} />
              </td>
              <td className="py-1 pr-2 text-muted">
                <Value k={k} v={before?.[k]} />
              </td>
              <td className={`py-1 ${removed ? "text-faint" : "text-gold-bright"}`}>{removed ? <span className="text-xs">(คืนค่าเซิร์ฟเวอร์)</span> : <Value k={k} v={after?.[k]} />}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
