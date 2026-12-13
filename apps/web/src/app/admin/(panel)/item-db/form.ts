import { ITEM_GROUPS, ITEM_SCALARS, ITEM_SCRIPTS, type ItemDbFields, type ItemScalarField } from "@pandora/shared/item-db";

/** Form input names: s.<Key> for scalars, g.<Group>.<Sub> for group values. */
export const scalarName = (f: ItemScalarField) => `s.${f.key}`;
export const groupName = (group: string, f: ItemScalarField) => `g.${group}.${f.key}`;

function readValue(fd: FormData, name: string, f: ItemScalarField): unknown {
  if (f.kind === "bool") return fd.has(name);
  const raw = fd.get(name);
  const s = typeof raw === "string" ? raw : "";
  if (f.kind === "int") {
    if (s.trim() === "") return f.dflt;
    const n = Number(s.trim());
    // Not an integer: keep it so validation reports it instead of silently dropping it.
    return Number.isInteger(n) ? n : s;
  }
  if (f.kind === "script") return s.replace(/\r\n/g, "\n").replace(/\s+$/, "");
  return s.trim();
}

/**
 * The full item as the admin wants it. Keys the form doesn't show stay as
 * they are in `current`; script keys too unless the admin may edit them.
 */
export function parseItemForm(fd: FormData, current: ItemDbFields, canEditScripts: boolean): ItemDbFields {
  const out: ItemDbFields = { ...current };
  for (const f of ITEM_SCALARS) out[f.key] = readValue(fd, scalarName(f), f);
  if (canEditScripts) for (const f of ITEM_SCRIPTS) out[f.key] = readValue(fd, scalarName(f), f);
  for (const g of ITEM_GROUPS) {
    const m: Record<string, unknown> = {};
    for (const s of g.sub) m[s.key] = readValue(fd, groupName(g.key, s), s);
    out[g.key] = m;
  }
  return out;
}
