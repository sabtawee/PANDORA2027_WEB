"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/core/auth";
import { routing } from "@/core/i18n/routing";
import { rateLimit } from "@/core/security/rate-limit";
import { clientIp } from "@/core/security/request";
import { buyTier, ShopError } from "./service";

function loc(fd: FormData) {
  const raw = String(fd.get("locale") ?? "");
  return (routing.locales as readonly string[]).includes(raw) ? raw : routing.defaultLocale;
}
const s = (fd: FormData, k: string) => String(fd.get(k) ?? "");

export async function buyTierAction(fd: FormData) {
  const l = loc(fd);
  const session = await auth();
  if (!session?.user) redirect(`/${l}/login`);
  const userId = session.user.id;
  const back = `/${l}/shop`;

  // Slows down scripted clicking; the DB unique key is what actually stops a double purchase.
  if (!rateLimit(`shop-buy:${userId}`, 10, 10 * 60_000).ok) redirect(`${back}?err=rate`);
  // A wrong click must not spend credits: the buyer ticks a box first.
  if (fd.get("agree") !== "on") redirect(`${back}?err=agree`);

  let to = `${back}?ok=bought`;
  try {
    await buyTier(userId, { tierId: s(fd, "tierId"), linkId: s(fd, "linkId"), charId: Number(s(fd, "charId")), ip: await clientIp() });
  } catch (err) {
    if (!(err instanceof ShopError)) throw err;
    to = `${back}?err=${err.code}`;
  }
  revalidatePath(back);
  revalidatePath(`/${l}/wallet`);
  redirect(to);
}
