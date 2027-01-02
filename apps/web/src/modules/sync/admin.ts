import "server-only";
import type { SyncJobType } from "@pandora/shared";
import { CHANGE_PASSWORD_KEY, onPasswordJobFailed } from "@/modules/game-account/password-change";
import { prisma } from "@/core/db/prisma";
import { getSetting } from "@/core/settings";
import type { Prisma, SyncJob, SyncJobStatus } from "@/generated/prisma/client";
import { onTradeJobFailed, tradeIdOf } from "@/modules/market/service";
import { cashJobBlocked, onCashJobFailed, onCashJobRetry } from "@/modules/cash/service";
import { onShopJobFailed, onShopJobRetry, shopJobBlocked } from "@/modules/shop/service";
import { linkIdOf, onFailed, scrub } from "./service";

/** The agent polls every few seconds; quiet for longer than this = offline. */
const AGENT_ONLINE_MS = 60_000;

export async function agentStatus() {
  const seen = await getSetting("sync.agent");
  const lastSeenAt = seen.lastSeenAt ? new Date(seen.lastSeenAt) : null;
  return {
    lastSeenAt,
    ip: seen.ip,
    online: !!lastSeenAt && Date.now() - lastSeenAt.getTime() < AGENT_ONLINE_MS,
    configured: Boolean(process.env.SYNC_SECRET && process.env.SYNC_AGENT_PUBLIC_KEY),
  };
}

/** Who/what a job is about, for display: the game ID, or the rAthena account id. */
export function jobTarget(job: Pick<SyncJob, "type" | "payload">): string {
  const p = (job.payload ?? {}) as Record<string, unknown>;
  if (typeof p.username === "string") return p.username;
  if (typeof p.rathenaAccountId === "number") return typeof p.charId === "number" ? `account #${p.rathenaAccountId} · char #${p.charId}` : `account #${p.rathenaAccountId}`;
  if (typeof p.releaseId === "number") return `${job.type === "APPLY_ITEM_COLLECTION" ? "item collection" : "item db"} #${p.releaseId}`;
  return "-";
}

/** A job whose sealed password was already wiped (cancelled) can't run again. */
export function canRetry(job: Pick<SyncJob, "type" | "status" | "payload">) {
  if (job.status === "DONE") return false;
  const p = (job.payload ?? {}) as Record<string, unknown>;
  return !("sealedPassword" in p) || Boolean(p.sealedPassword);
}

export async function jobCounts() {
  const rows = await prisma.syncJob.groupBy({ by: ["status"], _count: { _all: true } });
  const out: Record<SyncJobStatus, number> = { PENDING: 0, PROCESSING: 0, DONE: 0, FAILED: 0 };
  for (const r of rows) out[r.status] = r._count._all;
  const waitingBackoff = await prisma.syncJob.count({ where: { status: "PENDING", nextRunAt: { gt: new Date() } } });
  return { ...out, waitingBackoff };
}

export async function listJobs(f: { status?: SyncJobStatus; type?: SyncJobType; q?: string; page: number; perPage: number }) {
  const where: Prisma.SyncJobWhereInput = {
    ...(f.status ? { status: f.status } : {}),
    ...(f.type ? { type: f.type } : {}),
    // Jobs are keyed by "create-account:<linkId>"; search by game ID through the link.
    ...(f.q
      ? {
          OR: [
            { id: f.q },
            { idempotencyKey: { contains: f.q } },
            ...(await prisma.gameAccountLink.findMany({ where: { username: { contains: f.q } }, select: { id: true }, take: 50 })).flatMap((l) => [
              { idempotencyKey: `create-account:${l.id}` },
              { idempotencyKey: { startsWith: `${CHANGE_PASSWORD_KEY}${l.id}:` } },
            ]),
          ],
        }
      : {}),
  };
  const [total, jobs] = await Promise.all([
    prisma.syncJob.count({ where }),
    prisma.syncJob.findMany({ where, orderBy: { createdAt: "desc" }, skip: (f.page - 1) * f.perPage, take: f.perPage }),
  ]);
  return { total, jobs, now: Date.now() };
}

export type SyncAdminResult = { ok: true; job: SyncJob; before: SyncJob } | { ok: false; error: string };

/**
 * Run a job again right away: FAILED → PENDING (attempt counter reset),
 * a PENDING job waiting out its backoff → due now, a stuck PROCESSING job →
 * released. Safe to repeat: every agent handler is idempotent.
 */
