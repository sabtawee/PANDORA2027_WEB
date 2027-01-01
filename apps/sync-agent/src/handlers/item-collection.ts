import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { ApplyItemCollectionResult, SyncJobDTO } from "@pandora/shared";
import { ITEM_COL_LIMITS, validateItemSet } from "@pandora/shared/item-collection";
import type { AgentConfig } from "../env.ts";
import { gameDb } from "../game-db.ts";
import { PermanentError } from "./errors.ts";

/** The map server looks for a new release every 2 seconds */
const RELOAD_WAIT_MS = 20_000;
const MAX_PICTURE = 200_000;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** rAthena counts weight in tenths */
const gameValue = (bonus: string, value: number) => (bonus === "bAddMaxWeight" ? value * 10 : value);

/**
 * Replace the sets of the in-game item book. All tables change in one transaction together with the
 * release number, so the map server never loads half a release. Safe to repeat.
 */
export async function applyItemCollection(job: SyncJobDTO<"APPLY_ITEM_COLLECTION">, cfg: AgentConfig): Promise<ApplyItemCollectionResult> {
  const { releaseId, sets, pictures } = job.payload;
  if (!Number.isInteger(releaseId) || releaseId <= 0 || !Array.isArray(sets) || sets.length > ITEM_COL_LIMITS.sets) throw new PermanentError("bad item collection payload");
  if (new Set(sets.map((s) => s.id)).size !== sets.length) throw new PermanentError("the same set twice");
  for (const s of sets) {
    const errs = Number.isInteger(s.id) && s.id > 0 && Number.isInteger(s.sort) ? validateItemSet(s) : ["bad id"];
    if (errs.length) throw new PermanentError(`set ${s.id}: ${errs.join("; ")}`);
  }

  // First the pictures: the window asks for them as soon as the release is live
  const missingPictures = await copyPictures(cfg, sets.flatMap((s) => s.items.map((i) => i.itemId)), pictures ?? {});

  const conn = await gameDb().getConnection();
  try {
    await conn.beginTransaction();
    await conn.query("INSERT IGNORE INTO itemcol_release (id) VALUES (1)");
    const [row]: { release: number }[] = await conn.query("SELECT `release` FROM itemcol_release WHERE id = 1 FOR UPDATE");
    if (Number(row.release) > releaseId) {
      await conn.rollback();
      return { written: false, skipped: true, sets: sets.length, reload: "not_requested", problems: [], missingPictures };
    }
    for (const t of ["itemcol_set", "itemcol_item", "itemcol_reward"]) await conn.query(`DELETE FROM ${t}`);
    for (const s of sets) {
      await conn.query("INSERT INTO itemcol_set (set_id, sort, enabled, title, description) VALUES (?, ?, ?, ?, ?)", [s.id, s.sort, s.enabled ? 1 : 0, s.title, s.description]);
      for (const [i, it] of s.items.entries()) await conn.query("INSERT INTO itemcol_item (set_id, slot, item_id, amount) VALUES (?, ?, ?, ?)", [s.id, i + 1, it.itemId, it.amount]);
      for (const r of s.rewards) await conn.query("INSERT INTO itemcol_reward (set_id, bonus, param, value) VALUES (?, ?, ?, ?)", [s.id, r.bonus, r.param, gameValue(r.bonus, r.value)]);
    }
    // applied = 0: a repeated release is loaded again too
    await conn.query("UPDATE itemcol_release SET `release` = ?, applied = 0, report = NULL WHERE id = 1", [releaseId]);
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    if ((err as { code?: string }).code === "ER_NO_SUCH_TABLE") throw new PermanentError("the game DB has no itemcol_* tables: import sql-files/pandora/item_collection.sql");
    throw err;
  } finally {
    await conn.release();
  }

  const end = Date.now() + RELOAD_WAIT_MS;
  while (Date.now() < end) {
    await new Promise((r) => setTimeout(r, 500));
    const [now]: { applied: number; report: string | null }[] = await gameDb().query("SELECT applied, report FROM itemcol_release WHERE id = 1");
    if (Number(now?.applied) >= releaseId) return { written: true, sets: sets.length, reload: "done", problems: (now.report ?? "").split("\n").filter(Boolean), missingPictures };
  }
  return { written: true, sets: sets.length, reload: "pending", problems: [], missingPictures };
}

/** Copy item pictures from the web to web_ui/cardcol/item/<id>.png of the game. Returns how many are missing. */
async function copyPictures(cfg: AgentConfig, ids: number[], keys: Record<string, string>): Promise<number> {
  const page = cfg.rathenaDir && path.join(cfg.rathenaDir, "web_ui/cardcol");
  const unique = [...new Set(ids)];
  if (!page || !existsSync(page)) return unique.length;
  const dir = path.join(page, "item");
  mkdirSync(dir, { recursive: true });
  let missing = 0;
  const copy = async (id: number) => {
    const file = path.join(dir, `${id}.png`);
    try {
      const key = keys[id];
      if (!key || !/^[0-9a-f]{16}$/.test(key)) throw new Error("no picture");
      const res = await fetch(`${cfg.webUrl}/item-img/collection/${key}.png`, { signal: AbortSignal.timeout(10_000) });
      const body = Buffer.from(await res.arrayBuffer());
      if (!res.ok || body.length > MAX_PICTURE || !body.subarray(0, 8).equals(PNG)) throw new Error("bad picture");
      writeFileSync(`${file}.tmp`, body);
      renameSync(`${file}.tmp`, file);
    } catch {
      if (!existsSync(file)) missing++;
    }
  };
  for (let i = 0; i < unique.length; i += 8) await Promise.all(unique.slice(i, i + 8).map(copy));
  return missing;
}
