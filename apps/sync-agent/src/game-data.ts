import { createHash } from "node:crypto";
import type { GameAccountSnapshot, GameCharacterSnapshot } from "@pandora/shared";
import { gameDb } from "./game-db.ts";

const CHUNK = 100;

/** What we last sent per account, so unchanged accounts aren't re-sent every minute. */
const sentHash = new Map<number, string>();

const iso = (d: unknown): string | null => (d instanceof Date && !Number.isNaN(d.getTime()) ? d.toISOString() : null);

interface CharRow {
  char_id: number;
  account_id: number;
  char_num: number;
  name: string;
  class: number;
  base_level: number;
  job_level: number;
  zeny: number;
  hp: number;
  max_hp: number;
  sp: number;
  max_sp: number;
  str: number;
  agi: number;
  vit: number;
  int: number;
  dex: number;
  luk: number;
  last_map: string;
  online: number;
  delete_date: number;
  last_login: Date | null;
  guild_name: string | null;
  party_name: string | null;
}

/** Read snapshots for the given rAthena account ids (accounts missing from `login` are skipped). */
export async function readSnapshots(accountIds: number[]): Promise<GameAccountSnapshot[]> {
  const db = gameDb();
  const out: GameAccountSnapshot[] = [];
  for (let i = 0; i < accountIds.length; i += CHUNK) {
    const ids = accountIds.slice(i, i + CHUNK);
    const accounts: { account_id: number; lastlogin: Date | null; logincount: number; state: number; unban_time: number }[] = await db.query(
      "SELECT account_id, lastlogin, logincount, state, unban_time FROM login WHERE account_id IN (?)",
      [ids],
    );
    const chars: CharRow[] = await db.query(
      `SELECT c.char_id, c.account_id, c.char_num, c.name, c.class, c.base_level, c.job_level, c.zeny,
              c.hp, c.max_hp, c.sp, c.max_sp, c.str, c.agi, c.vit, c.\`int\`, c.dex, c.luk,
              c.last_map, c.online, c.delete_date, c.last_login, g.name AS guild_name, p.name AS party_name
         FROM \`char\` c
         LEFT JOIN guild g ON c.guild_id <> 0 AND g.guild_id = c.guild_id
         LEFT JOIN party p ON c.party_id <> 0 AND p.party_id = c.party_id
        WHERE c.account_id IN (?)
        ORDER BY c.char_num`,
      [ids],
    );
    const byAccount = new Map<number, GameCharacterSnapshot[]>();
    for (const c of chars) {
      const list = byAccount.get(c.account_id) ?? [];
      list.push({
        charId: c.char_id,
        slot: c.char_num,
        name: c.name,
        jobId: c.class,
        baseLevel: c.base_level,
        jobLevel: c.job_level,
        zeny: c.zeny,
        hp: c.hp,
        maxHp: c.max_hp,
        sp: c.sp,
        maxSp: c.max_sp,
        str: c.str,
        agi: c.agi,
        vit: c.vit,
        int: c.int,
        dex: c.dex,
        luk: c.luk,
        lastMap: c.last_map,
        online: c.online > 0,
        guildName: c.guild_name,
        partyName: c.party_name,
        lastLogin: iso(c.last_login),
        deleteDate: c.delete_date,
      });
      byAccount.set(c.account_id, list);
    }
    for (const a of accounts) {
      out.push({
        accountId: a.account_id,
        lastLogin: iso(a.lastlogin),
        loginCount: a.logincount,
        state: a.state,
        unbanTime: a.unban_time,
        characters: byAccount.get(a.account_id) ?? [],
      });
    }
  }
  return out;
}

/** Accounts this agent created for web members (the only ones the web cares about). */
async function linkedAccountIds(): Promise<number[]> {
  const rows: { account_id: number }[] = await gameDb().query("SELECT DISTINCT account_id FROM web_sync_log WHERE account_id IS NOT NULL");
  return rows.map((r) => r.account_id);
}

const hashOf = (s: GameAccountSnapshot) => createHash("sha1").update(JSON.stringify(s)).digest("hex");

/**
 * Send every linked account whose data changed since the last successful
 * push. `push` throws on failure, so hashes are only kept for data the web
 * actually stored — failed accounts go again next round.
 */
export async function syncGameData(push: (accounts: GameAccountSnapshot[]) => Promise<void>): Promise<number> {
  const snapshots = await readSnapshots(await linkedAccountIds());
  const changed = snapshots.filter((s) => sentHash.get(s.accountId) !== hashOf(s));
  for (let i = 0; i < changed.length; i += CHUNK) {
    const batch = changed.slice(i, i + CHUNK);
    await push(batch);
    for (const s of batch) sentHash.set(s.accountId, hashOf(s));
  }
  return changed.length;
}
