"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/core/auth";
import { routing } from "@/core/i18n/routing";
import { rateLimit } from "@/core/security/rate-limit";
import { requestTopup } from "@/modules/credits/topup";
import {
  buyerConfirm,
  cancelTradeByUser,
  createTrade,
  disputeTrade,
  reserveTrade,
  sellerConfirm,
  TradeError,
} from "./service";

function loc(fd: FormData) {
  const raw = String(fd.get("locale") ?? "");
  return (routing.locales as readonly string[]).includes(raw) ? raw : routing.defaultLocale;
}
const s = (fd: FormData, k: string) => String(fd.get(k) ?? "");

async function member(fd: FormData) {
  const session = await auth();
  if (!session?.user) redirect(`/${loc(fd)}/login`);
  return session.user.id;
}

/** Run a trade step; TradeError becomes ?err=<code> on the page we go back to. */
async function step(fd: FormData, back: string, fn: () => Promise<string | void>) {
  let to: string;
  try {
    to = (await fn()) ?? `${back}${back.includes("?") ? "&" : "?"}ok=1`;
  } catch (err) {
    if (!(err instanceof TradeError)) throw err;
    const q = new URLSearchParams({ err: err.code, ...Object.fromEntries(Object.entries(err.params).map(([k, v]) => [`p_${k}`, String(v)])) });
    to = `${back}${back.includes("?") ? "&" : "?"}${q}`;
  }
  revalidatePath(`/${loc(fd)}/trades`);
  revalidatePath(`/${loc(fd)}/market`);
  redirect(to);
}

export async function createTradeAction(fd: FormData) {
  const userId = await member(fd);
  const l = loc(fd);
  const back = `/${l}/trades/new?link=${encodeURIComponent(s(fd, "linkId"))}`;
  if (!rateLimit(`trade-create:${userId}`, 10, 10 * 60_000).ok) redirect(`${back}&err=rate`);
  await step(fd, back, async () => {
    const t = await createTrade(userId, {
      linkId: s(fd, "linkId"),
      mode: s(fd, "mode") === "DIRECT" ? "DIRECT" : "MARKET",
      payment: s(fd, "payment") === "OFFSITE" ? "OFFSITE" : "CREDIT",
      price: Number(s(fd, "price")),
      title: s(fd, "title"),
      description: s(fd, "description"),
      contact: s(fd, "contact"),
      buyerCode: s(fd, "buyerCode"),
      currentPassword: s(fd, "currentPassword"),
    });
    return `/${l}/trades/${t.id}?ok=created`;
  });
}

export async function reserveAction(fd: FormData) {
  const userId = await member(fd);
  const id = s(fd, "id");
  const l = loc(fd);
  if (!rateLimit(`trade-buy:${userId}`, 10, 10 * 60_000).ok) redirect(`/${l}/market/${id}?err=rate`);
  // A wrong click must not spend credits: the buyer ticks a box first.
  if (fd.get("agree") !== "on") redirect(`/${l}/market/${id}?err=agree`);
  const from = s(fd, "from") === "trade" ? `/${l}/trades/${id}` : `/${l}/market/${id}`;
  await step(fd, from, async () => {
    await reserveTrade(userId, id, s(fd, "contact"));
    return `/${l}/trades/${id}?ok=reserved`;
  });
}

export async function buyerConfirmAction(fd: FormData) {
  const userId = await member(fd);
  const id = s(fd, "id");
  await step(fd, `/${loc(fd)}/trades/${id}`, () => buyerConfirm(userId, id, s(fd, "password"), s(fd, "confirm")));
}

export async function sellerConfirmAction(fd: FormData) {
  const userId = await member(fd);
  const id = s(fd, "id");
  await step(fd, `/${loc(fd)}/trades/${id}`, () => sellerConfirm(userId, id));
}

export async function cancelTradeAction(fd: FormData) {
  const userId = await member(fd);
  const id = s(fd, "id");
  // Only our own pages: a relative path under this locale.
  const raw = s(fd, "back");
  const back = /^\/(game-accounts|trades)(\/[\w-]*)?(\?[\w=&-]*)?$/.test(raw) ? `/${loc(fd)}${raw}` : `/${loc(fd)}/trades/${id}`;
  await step(fd, back, () => cancelTradeByUser(userId, id, s(fd, "reason")));
}

export async function disputeAction(fd: FormData) {
  const userId = await member(fd);
  const id = s(fd, "id");
  await step(fd, `/${loc(fd)}/trades/${id}`, () => disputeTrade(userId, id, s(fd, "note")));
}

export async function topupAction(fd: FormData) {
  const userId = await member(fd);
  const l = loc(fd);
  if (!rateLimit(`topup:${userId}`, 5, 10 * 60_000).ok) redirect(`/${l}/wallet?err=rate`);
  const res = await requestTopup(userId, { amount: Number(s(fd, "amount")), reference: s(fd, "reference"), slip: fd.get("slip") });
  revalidatePath(`/${l}/wallet`);
  redirect(`/${l}/wallet?${res.ok ? "ok=topup" : `err=${res.error}`}`);
}
