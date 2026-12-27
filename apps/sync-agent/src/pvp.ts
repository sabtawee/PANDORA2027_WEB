import { PVP_TOP, type PvpWeekSnapshot } from "@pandora/shared";
import { gameDb } from "./game-db.ts";

/** Weeks sent after a start. Later rounds only look at this week and the last one, older weeks never change. */
const FIRST_WEEKS = 26;

/** What the web already has, per week */
const sent = new Map<string, string>();

interface Row {
  week: string;
  name: string;
  jobId: number;
  level: number;
  points: number;
  wins: number;
  draws: number;
  losses: number;
}

/** The same order as the ranking in the game: S_Rank in npc/addon/systems/party_pvp3.txt */
async function readWeeks(count: number): Promise<PvpWeekSnapshot[]> {
  const db = gameDb();
  const weeks: { week: string; matches: number }[] = await db.query(
    "SELECT DATE_FORMAT(week, '%Y-%m-%d') AS week, COUNT(*) AS matches FROM pvp3_match WHERE valid = 1 GROUP BY pvp3_match.week ORDER BY pvp3_match.week DESC LIMIT ?",
    [count],
  );
  if (!weeks.length) return [];
  const rows: Row[] = await db.query(
    `SELECT DATE_FORMAT(m.week, '%Y-%m-%d') AS week, MAX(p.name) AS name,
       CAST(SUBSTRING_INDEX(GROUP_CONCAT(p.class ORDER BY m.id DESC), ',', 1) AS UNSIGNED) AS jobId, MAX(p.level) AS level,
       CAST(SUM(p.points) AS SIGNED) AS points, CAST(SUM(p.result = 1) AS SIGNED) AS wins,
       CAST(SUM(p.result = 0) AS SIGNED) AS draws, CAST(SUM(p.result = -1) AS SIGNED) AS losses
     FROM pvp3_player p JOIN pvp3_match m ON m.id = p.match_id
     WHERE m.valid = 1 AND m.week >= ?
     GROUP BY m.week, p.char_id HAVING SUM(p.points) > 0
     ORDER BY m.week, SUM(p.points) DESC, SUM(p.result = 1) / COUNT(*) DESC, SUM(p.result = 1) DESC, MIN(m.id)`,
    [weeks[weeks.length - 1].week],
  );
  return weeks.map((w) => ({
    week: w.week,
    matches: Number(w.matches),
    rows: rows
      .filter((r) => r.week === w.week)
      .slice(0, PVP_TOP)
      .map((r) => ({ name: r.name, jobId: Number(r.jobId), level: Number(r.level), points: Number(r.points), wins: Number(r.wins), draws: Number(r.draws), losses: Number(r.losses) })),
  }));
}

/** Sends the weeks that changed. `push` throws on failure, so they go again next round. */
export async function syncPvp(push: (weeks: PvpWeekSnapshot[]) => Promise<void>): Promise<number> {
  let weeks: PvpWeekSnapshot[];
  try {
    weeks = await readWeeks(sent.size ? 2 : FIRST_WEEKS);
  } catch (err) {
    // The map-server makes the tables; before that there is nothing to send
    if ((err as { errno?: number }).errno === 1146) return 0;
    throw err;
  }
  const changed = weeks.filter((w) => sent.get(w.week) !== JSON.stringify(w));
  if (!changed.length) return 0;
  await push(changed);
  for (const w of changed) sent.set(w.week, JSON.stringify(w));
  return changed.length;
}
