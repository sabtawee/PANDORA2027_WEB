/** `npm run keygen -w sync-agent` — prints a new agent key pair. */
import { generateAgentKeyPair } from "@pandora/shared/crypto";

const { publicKey, privateKey } = generateAgentKeyPair();
console.log("# apps/sync-agent/.env (game server only — keep secret)");
console.log(`SYNC_AGENT_PRIVATE_KEY="${privateKey}"`);
console.log("");
console.log("# apps/web/.env");
console.log(`SYNC_AGENT_PUBLIC_KEY="${publicKey}"`);
