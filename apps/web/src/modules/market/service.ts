import "server-only";
import { GAME_PASSWORD_RE, SYNC_ERRORS, type LockAccountResult } from "@pandora/shared";
import { seal } from "@pandora/shared/crypto";
import { prisma } from "@/core/db/prisma";
import { getSetting } from "@/core/settings";
import type { GameAccountTrade, Prisma, SyncJob, TradePayment } from "@/generated/prisma/client";
import { applyCredit, InsufficientCredits } from "@/modules/credits/service";
import { maxGameAccounts } from "@/modules/game-account/service";
import { enqueueJob, scrub } from "@/modules/sync/service";

type Tx = Prisma.TransactionClient;

export const TRADE_KEY = { lock: "trade-lock:", unlock: "trade-unlock:", transfer: "trade-transfer:" } as const;

/** Statuses in which the ID is (or is about to be) frozen in game: every open trade, since listing freezes it. */
const FROZEN = ["PENDING_LOCK", "LISTED", "RESERVED", "LOCKED", "AWAITING_ADMIN", "TRANSFERRING", "FAILED"] as const;
const OPEN = FROZEN;

export async function marketSettings() {
  return { ...(await getSetting("market")) };
}

export async function isMarketEnabled() {
  return (await getSetting("modules.enabled")).market && Boolean(process.env.SYNC_AGENT_PUBLIC_KEY);
}

const DAY = 86_400_000;
const HOUR = 3_600_000;

/** Player-facing failure: `code` maps to messages trade.err.<code>; admin-only failures use Thai text. */
export class TradeError extends Error {
  constructor(
    public code: string,
    public params: Record<string, string | number> = {},
  ) {
    super(code);
  }
}
const fail = (code: string, params?: Record<string, string | number>): never => {
  throw new TradeError(code, params);
};
export const TRADE_ERROR_CODES = [
  "disabled", "price", "currentPassword", "contact", "sellerBanned", "notFound", "inTrade", "gameBanned", "tooNew", "cooldown",
  "buyerNotFound", "self", "buyerBanned", "maxIds", "notListed", "ownListing", "notForYou", "unusable", "taken", "credits",
  "syncNotReady", "newPassword", "mismatch", "cannotConfirm", "changed", "tradeNotFound", "cannotCancel", "disputeClosed",
] as const;

// ───────────────────────────── Seller: list / offer ─────────────────────────────

export interface SellBlock {
  code: "notFound" | "inTrade" | "gameBanned" | "tooNew" | "cooldown";
  params: Record<string, string | number>;
  /** When the ID becomes sellable (tooNew / cooldown) */
  until?: Date;
}

/**
 * Why this ID can't be listed right now, or null if it can. Shared by the
 * listing itself and the UI, so players see the reason before filling a form.
 */
export async function sellBlock(
  link: { id: string; status: string; rathenaAccountId: number | null; activeTradeId: string | null; gameState: number; createdAt: Date } | null,
  cfg?: Awaited<ReturnType<typeof marketSettings>>,
): Promise<SellBlock | null> {
  cfg ??= await marketSettings();
  if (!link || link.status !== "ACTIVE" || !link.rathenaAccountId) return { code: "notFound", params: {} };
  if (link.activeTradeId) return { code: "inTrade", params: {} };
  if (link.gameState !== 0) return { code: "gameBanned", params: {} };
  const ageReady = link.createdAt.getTime() + cfg.minAccountAgeDays * DAY;
  if (Date.now() < ageReady) return { code: "tooNew", params: { days: cfg.minAccountAgeDays }, until: new Date(ageReady) };
  const lastSale = await prisma.gameAccountTrade.findFirst({ where: { linkId: link.id, status: "COMPLETED" }, orderBy: { completedAt: "desc" } });
  if (lastSale?.completedAt) {
    const resellReady = lastSale.completedAt.getTime() + cfg.resellCooldownDays * DAY;
    if (Date.now() < resellReady) return { code: "cooldown", params: { days: cfg.resellCooldownDays }, until: new Date(resellReady) };
  }
  return null;
}

