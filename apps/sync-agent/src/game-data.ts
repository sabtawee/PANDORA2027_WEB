import { createHash } from "node:crypto";
import type { GameAccountSnapshot, GameCharacterSnapshot, GameItemLocation, GameItemSnapshot } from "@pandora/shared";
import { gameDb } from "./game-db.ts";

const CHUNK = 100;
/** Accounts per POST: with items a snapshot can be a few thousand rows. */
const PUSH_BATCH = 20;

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

const ITEM_COLS = `nameid, amount, equip, identify, refine, attribute, card0, card1, card2, card3,
  option_id0, option_val0, option_parm0, option_id1, option_val1, option_parm1, option_id2, option_val2, option_parm2,
  option_id3, option_val3, option_parm3, option_id4, option_val4, option_parm4, expire_time, bound, enchantgrade`;

type ItemRow = Record<string, number>;

function toItem(r: ItemRow, location: GameItemLocation, charId: number | null): GameItemSnapshot {
  const options = [0, 1, 2, 3, 4]
    .map((i) => ({ id: r[`option_id${i}`], value: r[`option_val${i}`], param: r[`option_parm${i}`] }))
    .filter((o) => o.id !== 0);
  return {
    location,
    charId,
    itemId: r.nameid,
    amount: r.amount,
    equip: r.equip,
    identify: r.identify > 0,
    refine: r.refine,
    attribute: r.attribute,
    cards: [r.card0, r.card1, r.card2, r.card3],
    options,
    enchantGrade: r.enchantgrade ?? 0,
    bound: r.bound,
    expireTime: r.expire_time,
  };
}

/** Inventory + cart of every character, and Kafra storage, grouped by account id. */
async function readItems(accountIds: number[], chars: { char_id: number; account_id: number }[]): Promise<Map<number, GameItemSnapshot[]>> {
  const db = gameDb();
  const out = new Map<number, GameItemSnapshot[]>();
  const add = (accountId: number, item: GameItemSnapshot) => {
    const list = out.get(accountId) ?? [];
    list.push(item);
    out.set(accountId, list);
  };
  const accountOf = new Map(chars.map((c) => [c.char_id, c.account_id]));
  const charIds = [...accountOf.keys()];
  if (charIds.length) {
    for (const [table, location] of [["inventory", "INVENTORY"], ["cart_inventory", "CART"]] as const) {
      const rows: (ItemRow & { char_id: number })[] = await db.query(`SELECT char_id, ${ITEM_COLS} FROM ${table} WHERE char_id IN (?) ORDER BY id`, [charIds]);
      for (const r of rows) add(accountOf.get(r.char_id)!, toItem(r, location, r.char_id));
    }
  }
  const rows: (ItemRow & { account_id: number })[] = await db.query(`SELECT account_id, ${ITEM_COLS} FROM storage WHERE account_id IN (?) ORDER BY id`, [accountIds]);
  for (const r of rows) add(r.account_id, toItem(r, "STORAGE", null));
  return out;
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
    const items = await readItems(ids, chars);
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
        items: items.get(a.account_id) ?? [],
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
  for (let i = 0; i < changed.length; i += PUSH_BATCH) {
    const batch = changed.slice(i, i + PUSH_BATCH);
    await push(batch);
    for (const s of batch) sentHash.set(s.accountId, hashOf(s));
  }
  return changed.length;
}
