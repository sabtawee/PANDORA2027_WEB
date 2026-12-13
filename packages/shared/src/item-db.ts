/**
 * rAthena item_db (YAML, `use_sql_db: no`) as the web item editor sees it.
 * Shared by the web (form, diff, validation) and the sync agent (writes
 * db/import/item_db_web.yml), so both agree on which fields exist.
 *
 * How rAthena merges an import entry over an existing item (src/map/itemdb.cpp):
 *  - a top-level key that is present replaces that value; absent keys are kept;
 *  - Classes / Locations / Flags / Trade / NoUse / Delay / Stack: each sub-key
 *    present is applied, absent sub-keys are kept;
 *  - Jobs: present = the job mask is reset and rebuilt from this map alone.
 * So an override holds only what differs from the base, with explicit
 * `false` where a flag is turned off, and Jobs always as a whole map.
 */

/** One item_db entry, loosely typed (rAthena keys as they appear in YAML). */
export type ItemDbEntry = { Id: number } & Record<string, unknown>;

/** Override for one item: the keys that differ from the base (or a full entry for a new item). */
export type ItemDbFields = Record<string, unknown>;

export const ITEM_TYPES = [
  "Healing",
  "Usable",
  "DelayConsume",
  "Cash",
  "Armor",
  "Weapon",
  "Ammo",
  "Card",
  "PetEgg",
  "PetArmor",
  "ShadowGear",
  "Etc",
] as const;

export const ITEM_GENDERS = ["Both", "Female", "Male"] as const;

export const ITEM_JOBS = [
  "Novice", "SuperNovice", "Swordman", "Knight", "Crusader", "Mage", "Wizard", "Sage",
  "Archer", "Hunter", "BardDancer", "Acolyte", "Priest", "Monk", "Merchant", "Blacksmith",
  "Alchemist", "Thief", "Assassin", "Rogue", "Taekwon", "StarGladiator", "SoulLinker",
  "Gunslinger", "Rebellion", "Ninja", "KagerouOboro", "Summoner", "Spirit_Handler",
] as const;

export const ITEM_CLASSES = ["Normal", "Upper", "Baby", "Third", "Third_Upper", "Third_Baby", "Fourth", "All_Upper", "All_Baby", "All_Third"] as const;

export const ITEM_LOCATIONS = [
  "Head_Top", "Head_Mid", "Head_Low", "Armor", "Right_Hand", "Left_Hand", "Both_Hand",
  "Garment", "Shoes", "Right_Accessory", "Left_Accessory", "Both_Accessory", "Ammo",
  "Costume_Head_Top", "Costume_Head_Mid", "Costume_Head_Low", "Costume_Garment",
  "Shadow_Armor", "Shadow_Weapon", "Shadow_Shield", "Shadow_Shoes",
  "Shadow_Right_Accessory", "Shadow_Left_Accessory",
] as const;

export type ItemFieldKind = "int" | "text" | "bool" | "enum" | "script";

export interface ItemScalarField {
  key: string;
  kind: ItemFieldKind;
  label: string;
  min?: number;
  max?: number;
  options?: readonly string[];
  /** enum that also accepts other words (custom server types like Charm); shown as a suggestion list */
  open?: boolean;
  /** Value rAthena uses when the key is missing */
  dflt: unknown;
  hint?: string;
}

/** A map of named sub-keys (Trade: { NoDrop: true … }). */
export interface ItemGroupField {
  key: string;
  label: string;
  /** "flags" = every sub-key is a boolean checkbox */
  sub: ItemScalarField[];
  /** Jobs: the whole map replaces the old one (see header comment) */
  replace?: boolean;
  /** Missing map behaves like this (Jobs / Classes default to All) */
  dflt?: Record<string, unknown>;
}

const int = (key: string, label: string, max = 2_147_483_647, hint?: string): ItemScalarField => ({ key, kind: "int", label, min: 0, max, dflt: 0, hint });
const bool = (key: string, label: string, dflt = false): ItemScalarField => ({ key, kind: "bool", label, dflt });

