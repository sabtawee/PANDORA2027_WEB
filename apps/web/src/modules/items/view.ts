import "server-only";
import type { GameItem } from "@/generated/prisma/client";
import { getItemInfos, itemImageUrl, type ItemInfo } from "./catalog";

/** rAthena EQP_* bits, in the order the equipment window shows them. */
export const EQUIP_SLOTS = {
  main: [
    ["headTop", 0x100],
    ["headMid", 0x200],
    ["headLow", 0x1],
    ["armor", 0x10],
    ["weapon", 0x2],
    ["shield", 0x20],
    ["garment", 0x4],
    ["shoes", 0x40],
    ["accR", 0x80],
    ["accL", 0x8],
    ["ammo", 0x8000],
  ],
  costume: [
    ["headTop", 0x400],
    ["headMid", 0x800],
    ["headLow", 0x1000],
    ["garment", 0x2000],
  ],
  shadow: [
    ["armor", 0x10000],
    ["weapon", 0x20000],
    ["shield", 0x40000],
    ["shoes", 0x80000],
    ["accR", 0x100000],
    ["accL", 0x200000],
  ],
} as const;

export type EquipGroup = keyof typeof EQUIP_SLOTS;
export type SlotName = (typeof EQUIP_SLOTS)[EquipGroup][number][0];
export type ItemCategory = "usable" | "equip" | "etc";

export interface CardView {
  itemId: number;
  name: string;
  icon: string | null;
}

/** Everything the client needs to show one item (plain JSON). */
export interface ItemView {
  rowId: number;
  itemId: number;
  amount: number;
  /** "+7 Knife [3]" */
  displayName: string;
  icon: string | null;
  picture: string | null;
  type: string;
  subType: string | null;
  category: ItemCategory;
  slots: number;
  weight: number;
  atk: number | null;
  matk: number | null;
  def: number | null;
  range: number | null;
  equipLevel: number | null;
  weaponLevel: number | null;
  armorLevel: number | null;
  refine: number;
  enchantGrade: number;
  broken: boolean;
  unidentified: boolean;
  bound: boolean;
  /** Unix seconds; 0 = permanent */
  expireTime: number;
  equip: number;
  cards: CardView[];
  /** forged / brewed: card0 holds a maker marker instead of a card */
  crafted: boolean;
  options: { id: number; value: number; param: number }[];
  desc: string[];
  known: boolean;
}

const USABLE = new Set(["healing", "usable", "delayconsume", "cash"]);
const EQUIP = new Set(["weapon", "armor", "shadowgear", "petarmor", "ammo"]);
/** card0 values that mean "not cards": 0xFF forged, 0xFE created, 0xFF00 pet egg */
const SPECIAL_CARD0 = new Set([0xff, 0xfe, 0xff00]);

const categoryOf = (type: string): ItemCategory => {
  const t = type.toLowerCase();
  return USABLE.has(t) ? "usable" : EQUIP.has(t) ? "equip" : "etc";
};

function toView(row: GameItem, info: ItemInfo | undefined, infos: Map<number, ItemInfo>, thai: boolean): ItemView {
  const crafted = SPECIAL_CARD0.has(row.card0);
  const slots = info?.slots ?? 0;
  const cardIds = crafted ? [] : [row.card0, row.card1, row.card2, row.card3].filter((c) => c > 0);
  const cards = cardIds.map((id) => {
    const ci = infos.get(id);
    return { itemId: id, name: ci?.name ?? `#${id}`, icon: ci?.icon ? itemImageUrl("icon", ci.icon) : null };
  });
  const unidentified = !row.identify;
  const base = unidentified ? (info?.unName ?? info?.name ?? `Item #${row.itemId}`) : (info?.name ?? `Item #${row.itemId}`);
  const displayName = `${row.refine > 0 && !unidentified ? `+${row.refine} ` : ""}${base}${slots > 0 && !unidentified ? ` [${slots}]` : ""}`;
  const n = (v: number | undefined) => (typeof v === "number" ? v : null);

  return {
    rowId: row.id,
    itemId: row.itemId,
    amount: row.amount,
    displayName,
    icon: info?.icon ? itemImageUrl("icon", info.icon) : null,
    picture: info?.big ? itemImageUrl("collection", info.big) : null,
    type: info?.type ?? "Etc",
    subType: info?.subType ?? null,
    category: categoryOf(info?.type ?? "Etc"),
    slots,
    weight: info?.weight ?? 0,
    atk: n(info?.atk),
    matk: n(info?.matk),
    def: n(info?.def),
    range: n(info?.range),
    equipLevel: n(info?.eLv),
    weaponLevel: n(info?.wLv),
    armorLevel: n(info?.aLv),
    refine: row.refine,
    enchantGrade: row.enchantGrade,
    broken: row.attribute > 0,
    unidentified,
    bound: row.bound > 0,
    expireTime: row.expireTime,
    equip: row.equip,
    cards,
    crafted,
    options: Array.isArray(row.options) ? (row.options as ItemView["options"]) : [],
    // Items without a Thai text show the English one
    desc: unidentified ? [] : ((thai && info?.th) || info?.desc || []),
    known: !!info,
  };
}

/** Resolve names, icons and descriptions (Thai or English) for a set of item rows (cards included). */
export async function toItemViews(rows: GameItem[], locale: string): Promise<ItemView[]> {
  const ids = rows.flatMap((r) => [r.itemId, r.card0, r.card1, r.card2, r.card3]);
  const infos = await getItemInfos(ids);
  return rows.map((r) => toView(r, infos.get(r.itemId), infos, locale === "th"));
}

/** Worn items per equipment slot. One item can fill several slots (e.g. top+mid headgear). */
export function equipmentSlots(items: ItemView[]) {
  const worn = items.filter((i) => i.equip > 0);
  const pick = (bit: number) => worn.find((i) => (i.equip & bit) !== 0) ?? null;
  return Object.fromEntries(
    (Object.keys(EQUIP_SLOTS) as EquipGroup[]).map((g) => [g, EQUIP_SLOTS[g].map(([name, bit]) => ({ name, item: pick(bit) }))]),
  ) as Record<EquipGroup, { name: SlotName; item: ItemView | null }[]>;
}
