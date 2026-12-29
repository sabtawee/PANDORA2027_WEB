"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/core/auth";
import { routing } from "@/core/i18n/routing";
import { rateLimit } from "@/core/security/rate-limit";
import { clientIp } from "@/core/security/request";
import { ShopError } from "@/modules/shop/service";
import { buyCash } from "./service";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "");

export async function buyCashAction(fd: FormData) {
  const raw = s(fd, "locale");
  const l = (routing.locales as readonly string[]).includes(raw) ? raw : routing.defaultLocale;
  const session = await auth();
  if (!session?.user) redirect(`/${l}/login`);
  const userId = session.user.id;
  const back = `/${l}/shop`;
  if (!rateLimit(`cash-buy:${userId}`, 10, 10 * 60_000).ok) redirect(`${back}?err=rate`);
  if (fd.get("agree") !== "on") redirect(`${back}?err=agree`);

  let to = `${back}?ok=cash`;
  try {
    await buyCash(userId, { baht: Number(s(fd, "baht")), cash: Number(s(fd, "cash")), linkId: s(fd, "linkId"), formKey: s(fd, "formKey"), ip: await clientIp() });
  } catch (err) {
    if (!(err instanceof ShopError)) throw err;
    to = `${back}?err=${err.code}`;
  }
  revalidatePath(back);
  revalidatePath(`/${l}/wallet`);
  redirect(to);
}