export const ITEM_SCALARS: ItemScalarField[] = [
  { key: "AegisName", kind: "text", label: "AegisName", dflt: "", hint: "ชื่อที่ใช้ในสคริปต์ ห้ามมีเว้นวรรค" },
  { key: "Name", kind: "text", label: "Name (ฝั่งเซิร์ฟเวอร์)", dflt: "", hint: "ชื่อในเกมที่ผู้เล่นเห็นมาจาก client (itemInfo) — แก้ตรงนี้ไม่เปลี่ยนชื่อใน client" },
  { key: "Type", kind: "enum", label: "Type", options: ITEM_TYPES, open: true, dflt: "Etc", hint: "พิมพ์ type อื่นได้ถ้าเซิร์ฟเวอร์มี (เช่น Charm)" },
  { key: "SubType", kind: "text", label: "SubType", dflt: "", hint: "เช่น Dagger, 1hSword, Arrow, Enchant" },
  int("Buy", "ราคาซื้อ (Buy)", 1_000_000_000),
  int("Sell", "ราคาขาย (Sell)", 1_000_000_000),
  int("Weight", "น้ำหนัก (Weight)", 1_000_000, "หน่วย 0.1 — 10 = น้ำหนัก 1"),
  int("Attack", "ATK", 65_535),
  int("MagicAttack", "MATK", 65_535),
  int("Defense", "DEF", 65_535),
  int("Range", "ระยะ (Range)", 14),
  int("Slots", "ช่องการ์ด (Slots)", 4),
  int("WeaponLevel", "Weapon Level", 5),
  int("ArmorLevel", "Armor Level", 2),
  int("EquipLevelMin", "เลเวลขั้นต่ำ", 999),
  int("EquipLevelMax", "เลเวลสูงสุด", 999, "0 = ไม่จำกัด"),
  bool("Refineable", "ตีบวกได้"),
  bool("Gradable", "อัปเกรดได้ (Gradable)"),
  { key: "Gender", kind: "enum", label: "เพศ", options: ITEM_GENDERS, dflt: "Both" },
  { key: "View", kind: "int", label: "View", min: 0, max: 65_535, dflt: 0, hint: "sprite id ของอาวุธ/หมวก" },
  { key: "AliasName", kind: "text", label: "AliasName", dflt: "" },
];

export const ITEM_SCRIPTS: ItemScalarField[] = [
  { key: "Script", kind: "script", label: "Script (ตอนใช้/ใส่)", dflt: "" },
  { key: "EquipScript", kind: "script", label: "EquipScript (ตอนสวม)", dflt: "" },
  { key: "UnEquipScript", kind: "script", label: "UnEquipScript (ตอนถอด)", dflt: "" },
];

const flags = (keys: readonly string[]) => keys.map((k) => bool(k, k));

export const ITEM_GROUPS: ItemGroupField[] = [
  { key: "Jobs", label: "อาชีพที่ใช้ได้ (Jobs)", sub: flags(["All", ...ITEM_JOBS]), replace: true, dflt: { All: true } },
  { key: "Classes", label: "คลาส (Classes)", sub: flags(["All", ...ITEM_CLASSES]), dflt: { All: true } },
  { key: "Locations", label: "ตำแหน่งสวมใส่ (Locations)", sub: flags(ITEM_LOCATIONS) },
  {
    key: "Trade",
    label: "ข้อจำกัดการเทรด (Trade)",
    sub: [
      { ...int("Override", "GM level ที่ข้ามข้อจำกัดได้", 100), dflt: 100 },
      ...flags(["NoDrop", "NoTrade", "TradePartner", "NoSell", "NoCart", "NoStorage", "NoGuildStorage", "NoMail", "NoAuction"]),
    ],
  },
  {
    key: "Flags",
    label: "Flags",
    sub: [
      ...flags(["BuyingStore", "DeadBranch", "Container", "UniqueId", "BindOnEquip", "DropAnnounce", "NoConsume"]),
      { key: "DropEffect", kind: "text", label: "DropEffect", dflt: "", hint: "CLIENT, WHITE_PILLAR, BLUE_PILLAR …" },
    ],
  },
  {
    key: "Delay",
    label: "Delay การใช้",
    sub: [int("Duration", "Duration (ms)", 86_400_000), { key: "Status", kind: "text", label: "Status (SC_*)", dflt: "" }],
  },
  {
    key: "Stack",
    label: "จำกัดจำนวนกอง (Stack)",
    sub: [int("Amount", "จำนวนสูงสุด", 30_000), ...flags(["Inventory", "Cart", "Storage", "GuildStorage"])],
  },
  { key: "NoUse", label: "ห้ามใช้ (NoUse)", sub: [{ ...int("Override", "GM level ที่ข้ามได้", 100), dflt: 100 }, bool("Sitting", "ห้ามใช้ตอนนั่ง")] },
];

