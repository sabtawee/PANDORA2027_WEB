/**
 * Where to send someone after they sign in (`/login?next=/database/monsters/1002`).
 * Only a same-site path without the locale prefix is accepted, so the parameter
 * can never become an open redirect.
 */
export function safeNextPath(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 300) return null;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return null;
  if (!/^\/[A-Za-z0-9/_\-.~?=&%+,]*$/.test(raw)) return null;
  return raw;
}
