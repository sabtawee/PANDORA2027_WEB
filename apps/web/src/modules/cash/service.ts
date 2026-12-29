import "server-only";
import { randomUUID } from "node:crypto";
import { CASH_MAX } from "@pandora/shared";
import { z } from "zod";
import { prisma } from "@/core/db/prisma";
import { getSetting, SETTING_DEFAULTS } from "@/core/settings";
import { Prisma, type SyncJob } from "@/generated/prisma/client";
import { applyCredit, InsufficientCredits } from "@/modules/credits/service";
import { isShopEnabled, ShopError } from "@/modules/shop/service";
import { enqueueJob } from "@/modules/sync/service";

type Tx = Prisma.TransactionClient;

/** DELIVER_CASH / CANCEL_CASH jobs are keyed by CashPurchase.id. */
export const CASH_JOB_KEY = "cash:";
export const CASH_CANCEL_KEY = "cash-cancel:";

const fail = (code: string): never => {
  throw new ShopError(code);
};

export async function cashSettings() {
  return { ...SETTING_DEFAULTS["shop.cash"], ...(await getSetting("shop.cash")) };
}

export interface CashPack {
  baht: number;
  cash: number;
}

/** Packs on sale, or [] when CC sales are off. */
export async function cashPacks(): Promise<CashPack[]> {
  const cfg = await cashSettings();
  if (!cfg.enabled || !(await isShopEnabled())) return [];
  return cfg.packs.map((baht) => ({ baht, cash: baht * cfg.rate }));
}

/** Game IDs that can receive CC: no character is needed, the points belong to the ID. */
export function cashAccounts(userId: string) {
  return prisma.gameAccountLink.findMany({
    where: { userId, status: "ACTIVE", rathenaAccountId: { not: null }, activeTradeId: null, gameState: 0 },
    orderBy: { createdAt: "asc" },
    select: { id: true, username: true },
  });
}

export function myCashPurchases(userId: string, take = 30) {
  return prisma.cashPurchase.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take });
}

export interface BuyCashInput {
  baht: number;
  /** CC the buyer saw on the page */
  cash: number;
  linkId: string;
  /** Made once per rendered form */
  formKey: string;
  ip?: string | null;
}

/**
 * Take the credits and queue the CC for one game ID, in one transaction.
 * The amount comes from the settings, never from the form; `cash` only stops
 * a purchase when the rate changed after the page was opened. The unique
 * formKey makes a double click or the back button buy once.
 */
export async function buyCash(userId: string, input: BuyCashInput) {
  const packs = await cashPacks();
  if (!packs.length) fail("disabled");
  const pack = packs.find((p) => p.baht === input.baht);
  if (!pack) fail("notOnSale");
  if (pack!.cash !== input.cash) fail("changed");
  if (!z.uuid().safeParse(input.formKey).success) fail("form");
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { status: true } });
  if (user?.status !== "ACTIVE") fail("banned");

  const id = randomUUID();
  try {
    return await prisma.$transaction(async (tx) => {
      const link = await tx.gameAccountLink.findFirst({ where: { id: input.linkId, userId } });
      if (!link || link.status !== "ACTIVE" || !link.rathenaAccountId) return fail("account");
      if (link.activeTradeId) fail("inTrade");
      if (link.gameState !== 0) fail("gameBanned");
      const purchase = await tx.cashPurchase.create({
        data: {
          id,
          userId,
          linkId: link.id,
          rathenaAccountId: link.rathenaAccountId,
          gameUsername: link.username,
          price: pack!.baht,
          cash: pack!.cash,
          formKey: `${userId}:${input.formKey}`,
          ip: input.ip?.slice(0, 45) ?? null,
        },
      });
      await applyCredit(tx, {
        userId,
        amount: -pack!.baht,
        reason: "CASH_PURCHASE",
        purchaseId: id,
        note: `${pack!.cash.toLocaleString("en-US")} CC → ${link.username}`,
      });
      await enqueueJob(tx, "DELIVER_CASH", CASH_JOB_KEY + id, { ref: id, rathenaAccountId: link.rathenaAccountId, amount: pack!.cash });
      return purchase;
    });
  } catch (err) {
    if (err instanceof InsufficientCredits) fail("credits");
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") fail("twice");
    throw err;
  }
}

// ───────────────────────────── Agent results ─────────────────────────────

