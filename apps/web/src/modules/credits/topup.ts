import "server-only";
import { prisma } from "@/core/db/prisma";
import { MediaError } from "@/core/media/storage";
import { savePrivateImage } from "@/core/media/private";
import { applyCredit } from "./service";

export const TOPUP_MIN = 10;
export const TOPUP_MAX = 100_000;
const MAX_PENDING = 3;

export type TopupError = "amount" | "slip" | "pending";

export async function requestTopup(userId: string, input: { amount: number; reference: string; slip: FormDataEntryValue | null }) {
  if (!Number.isInteger(input.amount) || input.amount < TOPUP_MIN || input.amount > TOPUP_MAX) return { ok: false as const, error: "amount" as TopupError };
  if ((await prisma.creditTopup.count({ where: { userId, status: "PENDING" } })) >= MAX_PENDING) return { ok: false as const, error: "pending" as TopupError };
  let slipKey: string;
  try {
    slipKey = await savePrivateImage(input.slip, "slips");
  } catch (err) {
    if (err instanceof MediaError) return { ok: false as const, error: "slip" as TopupError };
    throw err;
  }
  await prisma.creditTopup.create({ data: { userId, amount: input.amount, reference: input.reference.slice(0, 200) || null, slipKey } });
  return { ok: true as const };
}

export function myTopups(userId: string) {
  return prisma.creditTopup.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 20 });
}

/** Approve once: the status check inside the transaction stops a double credit. */
export async function decideTopup(adminId: string, id: string, approve: boolean, note: string, amountOverride?: number) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.creditTopup.findUnique({ where: { id } });
    if (!before || before.status !== "PENDING") return { ok: false as const, error: "รายการนี้ถูกตัดสินไปแล้ว" };
    const amount = amountOverride ?? before.amount;
    const { count } = await tx.creditTopup.updateMany({
      where: { id, status: "PENDING" },
      data: { status: approve ? "APPROVED" : "REJECTED", adminId, adminNote: note.slice(0, 255) || null, decidedAt: new Date(), amount },
    });
    if (!count) return { ok: false as const, error: "รายการนี้ถูกตัดสินไปแล้ว" };
    if (approve) await applyCredit(tx, { userId: before.userId, amount, reason: "TOPUP", topupId: id, adminId, note: note || undefined });
    const after = await tx.creditTopup.findUniqueOrThrow({ where: { id } });
    return { ok: true as const, before, after };
  });
}
