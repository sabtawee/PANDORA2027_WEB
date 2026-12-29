import { WAR_TOP, type WarSeasonSnapshot } from "@pandora/shared";
import { gameDb } from "./game-db.ts";

/** Seasons sent after a start. Later rounds only look at the last two, older seasons never change. */
const FIRST_SEASONS = 20;

/** What the web already has, per season */
const sent = new Map<number, string>();

interface Row {
  season: number;
  guild: string;
  points: number;
  ends: number;
  holds: number;
}

/** The same order as the ranking in the game: F_WarRank in npc/addon/systems/war_season.txt */
async function readSeasons(count: number): Promise<WarSeasonSnapshot[]> {
  const db = gameDb();
  const seasons: { id: number; startsOn: string; endsOn: string; state: number; rounds: number }[] = await db.query(
    `SELECT s.id, DATE_FORMAT(s.starts_on, '%Y-%m-%d') AS startsOn, DATE_FORMAT(s.ends_on - INTERVAL 1 DAY, '%Y-%m-%d') AS endsOn, s.state,
       (SELECT COUNT(*) FROM war_round r WHERE r.season_id = s.id AND r.state = 1) AS rounds
     FROM war_season s ORDER BY s.id DESC LIMIT ?`,
    [count],
  );
  if (!seasons.length) return [];
  const rows: Row[] = await db.query(
    `SELECT r.season_id AS season, COALESCE(MAX(g.name), '?') AS guild, CAST(SUM(p.points) AS SIGNED) AS points,
       CAST(SUM(p.kind = 'end') AS SIGNED) AS ends, CAST(SUM(p.kind = 'hold') AS SIGNED) AS holds
     FROM war_point p JOIN war_round r ON r.id = p.round_id
       LEFT JOIN war_guild g ON g.season_id = r.season_id AND g.guild_id = p.guild_id
     WHERE r.season_id >= ? AND r.state <> 2
     GROUP BY r.season_id, p.guild_id
     ORDER BY r.season_id, SUM(p.points) DESC, SUM(p.kind = 'end') DESC, SUM(p.kind = 'hold') DESC, p.guild_id`,
    [seasons[seasons.length - 1].id],
  );
  return seasons.map((s) => ({
    id: Number(s.id),
    startsOn: s.startsOn,
    endsOn: s.endsOn,
    finished: Number(s.state) === 1,
    rounds: Number(s.rounds),
    rows: rows
      .filter((r) => Number(r.season) === Number(s.id))
      .slice(0, WAR_TOP)
      .map((r) => ({ guild: r.guild, points: Number(r.points), ends: Number(r.ends), holds: Number(r.holds) })),
  }));
}

/** Sends the seasons that changed. `push` throws on failure, so they go again next round. */
export async function syncWar(push: (seasons: WarSeasonSnapshot[]) => Promise<void>): Promise<number> {
  let seasons: WarSeasonSnapshot[];
  try {
    seasons = await readSeasons(sent.size ? 2 : FIRST_SEASONS);
  } catch (err) {
    // The map-server makes the tables; before that there is nothing to send
    if ((err as { errno?: number }).errno === 1146) return 0;
    throw err;
  }
  const changed = seasons.filter((s) => sent.get(s.id) !== JSON.stringify(s));
  if (!changed.length) return 0;
  await push(changed);
  for (const s of changed) sent.set(s.id, JSON.stringify(s));
  return changed.length;
}
