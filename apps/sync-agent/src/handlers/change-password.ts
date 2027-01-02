import { SYNC_ERRORS, type SyncJobDTO } from "@pandora/shared";
import type { PoolConnection } from "mariadb";
import type { AgentConfig } from "../env.ts";
import { gameDb } from "../game-db.ts";
import { PermanentError } from "./errors.ts";
import { openPassword, passwordMatches, storedPassword } from "./password.ts";
import { readLog, withLock } from "./sync-log.ts";

/**
 * Change a game ID's password after checking the current one.
 *
 * `login` is MyISAM, so a crash can fall between the update and its log row.
 * The log row is therefore written first (account_id empty = started), which
 * lets a retry tell "we already changed it" from "the current password is wrong".
 * Players who are online stay online: rAthena reads the password only at login.
 */
export async function applyPasswordChange(
  conn: Pick<PoolConnection, "query">,
  job: SyncJobDTO<"CHANGE_PASSWORD">,
  cfg: AgentConfig,
): Promise<{ changed: true }> {
  const { rathenaAccountId: id, sealedCurrentPassword, sealedPassword } = job.payload;
  const db = conn as PoolConnection;

  const log = await readLog(db, job.idempotencyKey);
  if (log?.account_id) return { changed: true };

  const [acc]: { user_pass: string }[] = await db.query("SELECT user_pass FROM login WHERE account_id = ? AND sex <> 'S'", [id]);
  if (!acc) throw new PermanentError(SYNC_ERRORS.ACCOUNT_NOT_FOUND);
  // Frozen for a sale: the password belongs to the trade now.
  const [frozen] = await db.query("SELECT account_id FROM web_account_lock WHERE account_id = ?", [id]);
  if (frozen) throw new PermanentError(SYNC_ERRORS.ACCOUNT_LOCKED);

  const next = openPassword(sealedPassword, cfg, SYNC_ERRORS.BAD_PASSWORD);
  const alreadyWritten = Boolean(log) && passwordMatches(next, acc.user_pass, cfg);
  if (!alreadyWritten) {
    const current = openPassword(sealedCurrentPassword, cfg, SYNC_ERRORS.WRONG_PASSWORD);
    if (!passwordMatches(current, acc.user_pass, cfg)) throw new PermanentError(SYNC_ERRORS.WRONG_PASSWORD);
    if (!log) await db.query("INSERT INTO web_sync_log (idempotency_key, job_type) VALUES (?, ?)", [job.idempotencyKey, job.type]);
    await db.query("UPDATE login SET user_pass = ? WHERE account_id = ?", [storedPassword(next, cfg), id]);
  }
  await db.query("UPDATE web_sync_log SET account_id = ? WHERE idempotency_key = ?", [id, job.idempotencyKey]);
  return { changed: true };
}

export async function changePassword(job: SyncJobDTO<"CHANGE_PASSWORD">, cfg: AgentConfig): Promise<{ changed: true }> {
  const conn = await gameDb().getConnection();
  try {
    // Same named lock as account creation and trades: every write to `login` is serialized.
    return await withLock(conn, "pandora_sync_login", () => applyPasswordChange(conn, job, cfg));
  } finally {
    conn.release();
  }
}
