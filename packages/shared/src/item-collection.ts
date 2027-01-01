/**
 * Item Collection: the second tab of the in-game Card Collection window.
 * Players hand in items; a complete set gives a permanent bonus to the account.
 * Shared by the web (form, totals) and the sync agent (last check before the game DB).
 */

export interface ItemColItem {
  itemId: number;
  amount: number;
}

export interface ItemColReward {
  bonus: string;
  /** Race / element / size constant, "" when the bonus has none */
  param: string;
  value: number;
}

export interface ItemColSet {
  id: number;
  sort: number;
  enabled: boolean;
  title: string;
  description: string;
  items: ItemColItem[];
  rewards: ItemColReward[];
}

export const ITEM_COL_LIMITS = { sets: 200, items: 8, amount: 30_000, rewards: 5, title: 100, description: 255 } as const;

type Kind = "race" | "element" | "size";

export interface ItemColBonus {
  key: string;
  label: string;
  unit?: string;
  /** Limits for one set, against typing mistakes */
  min: number;
  max: number;
  param?: Kind;
}

/** Names of rAthena bonuses (doc/item_bonus.txt). Every key needs a text in the game table cardcol_bonus. */
export const ITEM_COL_BONUSES: ItemColBonus[] = [
  { key: "bStr", label: "STR", min: 1, max: 10 },
  { key: "bAgi", label: "AGI", min: 1, max: 10 },
  { key: "bVit", label: "VIT", min: 1, max: 10 },
  { key: "bInt", label: "INT", min: 1, max: 10 },
  { key: "bDex", label: "DEX", min: 1, max: 10 },
  { key: "bLuk", label: "LUK", min: 1, max: 10 },
  { key: "bAllStats", label: "สเตตัสทั้งหมด", min: 1, max: 3 },
  { key: "bMaxHP", label: "HP สูงสุด", min: 1, max: 1000 },
  { key: "bMaxSP", label: "SP สูงสุด", min: 1, max: 300 },
  { key: "bMaxHPrate", label: "HP สูงสุด", unit: "%", min: 1, max: 5 },
  { key: "bMaxSPrate", label: "SP สูงสุด", unit: "%", min: 1, max: 5 },
  { key: "bBaseAtk", label: "ATK พื้นฐาน", min: 1, max: 30 },
  { key: "bAtkRate", label: "พลังโจมตี", unit: "%", min: 1, max: 5 },
  { key: "bMatkRate", label: "MATK", unit: "%", min: 1, max: 5 },
  { key: "bDef", label: "DEF", min: 1, max: 5 },
  { key: "bMdef", label: "MDEF", min: 1, max: 5 },
  { key: "bHit", label: "HIT", min: 1, max: 30 },
  { key: "bFlee", label: "FLEE", min: 1, max: 30 },
  { key: "bFlee2", label: "หลบหลีกสมบูรณ์", min: 1, max: 5 },
  { key: "bCritical", label: "CRI", min: 1, max: 10 },
  { key: "bAspdRate", label: "ความเร็วโจมตี", unit: "%", min: 1, max: 5 },
  { key: "bCastrate", label: "เวลาร่าย (ติดลบ = ร่ายเร็วขึ้น)", unit: "%", min: -5, max: -1 },
  { key: "bHPrecovRate", label: "ฟื้นฟู HP", unit: "%", min: 1, max: 50 },
  { key: "bSPrecovRate", label: "ฟื้นฟู SP", unit: "%", min: 1, max: 50 },
  { key: "bAddMaxWeight", label: "น้ำหนักที่แบกได้", min: 1, max: 500 },
  { key: "bHealPower", label: "พลังฮีล", unit: "%", min: 1, max: 5 },
  { key: "bAddRace", label: "ความเสียหายต่อเผ่า", unit: "%", min: 1, max: 5, param: "race" },
  { key: "bSubRace", label: "ต้านทานเผ่า", unit: "%", min: 1, max: 5, param: "race" },
  { key: "bAddEle", label: "ความเสียหายต่อธาตุ", unit: "%", min: 1, max: 5, param: "element" },
  { key: "bSubEle", label: "ต้านทานธาตุ", unit: "%", min: 1, max: 5, param: "element" },
  { key: "bAddSize", label: "ความเสียหายต่อขนาด", unit: "%", min: 1, max: 5, param: "size" },
];

