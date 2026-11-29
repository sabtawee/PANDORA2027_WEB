import "server-only";
import { GAME_PASSWORD_RE, GAME_USERNAME_RE } from "@pandora/shared";
import { seal } from "@pandora/shared/crypto";
import { prisma } from "@/core/db/prisma";
import { getSetting } from "@/core/settings";
import { Prisma } from "@/generated/prisma/client";
import { CREATE_ACCOUNT_KEY, enqueueJob, scrub } from "@/modules/sync/service";

/** Game IDs one web member may own (pending + active); set in admin → Settings. */
export async function maxGameAccounts() {
  const v = Number((await getSetting("gameAccount")).maxPerUser);
  return Number.isInteger(v) && v > 0 ? v : 10;
}

export type CreateGameAccountError = "disabled" | "username" | "password" | "mismatch" | "taken" | "limit" | "banned";

export async function isGameAccountEnabled() {
  return (await getSetting("modules.enabled")).gameAccount && Boolean(process.env.SYNC_AGENT_PUBLIC_KEY);
}

/** A member's game IDs with their characters (copied from the game by the sync agent). */
export function listGameAccounts(userId: string) {
  return prisma.gameAccountLink.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    include: { characters: { orderBy: { slot: "asc" } } },
  });
}

export type GameAccountWithCharacters = Awaited<ReturnType<typeof listGameAccounts>>[number];

/**
 * Queue a CREATE_GAME_ACCOUNT job. The password is sealed with the agent's
 * public key right here, so the web DB only ever holds ciphertext.
 */
export async function requestGameAccount(
  userId: string,
  input: { username: string; password: string; confirm: string; sex: "M" | "F" },
): Promise<{ ok: true } | { ok: false; error: CreateGameAccountError }> {
  const publicKey = process.env.SYNC_AGENT_PUBLIC_KEY;
  if (!publicKey || !(await isGameAccountEnabled())) return { ok: false, error: "disabled" };
  if (!GAME_USERNAME_RE.test(input.username)) return { ok: false, error: "username" };
  if (!GAME_PASSWORD_RE.test(input.password)) return { ok: false, error: "password" };
  if (input.password !== input.confirm) return { ok: false, error: "mismatch" };
  // rAthena compares case-insensitively; don't let the password equal the ID.
  if (input.password.toLowerCase() === input.username.toLowerCase()) return { ok: false, error: "password" };

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, status: true } });
  if (user.status !== "ACTIVE") return { ok: false, error: "banned" };

  const sealedPassword = seal(input.password, publicKey);
  const max = await maxGameAccounts();
  try {
    await prisma.$transaction(async (tx) => {
      const owned = await tx.gameAccountLink.count({ where: { userId, status: { not: "FAILED" } } });
      if (owned >= max) throw new LimitError();
      const link = await tx.gameAccountLink.create({ data: { userId, username: input.username } });
      await enqueueJob(tx, "CREATE_GAME_ACCOUNT", `${CREATE_ACCOUNT_KEY}${link.id}`, {
        userId,
        username: input.username,
        sealedPassword,
        email: user.email ?? "",
        sex: input.sex,
      });
    });
  } catch (err) {
    if (err instanceof LimitError) return { ok: false, error: "limit" };
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return { ok: false, error: "taken" };
    throw err;
  }
  return { ok: true };
}

class LimitError extends Error {}

/** A FAILED link only blocks its name; let the owner clear it and try another. */
export async function removeFailedGameAccount(userId: string, linkId: string) {
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.gameAccountLink.deleteMany({ where: { id: linkId, userId, status: "FAILED" } });
    if (!count) return;
    // That job can never run again now; drop its sealed password.
    const job = await tx.syncJob.findUnique({ where: { idempotencyKey: `${CREATE_ACCOUNT_KEY}${linkId}` } });
    if (job && job.status !== "DONE") await tx.syncJob.update({ where: { id: job.id }, data: { status: "FAILED", lockedAt: null, payload: scrub(job.payload) } });
  });
}
