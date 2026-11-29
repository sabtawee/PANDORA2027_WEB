/**
 * `npm run check -w sync-agent` — verifies the agent can reach the rAthena DB
 * and that the tables the sync jobs write to exist.
 */
import { closeGameDb, gameDb } from "./game-db.ts";

/** Tables each SyncJob type touches. */
const REQUIRED_TABLES = ["login", "char", "mail", "mail_attachments"];

async function main() {
  const db = gameDb();
  const [{ version, database }] = await db.query("SELECT VERSION() AS version, DATABASE() AS `database`");
  console.log(`Connected: ${database} (MariaDB/MySQL ${version})`);

  const rows: { name: string }[] = await db.query(
    "SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE()",
  );
  const present = new Set(rows.map((r) => r.name));
  const missing = REQUIRED_TABLES.filter((t) => !present.has(t));
  if (missing.length) throw new Error(`Missing rAthena tables: ${missing.join(", ")}`);
  console.log(`Tables OK: ${REQUIRED_TABLES.join(", ")} (${present.size} tables total)`);

  const [acc] = await db.query(
    "SELECT COUNT(*) AS accounts, MAX(account_id) AS maxId FROM login WHERE sex <> 'S'",
  );
  const [chars] = await db.query("SELECT COUNT(*) AS n, SUM(online) AS online FROM `char`");
  console.log(`Accounts: ${acc.accounts} (max account_id ${acc.maxId}), characters: ${chars.n}, online: ${Number(chars.online ?? 0)}`);

  // MD5 hashes are 32 hex chars; anything else means use_MD5_passwords: no.
  const [pw] = await db.query(
    "SELECT SUM(user_pass REGEXP '^[0-9a-f]{32}$') AS md5, COUNT(*) AS total FROM login WHERE sex <> 'S'",
  );
  const md5 = Number(pw.md5 ?? 0), total = Number(pw.total);
  const mode = total === 0 ? "unknown (no accounts)" : md5 === total ? "MD5" : md5 === 0 ? "plain text" : "mixed";
  console.log(`Password storage looks like: ${mode}`);
}

main()
  .catch((err) => {
    console.error("Game DB check failed:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(closeGameDb);
