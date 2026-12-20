import "server-only";
import { auth } from "@/core/auth";
import { redirect } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { getSetting } from "@/core/settings";

/**
 * Every /database page: signed-in players only. Anyone else goes to /login and
 * comes back to the same page afterwards. Returns false when the module is off.
 */
export async function requireDatabaseUser(locale: Locale, returnPath: string): Promise<boolean> {
  const session = await auth();
  if (!session?.user) {
    redirect({ href: `/login?next=${encodeURIComponent(returnPath)}`, locale });
  }
  return (await getSetting("modules.enabled")).database !== false;
}

/** Rebuilds the current path + query string for the login round trip. */
export function pathWithQuery(pathname: string, sp: Record<string, string | string[] | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && v) qs.set(k, v);
  const s = qs.toString();
  return s ? `${pathname}?${s}` : pathname;
}
