import "server-only";
import { prisma } from "@/core/db/prisma";
import type { Prisma, ShopPurchaseStatus } from "@/generated/prisma/client";
import { applyCredit } from "@/modules/credits/service";
import { scrub } from "@/modules/sync/service";

export async function listPurchases(f: { status?: ShopPurchaseStatus; q?: string; period?: string; page: number; perPage: number }) {
  const q = f.q?.trim();
  const where: Prisma.ShopPurchaseWhereInput = {
    ...(f.status ? { status: f.status } : {}),
    ...(f.period ? { periodKey: f.period } : {}),
    ...(q
      ? {
          OR: [
            { id: q },
            { gameUsername: { contains: q } },
            { charName: { contains: q } },
            { user: { email: { contains: q } } },
            ...(/^\d+$/.test(q) ? [{ rathenaAccountId: Number(q) }, { charId: Number(q) }] : []),
          ],
        }
      : {}),
  };
  const [total, rows, sums] = await Promise.all([
    prisma.shopPurchase.count({ where }),
    prisma.shopPurchase.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (f.page - 1) * f.perPage,
      take: f.perPage,
      include: { user: { select: { id: true, name: true, email: true } }, pack: { select: { title: true } } },
    }),
    prisma.shopPurchase.groupBy({ by: ["status"], where, _count: { _all: true }, _sum: { price: true } }),
  ]);
  const jobs = rows.length ? await prisma.syncJob.findMany({ where: { idempotencyKey: { in: rows.map((r) => r.jobKey) } } }) : [];
  const jobByKey = new Map(jobs.map((j) => [j.idempotencyKey, j]));
  return { total, rows: rows.map((r) => ({ ...r, job: jobByKey.get(r.jobKey) ?? null })), sums };
}

export type RefundResult = { ok: true; before: unknown; after: unknown } | { ok: false; error: string };

/**
 * Give the credits back for a pack that was not delivered, and free the slot
 * so that game ID can buy the tier again this period.
 *
 * Only while the delivery job is waiting or failed: never while the agent is
 * running it (it may be writing the mail right now) and never once it is done.
 * The job is stopped in the same transaction, and a refunded purchase blocks
 * every later retry (see shopJobBlocked), so items and credits can't both go out.
 */
export async function refundPurchase(adminId: string, purchaseId: string, note: string): Promise<RefundResult> {
  return prisma.$transaction(async (tx) => {
    const p = await tx.shopPurchase.findUnique({ where: { id: purchaseId } });
    if (!p) return { ok: false, error: "ไม่พบรายการ" };
    if (p.status === "REFUNDED") return { ok: false, error: "คืนเครดิตไปแล้ว" };
    if (p.status === "DELIVERED") return { ok: false, error: "ส่งของเข้าเกมแล้ว คืนเครดิตไม่ได้ (ถ้าจำเป็นให้ปรับเครดิตเองที่หน้าเติมเครดิต)" };

    const job = await tx.syncJob.findUnique({ where: { idempotencyKey: p.jobKey } });
    if (job?.status === "DONE") return { ok: false, error: "agent ส่งของสำเร็จแล้ว คืนเครดิตไม่ได้" };
    if (job?.status === "PROCESSING") return { ok: false, error: "agent กำลังส่งของรายการนี้อยู่ รอสักครู่แล้วลองใหม่" };
    if (job) {
      const { count } = await tx.syncJob.updateMany({
        where: { id: job.id, status: { in: ["PENDING", "FAILED"] } },
        data: { status: "FAILED", lastError: "CANCELLED_BY_ADMIN", lockedAt: null, payload: scrub(job.payload) },
      });
      if (!count) return { ok: false, error: "สถานะงานส่งของเปลี่ยนไปแล้ว ลองใหม่อีกครั้ง" };
    }

    const { count } = await tx.shopPurchase.updateMany({
      where: { id: p.id, status: { in: ["DELIVERING", "FAILED"] } },
      data: { status: "REFUNDED", slotKey: null, refundedAt: new Date(), adminId, adminNote: note.slice(0, 255) || null },
    });
    if (!count) return { ok: false, error: "สถานะรายการเปลี่ยนไปแล้ว ลองใหม่อีกครั้ง" };
    await applyCredit(tx, { userId: p.userId, amount: p.price, reason: "SHOP_REFUND", purchaseId: p.id, adminId, note: note || "คืนเครดิตแพ็ก" });
    const after = await tx.shopPurchase.findUnique({ where: { id: p.id } });
    return { ok: true, before: p, after };
  });
}
