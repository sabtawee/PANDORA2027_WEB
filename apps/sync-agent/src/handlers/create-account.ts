import {
  GAME_USERNAME_RE,
  SYNC_ERRORS,
  type CreateGameAccountPayload,
  type CreateGameAccountResult,
  type SyncJobDTO,
} from "@pandora/shared";
import type { AgentConfig } from "../env.ts";
import { gameDb } from "../game-db.ts";
import { PermanentError } from "./errors.ts";
import { openPassword, storedPassword } from "./password.ts";
import { readLog, withLock } from "./sync-log.ts";

/** rAthena login.email is VARCHAR(39); "a@a.com" is its own placeholder. */
function gameEmail(email: string) {
  return email && email.length <= 39 ? email : "a@a.com";
}

export async function createGameAccount(job: SyncJobDTO<"CREATE_GAME_ACCOUNT">, cfg: AgentConfig): Promise<CreateGameAccountResult> {
  const p: CreateGameAccountPayload = job.payload;
  // Never trust the payload blindly, even from the web.
  if (!GAME_USERNAME_RE.test(p.username)) throw new PermanentError(`bad username: ${p.username}`);
  if (p.sex !== "M" && p.sex !== "F") throw new PermanentError(`bad sex: ${p.sex}`);
  const email = gameEmail(p.email);

  const conn = await gameDb().getConnection();
  try {
    // One lock for every account insert: userid has no UNIQUE index in rAthena.
    return await withLock(conn, "pandora_sync_login", async () => {
      const log = await readLog(conn, job.idempotencyKey);
      if (log?.account_id) return { accountId: log.account_id };

      const existing: { account_id: number; email: string; sex: string }[] = await conn.query(
        "SELECT account_id, email, sex FROM login WHERE userid = ? LIMIT 1",
        [p.username],
      );
      if (existing[0]) {
        // We started this job before and crashed after inserting: adopt it.
        const ours = log && existing[0].email === email && existing[0].sex === p.sex;
        if (!ours) throw new PermanentError(SYNC_ERRORS.USERNAME_TAKEN);
        await conn.query("UPDATE web_sync_log SET account_id = ? WHERE idempotency_key = ?", [existing[0].account_id, job.idempotencyKey]);
        return { accountId: existing[0].account_id };
      }

      const userPass = storedPassword(openPassword(p.sealedPassword, cfg, SYNC_ERRORS.BAD_PASSWORD), cfg);

      if (!log) {
        await conn.query("INSERT INTO web_sync_log (idempotency_key, job_type, username) VALUES (?, ?, ?)", [
          job.idempotencyKey,
          job.type,
          p.username,
        ]);
      }
      const res = await conn.query("INSERT INTO login (userid, user_pass, sex, email, group_id) VALUES (?, ?, ?, ?, 0)", [
        p.username,
        userPass,
        p.sex,
        email,
      ]);
      const accountId = Number(res.insertId);
      await conn.query("UPDATE web_sync_log SET account_id = ? WHERE idempotency_key = ?", [accountId, job.idempotencyKey]);
      return { accountId };
    });
  } finally {
    conn.release();
  }
}
