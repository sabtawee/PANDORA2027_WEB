/**
 * Sync agent: polls the web for SyncJobs, applies each to the rAthena DB,
 * then acks the result. Runs on the game server; the game DB never has to
 * accept connections from the web.
 */
import type { SyncJobAck, SyncJobDTO, SyncJobType } from "@pandora/shared";
import { loadConfig } from "./env.ts";
import { closeGameDb, gameDb } from "./game-db.ts";
import { reportPaidCash } from "./handlers/cash.ts";
import { PermanentError } from "./handlers/errors.ts";
import { handlers, supportedTypes } from "./handlers/index.ts";
import { syncGameData } from "./game-data.ts";
import { ensureSyncLog } from "./handlers/sync-log.ts";
import { ensureWebFile } from "./item-db.ts";
import { syncPvp } from "./pvp.ts";
import { syncWar } from "./war.ts";
import { webClient } from "./web-client.ts";

const BATCH = 10;
const cfg = loadConfig();
const web = webClient(cfg);
let stopping = false;
/** Set when a new game account exists, so its (empty) character list reaches the web right away. */
let gameDataDue = true;
let lastGameData = 0;

async function maybeSyncGameData() {
  if (!gameDataDue && Date.now() - lastGameData < cfg.gameDataMs) return;
  gameDataDue = false;
  lastGameData = Date.now();
  try {
    const n = await syncGameData((accounts) => web.pushGameData(accounts));
    if (n) log(`game data: sent ${n} changed account(s)`);
  } catch (err) {
    log("game data sync failed:", (err as Error).message);
  }
  try {
    const n = await syncPvp((weeks) => web.pushPvp(weeks));
    if (n) log(`party pvp ranking: sent ${n} week(s)`);
  } catch (err) {
    log("party pvp sync failed:", (err as Error).message);
  }
  try {
    const n = await syncWar((seasons) => web.pushWar(seasons));
    if (n) log(`war season ranking: sent ${n} season(s)`);
  } catch (err) {
    log("war season sync failed:", (err as Error).message);
  }
}

const log = (...args: unknown[]) => console.log(new Date().toISOString(), ...args);

async function runJob(job: SyncJobDTO) {
  const handler = handlers[job.type] as ((j: SyncJobDTO<SyncJobType>, c: typeof cfg) => Promise<Record<string, unknown>>) | undefined;
  let ack: SyncJobAck;
  try {
    if (!handler) throw new PermanentError(`no handler for ${job.type}`);
    ack = { status: "DONE", result: await handler(job, cfg) };
    if (job.type === "CREATE_GAME_ACCOUNT" || job.type === "TRANSFER_ACCOUNT" || job.type === "UNLOCK_ACCOUNT") gameDataDue = true;
    log(`DONE   ${job.type} ${job.id}`, ack.result);
  } catch (err) {
    const permanent = err instanceof PermanentError;
    const error = err instanceof Error ? err.message : String(err);
    ack = { status: "FAILED", error, retry: !permanent };
    log(`FAILED ${job.type} ${job.id} (attempt ${job.attempts}${permanent ? ", permanent" : ""}): ${error}`);
  }
  try {
    await web.ack(job.id, ack);
  } catch (ackErr) {
    // Not a job failure: the web hands the job out again once its lease runs
    // out, and every handler is idempotent, so the retry just re-sends this.
    log(`ack failed for ${job.id}:`, (ackErr as Error).message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  await ensureSyncLog(gameDb());
  if (cfg.rathenaDir) {
    try {
      if (ensureWebFile(cfg.rathenaDir)) log("created empty db/import/item_db_web.yml");
    } catch (err) {
      log("could not create item_db_web.yml:", (err as Error).message);
    }
  }
  log(`sync agent started → ${cfg.webUrl}, every ${cfg.pollMs} ms, jobs: ${supportedTypes.join(", ")}, game data every ${cfg.gameDataMs / 1000} s, passwords: ${cfg.md5Passwords ? "MD5" : "plain"}, rAthena dir: ${cfg.rathenaDir || "(not set — item DB jobs fail)"} [${cfg.rathenaMode}]`);

  while (!stopping) {
    let full = false;
    try {
      const jobs = await web.claim(supportedTypes, BATCH);
      for (const job of jobs) await runJob(job);
      full = jobs.length === BATCH;
    } catch (err) {
      log("poll failed:", (err as Error).message);
    }
    try {
      const n = await reportPaidCash((paid) => web.pushCashPaid(paid));
      if (n) log(`cash points: ${n} purchase(s) paid in game`);
    } catch (err) {
      log("cash report failed:", (err as Error).message);
    }
    await maybeSyncGameData();
    if (!full) await sleep(cfg.pollMs); // a full batch means more may be waiting
  }
  await closeGameDb();
  log("sync agent stopped");
}

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => {
    if (stopping) process.exit(1);
    stopping = true;
    log(`${sig}: finishing current batch…`);
  });
}

main().catch(async (err) => {
  console.error(err);
  await closeGameDb();
  process.exit(1);
});
