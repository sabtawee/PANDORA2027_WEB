import "server-only";
import { WAR_TOP, type WarRankRow, type WarSeasonSnapshot } from "@pandora/shared";
import { z } from "zod";
import { prisma } from "@/core/db/prisma";

const int = z.number().int().min(0);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const warPushSchema = z.object({
  seasons: z
    .array(
      z.object({
        id: int,
        startsOn: day,
        endsOn: day,
        finished: z.boolean(),
        rounds: int,
        rows: z.array(z.object({ guild: z.string().max(30), points: int, ends: int, holds: int })).max(WAR_TOP),
      }),
    )
    .max(60),
});

/** Each season from the agent replaces what the web had for it. */
export async function applyWarSeasons(seasons: WarSeasonSnapshot[]) {
  for (const { id, rows, ...rest } of seasons) {
    const data = { ...rest, rows: rows.map((r) => ({ ...r })) };
    await prisma.warSeason.upsert({ where: { id }, create: { id, ...data }, update: data });
  }
  return { updated: seasons.length };
}

/** Newest first */
export async function warSeasons(): Promise<WarSeasonSnapshot[]> {
  try {
    const seasons = await prisma.warSeason.findMany({ orderBy: { id: "desc" }, take: 50 });
    return seasons.map((s) => ({ id: s.id, startsOn: s.startsOn, endsOn: s.endsOn, finished: s.finished, rounds: s.rounds, rows: s.rows as unknown as WarRankRow[] }));
  } catch {
    return [];
  }
}
