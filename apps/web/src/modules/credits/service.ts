import "server-only";
import { prisma } from "@/core/db/prisma";
import type { CreditReason, Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;

export class InsufficientCredits extends Error {}

/**
 * The only way credits move. Debits are a conditional update, so two
 * purchases racing for the same credits can't both succeed or go negative.
 * Always call inside the transaction that records why the credits moved.
 */
export async function applyCredit(
  tx: Tx,
  e: { userId: string; amount: number; reason: CreditReason; tradeId?: string; topupId?: string; purchaseId?: string; adminId?: string; note?: string },
): Promise<number> {
  if (!Number.isInteger(e.amount) || e.amount === 0) throw new Error("credit amount must be a non-zero integer");
  await tx.creditWallet.upsert({ where: { userId: e.userId }, create: { userId: e.userId }, update: {} });
  if (e.amount < 0) {
    const { count } = await tx.creditWallet.updateMany({
      where: { userId: e.userId, balance: { gte: -e.amount } },
      data: { balance: { increment: e.amount } },
    });
    if (!count) throw new InsufficientCredits();
  } else {
    await tx.creditWallet.update({ where: { userId: e.userId }, data: { balance: { increment: e.amount } } });
  }
  const { balance } = await tx.creditWallet.findUniqueOrThrow({ where: { userId: e.userId } });
  await tx.creditLedger.create({
    data: {
      userId: e.userId,
      amount: e.amount,
      balanceAfter: balance,
      reason: e.reason,
      tradeId: e.tradeId,
      topupId: e.topupId,
      purchaseId: e.purchaseId,
      adminId: e.adminId,
      note: e.note?.slice(0, 255),
    },
  });
  return balance;
}

export async function creditBalance(userId: string): Promise<number> {
  return (await prisma.creditWallet.findUnique({ where: { userId } }))?.balance ?? 0;
}

export function creditHistory(userId: string, take = 50) {
  return prisma.creditLedger.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take });
}

/** Staff correction. Negative amounts can't take a wallet below zero. */
export async function adjustCredits(adminId: string, userId: string, amount: number, note: string) {
  return prisma.$transaction((tx) => applyCredit(tx, { userId, amount, reason: "ADJUST", adminId, note }));
}