/** Keys the web may write. Anything else in an override is rejected. */
export const ITEM_EDITABLE_KEYS = new Set<string>([
  ...ITEM_SCALARS.map((f) => f.key),
  ...ITEM_SCRIPTS.map((f) => f.key),
  ...ITEM_GROUPS.map((g) => g.key),
]);

/** Script keys run code in game: only SUPER_ADMIN may change them. */
export const ITEM_SCRIPT_KEYS = new Set(ITEM_SCRIPTS.map((f) => f.key));

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function sameValue(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Effective value of a scalar on an entry (rAthena default when missing). */
export function scalarOf(entry: ItemDbFields | undefined, f: ItemScalarField): unknown {
  const v = entry?.[f.key];
  if (v === undefined || v === null) return f.dflt;
  if (f.kind === "script" && typeof v === "string") return v.replace(/\s+$/, "");
  return v;
}

/** Effective map of a group (only truthy / non-default sub-values kept). */
export function groupOf(entry: ItemDbFields | undefined, g: ItemGroupField): Record<string, unknown> {
  const raw = entry?.[g.key];
  const src = isObj(raw) ? raw : (g.dflt ?? {});
  const out: Record<string, unknown> = {};
  for (const s of g.sub) {
    const v = src[s.key];
    if (v !== undefined && v !== null && !sameValue(v, s.dflt)) out[s.key] = v;
  }
  return out;
}

/** Merge an override onto a base entry the way rAthena does (for previews and the web catalog). */
export function applyOverride(base: ItemDbFields | undefined, ov: ItemDbFields): ItemDbFields {
  const out: ItemDbFields = { ...(base ?? {}) };
  for (const [k, v] of Object.entries(ov)) {
    const g = ITEM_GROUPS.find((x) => x.key === k);
    if (g && !g.replace && isObj(v)) {
      const prev = isObj(out[k]) ? (out[k] as Record<string, unknown>) : g.dflt ?? {};
      out[k] = { ...prev, ...v };
    } else out[k] = v;
  }
  return out;
}

/**
 * The override needed to turn `base` into `desired` (both full entries).
 * Returns only changed keys; group maps carry explicit values for the
 * changed sub-keys (Jobs: the whole desired map).
 */
export function diffEntry(base: ItemDbFields | undefined, desired: ItemDbFields): ItemDbFields {
  const out: ItemDbFields = {};
  for (const f of [...ITEM_SCALARS, ...ITEM_SCRIPTS]) {
    const a = scalarOf(base, f);
    const b = scalarOf(desired, f);
    if (!sameValue(a, b)) out[f.key] = b;
  }
  for (const g of ITEM_GROUPS) {
    const a = groupOf(base, g);
    const b = groupOf(desired, g);
    if (sameValue(a, b)) continue;
    if (g.replace) {
      // Rebuilt from scratch by rAthena: write every enabled key, All first.
      const m: Record<string, unknown> = {};
      if (b.All) m.All = true;
      for (const s of g.sub) if (s.key !== "All" && b[s.key] !== undefined) m[s.key] = b[s.key];
      if (!Object.keys(m).length) m.All = false;
      out[g.key] = m;
      continue;
    }
    const m: Record<string, unknown> = {};
    for (const s of g.sub) {
      const av = a[s.key] ?? s.dflt;
      const bv = b[s.key] ?? s.dflt;
      if (!sameValue(av, bv)) m[s.key] = bv;
    }
    // "All" must be processed first by rAthena; key order in YAML is kept.
    if ("All" in m) out[g.key] = { All: m.All, ...Object.fromEntries(Object.entries(m).filter(([k]) => k !== "All")) };
    else out[g.key] = m;
  }
  return out;
}

/** Problems with an override (empty = OK). `isNew` items must carry AegisName, Name and Type. */
export function validateOverride(ov: ItemDbFields, isNew: boolean): string[] {
  const errs: string[] = [];
  for (const k of Object.keys(ov)) if (!ITEM_EDITABLE_KEYS.has(k)) errs.push(`${k}: แก้ผ่านเว็บไม่ได้`);
  for (const f of [...ITEM_SCALARS, ...ITEM_SCRIPTS]) {
    if (!(f.key in ov)) continue;
    const v = ov[f.key];
    if (f.kind === "int" && (!Number.isInteger(v) || (v as number) < (f.min ?? 0) || (v as number) > (f.max ?? 2_147_483_647)))
      errs.push(`${f.key}: ต้องเป็นจำนวนเต็ม ${f.min ?? 0}–${f.max}`);
    if (f.kind === "bool" && typeof v !== "boolean") errs.push(`${f.key}: ต้องเป็น true/false`);
    if (f.kind === "enum" && !(f.options?.includes(v as string) || (f.open && typeof v === "string" && /^[A-Za-z_]{1,30}$/.test(v)))) errs.push(`${f.key}: ค่าไม่ถูกต้อง`);
    if ((f.kind === "text" || f.kind === "script") && typeof v !== "string") errs.push(`${f.key}: ต้องเป็นข้อความ`);
    if (f.kind === "text" && typeof v === "string" && (v.length > 100 || /[\r\n]/.test(v))) errs.push(`${f.key}: ยาวเกินหรือมีขึ้นบรรทัดใหม่`);
    if (f.kind === "script" && typeof v === "string" && v.length > 20_000) errs.push(`${f.key}: ยาวเกิน 20,000 ตัวอักษร`);
  }
  if ("AegisName" in ov && !/^[A-Za-z0-9_'\-.]{1,50}$/.test(String(ov.AegisName))) errs.push("AegisName: ใช้ได้แค่ A-Z 0-9 _ ' - . และห้ามว่าง");
  for (const g of ITEM_GROUPS) {
    if (!(g.key in ov)) continue;
    const m = ov[g.key];
    if (!isObj(m)) {
      errs.push(`${g.key}: ต้องเป็น map`);
      continue;
    }
    for (const [k, v] of Object.entries(m)) {
      const s = g.sub.find((x) => x.key === k);
      if (!s) errs.push(`${g.key}.${k}: ไม่รู้จัก`);
      else if (s.kind === "bool" && typeof v !== "boolean") errs.push(`${g.key}.${k}: ต้องเป็น true/false`);
      else if (s.kind === "int" && (!Number.isInteger(v) || (v as number) < 0 || (v as number) > (s.max ?? 2_147_483_647))) errs.push(`${g.key}.${k}: ตัวเลขไม่ถูกต้อง`);
      else if (s.kind === "text" && (typeof v !== "string" || !/^[A-Za-z0-9_]{0,40}$/.test(v))) errs.push(`${g.key}.${k}: ข้อความไม่ถูกต้อง`);
    }
  }
  if (isNew) for (const k of ["AegisName", "Name", "Type"]) if (!ov[k]) errs.push(`ไอเทมใหม่ต้องมี ${k}`);
  return errs;
}

/** Path of the file the agent owns, relative to the rAthena folder. */
export const ITEM_DB_WEB_FILE = "db/import/item_db_web.yml";
