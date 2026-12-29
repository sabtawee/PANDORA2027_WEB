import "server-only";
import { prisma } from "@/core/db/prisma";

/** Defaults used when a key isn't in the DB yet (or the DB is unreachable at build). */
export const SETTING_DEFAULTS = {
  "site.launch": { cbtAt: null as string | null, obtAt: null as string | null },
  "site.links": { discord: "", facebook: "https://www.facebook.com/NewNormalClassic1", tiktok: "", youtube: "" },
  "site.maintenance": false,
  /** Public pixel / measurement IDs (not secrets). The CAPI token lives in env. */
  tracking: { metaPixelId: "", ga4Id: "", tiktokPixelId: "" },
  /** Prize text shown on the referral leaderboard page */
  leaderboard: { prizeTh: "", prizeEn: "" },
  /** Anti-fraud limits. 0 = off. Net cafés share one IP, so keep this generous. */
  fraud: { maxSignupsPerIp24h: 10 },
  /** Game IDs one web member (Google/Discord login) may create. IDs can be traded, so allow several. */
  gameAccount: { maxPerUser: 10 },
  /** Game ID market. Credits are only spendable on the site (no cash-out). */
  market: {
    /** % of the price kept by the site when a CREDIT sale completes */
    feePercent: 5,
    /** A game ID must be this old before it can be sold */
    minAccountAgeDays: 3,
    /** After buying an ID, wait this long before reselling it */
    resellCooldownDays: 7,
    /** Seller is paid this long after handover; the buyer can report a problem meanwhile */
    payoutHoldHours: 48,
    /** A locked trade is cancelled if both sides haven't confirmed within this time */
    confirmTimeoutHours: 72,
    maxPrice: 1_000_000,
    /** Bank details shown on the top-up page */
    topupInfo: "",
  },
  /** Cash Point packs on /shop. CC = baht × rate. Edited at /admin/shop/cash. */
  "shop.cash": { enabled: true, rate: 10, packs: [100, 300, 500, 1000] as number[] },
  /** Written by the sync API each time the agent polls (not edited by hand). */
  "sync.agent": { lastSeenAt: null as string | null, ip: null as string | null },
  /** Last item_db upload from the agent (PULL_ITEM_DB), for /admin/item-db. Not edited by hand. */
  "itemdb.base": { revision: null as string | null, total: 0, mode: "", pulledAt: null as string | null },
  /** Maps switched off on the world map (/database/world), e.g. areas of a later episode. Edited at /admin/world-map. */
  "worldmap.disabled": [] as string[],
  "modules.enabled": {
    preregister: true,
    quests: true,
    referral: true,
    rewards: false,
    news: false,
    gameAccount: false,
    ranking: false,
    market: false,
    // Monster / item database for signed-in players (/database)
    database: true,
    // Donate packs (/shop): weekly 19 / 49 / 99 credit tiers, delivered by RoDEX
    shop: false,
  },
};

export type SettingKey = keyof typeof SETTING_DEFAULTS;
export type SettingValue<K extends SettingKey> = (typeof SETTING_DEFAULTS)[K];

export async function getSetting<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
  try {
    const row = await prisma.setting.findUnique({ where: { key } });
    if (row) return row.value as SettingValue<K>;
  } catch (err) {
    console.warn(`[settings] could not read "${key}", using default`, (err as Error).message);
  }
  return SETTING_DEFAULTS[key];
}