function purchaseOf(job: Pick<SyncJob, "type" | "idempotencyKey">) {
  if (job.type === "DELIVER_CASH" && job.idempotencyKey.startsWith(CASH_JOB_KEY)) return { kind: "deliver" as const, id: job.idempotencyKey.slice(CASH_JOB_KEY.length) };
  if (job.type === "CANCEL_CASH" && job.idempotencyKey.startsWith(CASH_CANCEL_KEY)) return { kind: "cancel" as const, id: job.idempotencyKey.slice(CASH_CANCEL_KEY.length) };
  return null;
}

export async function onCashJobDone(tx: Tx, job: SyncJob) {
  const p = purchaseOf(job);
  if (!p) return;
  if (p.kind === "deliver") {
    await tx.cashPurchase.updateMany({ where: { id: p.id, status: { in: ["SENDING", "FAILED"] } }, data: { status: "WAITING", error: null } });
    return;
  }
  // The game can no longer pay this row, so the credits may go back. The status check makes it once.
  const { count } = await tx.cashPurchase.updateMany({
    where: { id: p.id, status: "CANCELLING" },
    data: { status: "REFUNDED", refundedAt: new Date(), error: null },
  });
  if (!count) return;
  const row = await tx.cashPurchase.findUniqueOrThrow({ where: { id: p.id } });
  await applyCredit(tx, {
    userId: row.userId,
    amount: row.price,
    reason: "CASH_REFUND",
    purchaseId: row.id,
    adminId: row.adminId ?? undefined,
    note: row.adminNote || `คืนเครดิต ${row.cash.toLocaleString("en-US")} CC`,
  });
}

export async function onCashJobFailed(tx: Tx, job: SyncJob, error: string) {
  const p = purchaseOf(job);
  if (!p) return;
  const data = { error: error.slice(0, 255) };
  if (p.kind === "deliver") {
    await tx.cashPurchase.updateMany({ where: { id: p.id, status: "SENDING" }, data: { status: "FAILED", ...data } });
    return;
  }
  // The refund did not happen: show the state from before it.
  const deliver = await tx.syncJob.findUnique({ where: { idempotencyKey: CASH_JOB_KEY + p.id }, select: { status: true } });
  await tx.cashPurchase.updateMany({ where: { id: p.id, status: "CANCELLING" }, data: { status: deliver?.status === "DONE" ? "WAITING" : "FAILED", ...data } });
}

/** Reason this job must not run (again), or null. */
export async function cashJobBlocked(tx: Tx, job: Pick<SyncJob, "type" | "idempotencyKey">): Promise<string | null> {
  const p = purchaseOf(job);
  if (!p) return null;
  const row = await tx.cashPurchase.findUnique({ where: { id: p.id }, select: { status: true } });
  if (!row) return "ไม่พบรายการซื้อ CC ของงานนี้";
  if (row.status === "REFUNDED") return "รายการนี้คืนเครดิตไปแล้ว";
  if (row.status === "DELIVERED") return "CC ของรายการนี้เข้าเกมแล้ว";
  if (p.kind === "deliver" && row.status === "CANCELLING") return "รายการนี้กำลังคืนเครดิต";
  return null;
}

/** Retry from the admin pages. */
export async function onCashJobRetry(tx: Tx, job: Pick<SyncJob, "type" | "idempotencyKey">) {
  const p = purchaseOf(job);
  if (!p) return;
  if (p.kind === "deliver") await tx.cashPurchase.updateMany({ where: { id: p.id, status: "FAILED" }, data: { status: "SENDING", error: null } });
  else await tx.cashPurchase.updateMany({ where: { id: p.id, status: { in: ["WAITING", "FAILED"] } }, data: { status: "CANCELLING", error: null } });
}

export const cashPushSchema = z.object({
  paid: z.array(z.object({ ref: z.string().min(1).max(64), paidAt: z.number().int().min(0) })).max(CASH_MAX.push),
});

/** The game paid these rows: that is final, whatever the web thought before. */
export async function applyCashPaid(paid: { ref: string; paidAt: number }[]) {
  let updated = 0;
  for (const p of paid) {
    const { count } = await prisma.cashPurchase.updateMany({
      where: { id: p.ref, status: { in: ["SENDING", "WAITING", "FAILED", "CANCELLING"] } },
      data: { status: "DELIVERED", deliveredAt: new Date(p.paidAt * 1000), error: null },
    });
    updated += count;
  }
  return { updated };
}
