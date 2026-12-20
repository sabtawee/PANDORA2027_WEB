import "dotenv/config";
import path from "node:path";

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (copy .env.example to .env)`);
  return value;
}

export function loadConfig() {
  const secret = requireEnv("SYNC_SECRET");
  if (secret.length < 32) throw new Error("SYNC_SECRET must be at least 32 characters");
  return {
    webUrl: requireEnv("WEB_URL").replace(/\/+$/, ""),
    secret,
    privateKey: requireEnv("SYNC_AGENT_PRIVATE_KEY"),
    pollMs: Math.max(1000, Number(process.env.POLL_INTERVAL_MS) || 5000),
    /** How often character data is sent to the web (only changed accounts are sent) */
    gameDataMs: Math.max(10_000, Number(process.env.GAME_DATA_INTERVAL_MS) || 60_000),
    /** Must match rAthena conf/inter_athena.conf → use_MD5_passwords */
    md5Passwords: /^(1|true|yes)$/i.test(process.env.RATHENA_MD5_PASSWORDS ?? ""),
    /** login.state written while an ID is frozen for a sale (any non-zero value refuses login; 5 = "blocked") */
    lockState: Math.max(1, Number(process.env.RATHENA_LOCK_STATE) || 5),
    /** rAthena folder (holds db/item_db.yml); needed only for the item DB editor jobs */
    rathenaDir: process.env.RATHENA_DIR ? path.resolve(process.env.RATHENA_DIR) : "",
    /** Which item_db imports rAthena reads: must match how the map server was compiled (PRERE) */
    /** RoDEX attachments per mail: 5 when PACKETVER >= 20150513, else 1 (rAthena MAIL_MAX_ITEM) */
    mailMaxItems: Math.min(5, Math.max(1, Number(process.env.RATHENA_MAIL_MAX_ITEMS) || 5)),
    rathenaMode: (/^pre/i.test(process.env.RATHENA_MODE ?? "") ? "prerenewal" : "renewal") as "renewal" | "prerenewal",
  };
}

export type AgentConfig = ReturnType<typeof loadConfig>;
