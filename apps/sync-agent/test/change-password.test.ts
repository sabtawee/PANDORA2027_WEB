import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import type { SyncJobDTO } from "@pandora/shared";
import { generateAgentKeyPair, seal } from "@pandora/shared/crypto";
import type { AgentConfig } from "../src/env.ts";
import { applyPasswordChange } from "../src/handlers/change-password.ts";
import { PermanentError } from "../src/handlers/errors.ts";

const keys = generateAgentKeyPair();
const cfg = (md5 = false) => ({ privateKey: keys.privateKey, md5Passwords: md5 }) as AgentConfig;
const md5 = (s: string) => createHash("md5").update(s).digest("hex");

const job = (current: string, next: string, key = "change-password:link:log"): SyncJobDTO<"CHANGE_PASSWORD"> => ({
  id: "job",
  type: "CHANGE_PASSWORD",
  idempotencyKey: key,
  payload: { rathenaAccountId: 2000001, sealedCurrentPassword: seal(current, keys.publicKey), sealedPassword: seal(next, keys.publicKey) },
  attempts: 1,
  createdAt: new Date().toISOString(),
});

/** The few statements the handler uses, over one in-memory account. */
function game(pass: string | null, { frozen = false, failOn = "" } = {}) {
  const state = { pass, log: new Map<string, number | null>(), failOn };
  const query = async (sql: string, [a, b]: (string | number)[]) => {
    if (state.failOn && sql.startsWith(state.failOn)) throw new Error("connection lost");
    if (sql.includes("FROM web_sync_log")) return state.log.has(String(a)) ? [{ idempotency_key: a, account_id: state.log.get(String(a)) }] : [];
    if (sql.includes("FROM login")) return state.pass === null ? [] : [{ user_pass: state.pass }];
    if (sql.includes("FROM web_account_lock")) return frozen ? [{ account_id: a }] : [];
    if (sql.startsWith("INSERT INTO web_sync_log")) return void state.log.set(String(a), null);
    if (sql.startsWith("UPDATE login")) return void (state.pass = String(a));
    if (sql.startsWith("UPDATE web_sync_log")) return void state.log.set(String(b), Number(a));
    throw new Error(`unexpected SQL: ${sql}`);
  };
  return { state, conn: { query } as unknown as Parameters<typeof applyPasswordChange>[0] };
}

const permanent = (code: string) => (e: unknown) => e instanceof PermanentError && e.message.startsWith(code);

test("writes the new password when the current one is right", async () => {
  const g = game("oldpass1");
  await applyPasswordChange(g.conn, job("oldpass1", "newpass1"), cfg());
  assert.equal(g.state.pass, "newpass1");
});

test("stores and compares MD5 when rAthena uses it", async () => {
  const g = game(md5("oldpass1"));
  await applyPasswordChange(g.conn, job("oldpass1", "newpass1"), cfg(true));
  assert.equal(g.state.pass, md5("newpass1"));
});

test("a wrong current password changes nothing, even if the new one equals the stored one", async () => {
  const g = game("oldpass1");
  await assert.rejects(applyPasswordChange(g.conn, job("guess123", "newpass1"), cfg()), permanent("WRONG_PASSWORD"));
  await assert.rejects(applyPasswordChange(g.conn, job("guess123", "oldpass1"), cfg()), permanent("WRONG_PASSWORD"));
  assert.equal(g.state.pass, "oldpass1");
  assert.equal(g.state.log.size, 0);
});

test("refuses a missing account, an ID frozen for a sale and a bad new password", async () => {
  await assert.rejects(applyPasswordChange(game(null).conn, job("oldpass1", "newpass1"), cfg()), permanent("ACCOUNT_NOT_FOUND"));
  await assert.rejects(applyPasswordChange(game("oldpass1", { frozen: true }).conn, job("oldpass1", "newpass1"), cfg()), permanent("ACCOUNT_LOCKED"));
  await assert.rejects(applyPasswordChange(game("oldpass1").conn, job("oldpass1", "has space"), cfg()), permanent("BAD_PASSWORD"));
});

test("a retry after a crash between the write and the log finishes the same job", async () => {
  const g = game("oldpass1", { failOn: "UPDATE web_sync_log" });
  await assert.rejects(applyPasswordChange(g.conn, job("oldpass1", "newpass1"), cfg()), /connection lost/);
  assert.equal(g.state.pass, "newpass1");
  g.state.failOn = "";
  assert.deepEqual(await applyPasswordChange(g.conn, job("oldpass1", "newpass1"), cfg()), { changed: true });
});

test("running a finished job again does not undo a newer password", async () => {
  const g = game("oldpass1");
  const first = job("oldpass1", "newpass1", "change-password:link:1");
  await applyPasswordChange(g.conn, first, cfg());
  await applyPasswordChange(g.conn, job("newpass1", "newest12", "change-password:link:2"), cfg());
  await applyPasswordChange(g.conn, first, cfg());
  assert.equal(g.state.pass, "newest12");
});