export const ITEM_COL_PARAMS: Record<Kind, { key: string; label: string }[]> = {
  race: [
    { key: "RC_Formless", label: "ไร้รูป" },
    { key: "RC_Undead", label: "อันเดด" },
    { key: "RC_Brute", label: "สัตว์" },
    { key: "RC_Plant", label: "พืช" },
    { key: "RC_Insect", label: "แมลง" },
    { key: "RC_Fish", label: "ปลา" },
    { key: "RC_Demon", label: "ปีศาจ" },
    { key: "RC_DemiHuman", label: "กึ่งมนุษย์" },
    { key: "RC_Angel", label: "เทพ" },
    { key: "RC_Dragon", label: "มังกร" },
  ],
  element: [
    { key: "Ele_Neutral", label: "ปกติ" },
    { key: "Ele_Water", label: "น้ำ" },
    { key: "Ele_Earth", label: "ดิน" },
    { key: "Ele_Fire", label: "ไฟ" },
    { key: "Ele_Wind", label: "ลม" },
    { key: "Ele_Poison", label: "พิษ" },
    { key: "Ele_Holy", label: "ศักดิ์สิทธิ์" },
    { key: "Ele_Dark", label: "มืด" },
    { key: "Ele_Ghost", label: "วิญญาณ" },
    { key: "Ele_Undead", label: "อันเดด" },
  ],
  size: [
    { key: "Size_Small", label: "เล็ก" },
    { key: "Size_Medium", label: "กลาง" },
    { key: "Size_Large", label: "ใหญ่" },
  ],
};

const bonusByKey = new Map(ITEM_COL_BONUSES.map((b) => [b.key, b]));
export const itemColBonus = (key: string) => bonusByKey.get(key);

/** "HP สูงสุด +30", "ต้านทานธาตุ ไฟ +2%" */
export function rewardText(r: ItemColReward): string {
  const b = bonusByKey.get(r.bonus);
  if (!b) return `${r.bonus} ${r.value}`;
  const param = b.param ? ` ${ITEM_COL_PARAMS[b.param].find((p) => p.key === r.param)?.label ?? r.param}` : "";
  return `${b.label}${param} ${r.value > 0 ? "+" : ""}${r.value.toLocaleString("en")}${b.unit ?? ""}`;
}

const isInt = (v: unknown, min: number, max: number) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** What is wrong with a set (Thai, for the form). Empty = fine. Accepts any input, also from a request. */
export function validateItemSet(set: Pick<ItemColSet, "title" | "description" | "items" | "rewards">): string[] {
  const errs: string[] = [];
  const L = ITEM_COL_LIMITS;
  if (typeof set.title !== "string" || !set.title.trim()) errs.push("ใส่ชื่อชุด");
  else if (set.title.length > L.title) errs.push(`ชื่อชุดยาวเกิน ${L.title} ตัวอักษร`);
  if (typeof set.description !== "string" || set.description.length > L.description) errs.push(`คำอธิบายยาวเกิน ${L.description} ตัวอักษร`);

  if (!Array.isArray(set.items) || !set.items.length) errs.push("เพิ่มไอเท็มอย่างน้อย 1 ชนิด");
  else {
    if (set.items.length > L.items) errs.push(`ใส่ได้ไม่เกิน ${L.items} ชนิดต่อชุด`);
    const seen = new Set<number>();
    for (const i of set.items) {
      if (!isInt(i?.itemId, 1, 2_147_483_647)) errs.push("เลขไอเท็มไม่ถูกต้อง");
      else if (seen.has(i.itemId)) errs.push(`ไอเท็ม ${i.itemId} ซ้ำในชุด`);
      else seen.add(i.itemId);
      if (!isInt(i?.amount, 1, L.amount)) errs.push(`จำนวนของไอเท็ม ${i?.itemId} ต้องเป็น 1-${L.amount.toLocaleString("en")}`);
    }
  }

  if (!Array.isArray(set.rewards) || !set.rewards.length) errs.push("เพิ่มค่าพลังอย่างน้อย 1 อย่าง");
  else {
    if (set.rewards.length > L.rewards) errs.push(`ใส่ค่าพลังได้ไม่เกิน ${L.rewards} อย่างต่อชุด`);
    const seen = new Set<string>();
    for (const r of set.rewards) {
      const b = bonusByKey.get(r?.bonus);
      if (!b) {
        errs.push("เลือกค่าพลังจากรายการ");
        continue;
      }
      const param = r.param ?? "";
      if (b.param ? !ITEM_COL_PARAMS[b.param].some((p) => p.key === param) : param !== "") errs.push(`${b.label}: เลือกเป้าหมายจากรายการ`);
      if (!isInt(r.value, b.min, b.max)) errs.push(`${b.label}: ใส่ได้ ${b.min} ถึง ${b.max.toLocaleString("en")}${b.unit ?? ""}`);
      const key = `${r.bonus}/${param}`;
      if (seen.has(key)) errs.push(`${b.label}: มีซ้ำในชุด`);
      seen.add(key);
    }
  }
  return errs;
}

/** Everything a player has with every enabled set complete */
export function totalRewards(sets: Pick<ItemColSet, "enabled" | "rewards">[]): ItemColReward[] {
  const sum = new Map<string, ItemColReward>();
  for (const s of sets)
    if (s.enabled)
      for (const r of s.rewards) {
        const k = `${r.bonus}/${r.param}`;
        const old = sum.get(k);
        sum.set(k, { ...r, value: (old?.value ?? 0) + r.value });
      }
  const order = (r: ItemColReward) => ITEM_COL_BONUSES.findIndex((b) => b.key === r.bonus);
  return [...sum.values()].sort((a, b) => order(a) - order(b));
}
