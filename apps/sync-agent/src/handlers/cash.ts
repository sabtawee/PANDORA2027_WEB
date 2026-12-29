import { CASH_MAX, SYNC_ERRORS, type CashPayload, type CashPush, type SyncJobDTO } from "@pandora/shared";
import { gameDb } from "../game-db.ts";
import { PermanentError } from "./errors.ts";

/** web_cash_delivery.state, the same numbers as in npc/addon/systems/web_cash.txt */
const WAITING = 0;
const PAID = 1;
const CANCELLED = 2;

function check(p: CashPayload) {
  const posInt = (v: unknown, max: number) => Number.isInteger(v) && (v as number) > 0 && (v as number) <= max;
  if (typeof p?.ref !== "string" || !/^[\w-]{1,64}$/.test(p.ref) || !posInt(p.rathenaAccountId, 2 ** 31 - 1) || !posInt(p.amount, CASH_MAX.amount)) {
    throw new PermanentError(SYNC_ERRORS.BAD_PAYLOAD);
  }
}

async function rowState(ref: string): Promise<number | undefined> {
  const [row]: { state: number }[] = await gameDb().query("SELECT state FROM web_cash_delivery WHERE ref = ?", [ref]);
  return row && Number(row.state);
}

/** Queue the points for the web_cash NPC. The unique ref makes a retry harmless. */
export async function deliverCash(job: SyncJobDTO<"DELIVER_CASH">): Promise<{ queued: true }> {
  const p = job.payload;
  check(p);
  const db = gameDb();
  const [acc] = await db.query("SELECT account_id FROM login WHERE account_id = ?", [p.rathenaAccountId]);
  if (!acc) throw new PermanentError(SYNC_ERRORS.ACCOUNT_NOT_FOUND);
  await db.query("INSERT IGNORE INTO web_cash_delivery (ref, account_id, amount) VALUES (?, ?, ?)", [p.ref, p.rathenaAccountId, p.amount]);
  if ((await rowState(p.ref)) === CANCELLED) throw new PermanentError(SYNC_ERRORS.CANCELLED);
  return { queued: true };
}

/** Drop points that were not paid. Leaves a cancelled row even if none was queued, so a late delivery can't slip in. */
export async function cancelCash(job: SyncJobDTO<"CANCEL_CASH">): Promise<{ cancelled: true }> {
  const p = job.payload;
  check(p);
  const db = gameDb();
  await db.query("INSERT IGNORE INTO web_cash_delivery (ref, account_id, amount, state) VALUES (?, ?, ?, ?)", [p.ref, p.rathenaAccountId, p.amount, CANCELLED]);
  // The NPC claims a row with the same condition, so only one of the two can win.
  await db.query("UPDATE web_cash_delivery SET state = ? WHERE ref = ? AND state = ?", [CANCELLED, p.ref, WAITING]);
  if ((await rowState(p.ref)) !== CANCELLED) throw new PermanentError(SYNC_ERRORS.ALREADY_PAID);
  return { cancelled: true };
}

/** Tell the web which rows the game paid. Marked only after `push` worked, so they go again next round if it fails. */
export async function reportPaidCash(push: (paid: CashPush["paid"]) => Promise<void>): Promise<number> {
  const db = gameDb();
  const rows: { id: number; ref: string; paidAt: number }[] = await db.query(
    "SELECT id, ref, UNIX_TIMESTAMP(paid_at) AS paidAt FROM web_cash_delivery WHERE state = ? AND reported = 0 ORDER BY id LIMIT ?",
    [PAID, CASH_MAX.push],
  );
  if (!rows.length) return 0;
  await push(rows.map((r) => ({ ref: r.ref, paidAt: Math.floor(Number(r.paidAt)) })));
  await db.query("UPDATE web_cash_delivery SET reported = 1 WHERE id IN (?)", [rows.map((r) => r.id)]);
  return rows.length;
}
