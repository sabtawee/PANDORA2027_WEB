import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { auth } from "@/core/auth";
import { pickLocale } from "@/core/i18n/localized";
import { Link } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { CashPacks } from "@/modules/cash/CashPacks";
import { cashAccounts, cashPacks, cashSettings, myCashPurchases } from "@/modules/cash/service";
import { creditBalance } from "@/modules/credits/service";
import { jobName } from "@/modules/game-account/jobs";
import { getItemInfos, itemImageUrl } from "@/modules/items/catalog";
import { fmtTime } from "@/modules/market/ui";
import type { RewardItem } from "@/modules/rewards/items";
import { BuyForm, type BuyAccount } from "@/modules/shop/BuyForm";
import { isShopEnabled, myPurchases, shopPacksOnSale, shopStateForUser } from "@/modules/shop/service";

export async function generateMetadata({ params }: PageProps<"/[locale]/shop">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "shop" });
  return buildMetadata({ locale, path: "/shop", title: t("title"), description: t("intro") });
}

const STATUS_TONE = { DELIVERING: "text-gold-bright", DELIVERED: "text-success", FAILED: "text-ember", REFUNDED: "text-muted" } as const;
const CASH_TONE = { SENDING: "text-gold-bright", WAITING: "text-gold-bright", DELIVERED: "text-success", FAILED: "text-ember", CANCELLING: "text-muted", REFUNDED: "text-muted" } as const;
/** Accent per tier level, so 19 / 49 / 99 read as a ladder at a glance. */
const LEVEL_ACCENT = ["#c08457", "#c9cfd8", "#f1cf7a", "#a982ff"];