export interface CreateTradeInput {
  linkId: string;
  mode: "MARKET" | "DIRECT";
  payment: TradePayment;
  price: number;
  title?: string;
  description?: string;
  contact?: string;
  /** DIRECT: the buyer's referral code */
  buyerCode?: string;
  /** Seller's current game password: checked by the agent before the ID is frozen */
  currentPassword: string;
}

export async function createTrade(sellerId: string, input: CreateTradeInput): Promise<GameAccountTrade> {
  const publicKey = process.env.SYNC_AGENT_PUBLIC_KEY;
  if (!publicKey || !(await isMarketEnabled())) fail("disabled");
  const cfg = await marketSettings();

  if (!Number.isInteger(input.price) || input.price < (input.mode === "DIRECT" ? 0 : 1) || input.price > cfg.maxPrice) fail("price");
  if (!GAME_PASSWORD_RE.test(input.currentPassword)) fail("currentPassword");
  if (input.payment === "OFFSITE" && !input.contact?.trim()) fail("contact");

  const seller = await prisma.user.findUniqueOrThrow({ where: { id: sellerId }, select: { status: true } });
  if (seller.status !== "ACTIVE") fail("sellerBanned");

  const link = await prisma.gameAccountLink.findFirst({ where: { id: input.linkId, userId: sellerId } });
  const block = await sellBlock(link, cfg);
  if (block) fail(block.code, block.params);

  let buyerId: string | null = null;
  if (input.mode === "DIRECT") {
    const buyer = await prisma.user.findUnique({ where: { referralCode: (input.buyerCode ?? "").trim().toUpperCase() }, select: { id: true, status: true } });
    if (!buyer || buyer.status !== "ACTIVE") fail("buyerNotFound");
    if (buyer!.id === sellerId) fail("self");
    buyerId = buyer!.id;
  }

  // The ID is frozen as soon as it is listed: buyers only ever see an ID nobody can empty.
  // The seller's password goes straight into the lock job (it proves ownership there).
  const sealedProof = seal(input.currentPassword, publicKey!);
  return prisma.$transaction(async (tx) => {
    const trade = await tx.gameAccountTrade.create({
      data: {
        linkId: link!.id,
        sellerId,
        buyerId,
        mode: input.mode,
        payment: input.payment,
        price: input.price,
        title: input.title?.trim().slice(0, 80) || null,
        description: input.description?.trim().slice(0, 2000) || null,
        sellerContact: input.contact?.trim().slice(0, 100) || null,
        status: "PENDING_LOCK",
      },
    });
    // Claim the ID for this trade; a second listing racing us gets count 0.
    const { count } = await tx.gameAccountLink.updateMany({ where: { id: link!.id, activeTradeId: null }, data: { activeTradeId: trade.id } });
    if (!count) fail("inTrade");
    await enqueueJob(tx, "LOCK_ACCOUNT", TRADE_KEY.lock + trade.id, { rathenaAccountId: link!.rathenaAccountId!, sealedPassword: sealedProof });
    return trade;
  });
}

// ───────────────────────────── Buyer: commit ─────────────────────────────

/**
 * The buyer commits on an ID that is already frozen: credits are held
 * (CREDIT). Nothing is handed over until staff approve.
 */
export async function reserveTrade(buyerId: string, tradeId: string, buyerContact?: string): Promise<void> {
  if (!(await isMarketEnabled())) fail("disabled");
  const cfg = await marketSettings();
  const buyer = await prisma.user.findUniqueOrThrow({ where: { id: buyerId }, select: { status: true } });
  if (buyer.status !== "ACTIVE") fail("buyerBanned");
  const owned = await prisma.gameAccountLink.count({ where: { userId: buyerId, status: { not: "FAILED" } } });
  if (owned >= (await maxGameAccounts())) fail("maxIds");

  try {
    await prisma.$transaction(async (tx) => {
      const trade = await tx.gameAccountTrade.findUnique({ where: { id: tradeId }, include: { link: true } });
      if (!trade || trade.status !== "LISTED") fail("notListed");
      if (trade!.sellerId === buyerId) fail("ownListing");
      if (trade!.mode === "DIRECT" && trade!.buyerId !== buyerId) fail("notForYou");
      if (!trade!.lockedAt || !trade!.link.rathenaAccountId) fail("unusable");

      const { count } = await tx.gameAccountTrade.updateMany({
        where: { id: tradeId, status: "LISTED" },
        data: {
          status: "LOCKED",
          buyerId,
          reservedAt: new Date(),
          feePercent: trade!.payment === "CREDIT" ? cfg.feePercent : 0,
          buyerContact: buyerContact?.trim().slice(0, 100) || null,
          // Paying in credits needs no "money received" step from the seller.
          sellerConfirmedAt: trade!.payment === "CREDIT" ? new Date() : null,
        },
      });
      if (!count) fail("taken");
      if (trade!.payment === "CREDIT" && trade!.price > 0) {
        await applyCredit(tx, { userId: buyerId, amount: -trade!.price, reason: "PURCHASE_HOLD", tradeId, note: `ซื้อ ID ${trade!.link.username}` });
      }
    });
  } catch (err) {
    if (err instanceof InsufficientCredits) fail("credits");
    throw err;
  }
}

