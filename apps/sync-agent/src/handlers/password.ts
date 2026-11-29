import { createHash, timingSafeEqual } from "node:crypto";
import { GAME_PASSWORD_RE } from "@pandora/shared";
import { unseal } from "@pandora/shared/crypto";
import type { AgentConfig } from "../env.ts";
import { PermanentError } from "./errors.ts";

/** Open a sealed password from the web and check it meets the game rules. */
export function openPassword(sealed: string, cfg: AgentConfig, code: string): string {
  let password: string;
  try {
    password = unseal(sealed, cfg.privateKey);
  } catch {
    throw new PermanentError(`${code}: cannot unseal (wrong agent key?)`);
  }
  if (!GAME_PASSWORD_RE.test(password)) throw new PermanentError(code);
  return password;
}

/** The value to store in login.user_pass, per rAthena use_MD5_passwords. */
export function storedPassword(password: string, cfg: AgentConfig): string {
  return cfg.md5Passwords ? createHash("md5").update(password).digest("hex") : password;
}

/** Constant-time compare of a candidate password with login.user_pass. */
export function passwordMatches(candidate: string, stored: string, cfg: AgentConfig): boolean {
  const a = Buffer.from(storedPassword(candidate, cfg));
  const b = Buffer.from(cfg.md5Passwords ? stored.toLowerCase() : stored);
  return a.length === b.length && timingSafeEqual(a, b);
}