export async function syncJobNow(id: string): Promise<SyncAdminResult> {
  return prisma.$transaction(async (tx) => {
    const before = await tx.syncJob.findUnique({ where: { id } });
    if (!before) return { ok: false, error: "ไม่พบงานนี้" };
    if (before.status === "DONE") return { ok: false, error: "งานนี้ซิงก์สำเร็จแล้ว" };
    if (!canRetry(before)) return { ok: false, error: before.type === "CHANGE_PASSWORD" ? "งานเปลี่ยนรหัสที่จบแล้วทำซ้ำไม่ได้ ให้ผู้เล่นส่งคำขอใหม่" : "ไม่มีรหัสผ่านแล้ว (งานถูกยกเลิก) ให้ผู้เล่นสร้าง ID ใหม่" };
    const trade = tradeIdOf(before);
    if (trade) {
      const t = await tx.gameAccountTrade.findUnique({ where: { id: trade.tradeId }, select: { status: true } });
      const ok = trade.kind === "lock" ? t?.status === "PENDING_LOCK" : trade.kind === "transfer" ? t?.status === "TRANSFERRING" || t?.status === "FAILED" : true;
      if (!ok) return { ok: false, error: "สถานะรายการซื้อขายไม่ให้ทำงานนี้ซ้ำแล้ว" };
      if (trade.kind === "transfer" && t?.status === "FAILED") {
        await tx.gameAccountTrade.update({ where: { id: trade.tradeId }, data: { status: "TRANSFERRING" } });
      }
    }
    const shopBlock = (await shopJobBlocked(tx, before)) ?? (await cashJobBlocked(tx, before));
    if (shopBlock) return { ok: false, error: shopBlock };
    await onShopJobRetry(tx, before);
    await onCashJobRetry(tx, before);
    const linkId = linkIdOf(before);
    if (linkId && !(await tx.gameAccountLink.findUnique({ where: { id: linkId }, select: { id: true } }))) {
      return { ok: false, error: "ผู้เล่นลบ ID นี้ไปแล้ว ซิงก์ซ้ำไม่ได้" };
    }

    const job = await tx.syncJob.update({
      where: { id },
      data: {
        status: "PENDING",
        nextRunAt: new Date(),
        lockedAt: null,
        ...(before.status === "FAILED" ? { attempts: 0, lastError: null } : {}),
      },
    });
    if (linkId && before.status === "FAILED") {
      await tx.gameAccountLink.updateMany({ where: { id: linkId, status: "FAILED" }, data: { status: "PENDING", error: null } });
    }
    return { ok: true, job, before };
  });
}

/** Stop a job for good. A cancelled game-ID request shows as failed to the player. */
export async function cancelJob(id: string): Promise<SyncAdminResult> {
  return prisma.$transaction(async (tx) => {
    const before = await tx.syncJob.findUnique({ where: { id } });
    if (!before) return { ok: false, error: "ไม่พบงานนี้" };
    if (before.status === "DONE") return { ok: false, error: "งานนี้ซิงก์สำเร็จแล้ว ยกเลิกไม่ได้" };
    if (before.status === "PROCESSING") return { ok: false, error: "agent กำลังทำงานนี้อยู่ รอให้เสร็จก่อน" };
    const job = await tx.syncJob.update({
      where: { id },
      data: { status: "FAILED", lastError: "CANCELLED_BY_ADMIN", lockedAt: null, payload: scrub(before.payload) },
    });
    await onFailed(tx, before, "CANCELLED_BY_ADMIN");
    await onTradeJobFailed(tx, before, "CANCELLED_BY_ADMIN");
    await onShopJobFailed(tx, before, "CANCELLED_BY_ADMIN");
    await onCashJobFailed(tx, before, "CANCELLED_BY_ADMIN");
    await onPasswordJobFailed(tx, before, "CANCELLED_BY_ADMIN");
    return { ok: true, job, before };
  });
}

/** Make every waiting job due now (skips the retry backoff). */
export async function syncAllPendingNow() {
  const { count } = await prisma.syncJob.updateMany({ where: { status: "PENDING", nextRunAt: { gt: new Date() } }, data: { nextRunAt: new Date() } });
  return count;
}

/** Retry every FAILED job that can still run. Returns how many were queued. */
export async function retryAllFailed() {
  const failed = await prisma.syncJob.findMany({ where: { status: "FAILED" }, select: { id: true, type: true, status: true, payload: true, lastError: true } });
  let n = 0;
  for (const j of failed) {
    // Cancelled jobs stay cancelled; a taken game ID won't free itself either.
    if (j.lastError === "CANCELLED_BY_ADMIN" || j.lastError === "USERNAME_TAKEN" || !canRetry(j)) continue;
    if ((await syncJobNow(j.id)).ok) n++;
  }
  return n;
}

/** A member's game IDs, each with the job that creates it (for the admin user page). */
export async function gameAccountsWithJobs(userId: string) {
  const links = await prisma.gameAccountLink.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  const jobs = links.length
    ? await prisma.syncJob.findMany({ where: { idempotencyKey: { in: links.map((l) => `create-account:${l.id}`) } } })
    : [];
  const byKey = new Map(jobs.map((j) => [j.idempotencyKey, j]));
  return links.map((link) => ({ link, job: byKey.get(`create-account:${link.id}`) ?? null }));
}