// ───────────────────────────── Confirmations ─────────────────────────────

/** Buyer accepts the snapshot and picks the ID's new password. */
export async function buyerConfirm(buyerId: string, tradeId: string, newPassword: string, confirm: string) {
  const publicKey = process.env.SYNC_AGENT_PUBLIC_KEY;
  if (!publicKey) fail("syncNotReady");
  if (!GAME_PASSWORD_RE.test(newPassword)) fail("newPassword");
  if (newPassword !== confirm) fail("mismatch");
  const { count } = await prisma.gameAccountTrade.updateMany({
    where: { id: tradeId, buyerId, status: "LOCKED" },
    data: { buyerConfirmedAt: new Date(), sealedNewPassword: seal(newPassword, publicKey!) },
  });
  if (!count) fail("cannotConfirm");
  await advanceIfConfirmed(tradeId);
}

/** OFFSITE: the seller says the money arrived. */
export async function sellerConfirm(sellerId: string, tradeId: string) {
  const { count } = await prisma.gameAccountTrade.updateMany({
    where: { id: tradeId, sellerId, status: "LOCKED", sellerConfirmedAt: null },
    data: { sellerConfirmedAt: new Date() },
  });
  if (!count) fail("cannotConfirm");
  await advanceIfConfirmed(tradeId);
}

async function advanceIfConfirmed(tradeId: string) {
  await prisma.gameAccountTrade.updateMany({
    where: { id: tradeId, status: "LOCKED", buyerConfirmedAt: { not: null }, sellerConfirmedAt: { not: null } },
    data: { status: "AWAITING_ADMIN" },
  });
}

// ───────────────────────────── Cancel / reject ─────────────────────────────

type Actor = "SELLER" | "BUYER" | "ADMIN" | "SYSTEM";

/**
 * End a trade before handover. Returns held credits and, if the ID may have
 * been frozen, queues an unlock (a no-op in game if it never got locked).
 */
async function endTrade(tx: Tx, trade: GameAccountTrade, by: Actor, reason: string, status: "CANCELLED" | "REJECTED", adminId?: string) {
  const { count } = await tx.gameAccountTrade.updateMany({
    where: { id: trade.id, status: trade.status },
    data: {
      status,
      cancelledBy: by,
      cancelReason: reason.slice(0, 255) || null,
      sealedProof: null,
      sealedNewPassword: null,
      ...(adminId ? { adminId, decidedAt: new Date(), adminNote: reason.slice(0, 255) || null } : {}),
    },
  });
  if (!count) fail("changed");
  await tx.gameAccountLink.updateMany({ where: { activeTradeId: trade.id }, data: { activeTradeId: null } });

  if (trade.payment === "CREDIT" && trade.buyerId && trade.price > 0 && holdsCredits(trade.status) && !trade.refundedAt) {
    await applyCredit(tx, { userId: trade.buyerId, amount: trade.price, reason: "REFUND", tradeId: trade.id, note: reason });
    await tx.gameAccountTrade.update({ where: { id: trade.id }, data: { refundedAt: new Date() } });
  }

  if ((FROZEN as readonly string[]).includes(trade.status)) {
    // A lock job still waiting must never run now; one already sent is undone by the unlock (jobs run in order).
    const lockJob = await tx.syncJob.findUnique({ where: { idempotencyKey: TRADE_KEY.lock + trade.id } });
    if (lockJob?.status === "PENDING") {
      await tx.syncJob.update({ where: { id: lockJob.id }, data: { status: "FAILED", lastError: "CANCELLED_BY_ADMIN", payload: scrub(lockJob.payload) } });
    }
    const link = await tx.gameAccountLink.findUniqueOrThrow({ where: { id: trade.linkId } });
    await enqueueJob(tx, "UNLOCK_ACCOUNT", TRADE_KEY.unlock + trade.id, { rathenaAccountId: link.rathenaAccountId! });
  }
}

