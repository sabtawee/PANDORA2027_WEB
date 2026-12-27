import "server-only";
import { PVP_TOP, type PvpRankRow, type PvpWeekSnapshot } from "@pandora/shared";
import { z } from "zod";
import { prisma } from "@/core/db/prisma";

const int = z.number().int().min(0);

export const pvpPushSchema = z.object({
  weeks: z
    .array(
      z.object({
        week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        matches: int,
        rows: z.array(z.object({ name: z.string().max(30), jobId: int, level: int, points: int, wins: int, draws: int, losses: int })).max(PVP_TOP),
      }),
    )
    .max(60),
});

/** Each week from the agent replaces what the web had for it. */
export async function applyPvpWeeks(weeks: PvpWeekSnapshot[]) {
  for (const { week, matches, rows } of weeks) {
    const data = { matches, rows: rows.map((r) => ({ ...r })) };
    await prisma.pvpWeek.upsert({ where: { week }, create: { week, ...data }, update: data });
  }
  return { updated: weeks.length };
}

/** Monday of the current week in Thailand, "2026-12-21" */
export function currentWeek(now = Date.now()) {
  const d = new Date(now + 7 * 3_600_000);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** Weeks with fights, newest first */
export async function pvpWeeks(): Promise<string[]> {
  try {
    return (await prisma.pvpWeek.findMany({ select: { week: true }, orderBy: { week: "desc" }, take: 26 })).map((w) => w.week);
  } catch {
    return [];
  }
}

export async function pvpRanking(week: string): Promise<{ matches: number; rows: PvpRankRow[] }> {
  try {
    const w = await prisma.pvpWeek.findUnique({ where: { week } });
    return { matches: w?.matches ?? 0, rows: (w?.rows ?? []) as unknown as PvpRankRow[] };
  } catch {
    return { matches: 0, rows: [] };
  }
}
