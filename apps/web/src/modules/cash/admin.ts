import "server-only";
import { prisma } from "@/core/db/prisma";
import type { CashPurchaseStatus, Prisma } from "@/generated/prisma/client";
import { CASH_CANCEL_KEY, CASH_JOB_KEY } from "./service";

export async function listCashPurchases(f: { status?: CashPurchaseStatus; q?: string; page: number; perPage: number }) {
  const q = f.q?.trim();
  const where: Prisma.CashPurchaseWhereInput = {
    ...(f.status ? { status: f.status } : {}),
    ...(q
      ? { OR: [{ id: q }, { gameUsername: { contains: q } }, { user: { email: { contains: q } } }, ...(/^\d{1,9}$/.test(q) ? [{ rathenaAccountId: Number(q) }] : [])] }
      : {}),
  };
  const [total, rows, sums] = await Promise.all([
    prisma.cashPurchase.count({ where }),
    prisma.cashPurchase.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (f.page - 1) * f.perPage,
      take: f.perPage,
      include: { user: { select: { id: true, name: true, email: true } } },
    }),
    prisma.cashPurchase.groupBy({ by: ["status"], where, _sum: { price: true, cash: true } }),
  ]);
  return { total, rows, sums };
}

/** The job staff can run again for this purchase. */
export function cashJob(purchaseId: string) {
  return prisma.syncJob.findUnique({ where: { idempotencyKey: CASH_JOB_KEY + purchaseId } });
}

export type CashRefundResult = { ok: true; before: unknown; after: unknown } | { ok: false; error: string };

/**
 * Ask the game to drop the unpaid CC. The credits come back only when the
 * agent confirms it (onCashJobDone), so CC and credits can't both go out.
 */
export async function refundCash(adminId: string, id: string, note: string): Promise<CashRefundResult> {
  return prisma.$transaction(async (tx) => {
    const before = await tx.cashPurchase.findUnique({ where: { id } });
    if (!before) return { ok: false, error: "ไม่พบรายการ" };
    if (before.status === "DELIVERED") return { ok: false, error: "CC เข้าเกมแล้ว คืนเครดิตไม่ได้" };
    if (before.status === "REFUNDED" || before.status === "CANCELLING") return { ok: false, error: "รายการนี้คืนเครดิตหรือกำลังคืนอยู่แล้ว" };
    const { count } = await tx.cashPurchase.updateMany({
      where: { id, status: before.status },
      data: { status: "CANCELLING", adminId, adminNote: note.slice(0, 255) || null, error: null },
    });
    if (!count) return { ok: false, error: "สถานะรายการเปลี่ยนไปแล้ว ลองใหม่อีกครั้ง" };
    await tx.syncJob.updateMany({
      where: { idempotencyKey: CASH_JOB_KEY + id, status: "PENDING" },
      data: { status: "FAILED", lastError: "CANCELLED_BY_ADMIN", lockedAt: null },
    });
    const idempotencyKey = CASH_CANCEL_KEY + id;
    await tx.syncJob.upsert({
      where: { idempotencyKey },
      create: { type: "CANCEL_CASH", idempotencyKey, payload: { ref: id, rathenaAccountId: before.rathenaAccountId, amount: before.cash } },
      update: { status: "PENDING", attempts: 0, lastError: null, lockedAt: null, nextRunAt: new Date() },
    });
    return { ok: true, before, after: await tx.cashPurchase.findUnique({ where: { id } }) };
  });
}