/** Credits are held from the moment a buyer commits until handover / refund. */
function holdsCredits(status: string) {
  return ["RESERVED", "LOCKED", "AWAITING_ADMIN", "TRANSFERRING", "FAILED"].includes(status);
}

/**
 * A buyer backs out of a market listing: their credits come back and the
 * listing (still frozen) goes back on the market for someone else.
 */
async function releaseBuyer(tx: Tx, trade: GameAccountTrade, reason: string) {
  const { count } = await tx.gameAccountTrade.updateMany({
    where: { id: trade.id, status: trade.status },
    data: {
      status: "LISTED",
      buyerId: null,
      buyerContact: null,
      reservedAt: null,
      buyerConfirmedAt: null,
      sellerConfirmedAt: null,
      sealedNewPassword: null,
      feePercent: 0,
    },
  });
  if (!count) fail("changed");
  if (trade.payment === "CREDIT" && trade.buyerId && trade.price > 0) {
    await applyCredit(tx, { userId: trade.buyerId, amount: trade.price, reason: "REFUND", tradeId: trade.id, note: reason });
  }
}

/**
 * Seller withdraws (any time before staff review: the ID is unfrozen), or the
 * buyer backs out (market: the listing returns; direct offer: it closes).
 */
export async function cancelTradeByUser(userId: string, tradeId: string, reason = "") {
  await prisma.$transaction(async (tx) => {
    const trade = await tx.gameAccountTrade.findUnique({ where: { id: tradeId } });
    if (!trade) fail("tradeNotFound");
    const by: Actor | null = trade!.sellerId === userId ? "SELLER" : trade!.buyerId === userId ? "BUYER" : null;
    if (!by) fail("tradeNotFound");
    if (!["PENDING_LOCK", "LISTED", "LOCKED"].includes(trade!.status)) fail("cannotCancel");
    if (by === "BUYER" && trade!.mode === "MARKET" && trade!.status === "LOCKED") {
      await releaseBuyer(tx, trade!, reason || "ผู้ซื้อยกเลิก");
      return;
    }
    await endTrade(tx, trade!, by!, reason || (by === "SELLER" ? "ผู้ขายยกเลิก" : "ผู้ซื้อยกเลิก"), "CANCELLED");
  });
}

// ───────────────────────────── Staff ─────────────────────────────

export async function approveTrade(adminId: string, tradeId: string, note: string) {
  return prisma.$transaction(async (tx) => {
    const trade = await tx.gameAccountTrade.findUnique({ where: { id: tradeId }, include: { link: true, buyer: { select: { email: true } } } });
    if (!trade || trade.status !== "AWAITING_ADMIN") fail("รายการนี้ไม่ได้รออนุมัติ");
    if (!trade!.sealedNewPassword || !trade!.link.rathenaAccountId) fail("ข้อมูลไม่ครบ");
    const { count } = await tx.gameAccountTrade.updateMany({
      where: { id: tradeId, status: "AWAITING_ADMIN" },
      data: { status: "TRANSFERRING", adminId, adminNote: note.slice(0, 255) || null, decidedAt: new Date(), sealedNewPassword: null },
    });
    if (!count) fail("สถานะรายการเปลี่ยนไปแล้ว");
    await enqueueJob(tx, "TRANSFER_ACCOUNT", TRADE_KEY.transfer + tradeId, {
      rathenaAccountId: trade!.link.rathenaAccountId!,
      sealedPassword: trade!.sealedNewPassword!,
      email: trade!.buyer?.email ?? "",
    });
    return trade!;
  });
}

