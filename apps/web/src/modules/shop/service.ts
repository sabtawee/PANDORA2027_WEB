import "server-only";
import { randomUUID } from "node:crypto";
import { DELIVER_LIMITS, type DeliverRewardPayload } from "@pandora/shared";
import { prisma } from "@/core/db/prisma";
import { pickLocale } from "@/core/i18n/localized";
import { getSetting } from "@/core/settings";
import { Prisma, type ShopPack, type ShopPackTier, type SyncJob } from "@/generated/prisma/client";
import { applyCredit, InsufficientCredits } from "@/modules/credits/service";
import { getItemInfos } from "@/modules/items/catalog";
import type { RewardItem } from "@/modules/rewards/items";
import { enqueueJob } from "@/modules/sync/service";
import { periodWindow } from "./period";

type Tx = Prisma.TransactionClient;

/** DELIVER_REWARD jobs for packs are keyed "shop:<ShopPurchase.id>". */
export const SHOP_JOB_KEY = "shop:";

/** Item types that never stack in rAthena: each piece needs its own mail attachment. */
const NON_STACKABLE = new Set(["Weapon", "Armor", "ShadowGear", "PetEgg", "PetArmor"]);

export async function isShopEnabled() {
  return Boolean((await getSetting("modules.enabled")).shop);
}

/** Player-facing failure: `code` maps to messages shop.err.<code>. */
export class ShopError extends Error {
  constructor(public code: string) {
    super(code);
  }
}
const fail = (code: string): never => {
  throw new ShopError(code);
};

const asItems = (v: unknown): RewardItem[] => (Array.isArray(v) ? (v as RewardItem[]) : []);

/** Pack is on sale right now (switched on and inside its start/end dates). */
export function packOnSale(p: Pick<ShopPack, "isActive" | "startsAt" | "endsAt">, now = new Date()) {
  return p.isActive && (!p.startsAt || p.startsAt <= now) && (!p.endsAt || p.endsAt > now);
}

/** "<tierId>:<period>:<account>": unique in the DB, which is what really enforces "once per game ID". */
const slotKeyOf = (tierId: string, periodKey: string, rathenaAccountId: number) => `${tierId}:${periodKey}:${rathenaAccountId}`;

// ───────────────────────────── Player page ─────────────────────────────

export async function shopPacksOnSale() {
  const packs = await prisma.shopPack.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: { tiers: { where: { isActive: true }, orderBy: { level: "asc" } } },
  });
  return packs.filter((p) => packOnSale(p) && p.tiers.length > 0).map((p) => ({ ...p, window: periodWindow(p.period) }));
}

/**
 * Game IDs the member can buy for, with their characters, and for each pack
 * which tiers each ID already has in the current period.
 */
export async function shopStateForUser(userId: string, packs: Awaited<ReturnType<typeof shopPacksOnSale>>) {
  const links = await prisma.gameAccountLink.findMany({
    where: { userId, status: "ACTIVE", rathenaAccountId: { not: null } },
    orderBy: { createdAt: "asc" },
    include: { characters: { where: { deleteDate: 0 }, orderBy: { slot: "asc" } } },
  });
  const accountIds = links.map((l) => l.rathenaAccountId!);
  const bought = accountIds.length
    ? await prisma.shopPurchase.findMany({
        where: {
          rathenaAccountId: { in: accountIds },
          slotKey: { not: null },
          OR: packs.map((p) => ({ packId: p.id, periodKey: p.window.key })),
        },
        select: { tierId: true, rathenaAccountId: true },
      })
    : [];
  return {
    links,
    /** Set of "<tierId>:<rathenaAccountId>" bought this period */
    bought: new Set(bought.map((b) => `${b.tierId}:${b.rathenaAccountId}`)),
  };
}

export function myPurchases(userId: string, take = 30) {
  return prisma.shopPurchase.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take });
}

// ───────────────────────────── Buy ─────────────────────────────

export interface BuyInput {
  tierId: string;
  linkId: string;
  charId: number;
  ip?: string | null;
}

/**
 * Pay for one tier for one game ID and queue the RoDEX delivery.
 *
 * Guards (each one closes a known way to cheat or double-spend):
 *  - price, items and period come only from the DB / server clock, never the form;
 *  - the game ID must be the member's, active, not banned, not being sold;
 *  - the character must be on that ID and not being deleted (the agent checks again);
 *  - one purchase per tier, per period, per game ID: a UNIQUE key in the DB, so
 *    two clicks or two tabs at once can't both pass, and selling the ID mid-week
 *    doesn't reset it for the new owner;
 *  - credits are taken with a conditional update in the same transaction, so a
 *    failed step never leaves credits taken without a purchase, or the reverse;
 *  - the items are copied into the purchase, so later edits by staff never
 *    change what was already paid for.
 */
