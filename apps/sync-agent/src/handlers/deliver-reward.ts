import { createHash } from "node:crypto";
import { DELIVER_LIMITS, SYNC_ERRORS, type DeliverRewardResult, type SyncJobDTO } from "@pandora/shared";
import type { PoolConnection } from "mariadb";
import type { AgentConfig } from "../env.ts";
import { gameDb } from "../game-db.ts";
import { PermanentError } from "./errors.ts";
import { withLock } from "./sync-log.ts";

/** Every mail this agent writes goes through one lock, so two agents can't both write the same delivery. */
const MAIL_LOCK = "pandora_sync_mail";

/** rAthena MAIL_TITLE_LENGTH 40 / MAIL_BODY_LENGTH 200 (+ NUL); the table is wider but the client is not. */
const TITLE_MAX = 39;
const BODY_MAX = 199;
const NAME_MAX = 23;

/** rAthena tables and the client are not UTF-8: keep printable ASCII only. */
const ascii = (s: unknown) => (typeof s === "string" ? s.replace(/[^\x20-\x7e]/g, "").replace(/\s+/g, " ").trim() : "");
const isPosInt = (v: unknown, max: number) => Number.isInteger(v) && (v as number) > 0 && (v as number) <= max;

interface Attachment {
  nameid: number;
  amount: number;
}

/**
 * Turn the payload into mails of at most `perMail` attachments. Non-stackable
 * items (equipment, pet eggs) take one attachment per piece.
 */
export function planMails(items: SyncJobDTO<"DELIVER_REWARD">["payload"]["items"], perMail: number): Attachment[][] {
  if (!Array.isArray(items) || !items.length || items.length > DELIVER_LIMITS.maxLines) throw new PermanentError(`${SYNC_ERRORS.BAD_PAYLOAD}: item count`);
  const flat: Attachment[] = [];
  for (const it of items) {
    if (!isPosInt(it?.itemId, 10_000_000) || !isPosInt(it?.amount, DELIVER_LIMITS.maxAmount)) {
      throw new PermanentError(`${SYNC_ERRORS.BAD_PAYLOAD}: item ${JSON.stringify(it)}`);
    }
    if (it.stackable === false) for (let i = 0; i < it.amount; i++) flat.push({ nameid: it.itemId, amount: 1 });
    else flat.push({ nameid: it.itemId, amount: it.amount });
  }
  const mails: Attachment[][] = [];
  for (let i = 0; i < flat.length; i += perMail) mails.push(flat.slice(i, i + perMail));
  if (mails.length > DELIVER_LIMITS.maxMails) throw new PermanentError(`${SYNC_ERRORS.BAD_PAYLOAD}: needs ${mails.length} mails`);
  return mails;
}

/**
 * Send reward items to a character's RoDEX mailbox.
 *
 * rAthena's `mail` tables are usually MyISAM (no transactions), so a retry
 * after a crash must not send twice. Each mail carries a ref tag built from
 * the job key; before writing mail N the agent looks in web_mail_log, then for
 * a mail with that tag, and only inserts what is missing. Attachments are
 * keyed (mail id, index) in rAthena, so INSERT IGNORE fills a half-written mail
 * without duplicating anything.
 */
export async function deliverReward(job: SyncJobDTO<"DELIVER_REWARD">, cfg: AgentConfig): Promise<DeliverRewardResult> {
  const p = job.payload;
  if (!isPosInt(p.rathenaAccountId, 2 ** 31) || !isPosInt(p.charId, 2 ** 31)) throw new PermanentError(`${SYNC_ERRORS.BAD_PAYLOAD}: target`);
  const mails = planMails(p.items, cfg.mailMaxItems);
  const ref = createHash("sha256").update(job.idempotencyKey).digest("hex").slice(0, 10);
  const sender = ascii(p.sender).slice(0, NAME_MAX) || "PANDORA";
  const title = ascii(p.title) || "PANDORA Reward";
  const body = ascii(p.message);

  const conn = await gameDb().getConnection();
  try {
    return await withLock(conn, MAIL_LOCK, async () => {
      const done = new Map<number, number>(
        (await conn.query("SELECT part, mail_id FROM web_mail_log WHERE idempotency_key = ?", [job.idempotencyKey])).map(
          (r: { part: number; mail_id: number }) => [Number(r.part), Number(r.mail_id)],
        ),
      );
      if (done.size < mails.length) await checkCharacter(conn, p.rathenaAccountId, p.charId);

      const mailIds: number[] = [];
      for (let i = 0; i < mails.length; i++) {
        const logged = done.get(i);
        if (logged) {
          mailIds.push(logged);
          continue;
        }
        const tag = `[ref:${ref}-${i + 1}/${mails.length}]`;
        const partTitle = mails.length > 1 ? `${title.slice(0, TITLE_MAX - 8)} (${i + 1}/${mails.length})` : title.slice(0, TITLE_MAX);
        const message = `${body.slice(0, BODY_MAX - tag.length - 1)} ${tag}`.trim();

        // A crash after the mail insert but before the log: find it by its tag instead of writing a second one.
        const [found]: { id: number }[] = await conn.query("SELECT id FROM mail WHERE dest_id = ? AND message LIKE ? LIMIT 1", [p.charId, `%${tag}`]);
        let mailId = found ? Number(found.id) : 0;
        if (!mailId) {
          // dest_name copied in SQL from `char`, so the name's bytes stay exactly as rAthena stored them.
          const res = await conn.query(
            `INSERT INTO mail (send_name, send_id, dest_name, dest_id, title, message, time, status, zeny, type)
             SELECT ?, 0, name, char_id, ?, ?, ?, 0, 0, 0 FROM \`char\` WHERE char_id = ? AND account_id = ?`,
            [sender, partTitle, message, Math.floor(Date.now() / 1000), p.charId, p.rathenaAccountId],
          );
          mailId = Number(res.insertId);
          if (!res.affectedRows || !mailId) throw new PermanentError(SYNC_ERRORS.CHAR_NOT_FOUND);
        }
        for (const [index, a] of mails[i].entries()) {
          await conn.query(
            `INSERT IGNORE INTO mail_attachments (id, \`index\`, nameid, amount, refine, attribute, identify, unique_id, bound, enchantgrade)
             VALUES (?, ?, ?, ?, 0, 0, 1, 0, 0, 0)`,
            [mailId, index, a.nameid, a.amount],
          );
        }
        await conn.query("INSERT INTO web_mail_log (idempotency_key, part, mail_id, char_id) VALUES (?, ?, ?, ?)", [job.idempotencyKey, i, mailId, p.charId]);
        mailIds.push(mailId);
      }
      return { mailIds };
    });
  } finally {
    conn.release();
  }
}

/** The character must still exist on that account and not be waiting for deletion. */
async function checkCharacter(conn: PoolConnection, accountId: number, charId: number) {
  const [c]: { account_id: number; delete_date: number }[] = await conn.query("SELECT account_id, delete_date FROM `char` WHERE char_id = ?", [charId]);
  if (!c || Number(c.account_id) !== accountId || Number(c.delete_date) !== 0) throw new PermanentError(SYNC_ERRORS.CHAR_NOT_FOUND);
}