/** Reject (awaiting approval) or cancel (any open state, including a failed handover). */
export async function rejectTrade(adminId: string, tradeId: string, note: string) {
  return prisma.$transaction(async (tx) => {
    const trade = await tx.gameAccountTrade.findUnique({ where: { id: tradeId } });
    if (!trade || !(OPEN as readonly string[]).includes(trade.status) || trade.status === "TRANSFERRING") fail("ยกเลิกรายการนี้ไม่ได้");
    await endTrade(tx, trade!, "ADMIN", note || "ทีมงานไม่อนุมัติ", trade!.status === "AWAITING_ADMIN" ? "REJECTED" : "CANCELLED", adminId);
    return trade!;
  });
}

/** Buyer reports a problem during the hold window: the seller's payout waits for staff. */
export async function disputeTrade(buyerId: string, tradeId: string, note: string) {
  const { count } = await prisma.gameAccountTrade.updateMany({
    where: { id: tradeId, buyerId, status: "COMPLETED", paidOutAt: null, disputedAt: null, payoutAt: { gt: new Date() } },
    data: { disputedAt: new Date(), disputeNote: note.trim().slice(0, 500) || null },
  });
  if (!count) fail("disputeClosed");
}

/** Staff settle a dispute: pay the seller, or give the buyer their credits back. */
export async function resolveDispute(adminId: string, tradeId: string, decision: "payout" | "refund", note: string) {
  return prisma.$transaction(async (tx) => {
    const trade = await tx.gameAccountTrade.findUnique({ where: { id: tradeId } });
    if (!trade || trade.status !== "COMPLETED" || trade.paidOutAt || trade.refundedAt) fail("รายการนี้จัดการไปแล้ว");
    if (trade!.payment !== "CREDIT" || trade!.price <= 0) fail("รายการนี้ไม่มีเครดิตค้างจ่าย");
    if (decision === "payout") {
      await payout(tx, trade!);
    } else {
      await applyCredit(tx, { userId: trade!.buyerId!, amount: trade!.price, reason: "REFUND", tradeId, adminId, note: note || "ทีมงานคืนเครดิต" });
      await tx.gameAccountTrade.update({ where: { id: tradeId }, data: { refundedAt: new Date(), adminNote: note.slice(0, 255) || null } });
    }
    return trade!;
  });
}

async function payout(tx: Tx, trade: GameAccountTrade) {
  const { count } = await tx.gameAccountTrade.updateMany({ where: { id: trade.id, paidOutAt: null, refundedAt: null }, data: { paidOutAt: new Date() } });
  if (!count) return;
  const net = trade.price - Math.floor((trade.price * trade.feePercent) / 100);
  if (net > 0) await applyCredit(tx, { userId: trade.sellerId, amount: net, reason: "SALE", tradeId: trade.id, note: `ขาย ID (หักค่าธรรมเนียม ${trade.feePercent}%)` });
}

// ───────────────────────────── Agent results (called from the sync ack) ─────────────────────────────

export function tradeIdOf(job: Pick<SyncJob, "idempotencyKey">): { kind: keyof typeof TRADE_KEY; tradeId: string } | null {
  for (const [kind, prefix] of Object.entries(TRADE_KEY) as [keyof typeof TRADE_KEY, string][]) {
    if (job.idempotencyKey.startsWith(prefix)) return { kind, tradeId: job.idempotencyKey.slice(prefix.length) };
  }
  return null;
}

/** A retrying lock for a trade that has since ended must stop (its unlock is already queued). */
export async function shouldAbandonJob(tx: Tx, job: SyncJob): Promise<boolean> {
  const ref = tradeIdOf(job);
  if (ref?.kind !== "lock") return false;
  const trade = await tx.gameAccountTrade.findUnique({ where: { id: ref.tradeId }, select: { status: true } });
  return trade?.status !== "PENDING_LOCK";
}

