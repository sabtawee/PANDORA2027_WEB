import type { Locale } from "@/core/i18n/routing";
import raw from "./data.json";
import { EN_MISSIONS, EN_REWARD_WORDS, EN_SETS } from "./en";

/**
 * Data of the two player guides. data.json is made from the game server by
 * `npm run guide:build -w web` (scripts/guide/build.mjs): run it again after the
 * missions, rewards or card sets change. Only the English texts live in en.ts.
 */
export type GuideCard = { id: number; name: string };
export type GuideSet = { id: number; title: string; desc: string; cards: GuideCard[]; rewards: string[] };
export type GuideMission = { id: number; name: string; text: string; exp: number; party: boolean };
export type GuideReward = { level: number; item: number; amount: number };
export type MissionTab = "daily" | "weekly" | "season";

export const membership = raw.membership;

const items = raw.items as Record<string, { name: string; image: string | null }>;
export const guideItem = (id: number) => items[String(id)] ?? { name: `#${id}`, image: null };

/** The item a level 50 box holds */
export const boxContent = (id: number) => (membership.boxes as Record<string, number>)[String(id)];

export function getSets(locale: Locale): GuideSet[] {
  if (locale === "th") return raw.sets;
  return raw.sets.map((s) => ({
    ...s,
    title: EN_SETS[s.id]?.[0] ?? s.title,
    desc: EN_SETS[s.id]?.[1] ?? s.desc,
    rewards: s.rewards.map((r) => EN_REWARD_WORDS.reduce((text, [th, en]) => text.replace(th, en), r)),
  }));
}

export function getMissions(tab: MissionTab, locale: Locale): GuideMission[] {
  const list: GuideMission[] = membership.missions[tab];
  return locale === "th" ? list : list.map((m) => ({ ...m, name: EN_MISSIONS[m.id]?.[0] ?? m.name, text: EN_MISSIONS[m.id]?.[1] ?? m.text }));
}

const sum = (list: { exp: number }[]) => list.reduce((n, m) => n + m.exp, 0);
const tickets = (list: GuideReward[]) => list.filter((r) => r.item === membership.ticket).reduce((n, r) => n + r.amount, 0);

/** Numbers the text needs, worked out from the data so they never disagree with the tables. */
export const facts = {
  sets: raw.sets.length,
  cards: new Set(raw.sets.flatMap((s) => s.cards.map((c) => c.id))).size,
  dailyExp: membership.dailyShown * Math.min(...membership.missions.daily.map((m) => m.exp)),
  weeklyExp: sum(membership.missions.weekly),
  seasonExp: sum(membership.missions.season),
  minWeeks: Math.ceil(membership.totalExp / membership.weeklyExpLimit),
  basicTickets: tickets(membership.basic),
  specialTickets: tickets(membership.special),
  keyLevel: membership.basic.find((r) => r.item === membership.key)?.level ?? 0,
};

/** "2026-12-10 10:00" is server time (Thailand) */
export const guideDate = (s: string) => new Date(`${s.replace(" ", "T")}:00+07:00`);
