import "server-only";
import type { LockAccountResult } from "@pandora/shared";
import { prisma } from "@/core/db/prisma";
import type { GameCharacter, Prisma, TradePayment } from "@/generated/prisma/client";
import { maskName } from "@/modules/referral/leaderboard";

/** What a listing shows publicly. The game username is never part of it. */
export interface ListingCard {
  id: string;
  price: number;
  payment: TradePayment;
  title: string | null;
  sellerName: string;
  createdAt: Date;
  characters: Pick<GameCharacter, "charId" | "name" | "jobId" | "baseLevel" | "jobLevel" | "zeny">[];
  topLevel: number;
  totalZeny: number;
}

const charSelect = { charId: true, name: true, jobId: true, baseLevel: true, jobLevel: true, zeny: true } as const;

function toCard(t: {
  id: string;
  price: number;
  payment: TradePayment;
  title: string | null;
  createdAt: Date;
  seller: { name: string | null };
  link: { characters: ListingCard["characters"] };
}): ListingCard {
  const chars = [...t.link.characters].sort((a, b) => b.baseLevel - a.baseLevel);
  return {
    id: t.id,
    price: t.price,
    payment: t.payment,
    title: t.title,
    sellerName: maskName(t.seller.name),
    createdAt: t.createdAt,
    characters: chars,
    topLevel: chars[0]?.baseLevel ?? 0,
    totalZeny: chars.reduce((s, c) => s + c.zeny, 0),
  };
}

export type MarketSort = "new" | "price-asc" | "price-desc" | "level";

export async function listMarket(f: { payment?: TradePayment; minLevel?: number; sort: MarketSort }) {
  const where: Prisma.GameAccountTradeWhereInput = { mode: "MARKET", status: "LISTED", ...(f.payment ? { payment: f.payment } : {}) };
  const rows = await prisma.gameAccountTrade.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 300,
    select: { id: true, price: true, payment: true, title: true, createdAt: true, seller: { select: { name: true } }, link: { select: { characters: { select: charSelect } } } },
  });
  let cards = rows.map(toCard);
  if (f.minLevel) cards = cards.filter((c) => c.topLevel >= f.minLevel!);
  const by: Record<MarketSort, (a: ListingCard, b: ListingCard) => number> = {
    new: (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    "price-asc": (a, b) => a.price - b.price,
    "price-desc": (a, b) => b.price - a.price,
    level: (a, b) => b.topLevel - a.topLevel,
  };
  return cards.sort(by[f.sort]);
}

/** Public listing detail (full characters, still no username). */
export async function getListing(id: string) {
  const t = await prisma.gameAccountTrade.findFirst({
    where: { id, mode: "MARKET" },
    include: { seller: { select: { name: true } }, link: { include: { characters: { orderBy: { slot: "asc" } } } } },
  });
  if (!t) return null;
  return {
    ...toCard({ ...t, link: { characters: t.link.characters } }),
    status: t.status,
    sellerId: t.sellerId,
    description: t.description,
    characters: t.link.characters,
    gameSyncedAt: t.link.gameSyncedAt,
    lastGameLoginAt: t.link.lastGameLoginAt,
    lockedAt: t.lockedAt,
    storage: ((t.snapshot ?? null) as LockAccountResult | null)?.storage ?? null,
  };
}

/** Everything the current member is part of: selling, buying, offers made to them. */
export async function myTrades(userId: string) {
  return prisma.gameAccountTrade.findMany({
    where: { OR: [{ sellerId: userId }, { buyerId: userId }] },
    orderBy: { updatedAt: "desc" },
    take: 100,
    include: { link: { select: { username: true } }, seller: { select: { name: true } }, buyer: { select: { name: true } } },
  });
}

/**
 * One trade as the seller or buyer sees it. The buyer learns the game
 * username (and the seller's contact for OFFSITE) only after committing.
 */
export async function tradeForUser(userId: string, id: string) {
  const t = await prisma.gameAccountTrade.findFirst({
    where: { id, OR: [{ sellerId: userId }, { buyerId: userId }] },
    include: { link: { include: { characters: { orderBy: { slot: "asc" } } } }, seller: { select: { name: true } }, buyer: { select: { name: true } } },
  });
  if (!t) return null;
  const role = t.sellerId === userId ? ("seller" as const) : ("buyer" as const);
  const committed = t.status !== "LISTED";
  return {
    trade: t,
    role,
    username: role === "seller" || committed ? t.link.username : null,
    sellerContact: role === "seller" || committed ? t.sellerContact : null,
    buyerContact: t.buyerContact,
    snapshot: (t.snapshot ?? null) as LockAccountResult | null,
    characters: t.link.characters,
    sellerName: role === "buyer" ? maskName(t.seller.name) : (t.seller.name ?? ""),
    buyerName: t.buyer ? (role === "seller" ? maskName(t.buyer.name) : (t.buyer.name ?? "")) : null,
  };
}

/** Offers addressed to this member that are still open. */
export function openOffersFor(userId: string) {
  return prisma.gameAccountTrade.count({ where: { buyerId: userId, mode: "DIRECT", status: "LISTED" } });
}