export async function onTradeJobDone(tx: Tx, job: SyncJob, result?: Record<string, unknown>) {
  const ref = tradeIdOf(job);
  if (!ref) return;
  if (ref.kind === "lock") {
    const r = result as unknown as LockAccountResult | undefined;
    // Frozen: now it goes on the market (or the named buyer can accept the offer).
    await tx.gameAccountTrade.updateMany({
      where: { id: ref.tradeId, status: "PENDING_LOCK" },
      data: { status: "LISTED", lockedAt: new Date(), snapshot: (r ?? {}) as Prisma.InputJsonValue },
    });
  }
  if (ref.kind === "transfer") {
    const trade = await tx.gameAccountTrade.findUnique({ where: { id: ref.tradeId } });
    if (!trade || !["TRANSFERRING", "FAILED"].includes(trade.status) || !trade.buyerId) return;
    const cfg = await marketSettings();
    const credit = trade.payment === "CREDIT" && trade.price > 0;
    await tx.gameAccountTrade.update({
      where: { id: trade.id },
      data: { status: "COMPLETED", completedAt: new Date(), payoutAt: credit ? new Date(Date.now() + cfg.payoutHoldHours * HOUR) : null },
    });
    // The ID now belongs to the buyer on the web too.
    await tx.gameAccountLink.update({ where: { id: trade.linkId }, data: { userId: trade.buyerId, activeTradeId: null } });
  }
}

export async function onTradeJobFailed(tx: Tx, job: SyncJob, error: string) {
  const ref = tradeIdOf(job);
  if (!ref) return;
  const trade = await tx.gameAccountTrade.findUnique({ where: { id: ref.tradeId } });
  if (!trade) return;
  if (ref.kind === "lock" && trade.status === "PENDING_LOCK") {
    const reason =
      error === SYNC_ERRORS.WRONG_PASSWORD
        ? "รหัสผ่านเกมที่ผู้ขายกรอกไม่ถูกต้อง"
        : error === SYNC_ERRORS.ACCOUNT_ONLINE
          ? "ID ยังออนไลน์อยู่นานเกินไป ล็อกไม่สำเร็จ"
          : `ล็อก ID ไม่สำเร็จ (${error})`;
    await endTrade(tx, trade, "SYSTEM", reason, "CANCELLED");
  }
  if (ref.kind === "transfer" && trade.status === "TRANSFERRING") {
    // ID stays frozen; staff retry from the Sync page or cancel the trade (refund + unlock).
    await tx.gameAccountTrade.update({ where: { id: trade.id }, data: { status: "FAILED", adminNote: `ส่งมอบไม่สำเร็จ: ${error}`.slice(0, 255) } });
  }
}

// ───────────────────────────── Housekeeping ─────────────────────────────

const g = globalThis as unknown as { __pandoraMarketTick?: number };

/**
 * Pay sellers whose hold window has passed and expire stale trades. Runs at
 * most once a minute, from the agent poll and from market/admin page loads.
 */
export async function runMarketMaintenance(force = false) {
  const now = Date.now();
  if (!force && g.__pandoraMarketTick && now - g.__pandoraMarketTick < 60_000) return;
  g.__pandoraMarketTick = now;
  const cfg = await marketSettings();

  const due = await prisma.gameAccountTrade.findMany({
    where: { status: "COMPLETED", payment: "CREDIT", paidOutAt: null, refundedAt: null, disputedAt: null, payoutAt: { lte: new Date() } },
    take: 100,
  });
  for (const t of due) await prisma.$transaction((tx) => payout(tx, t));

  // A buyer who never confirms: market listings go back on sale, direct offers close.
  const stale = await prisma.gameAccountTrade.findMany({
    where: {
      OR: [
        { status: "LOCKED", reservedAt: { lt: new Date(now - cfg.confirmTimeoutHours * HOUR) } },
        { status: "LISTED", mode: "DIRECT", createdAt: { lt: new Date(now - 7 * DAY) } },
      ],
    },
    take: 100,
  });
  for (const t of stale) {
    await prisma
      .$transaction((tx) => (t.status === "LOCKED" && t.mode === "MARKET" ? releaseBuyer(tx, t, "หมดเวลายืนยัน") : endTrade(tx, t, "SYSTEM", "หมดเวลายืนยัน", "CANCELLED")))
      .catch(() => {});
  }
}
