import "server-only";
import {
  SYNC_JOB_TYPES,
  type CreateGameAccountResult,
  type SyncJobAck,
  type SyncJobDTO,
  type SyncJobPayloadMap,
  type SyncJobType,
} from "@pandora/shared";
import { prisma } from "@/core/db/prisma";
import type { Prisma, SyncJob } from "@/generated/prisma/client";
import { onPasswordJobDone, onPasswordJobFailed } from "@/modules/game-account/password-change";
import { onTradeJobDone, onTradeJobFailed, shouldAbandonJob } from "@/modules/market/service";
import { cashJobBlocked, onCashJobDone, onCashJobFailed } from "@/modules/cash/service";
import { onShopJobDone, onShopJobFailed, shopJobBlocked } from "@/modules/shop/service";

/** Give up after this many attempts; an admin can retry by hand later. */
export const MAX_ATTEMPTS = 8;
/** A job claimed but not acked within this time is handed out again. */
const LEASE_MS = 5 * 60_000;

type Tx = Prisma.TransactionClient;

/** Add a job to the outbox. Call inside the same transaction as the change that needs it. */
export async function enqueueJob<T extends SyncJobType>(tx: Tx, type: T, idempotencyKey: string, payload: SyncJobPayloadMap[T]) {
  return tx.syncJob.upsert({
    where: { idempotencyKey },
    create: { type, idempotencyKey, payload: payload as unknown as Prisma.InputJsonValue },
    update: {},
  });
}

export function parseTypes(raw: string | null): SyncJobType[] {
  if (!raw) return [...SYNC_JOB_TYPES];
  const wanted = raw.split(",").map((s) => s.trim());
  return SYNC_JOB_TYPES.filter((t) => wanted.includes(t));
}

/**
 * Hand out up to `limit` due jobs to the agent and lease them. Each job is
 * claimed with a conditional update, so two agents never get the same job.
 */
/** Remember when the agent last polled, for the admin Sync page. Written at most every 15 s. */
const g = globalThis as unknown as { __pandoraAgentSeen?: number };
export async function recordAgentHeartbeat(ip: string | null) {
  const now = Date.now();
  if (g.__pandoraAgentSeen && now - g.__pandoraAgentSeen < 15_000) return;
  g.__pandoraAgentSeen = now;
  const value = { lastSeenAt: new Date(now).toISOString(), ip };
  await prisma.setting.upsert({ where: { key: "sync.agent" }, update: { value }, create: { key: "sync.agent", value } });
}

export async function claimJobs(types: SyncJobType[], limit: number): Promise<SyncJobDTO[]> {
  if (!types.length) return [];
  const now = new Date();
  const staleBefore = new Date(now.getTime() - LEASE_MS);
  const due = { type: { in: types }, OR: [{ status: "PENDING" as const, nextRunAt: { lte: now } }, { status: "PROCESSING" as const, lockedAt: { lt: staleBefore } }] };

  const candidates = await prisma.syncJob.findMany({ where: due, orderBy: { createdAt: "asc" }, take: limit, select: { id: true } });
  const claimed: SyncJobDTO[] = [];
  for (const { id } of candidates) {
    const { count } = await prisma.syncJob.updateMany({
      where: { id, ...due },
      data: { status: "PROCESSING", lockedAt: now, attempts: { increment: 1 } },
    });
    if (!count) continue;
    const job = await prisma.syncJob.findUniqueOrThrow({ where: { id } });
    claimed.push({
      id: job.id,
      type: job.type,
      idempotencyKey: job.idempotencyKey,
      payload: job.payload as unknown as SyncJobPayloadMap[SyncJobType],
      attempts: job.attempts,
      createdAt: job.createdAt.toISOString(),
    });
  }
  return claimed;
}

/** 30 s, 1 min, 2 min … capped at 1 h. */
function backoffMs(attempts: number) {
  return Math.min(30_000 * 2 ** Math.max(0, attempts - 1), 60 * 60_000);
}

/**
 * Drop secrets from a job that will never run again (DONE or cancelled).
 * A FAILED job keeps its sealed password so an admin can retry it; only the
 * agent's private key can open it anyway. Password changes are the exception:
 * run later, one could undo a newer password, so they are scrubbed on failure too.
 */
