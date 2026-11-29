import {
  SYNC_ERRORS,
  type LockAccountResult,
  type SyncJobDTO,
} from "@pandora/shared";
import type { PoolConnection } from "mariadb";
import type { AgentConfig } from "../env.ts";
import { readSnapshots } from "../game-data.ts";
import { gameDb } from "../game-db.ts";
import { PermanentError } from "./errors.ts";
import { openPassword, passwordMatches, storedPassword } from "./password.ts";
import { readLog, withLock } from "./sync-log.ts";

/** Same named lock as account creation: every write to `login` is serialized. */
const LOGIN_LOCK = "pandora_sync_login";

interface LoginRow {
  account_id: number;
  user_pass: string;
  state: number;
  unban_time: number;
}

async function loginRow(conn: PoolConnection, accountId: number): Promise<LoginRow> {
  const rows: LoginRow[] = await conn.query("SELECT account_id, user_pass, state, unban_time FROM login WHERE account_id = ?", [accountId]);
  if (!rows[0]) throw new PermanentError(SYNC_ERRORS.ACCOUNT_NOT_FOUND);
  return rows[0];
}

async function onlineCount(conn: PoolConnection, accountId: number): Promise<number> {
  const [{ n }] = await conn.query("SELECT COUNT(*) AS n FROM `char` WHERE account_id = ? AND online <> 0", [accountId]);
  return Number(n);
}

/**
 * Freeze an ID for a sale. Order matters:
 *  1. check the seller's password (proof of ownership) — before touching anything;
 *  2. block logins (state) and remember the old state/unban_time;
 *  3. if a character is still online, fail *retryably*: the lock stays, so the
 *     player can't log back in, and we try again once they have logged out;
 *  4. read the snapshot while nobody can change it.
 */
export async function lockAccount(job: SyncJobDTO<"LOCK_ACCOUNT">, cfg: AgentConfig): Promise<LockAccountResult> {
  const { rathenaAccountId: id, sealedPassword } = job.payload;
  const conn = await gameDb().getConnection();
  try {
    await withLock(conn, LOGIN_LOCK, async () => {
      const acc = await loginRow(conn, id);
      const [existing]: { lock_key: string }[] = await conn.query("SELECT lock_key FROM web_account_lock WHERE account_id = ?", [id]);
      if (existing && existing.lock_key !== job.idempotencyKey) throw new PermanentError("ALREADY_LOCKED by another trade");
      if (!existing) {
        const password = openPassword(sealedPassword, cfg, SYNC_ERRORS.WRONG_PASSWORD);
        if (!passwordMatches(password, acc.user_pass, cfg)) throw new PermanentError(SYNC_ERRORS.WRONG_PASSWORD);
        await conn.query("INSERT INTO web_account_lock (account_id, prev_state, prev_unban_time, lock_key) VALUES (?, ?, ?, ?)", [
          id,
          acc.state,
          acc.unban_time,
          job.idempotencyKey,
        ]);
        await conn.query("UPDATE login SET state = ? WHERE account_id = ?", [cfg.lockState, id]);
      }
    });
    if ((await onlineCount(conn, id)) > 0) throw new Error(SYNC_ERRORS.ACCOUNT_ONLINE);
  } finally {
    conn.release();
  }

  const [snapshot] = await readSnapshots([id]);
  const [storage] = await gameDb().query("SELECT COUNT(*) AS stacks, COALESCE(SUM(amount), 0) AS items FROM storage WHERE account_id = ?", [id]);
  return { snapshot, storage: { stacks: Number(storage.stacks), items: Number(storage.items) } };
}

/** Put the old state/unban_time back. Safe to repeat; a no-op if the ID isn't locked. */
export async function unlockAccount(job: SyncJobDTO<"UNLOCK_ACCOUNT">): Promise<{ unlocked: boolean }> {
  const id = job.payload.rathenaAccountId;
  const conn = await gameDb().getConnection();
  try {
    return await withLock(conn, LOGIN_LOCK, async () => {
      const [row]: { prev_state: number; prev_unban_time: number }[] = await conn.query(
        "SELECT prev_state, prev_unban_time FROM web_account_lock WHERE account_id = ?",
        [id],
      );
      if (!row) return { unlocked: false };
      await conn.query("UPDATE login SET state = ?, unban_time = ? WHERE account_id = ?", [row.prev_state, row.prev_unban_time, id]);
      await conn.query("DELETE FROM web_account_lock WHERE account_id = ?", [id]);
      return { unlocked: true };
    });
  } finally {
    conn.release();
  }
}

/** rAthena login.email is VARCHAR(39); "a@a.com" is its own placeholder. */
const gameEmail = (email: string) => (email && email.length <= 39 ? email : "a@a.com");

/**
 * Hand a frozen ID to its buyer: the seller's password, PIN, email and web
 * token all stop working. Recorded in web_sync_log so a retry after a crash
 * doesn't need the lock row (which this deletes).
 */
export async function transferAccount(job: SyncJobDTO<"TRANSFER_ACCOUNT">, cfg: AgentConfig): Promise<{ transferred: true }> {
  const { rathenaAccountId: id, sealedPassword, email } = job.payload;
  const conn = await gameDb().getConnection();
  try {
    return await withLock(conn, LOGIN_LOCK, async () => {
      if ((await readLog(conn, job.idempotencyKey))?.account_id) return { transferred: true as const };
      await loginRow(conn, id);
      const [lock]: { prev_state: number; prev_unban_time: number }[] = await conn.query(
        "SELECT prev_state, prev_unban_time FROM web_account_lock WHERE account_id = ?",
        [id],
      );
      // Only a frozen ID can change hands: otherwise the seller may have emptied it.
      if (!lock) throw new PermanentError(SYNC_ERRORS.NOT_LOCKED);
      if ((await onlineCount(conn, id)) > 0) throw new Error(SYNC_ERRORS.ACCOUNT_ONLINE);

      const password = openPassword(sealedPassword, cfg, SYNC_ERRORS.BAD_PASSWORD);
      await conn.query(
        `UPDATE login
            SET user_pass = ?, email = ?, pincode = '', pincode_change = 0,
                web_auth_token = NULL, web_auth_token_enabled = 0,
                state = ?, unban_time = ?
          WHERE account_id = ?`,
        [storedPassword(password, cfg), gameEmail(email), lock.prev_state, lock.prev_unban_time, id],
      );
      await conn.query("DELETE FROM web_account_lock WHERE account_id = ?", [id]);
      await conn.query("INSERT INTO web_sync_log (idempotency_key, job_type, account_id) VALUES (?, ?, ?)", [job.idempotencyKey, job.type, id]);
      return { transferred: true as const };
    });
  } finally {
    conn.release();
  }
}
