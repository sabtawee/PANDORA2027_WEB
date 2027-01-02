import { GAME_PASSWORD_RE } from "@pandora/shared";

export interface PasswordChangeInput {
  current: string;
  password: string;
  confirm: string;
}

export type PasswordInputError = "current" | "password" | "mismatch" | "same";

/** Same rules as when a game ID is created (rAthena compares IDs case-insensitively). */
export function validGamePassword(password: string, username: string) {
  return GAME_PASSWORD_RE.test(password) && password.toLowerCase() !== username.toLowerCase();
}

/** What can be checked without the game. Whether `current` is right is for the sync agent to say. */
export function checkPasswordChange(input: PasswordChangeInput, username: string): PasswordInputError | null {
  // Also keeps oversized values out of the job. A password set outside the web may not meet
  // the rules; the agent could not open it either, so staff must set it.
  if (!GAME_PASSWORD_RE.test(input.current)) return "current";
  if (!validGamePassword(input.password, username)) return "password";
  if (input.password !== input.confirm) return "mismatch";
  if (input.password === input.current) return "same";
  return null;
}
