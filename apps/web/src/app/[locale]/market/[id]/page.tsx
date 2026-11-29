import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { auth } from "@/core/auth";
import { Link } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { creditBalance } from "@/modules/credits/service";
import { reserveAction } from "@/modules/market/actions";
import { getListing } from "@/modules/market/queries";
import { isMarketEnabled, marketSettings } from "@/modules/market/service";
import { CharacterTable, fieldCls, Flash, fmtTime, PaymentPill, Price } from "@/modules/market/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[locale]/market/[id]">): Promise<Metadata> {
  const { locale, id } = (await params) as { locale: Locale; id: string };
  const t = await getTranslations({ locale, namespace: "market" });
  return buildMetadata({ locale, path: `/market/${id}`, title: t("title"), description: t("intro"), noindex: true });
}

export default async function ListingPage({ params, searchParams }: PageProps<"/[locale]/market/[id]">) {
  const { locale, id } = (await params) as { locale: Locale; id: string };
  setRequestLocale(locale);
  const [t, sp, listing, session, enabled, cfg] = await Promise.all([
    getTranslations("market"),
    searchParams,
    getListing(id),
    auth(),
    isMarketEnabled(),
    marketSettings(),
  ]);
  if (!listing) notFound();
  const nf = new Intl.NumberFormat(locale === "th" ? "th-TH" : "en-US");
  const me = session?.user?.id ?? null;
  const balance = me ? await creditBalance(me) : 0;
  const open = enabled && listing.status === "LISTED";
  const mine = me === listing.sellerId;

  return (
    <section className="mx-auto max-w-6xl px-4 py-12">
      <p className="mb-4 text-sm">
        <Link href="/market" className="text-faint hover:text-text">
          ← {t("title")}
        </Link>
      </p>
      <Flash ns="trade" sp={sp} />

      <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-6">
          <div className="panel p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h1 className="font-display text-2xl text-gilded">{listing.title || t("topLevel", { level: listing.topLevel })}</h1>
              <PaymentPill payment={listing.payment} />
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
              <Info label={t("seller")} value={listing.sellerName} />
              <Info label={t("listed")} value={fmtTime(listing.createdAt, locale)} />
              <Info label={t("lastLogin")} value={fmtTime(listing.lastGameLoginAt, locale)} />
              <Info label={t("zeny")} value={<span className="text-gold-bright tabular-nums">{nf.format(listing.totalZeny)}</span>} />
            </dl>
            {listing.lockedAt && (
              <p className="mt-4 rounded-lg border border-success/40 bg-success/10 px-3 py-2 text-sm text-success">
                {t("locked", { time: fmtTime(listing.lockedAt, locale) })}
                {listing.storage && <span className="block text-xs">{t("storage", listing.storage)}</span>}
              </p>
            )}
            <p className="mt-3 text-xs text-faint">🙈 {t("username")}</p>
            {listing.description && (
              <div className="mt-4 border-t border-line pt-4">
                <p className="text-xs text-faint">{t("description")}</p>
                <p className="mt-1 text-sm whitespace-pre-line">{listing.description}</p>
              </div>
            )}
          </div>

          <div className="panel p-6">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="font-medium">{t("charactersTitle")}</h2>
              {listing.gameSyncedAt && <p className="text-xs text-faint">{t("syncedAt", { time: fmtTime(listing.gameSyncedAt, locale) })}</p>}
            </div>
            <CharacterTable characters={listing.characters} nf={nf} />
          </div>

          <div className="panel p-6">
            <h2 className="font-medium">{t("howTitle")}</h2>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-muted">
              <li>{t("how1")}</li>
              <li>{t("how2")}</li>
              <li>{t("how3")}</li>
              <li>{t("how4", { hours: cfg.payoutHoldHours })}</li>
            </ol>
          </div>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="panel p-6">
            <Price price={listing.price} payment={listing.payment} className="text-3xl" />
            <p className={`mt-3 text-xs ${listing.payment === "CREDIT" ? "text-muted" : "text-ember"}`}>
              {listing.payment === "CREDIT" ? t("creditSafe") : t("offsiteWarn")}
            </p>

            {!open ? (
              <p className="mt-5 text-sm text-muted">{t("notAvailable")}</p>
            ) : !me ? (
              <Link href="/login" className="btn-gold mt-5 block text-center">
                {t("loginToBuy")}
              </Link>
            ) : mine ? (
              <p className="mt-5 text-sm text-muted">{t("ownListing")}</p>
            ) : (
              <form action={reserveAction} className="mt-5 space-y-3">
                <input type="hidden" name="id" value={listing.id} />
                <input type="hidden" name="locale" value={locale} />
                {listing.payment === "CREDIT" ? (
                  <p className="flex items-center justify-between text-sm">
                    <span className={balance < listing.price ? "text-ember" : "text-muted"}>{t("balance", { balance })}</span>
                    <Link href="/wallet" className="text-xs text-gold-bright hover:underline">
                      {t("topupFirst")}
                    </Link>
                  </p>
                ) : (
                  <label className="block text-sm">
                    <span className="text-muted">{t("yourContact")}</span>
                    <input name="contact" required maxLength={100} className={fieldCls} />
                  </label>
                )}
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" name="agree" required className="mt-1 accent-[var(--gold)]" />
                  {t("agree")}
                </label>
                <button type="submit" className="btn-gold w-full" disabled={listing.payment === "CREDIT" && balance < listing.price}>
                  {listing.payment === "CREDIT" ? t("buy") : t("reserve")}
                </button>
              </form>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-faint">{label}</dt>
      <dd className="mt-0.5 truncate">{value}</dd>
    </div>
  );
}
