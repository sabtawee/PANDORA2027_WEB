import type { Locale } from "@/core/i18n/routing";
import raw from "./data.json";
import jobRaw from "./job-change.json";
import job2Raw from "./job-change-2.json";
import quizRaw from "./job-quiz.json";
import titlesRaw from "./titles.json";
import { EN_MISSIONS, EN_REWARD_WORDS, EN_RUNE_WORDS, EN_SETS } from "./en";

/**
 * Data of the player guides. data.json is made from the game server by
 * `npm run guide:build -w web` (scripts/guide/build.mjs): run it again after the
 * missions, rewards or card sets change. Only the English texts live in en.ts.
 */
export type GuideCard = { id: number; name: string };
export type GuideSet = { id: number; title: string; desc: string; cards: GuideCard[]; rewards: string[] };
export type GuideMission = { id: number; name: string; text: string; exp: number; party: boolean };
export type GuideReward = { level: number; item: number; amount: number };
export type MissionTab = "daily" | "weekly" | "season";

export const membership = raw.membership;

/** First job quests (npc/pre-re/jobs/1-1 of the game server), written by hand. Chances in % */
export const jobChange = jobRaw;
export type JobKey = "swordman" | "mage" | "archer" | "acolyte" | "merchant" | "thief";

/** Second job quests (npc/jobs/2-1), also by hand. The questions and answers are read from the scripts */
export const jobChange2 = job2Raw;
export type Job2Key = keyof typeof job2Raw.gifts;
export const jobQuiz = quizRaw;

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

export type GuideCost = { item: number; amount: number };
export type GuideRuneSet = {
  id: number;
  name: string;
  bonuses: { runes: number; text: string[] }[];
  runes: { id: number; name: string; cost: GuideCost[] }[];
  unlock: GuideCost[];
  upgrades: { from: number; to: number; chance: number; perFail: number; cost: GuideCost[] }[];
  rewards: { slot: number; item: number }[];
};

export function getRuneSets(locale: Locale): GuideRuneSet[] {
  const tidy = (text: string) => {
    const t = text.replace(/ ([+-]) (?=\d)/g, " $1");
    return locale === "th" ? t : EN_RUNE_WORDS.reduce((x, [th, en]) => x.replace(th, en), t);
  };
  return (raw.runes as GuideRuneSet[]).map((s) => ({ ...s, bonuses: s.bonuses.map((b) => ({ ...b, text: b.text.map(tidy) })) }));
}

/** The reward for a complete set sits in the last slot of the client window */
export const LAST_REWARD = 7;

export type GuideGrade = {
  to: string;
  chances: { refine: number; chance: number }[];
  bonus: number;
  catalyst: { item: number; max: number; chance: number };
  normal: GuideCost & { zeny: number };
  safe: GuideCost & { zeny: number; refineLoss: number };
};
export type GuideGradeGear = { type: string; level: number; grades: GuideGrade[] };

export const gradeGear = raw.grade.gear as GuideGradeGear[];

export type GuideGradeGroup = "sword" | "sword2" | "dagger" | "katar" | "axe" | "spear" | "mace" | "staff" | "bow" | "body" | "shield" | "garment" | "shoes" | "head";
/** Items that can be graded. `level` is the weapon level, armor has none. */
export const gradeItems = raw.grade.items as { group: GuideGradeGroup; list: { item: number; slots: number; level?: number }[] }[];

export type GuideStone = { item: number; zeny: number; cost: GuideCost[]; groups: GuideGradeGroup[]; options: { key: string; min: number; max: number; chance: number; text: string }[] };
/** Laphine stones: `groups` are the groups of gradeItems the stone works on */
export const laphineStones = raw.laphine.stones as GuideStone[];

export type GuideHammer = { item: number; zeny: number; cost: GuideCost[]; weapon: GuideCost[]; armor: GuideCost[]; groups: { group: GuideGradeGroup; list: { item: number; from: number; to: number }[] }[] };
/** Item Reform hammers. `from` and `to` are slots, `item` is the finished item */
export const reformHammers = raw.reform.hammers as GuideHammer[];

export type GuidePartyTier = { members: number; exp: number; drop: number };
/** Party Bonus steps, from the smallest party to the biggest */
export const partyTiers = raw.party.tiers as GuidePartyTier[];

/** Party PvP 3v3: times in seconds, cooldown, buff and fight in minutes, exp and drop in % */
export const pvp = raw.pvp;

export type GuideTitle = { name: string; points: number; bonus: number; announce: boolean };
/** Titles of hunters and killers, made by `npm run guide:titles -w web`. Party is the extra % per further member */
export const titles = titlesRaw;

const firstRune = raw.runes[0] as GuideRuneSet;

// Chances, bonuses and ore amounts are the same for all gear, only the Zeny differs
const grades = gradeGear[0].grades;
const topGrade = grades[grades.length - 1];

const sum = (list: { exp: number }[]) => list.reduce((n, m) => n + m.exp, 0);
const tickets = (list: GuideReward[]) => list.filter((r) => r.item === membership.ticket).reduce((n, r) => n + r.amount, 0);

/** Numbers the text needs, worked out from the data so they never disagree with the tables. */
export const facts = {
  sets: raw.sets.length,
  cards: new Set(raw.sets.flatMap((s) => s.cards.map((c) => c.id))).size,
  dailyExp: membership.dailyShown * Math.min(...membership.missions.daily.map((m) => m.exp)),
  weeklyExp: sum(membership.missions.weekly),
  seasonExp: sum(membership.missions.season),
  runeSets: raw.runes.length,
  runes: raw.runes.reduce((n, s) => n + s.runes.length, 0),
  runeMaxUpgrade: Math.max(...firstRune.upgrades.map((u) => u.to)),
  runeSafeUpgrade: Math.max(...firstRune.upgrades.filter((u) => u.chance >= 100).map((u) => u.to)),
  runePerFail: firstRune.upgrades.at(-1)?.perFail ?? 0,
  gradeRefine: grades[0].chances[0].refine,
  gradeLoss: grades[0].safe.refineLoss,
  gradeCrumbs: grades[0].catalyst.max,
  gradeCrumbChance: grades[0].catalyst.chance,
  gradeSafeCost: grades[0].safe.zeny / grades[0].normal.zeny,
  gradeItems: gradeItems.reduce((n, g) => n + g.list.length, 0),
  gradeRefineAtk: raw.grade.refineAtk,
  gradeTop: topGrade.to,
  gradeTopAtk: Math.floor((raw.grade.refineAtk * topGrade.bonus) / 100),
  laphineRefine: raw.laphine.refine,
  reformItems: reformHammers.reduce((n, h) => n + h.groups.reduce((k, g) => k + g.list.length, 0), 0),
  partyMin: partyTiers[0].members,
  partyTopExp: partyTiers[partyTiers.length - 1].exp,
  partyTopDrop: partyTiers[partyTiers.length - 1].drop,
  partyJobs: raw.party.jobs,
  partyLevels: raw.party.levelRange,
  partyIdle: raw.party.idleSeconds / 60,
  minWeeks: Math.ceil(membership.totalExp / membership.weeklyExpLimit),
  basicTickets: tickets(membership.basic),
  specialTickets: tickets(membership.special),
  keyLevel: membership.basic.find((r) => r.item === membership.key)?.level ?? 0,
};

/** "2026-12-10 10:00" is server time (Thailand) */
export const guideDate = (s: string) => new Date(`${s.replace(" ", "T")}:00+07:00`);