export function scrub(payload: Prisma.JsonValue): Prisma.InputJsonValue {
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    return Object.fromEntries(Object.entries(payload).map(([k, v]) => [k, k.startsWith("sealed") ? "" : v])) as Prisma.InputJsonObject;
  }
  return payload as Prisma.InputJsonValue;
}

export type AckOutcome = "ok" | "not_found" | "not_processing";

export async function ackJob(id: string, ack: SyncJobAck): Promise<AckOutcome> {
  return prisma.$transaction(async (tx) => {
    const job = await tx.syncJob.findUnique({ where: { id } });
    if (!job) return "not_found";
    // A late ack for a job that was already finished is harmless: ignore it.
    if (job.status !== "PROCESSING") return "not_processing";

    if (ack.status === "DONE") {
      await tx.syncJob.update({
        where: { id },
        data: {
          status: "DONE",
          doneAt: new Date(),
          lockedAt: null,
          lastError: null,
          result: (ack.result ?? {}) as Prisma.InputJsonValue,
          payload: scrub(job.payload),
        },
      });
      await onDone(tx, job, ack.result);
      await onTradeJobDone(tx, job, ack.result);
      await onShopJobDone(tx, job);
      await onCashJobDone(tx, job);
      await onPasswordJobDone(tx, job);
      return "ok";
    }

    const giveUp = ack.retry === false || job.attempts >= MAX_ATTEMPTS || (await shouldAbandonJob(tx, job)) || Boolean((await shopJobBlocked(tx, job)) ?? (await cashJobBlocked(tx, job)));
    const error = (ack.error ?? "unknown error").slice(0, 2000);
    await tx.syncJob.update({
      where: { id },
      data: giveUp
        ? { status: "FAILED", lockedAt: null, lastError: error, ...(job.type === "CHANGE_PASSWORD" ? { payload: scrub(job.payload) } : {}) }
        : { status: "PENDING", lockedAt: null, lastError: error, nextRunAt: new Date(Date.now() + backoffMs(job.attempts)) },
    });
    if (giveUp) {
      await onFailed(tx, job, error);
      await onTradeJobFailed(tx, job, error);
      await onShopJobFailed(tx, job, error);
      await onCashJobFailed(tx, job, error);
      await onPasswordJobFailed(tx, job, error);
    }
    return "ok";
  });
}

// ───────────── Side effects on the web DB once the game side is done ─────────────

/** CREATE_GAME_ACCOUNT jobs are keyed "create-account:<GameAccountLink.id>". */
export const CREATE_ACCOUNT_KEY = "create-account:";
export function linkIdOf(job: Pick<SyncJob, "type" | "idempotencyKey">): string | null {
  return job.type === "CREATE_GAME_ACCOUNT" && job.idempotencyKey.startsWith(CREATE_ACCOUNT_KEY)
    ? job.idempotencyKey.slice(CREATE_ACCOUNT_KEY.length)
    : null;
}

/*
 * Links are matched by id and username together, never by username alone: if
 * a player deletes a failed ID and someone else later takes that name, an old
 * job must not touch the new owner's link.
 */
async function onDone(tx: Tx, job: SyncJob, result?: Record<string, unknown>) {
  const linkId = linkIdOf(job);
  if (linkId) {
    const p = job.payload as unknown as SyncJobPayloadMap["CREATE_GAME_ACCOUNT"];
    const accountId = Number((result as unknown as CreateGameAccountResult | undefined)?.accountId);
    if (!Number.isInteger(accountId) || accountId <= 0) throw new Error("CREATE_GAME_ACCOUNT ack has no accountId");
    // updateMany: if the player deleted the link meanwhile, the game account still exists — nothing to update here.
    await tx.gameAccountLink.updateMany({
      where: { id: linkId, username: p.username },
      data: { status: "ACTIVE", rathenaAccountId: accountId, error: null },
    });
  }
}

export async function onFailed(tx: Tx, job: SyncJob, error: string) {
  const linkId = linkIdOf(job);
  if (linkId) {
    await tx.gameAccountLink.updateMany({ where: { id: linkId, status: { not: "ACTIVE" } }, data: { status: "FAILED", error: error.slice(0, 255) } });
  }
}
