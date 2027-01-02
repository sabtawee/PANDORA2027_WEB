"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/core/auth";
import { routing } from "@/core/i18n/routing";
import { rateLimit } from "@/core/security/rate-limit";
import { requestPasswordChange } from "./password-change";
import { removeFailedGameAccount, requestGameAccount } from "./service";

function backLocale(formData: FormData) {
  const raw = String(formData.get("locale") ?? "");
  return (routing.locales as readonly string[]).includes(raw) ? raw : routing.defaultLocale;
}

export async function createGameAccount(formData: FormData) {
  const locale = backLocale(formData);
  const session = await auth();
  if (!session?.user) redirect(`/${locale}/login`);
  const userId = session.user.id;

  if (!rateLimit(`game-account:${userId}`, 5, 10 * 60_000).ok) redirect(`/${locale}/game-accounts?game=rate`);

  const sex = formData.get("sex") === "F" ? "F" : "M";
  const res = await requestGameAccount(userId, {
    username: String(formData.get("username") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
    confirm: String(formData.get("confirm") ?? ""),
    sex,
  });
  revalidatePath(`/${locale}/game-accounts`);
  redirect(`/${locale}/game-accounts?game=${res.ok ? "ok" : res.error}`);
}

export async function changeGamePassword(formData: FormData) {
  const locale = backLocale(formData);
  const session = await auth();
  if (!session?.user) redirect(`/${locale}/login`);
  const id = String(formData.get("id") ?? "");
  // Limits and ownership are checked inside, so that refused tries reach the audit log too.
  const res = await requestPasswordChange(session.user.id, id, {
    current: String(formData.get("current") ?? ""),
    password: String(formData.get("password") ?? ""),
    confirm: String(formData.get("confirm") ?? ""),
  });
  revalidatePath(`/${locale}/game-accounts`);
  const q = new URLSearchParams({ id, ...(res.ok ? {} : { pw: res.error }) });
  redirect(`/${locale}/game-accounts?${q}#password`);
}

export async function removeGameAccount(formData: FormData) {
  const locale = backLocale(formData);
  const session = await auth();
  if (!session?.user) redirect(`/${locale}/login`);
  await removeFailedGameAccount(session.user.id, String(formData.get("id") ?? ""));
  revalidatePath(`/${locale}/game-accounts`);
  redirect(`/${locale}/game-accounts`);
}
