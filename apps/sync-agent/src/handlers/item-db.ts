import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import path from "node:path";
import type { ApplyItemDbResult, SyncJobDTO } from "@pandora/shared";
import { ITEM_DB_WEB_FILE, validateOverride } from "@pandora/shared/item-db";
import yaml from "js-yaml";
import type { AgentConfig } from "../env.ts";
import { gameDb } from "../game-db.ts";
import { importHeader, loadItemDb, releaseOnDisk, renderWebFile, webFileRegistered } from "../item-db.ts";
import { webClient } from "../web-client.ts";
import { PermanentError } from "./errors.ts";

const CHUNK = 400;
const BACKUPS_KEPT = 10;
/** How long APPLY waits for the web_reload NPC to run @reloaditemdb */
const RELOAD_WAIT_MS = 30_000;

function rathenaDir(cfg: AgentConfig): string {
  if (!cfg.rathenaDir) throw new PermanentError("RATHENA_DIR is not set in the sync agent .env");
  if (!existsSync(path.join(cfg.rathenaDir, "db/item_db.yml"))) throw new PermanentError(`RATHENA_DIR has no db/item_db.yml: ${cfg.rathenaDir}`);
  return cfg.rathenaDir;
}

/** Read the server's item_db and upload it to the web in chunks. */
export async function pullItemDb(_job: SyncJobDTO<"PULL_ITEM_DB">, cfg: AgentConfig) {
  const dir = rathenaDir(cfg);
  const { items, revision, files } = loadItemDb(dir, cfg.rathenaMode);
  const list = [...items.values()].sort((a, b) => a.Id - b.Id);
  const web = webClient(cfg);
  const parts = Math.max(1, Math.ceil(list.length / CHUNK));
  for (let part = 0; part < parts; part++) {
    await web.pushItemDb({
      revision,
      part,
      final: part === parts - 1,
      total: list.length,
      mode: cfg.rathenaMode,
      items: list.slice(part * CHUNK, (part + 1) * CHUNK),
    });
  }
  return { items: list.length, revision, files: files.length, registered: webFileRegistered(dir) };
}

/**
 * Replace db/import/item_db_web.yml with this release, then ask the map
 * server to reload. Safe to repeat: the file is rewritten whole, and an
 * older release never overwrites a newer one.
 */
export async function applyItemDb(job: SyncJobDTO<"APPLY_ITEM_DB">, cfg: AgentConfig): Promise<ApplyItemDbResult> {
  const dir = rathenaDir(cfg);
  const { releaseId, entries, reload } = job.payload;
  if (!webFileRegistered(dir)) {
    throw new PermanentError(`${ITEM_DB_WEB_FILE} is not imported: add it to Footer.Imports of db/import/item_db.yml`);
  }
  for (const e of entries) {
    const { Id, ...rest } = e;
    if (!Number.isInteger(Id) || Id <= 0) throw new PermanentError(`bad item Id ${Id}`);
    const errs = validateOverride(rest, false);
    if (errs.length) throw new PermanentError(`item ${Id}: ${errs.join("; ")}`);
  }

  const file = path.join(dir, ITEM_DB_WEB_FILE);
  const old = existsSync(file) ? readFileSync(file, "utf8") : "";
  const onDisk = releaseOnDisk(old);
  if (onDisk > releaseId) return { written: false, skipped: true, entries: entries.length, reload: "not_requested" };

  const text = renderWebFile(releaseId, importHeader(dir), entries);
  // Must read back to exactly what we meant to write (catches YAML escaping bugs).
  const back = (yaml.load(text) as { Body?: unknown[] } | null)?.Body ?? [];
  const want = [...entries].sort((a, b) => a.Id - b.Id);
  if (!isDeepStrictEqual(JSON.parse(JSON.stringify(back)), JSON.parse(JSON.stringify(want)))) {
    throw new PermanentError("generated YAML does not read back the same; nothing written");
  }

  if (onDisk !== releaseId) {
    if (old) backup(dir, file, onDisk);
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, text, "utf8");
    renameSync(tmp, file);
  }

  if (reload !== "now") return { written: true, entries: entries.length, reload: "not_requested" };
  return { written: true, entries: entries.length, reload: await requestReload(job.idempotencyKey) };
}

function backup(dir: string, file: string, release: number) {
  const bdir = path.join(dir, "db/import/.item_db_web_backup");
  mkdirSync(bdir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  copyFileSync(file, path.join(bdir, `${stamp}_r${release}.yml`));
  const all = readdirSync(bdir).filter((f) => f.endsWith(".yml")).sort();
  for (const f of all.slice(0, Math.max(0, all.length - BACKUPS_KEPT))) rmSync(path.join(bdir, f));
}

/** Queue a reload for the web_reload NPC and wait a little for it to run. */
async function requestReload(key: string): Promise<"done" | "pending"> {
  const db = gameDb();
  await db.query("INSERT IGNORE INTO web_reload_request (kind, ref) VALUES ('itemdb', ?)", [key]);
  const until = Date.now() + RELOAD_WAIT_MS;
  while (Date.now() < until) {
    const [row]: { done_at: Date | null }[] = await db.query("SELECT done_at FROM web_reload_request WHERE ref = ?", [key]);
    if (row?.done_at) return "done";
    await new Promise((r) => setTimeout(r, 2000));
  }
  return "pending";
}
