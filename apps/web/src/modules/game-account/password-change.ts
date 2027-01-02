import "server-only";
import { seal } from "@pandora/shared/crypto";
import { requestMeta } from "@/core/admin/request";
import { prisma } from "@/core/db/prisma";
import { rateLimit } from "@/core/security/rate-limit";
import type { Prisma, SyncJob } from "@/generated/prisma/client";
import { enqueueJob } from "@/modules/sync/service";
import { checkPasswordChange, type PasswordChangeInput, type PasswordInputError } from "./password-rules";
import { isGameAccountEnabled } from "./service";

type Tx = Prisma.TransactionClient;

/** Jobs are keyed "change-password:<GameAccountLink.id>:<AuditLog.id of the request>". */
export const CHANGE_PASSWORD_KEY = "change-password:";

/** AuditLog.action values. Every try ends in `changed` or `rejected`; one that reaches the game starts with `requested`. */
export const PASSWORD_AUDIT = {
  requested: "game-password.requested",
  changed: "game-password.changed",
  rejected: "game-password.rejected",
} as const;

export type ChangePasswordError = PasswordInputError | "disabled" | "notFound" | "banned" | "inTrade" | "pending" | "rate";

const MIN = 60_000;

/**
 * Queue a CHANGE_PASSWORD job for one of the member's own game IDs. Both
 * passwords are sealed for the agent here; the agent checks the current one.
 * Every try is written to the audit log, without any password.
 */
export async function requestPasswordChange(
  userId: string,
  linkId: string,
  input: PasswordChangeInput,
): Promise<{ ok: true } | { ok: false; error: ChangePasswordError }> {
  const meta = await requestMeta();
  // Owner is part of the lookup: someone else's ID looks exactly like one that does not exist.
  const link = await prisma.gameAccountLink.findFirst({ where: { id: linkId, userId } });
  // For the log only: staff should see whose ID somebody tried to change.
  const logged = link ?? (await prisma.gameAccountLink.findUnique({ where: { id: linkId }, select: { username: true, rathenaAccountId: true } }));

  const entry = (action: string, data: Record<string, string | number | null>) => ({
    actorId: userId,
    op: "SECURITY" as const,
    action,
    entity: "game-account",
    target: (logged?.username ?? linkId).slice(0, 120),
    data: { linkId: linkId.slice(0, 64), accountId: logged?.rathenaAccountId ?? null, ...data },
    ...meta,
  });
  const reject = async (error: ChangePasswordError) => {
    await prisma.auditLog.create({ data: entry(PASSWORD_AUDIT.rejected, { reason: error }) });
    return { ok: false as const, error };
  };

  // The current password can be guessed here, so there is a daily cap on top of the short one.
  const short = rateLimit(`game-password:${userId}`, 5, 10 * MIN);
  if (!short.ok || !rateLimit(`game-password-day:${userId}`, 20, 24 * 60 * MIN).ok) {
    // One log row per window is enough; otherwise a script could fill the table.
    return rateLimit(`game-password-log:${userId}`, 1, 10 * MIN).ok ? reject("rate") : { ok: false, error: "rate" };
  }

  const publicKey = process.env.SYNC_AGENT_PUBLIC_KEY;
  if (!publicKey || !(await isGameAccountEnabled())) return reject("disabled");
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { status: true } });
  if (user.status !== "ACTIVE") return reject("banned");
  if (!link || link.status !== "ACTIVE" || !link.rathenaAccountId) return reject("notFound");
  const invalid = checkPasswordChange(input, link.username);
  if (invalid) return reject(invalid);

  const accountId = link.rathenaAccountId;
  const sealedCurrentPassword = seal(input.current, publicKey);
  const sealedPassword = seal(input.password, publicKey);

  const error = await prisma.$transaction(async (tx): Promise<ChangePasswordError | null> => {
    // Takes the row lock, so two requests at once can't both get past the pending check.
    const { count } = await tx.gameAccountLink.updateMany({
      where: { id: link.id, userId, status: "ACTIVE", activeTradeId: null },
      data: { updatedAt: new Date() },
    });
    if (!count) return "inTrade";
    const waiting = await tx.syncJob.count({
      where: { idempotencyKey: { startsWith: `${CHANGE_PASSWORD_KEY}${link.id}:` }, status: { in: ["PENDING", "PROCESSING"] } },
    });
    if (waiting) return "pending";
    const log = await tx.auditLog.create({ data: entry(PASSWORD_AUDIT.requested, {}) });
    await enqueueJob(tx, "CHANGE_PASSWORD", `${CHANGE_PASSWORD_KEY}${link.id}:${log.id}`, {
      rathenaAccountId: accountId,
      sealedCurrentPassword,
      sealedPassword,
    });
    return null;
  });
  return error ? reject(error) : { ok: true };
}

/** Write how a request ended, with the player, IP and browser of the request (the agent made this call, not the player). */
async function logOutcome(tx: Tx, job: SyncJob, action: string, reason?: string) {
  if (job.type !== "CHANGE_PASSWORD" || !job.idempotencyKey.startsWith(CHANGE_PASSWORD_KEY)) return;
  const requestId = job.idempotencyKey.split(":")[2] ?? "";
  const request = await tx.auditLog.findUnique({ where: { id: requestId } });
  if (!request) return;
  await tx.auditLog.create({
    data: {
      actorId: request.actorId,
      op: "SECURITY",
      action,
      entity: request.entity,
      target: request.target,
      data: { ...(request.data as Prisma.JsonObject), requestId, ...(reason ? { reason: reason.slice(0, 255) } : {}) },
      ip: request.ip,
      userAgent: request.userAgent,
    },
  });
}

export const onPasswordJobDone = (tx: Tx, job: SyncJob) => logOutcome(tx, job, PASSWORD_AUDIT.changed);
export const onPasswordJobFailed = (tx: Tx, job: SyncJob, error: string) => logOutcome(tx, job, PASSWORD_AUDIT.rejected, error);

/** How long the page keeps showing how the last change went. */
const SHOW_RESULT_MS = 30 * MIN;

export type PasswordChangeState = "pending" | "done" | "wrong" | "failed";

/** The latest change of one game ID, for its owner's page. */
export async function passwordChangeState(linkId: string): Promise<PasswordChangeState | null> {
  const job = await prisma.syncJob.findFirst({
    where: { idempotencyKey: { startsWith: `${CHANGE_PASSWORD_KEY}${linkId}:` } },
    orderBy: { createdAt: "desc" },
    select: { status: true, lastError: true, updatedAt: true },
  });
  if (!job) return null;
  if (job.status === "PENDING" || job.status === "PROCESSING") return "pending";
  if (Date.now() - job.updatedAt.getTime() > SHOW_RESULT_MS) return null;
  if (job.status === "DONE") return "done";
  return job.lastError === "WRONG_PASSWORD" ? "wrong" : "failed";
}