export default async function ShopPage({ params, searchParams }: PageProps<"/[locale]/shop">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  if (!(await isShopEnabled())) notFound();

  const [t, tc, sp, session, packs, cash, cashCfg] = await Promise.all([getTranslations("shop"), getTranslations("cash"), searchParams, auth(), shopPacksOnSale(), cashPacks(), cashSettings()]);
  const userId = session?.user?.id;
  const [state, balance, history, cashIds, cashHistory] = userId
    ? await Promise.all([shopStateForUser(userId, packs), creditBalance(userId), myPurchases(userId), cashAccounts(userId), myCashPurchases(userId)])
    : [null, 0, [], [], []];
  const infos = await getItemInfos(packs.flatMap((p) => p.tiers.flatMap((tier) => (tier.items as RewardItem[]).map((i) => i.itemId))));
  const nf = new Intl.NumberFormat(locale === "th" ? "th-TH" : "en-US");
  const tt = t as unknown as { has(k: string): boolean; (k: string): string };
  const flash = typeof sp.err === "string" && tt.has(`err.${sp.err}`) ? { ok: false, text: tt(`err.${sp.err}`) } : typeof sp.ok === "string" && tt.has(`ok.${sp.ok}`) ? { ok: true, text: tt(`ok.${sp.ok}`) } : null;
  const texts = {
    sendTo: t("sendTo"),
    character: t("character"),
    pick: t("pick"),
    bought: t("bought"),
    stepUp: t("stepUp"),
    noChars: t("noChars"),
    agree: t("agree"),
    notEnough: t("notEnough"),
    allBought: t("allBought"),
  };

  return (
    <section className="mx-auto max-w-5xl px-4 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl text-gilded">{t("title")}</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">{t("intro")}</p>
        </div>
        {userId && (
          <div className="panel flex items-center gap-4 px-5 py-3">
            <div>
              <p className="text-xs text-faint">{t("balance")}</p>
              <p className="text-2xl font-semibold text-gold-bright tabular-nums">{nf.format(balance)}</p>
            </div>
            <Link href="/wallet" className="btn-ghost px-4 py-2 text-sm">
              {t("topup")}
            </Link>
          </div>
        )}
      </div>

      {flash && (
        <p className={`mt-6 rounded-lg border px-4 py-2 text-sm ${flash.ok ? "border-success/40 bg-success/10 text-success" : "border-ember/40 bg-ember/10 text-ember"}`}>{flash.text}</p>
      )}
      {userId && state && state.links.length === 0 && (
        <p className="mt-6 rounded-lg border border-gold/40 bg-gold/10 px-4 py-3 text-sm text-gold-bright">
          {t("noIds")}{" "}
          <Link href="/game-accounts" className="underline">
            {t("createId")}
          </Link>
        </p>
      )}

      {cash.length > 0 && (
        <div className="mt-10">
          <h2 className="font-display text-2xl text-gilded">{tc("title")}</h2>
          <p className="mt-1 text-sm text-muted">{tc("intro", { rate: cashCfg.rate })}</p>
          {userId ? (
            <CashPacks
              packs={cash.map((p) => ({
                ...p,
                cashText: tc("cc", { cash: p.cash }),
                confirm: tc("confirm", { cash: p.cash }),
                notEnough: tc("notEnough", { missing: Math.max(10, p.baht - balance) }),
              }))}
              accounts={cashIds}
              balance={balance}
              formKey={randomUUID()}
              locale={locale}
              t={{ sendTo: tc("sendTo"), agree: tc("agree"), baht: tc("baht") }}
            />
          ) : (
            <>
              <ul className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
                {cash.map((p) => (
                  <li key={p.baht} className="panel px-3 py-5 text-center">
                    <span className="block text-2xl font-semibold text-gold-bright tabular-nums">{tc("cc", { cash: p.cash })}</span>
                    <span className="mt-1 block text-sm text-muted tabular-nums">
                      {nf.format(p.baht)} {tc("baht")}
                    </span>
                  </li>
                ))}
              </ul>
              <Link href="/login" className="btn-gold mt-4">
                {tc("login")}
              </Link>
            </>
          )}
          <p className="mt-3 text-xs text-faint">{tc("note")}</p>
        </div>
      )}

      {packs.length === 0 && cash.length === 0 && <p className="panel mt-8 p-8 text-center text-muted">{t("empty")}</p>}

      {packs.map((pack) => (
        <div key={pack.id} className="mt-10">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-2xl text-gilded">{pickLocale(pack.title, locale)}</h2>
            <p className="text-xs text-muted">
              {t(`rule.${pack.period}`)}
              {pack.window.end && <> · {t("resetsAt", { date: fmtTime(pack.window.end, locale) })}</>}
            </p>
          </div>
          {pickLocale(pack.description, locale) && <p className="mt-1 text-sm text-muted">{pickLocale(pack.description, locale)}</p>}
          {pack.stepUp && <p className="mt-1 text-xs text-arcane-bright">⇡ {t("stepUp")}</p>}

          <div className={`mt-5 grid gap-4 ${pack.tiers.length >= 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
            {pack.tiers.map((tier, idx) => {
              const accent = LEVEL_ACCENT[Math.min(idx, LEVEL_ACCENT.length - 1)];
              const prev = idx > 0 ? pack.tiers[idx - 1] : null;
              const accounts: BuyAccount[] = (state?.links ?? []).map((l) => ({
                linkId: l.id,
                username: l.username,
                bought: state!.bought.has(`${tier.id}:${l.rathenaAccountId}`),
                locked: pack.stepUp && !!prev && !state!.bought.has(`${prev.id}:${l.rathenaAccountId}`),
                characters: l.characters.map((c) => ({ charId: c.charId, name: c.name, level: c.baseLevel, job: jobName(c.jobId) })),
              }));
              return (
                <article key={tier.id} className="panel flex flex-col overflow-hidden" style={{ borderColor: `${accent}66` }}>
                  <header className="border-b border-line px-5 py-4" style={{ background: `linear-gradient(180deg, ${accent}22, transparent)` }}>
                    <p className="text-xs tracking-wide uppercase" style={{ color: accent }}>
                      {t("tier", { level: tier.level })}
                    </p>
                    <h3 className="mt-1 font-medium">{pickLocale(tier.title, locale)}</h3>
                    <p className="mt-2 text-3xl font-semibold tabular-nums" style={{ color: accent }}>
                      {t("price", { price: tier.price })}
                    </p>
                  </header>
                  <div className="flex flex-1 flex-col gap-4 p-5">
                    {tier.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={tier.image} alt="" className="mx-auto max-h-32 object-contain" />
                    )}
                    <div>
                      <p className="mb-2 text-xs text-faint">{t("youGet")}</p>
                      <ul className="space-y-1.5 text-sm">
                        {(tier.items as RewardItem[]).map((i) => {
                          const info = infos.get(i.itemId);
                          return (
                            <li key={i.itemId} className="flex items-center gap-2">
                              {info?.icon ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={itemImageUrl("icon", info.icon)} alt="" width={24} height={24} className="shrink-0 [image-rendering:pixelated]" />
                              ) : (
                                <span className="h-6 w-6 shrink-0 rounded bg-bg-sunken" />
                              )}
                              <Link href={`/database/items/${i.itemId}`} className="min-w-0 flex-1 truncate hover:text-gold-bright">
                                {info?.name ?? `#${i.itemId}`}
                              </Link>
                              <span className="shrink-0 text-muted tabular-nums">× {nf.format(i.amount)}</span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                    <div className="mt-auto border-t border-line pt-4">
                      {!userId ? (
                        <Link href="/login" className="btn-gold block w-full text-center">
                          {t("buy")}
                        </Link>
                      ) : accounts.length ? (
                        <BuyForm
                          tierId={tier.id}
                          locale={locale}
                          accounts={accounts}
                          canAfford={balance >= tier.price}
                          t={{ ...texts, confirm: t("confirm", { price: tier.price }) }}
                        />
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ))}

      {packs.length > 0 && <p className="mt-6 text-xs text-faint">{t("deliveryNote")}</p>}

      {cashHistory.length > 0 && (
        <div className="panel mt-10 p-6">
          <h2 className="mb-3 font-medium">{tc("history")}</h2>
          <ul className="divide-y divide-line text-sm">
            {cashHistory.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0">
                  {tc("cc", { cash: h.cash })} → {h.gameUsername}
                  <span className="block text-xs text-faint">
                    {fmtTime(h.createdAt, locale)} · {nf.format(h.price)} {tc("baht")}
                  </span>
                </span>
                <span className={`text-xs ${CASH_TONE[h.status]}`}>{tc(`status.${h.status}`)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {history.length > 0 && (
        <div className="panel mt-10 p-6">
          <h2 className="mb-3 font-medium">{t("history")}</h2>
          <ul className="divide-y divide-line text-sm">
            {history.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0">
                  {pickLocale(h.title, locale)} · {nf.format(h.price)}
                  <span className="block text-xs text-faint">
                    {fmtTime(h.createdAt, locale)} · {h.gameUsername} / {h.charName} · {h.periodKey}
                  </span>
                </span>
                <span className={`text-xs ${STATUS_TONE[h.status]}`}>{t(`status.${h.status}`)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
