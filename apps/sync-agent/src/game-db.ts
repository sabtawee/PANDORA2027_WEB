import mariadb, { type Pool } from "mariadb";
import { requireEnv } from "./env.ts";

/**
 * Connection pool to the rAthena game DB. Only the sync agent opens this —
 * the web app must never connect to the game DB (see docs/PLAN.md §2).
 */
let pool: Pool | undefined;

export function gameDb(): Pool {
  if (!pool) {
    const url = new URL(requireEnv("GAME_DATABASE_URL"));
    pool = mariadb.createPool({
      host: url.hostname,
      port: Number(url.port) || 3306,
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: url.pathname.replace(/^\//, ""),
      connectionLimit: 5,
      // rAthena columns are small ints; return plain numbers, not BigInt.
      bigIntAsNumber: true,
      insertIdAsNumber: true,
      charset: "utf8mb4",
    });
  }
  return pool;
}

export async function closeGameDb(): Promise<void> {
  await pool?.end();
  pool = undefined;
}
