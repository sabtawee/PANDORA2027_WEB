/**
 * Crypto shared by the web app and the sync agent (Node only — never import
 * this from client components).
 *
 * - Sealed passwords: the web encrypts a game password with the agent's
 *   X25519 public key (ECIES: X25519 → HKDF-SHA256 → AES-256-GCM). Only the
 *   agent, holding the private key, can open it.
 * - Request signing: every agent → web call carries an HMAC-SHA256 over the
 *   timestamp, method, path and body hash.
 */
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  createPrivateKey,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
  type KeyObject,
} from "node:crypto";

const SEAL_INFO = "pandora-seal-v1";

/** New agent key pair, both base64 DER (public = SPKI, private = PKCS#8). */
export function generateAgentKeyPair(): { publicKey: string; privateKey: string } {
  const { publicKey, privateKey } = generateKeyPairSync("x25519");
  return {
    publicKey: publicKey.export({ type: "spki", format: "der" }).toString("base64"),
    privateKey: privateKey.export({ type: "pkcs8", format: "der" }).toString("base64"),
  };
}

function deriveKey(shared: Buffer, ephPub: Buffer): Buffer {
  return Buffer.from(hkdfSync("sha256", shared, ephPub, SEAL_INFO, 32));
}

const b64u = (b: Buffer) => b.toString("base64url");

/** Encrypt `plain` for the agent. Output: "v1.<ephPub>.<iv>.<ciphertext>.<tag>" (base64url). */
export function seal(plain: string, agentPublicKey: string): string {
  const recipient = createPublicKey({ key: Buffer.from(agentPublicKey, "base64"), format: "der", type: "spki" });
  const eph = generateKeyPairSync("x25519");
  const ephPub = eph.publicKey.export({ type: "spki", format: "der" });
  const key = deriveKey(diffieHellman({ privateKey: eph.privateKey, publicKey: recipient }), ephPub);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(ephPub);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", b64u(ephPub), b64u(iv), b64u(ct), b64u(cipher.getAuthTag())].join(".");
}

/** Decrypt a value made by `seal`. Throws if it was tampered with or made for another key. */
export function unseal(sealed: string, agentPrivateKey: string | KeyObject): string {
  const [v, ephPubS, ivS, ctS, tagS] = sealed.split(".");
  if (v !== "v1" || !tagS) throw new Error("Unsupported sealed value");
  const priv =
    typeof agentPrivateKey === "string"
      ? createPrivateKey({ key: Buffer.from(agentPrivateKey, "base64"), format: "der", type: "pkcs8" })
      : agentPrivateKey;
  const ephPub = Buffer.from(ephPubS, "base64url");
  const pub = createPublicKey({ key: ephPub, format: "der", type: "spki" });
  const key = deriveKey(diffieHellman({ privateKey: priv, publicKey: pub }), ephPub);
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivS, "base64url"));
  decipher.setAAD(ephPub);
  decipher.setAuthTag(Buffer.from(tagS, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ctS, "base64url")), decipher.final()]).toString("utf8");
}

// ───────────────────────────── Request signing ─────────────────────────────

export const SYNC_TIMESTAMP_HEADER = "x-sync-timestamp";
export const SYNC_SIGNATURE_HEADER = "x-sync-signature";
/** Requests older/newer than this are rejected (replay protection). */
export const SYNC_MAX_SKEW_SECONDS = 300;

/** HMAC over "<unix seconds>\n<METHOD>\n<path?query>\n<sha256(body)>", hex. */
export function syncSignature(secret: string, timestamp: string, method: string, pathWithQuery: string, body: string): string {
  const bodyHash = createHash("sha256").update(body).digest("hex");
  return createHmac("sha256", secret)
    .update(`${timestamp}\n${method.toUpperCase()}\n${pathWithQuery}\n${bodyHash}`)
    .digest("hex");
}

export function verifySyncSignature(
  secret: string,
  timestamp: string | null,
  signature: string | null,
  method: string,
  pathWithQuery: string,
  body: string,
  now = Date.now(),
): boolean {
  if (!timestamp || !signature || !/^\d{9,11}$/.test(timestamp) || !/^[0-9a-f]{64}$/.test(signature)) return false;
  if (Math.abs(now / 1000 - Number(timestamp)) > SYNC_MAX_SKEW_SECONDS) return false;
  const expected = Buffer.from(syncSignature(secret, timestamp, method, pathWithQuery, body), "hex");
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}
