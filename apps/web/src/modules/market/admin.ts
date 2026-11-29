import "server-only";
import { prisma } from "@/core/db/prisma";

/** Completed sales by the seller and purchases by the buyer in the last 30 days (fraud signal). */
export async function recentTradeCounts(sellerId: string, buyerId: string | null) {
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [sellerSales, buyerBuys] = await Promise.all([
    prisma.gameAccountTrade.count({ where: { sellerId, status: "COMPLETED", completedAt: { gt: since } } }),
    buyerId ? prisma.gameAccountTrade.count({ where: { buyerId, status: "COMPLETED", completedAt: { gt: since } } }) : 0,
  ]);
  return { sellerSales, buyerBuys };
}