export async function buyTier(userId: string, input: BuyInput) {
  if (!(await isShopEnabled())) fail("disabled");
  if (!Number.isInteger(input.charId) || input.charId <= 0) fail("char");

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { status: true } });
  if (user?.status !== "ACTIVE") fail("banned");

  const tier = await prisma.shopPackTier.findUnique({ where: { id: input.tierId }, include: { pack: true } });
  if (!tier || !tier.isActive || !packOnSale(tier.pack)) fail("notOnSale");
  const { pack } = tier!;
  const items = asItems(tier!.items);
  if (!items.length || tier!.price <= 0) fail("notOnSale");

  const link = await prisma.gameAccountLink.findFirst({ where: { id: input.linkId, userId } });
  if (!link || link.status !== "ACTIVE" || !link.rathenaAccountId) fail("account");
  if (link!.activeTradeId) fail("inTrade");
  if (link!.gameState !== 0) fail("gameBanned");
  const char = await prisma.gameCharacter.findFirst({ where: { charId: input.charId, rathenaAccountId: link!.rathenaAccountId! } });
  if (!char || char.deleteDate !== 0) fail("char");

  const infos = await getItemInfos(items.map((i) => i.itemId));
  const payloadItems = items.map((i) => ({ ...i, stackable: !NON_STACKABLE.has(infos.get(i.itemId)?.type ?? "") }));
  if (payloadItems.length > DELIVER_LIMITS.maxLines || payloadItems.some((i) => i.amount < 1 || i.amount > DELIVER_LIMITS.maxAmount)) fail("notOnSale");

  const window = periodWindow(pack.period);
  const accountId = link!.rathenaAccountId!;
  const id = randomUUID();
  const jobKey = SHOP_JOB_KEY + id;
  const title = (tier!.title ?? {}) as Prisma.InputJsonValue;

  try {
    return await prisma.$transaction(async (tx) => {
      // Re-read inside the transaction: the ID may have been listed for sale since.
      const fresh = await tx.gameAccountLink.findFirst({ where: { id: link!.id, userId, status: "ACTIVE", activeTradeId: null, gameState: 0 } });
      if (!fresh) fail("inTrade");

      if (pack.stepUp) {
        const lower = await tx.shopPackTier.findFirst({
          where: { packId: pack.id, isActive: true, level: { lt: tier!.level } },
          orderBy: { level: "desc" },
        });
        if (lower) {
          const has = await tx.shopPurchase.findUnique({ where: { slotKey: slotKeyOf(lower.id, window.key, accountId) }, select: { id: true } });
          if (!has) fail("stepUp");
        }
      }

      const purchase = await tx.shopPurchase.create({
        data: {
          id,
          userId,
          packId: pack.id,
          tierId: tier!.id,
          level: tier!.level,
          periodKey: window.key,
          linkId: link!.id,
          rathenaAccountId: accountId,
          charId: char!.charId,
          charName: char!.name,
          gameUsername: link!.username,
          price: tier!.price,
          title,
          items: items as Prisma.InputJsonValue,
          slotKey: slotKeyOf(tier!.id, window.key, accountId),
          jobKey,
          ip: input.ip?.slice(0, 45) ?? null,
        },
      });
      await applyCredit(tx, {
        userId,
        amount: -tier!.price,
        reason: "SHOP_PURCHASE",
        purchaseId: purchase.id,
        note: `${pickLocale(tier!.title, "th")} → ${link!.username} / ${char!.name}`,
      });
      await enqueueJob(tx, "DELIVER_REWARD", jobKey, deliverPayload(pack, tier!, accountId, char!.charId, payloadItems, window.key));
      return purchase;
    });
  } catch (err) {
    if (err instanceof InsufficientCredits) fail("credits");
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") fail("bought");
    throw err;
  }
}

/** RoDEX text must be ASCII (see DeliverRewardPayload), so the English title is used. */
function deliverPayload(
  pack: ShopPack,
  tier: ShopPackTier,
  rathenaAccountId: number,
  charId: number,
  items: DeliverRewardPayload["items"],
  periodKey: string,
): DeliverRewardPayload {
  const ascii = (s: string) => s.replace(/[^\x20-\x7e]/g, "").trim();
  const packName = ascii(pickLocale(pack.title, "en")) || "Donate Pack";
  const tierName = ascii(pickLocale(tier.title, "en")) || `Tier ${tier.level}`;
  return {
    rathenaAccountId,
    charId,
    sender: "PANDORA",
    title: `${packName} - ${tierName}`.slice(0, 40),
    message: `Thank you for supporting PANDORA-RO! Your ${packName} (${tierName}, ${periodKey}) items are attached.`,
    items,
  };
}

// ───────────────────────────── Agent results (called from the sync ack) ─────────────────────────────

const purchaseIdOf = (job: Pick<SyncJob, "type" | "idempotencyKey">) =>
  job.type === "DELIVER_REWARD" && job.idempotencyKey.startsWith(SHOP_JOB_KEY) ? job.idempotencyKey.slice(SHOP_JOB_KEY.length) : null;

export async function onShopJobDone(tx: Tx, job: SyncJob) {
  const id = purchaseIdOf(job);
  if (!id) return;
  await tx.shopPurchase.updateMany({
    where: { id, status: { in: ["DELIVERING", "FAILED"] } },
    data: { status: "DELIVERED", deliveredAt: new Date(), error: null },
  });
}

export async function onShopJobFailed(tx: Tx, job: SyncJob, error: string) {
  const id = purchaseIdOf(job);
  if (!id) return;
  await tx.shopPurchase.updateMany({ where: { id, status: "DELIVERING" }, data: { status: "FAILED", error: error.slice(0, 255) } });
}

/** A delivery whose purchase was refunded must never run again (from the Sync page or anywhere). */
export async function shopJobBlocked(tx: Tx, job: Pick<SyncJob, "type" | "idempotencyKey">): Promise<string | null> {
  const id = purchaseIdOf(job);
  if (!id) return null;
  const p = await tx.shopPurchase.findUnique({ where: { id }, select: { status: true } });
  if (!p) return "ไม่พบรายการซื้อแพ็กของงานนี้";
  if (p.status === "REFUNDED") return "รายการนี้คืนเครดิตไปแล้ว ส่งของซ้ำไม่ได้";
  return null;
}

/** Retry from the Sync page: the purchase shows as "delivering" again. */
export async function onShopJobRetry(tx: Tx, job: Pick<SyncJob, "type" | "idempotencyKey">) {
  const id = purchaseIdOf(job);
  if (id) await tx.shopPurchase.updateMany({ where: { id, status: "FAILED" }, data: { status: "DELIVERING", error: null } });
}
