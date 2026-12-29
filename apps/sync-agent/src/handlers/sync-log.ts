import type { Pool, PoolConnection } from "mariadb";

/**
 * The agent's own bookkeeping table inside the game DB. rAthena's `login`
 * table is MyISAM (no transactions), so this log is what makes a retried
 * job safe: it records "this job is creating <username>" before the insert.
 */
export async function ensureSyncLog(db: Pool) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS web_sync_log (
      idempotency_key VARCHAR(128) NOT NULL PRIMARY KEY,
      job_type        VARCHAR(32)  NOT NULL,
      username        VARCHAR(23)  NULL,
      account_id      INT UNSIGNED NULL,
      created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY username (username)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  // IDs frozen for a sale, with the values to put back when they are released.
  await db.query(`
    CREATE TABLE IF NOT EXISTS web_account_lock (
      account_id      INT UNSIGNED NOT NULL PRIMARY KEY,
      prev_state      INT UNSIGNED NOT NULL,
      prev_unban_time INT UNSIGNED NOT NULL,
      lock_key        VARCHAR(128) NOT NULL,
      locked_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  // Mails written by DELIVER_REWARD, one row per mail, so a retried job never sends twice.
  await db.query(`
    CREATE TABLE IF NOT EXISTS web_mail_log (
      idempotency_key VARCHAR(128)    NOT NULL,
      part            SMALLINT        NOT NULL,
      mail_id         BIGINT UNSIGNED NOT NULL,
      char_id         INT UNSIGNED    NOT NULL,
      created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (idempotency_key, part),
      KEY char_id (char_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  // Cash Points bought on the web; the web_cash NPC pays them. The same table as in npc/addon/systems/web_cash.txt.
  await db.query(`
    CREATE TABLE IF NOT EXISTS web_cash_delivery (
      id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      ref         VARCHAR(64)  NOT NULL,
      account_id  INT UNSIGNED NOT NULL,
      amount      INT UNSIGNED NOT NULL,
      state       TINYINT      NOT NULL DEFAULT 0,
      reported    TINYINT      NOT NULL DEFAULT 0,
      char_id     INT UNSIGNED NULL,
      cash_before INT          NULL,
      created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      paid_at     DATETIME     NULL,
      UNIQUE KEY ref (ref),
      KEY account (account_id, state),
      KEY pending (state, reported)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  // Reloads asked of the map server; the web_reload NPC (npc/custom/web_reload.txt) runs them.
  await db.query(`
    CREATE TABLE IF NOT EXISTS web_reload_request (
      id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      kind         VARCHAR(16)  NOT NULL,
      ref          VARCHAR(128) NOT NULL,
      requested_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      done_at      DATETIME     NULL,
      UNIQUE KEY ref (ref),
      KEY pending (kind, done_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
}

export interface SyncLogRow {
  idempotency_key: string;
  username: string | null;
  account_id: number | null;
}

export async function readLog(conn: PoolConnection, key: string): Promise<SyncLogRow | undefined> {
  const rows: SyncLogRow[] = await conn.query("SELECT idempotency_key, username, account_id FROM web_sync_log WHERE idempotency_key = ?", [key]);
  return rows[0];
}

/** Serialize work on one resource across agent processes (MariaDB named lock). */
export async function withLock<T>(conn: PoolConnection, name: string, fn: () => Promise<T>): Promise<T> {
  const [{ got }] = await conn.query("SELECT GET_LOCK(?, 10) AS got", [name]);
  if (Number(got) !== 1) throw new Error(`Could not get lock ${name}`);
  try {
    return await fn();
  } finally {
    await conn.query("SELECT RELEASE_LOCK(?)", [name]);
  }
}
