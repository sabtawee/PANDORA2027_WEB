import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { listMarket, type MarketSort } from "@/modules/market/queries";
import { isMarketEnabled } from "@/modules/market/service";
import { CharacterChips, fieldCls, PaymentPill, Price } from "@/modules/market/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[locale]/market">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "market" });
  return buildMetadata({ locale, path: "/market", title: t("title"), description: t("intro") });
}

const SORTS: MarketSort[] = ["new", "price-asc", "price-desc", "level"];
const SORT_KEY = { new: "sortNew", "price-asc": "sortPriceAsc", "price-desc": "sortPriceDesc", level: "sortLevel" } as const;

export default async function MarketPage({ params, searchParams }: PageProps<"/[locale]/market">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const [t, sp, enabled] = await Promise.all([getTranslations("market"), searchParams, isMarketEnabled()]);
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const payment = str("payment") === "CREDIT" || str("payment") === "OFFSITE" ? (str("payment") as "CREDIT" | "OFFSITE") : undefined;
  const sort = (SORTS as string[]).includes(str("sort")) ? (str("sort") as MarketSort) : "new";
  const minLevel = Math.max(0, Math.min(99, Number(str("minLevel")) || 0));
  const listings = enabled ? await listMarket({ payment, minLevel, sort }) : [];
  const nf = new Intl.NumberFormat(locale === "th" ? "th-TH" : "en-US");

  return (
    <section className="mx-auto max-w-6xl px-4 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl text-gilded">{t("title")}</h1>
          <p className="mt-2 text-sm text-muted">{t("intro")}</p>
        </div>
        {enabled && (
          <Link href="/game-accounts" className="btn-gold text-sm">
            {t("sell")}
          </Link>
        )}
      </div>

      {!enabled ? (
        <p className="panel mt-8 p-6 text-sm text-muted">{t("disabled")}</p>
      ) : (
        <>
          <form className="panel mt-8 flex flex-wrap items-end gap-3 p-4">
            <label className="text-sm">
              <span className="text-xs text-faint">{t("paymentLabel")}</span>
              <select name="payment" defaultValue={payment ?? ""} className={`${fieldCls} w-auto`}>
                <option value="">{t("filterAll")}</option>
                <option value="CREDIT">🛡 {t("credit")}</option>
                <option value="OFFSITE">⚠ {t("payOffsite")}</option>
              </select>
            </label>
            <label className="text-sm">
              <span className="text-xs text-faint">{t("minLevel")}</span>
              <input type="number" name="minLevel" min={0} max={99} defaultValue={minLevel || ""} className={`${fieldCls} w-24`} />
            </label>
            <label className="text-sm">
              <span className="text-xs text-faint">{t("sortLabel")}</span>
              <select name="sort" defaultValue={sort} className={`${fieldCls} w-auto`}>
                {SORTS.map((s) => (
                  <option key={s} value={s}>
                    {t(SORT_KEY[s])}
                  </option>
                ))}
              </select>
            </label>
            <button className="btn-ghost text-sm">{t("filter")}</button>
          </form>

          {listings.length === 0 ? (
            <p className="panel mt-6 p-10 text-center text-sm text-muted">{t("empty")}</p>
          ) : (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {listings.map((l) => (
                <Link key={l.id} href={`/market/${l.id}`} className="panel flex flex-col p-5 transition-colors hover:border-gold">
                  <div className="flex items-start justify-between gap-2">
                    <p className="line-clamp-2 font-medium">{l.title || t("topLevel", { level: l.topLevel })}</p>
                    <PaymentPill payment={l.payment} />
                  </div>
                  <div className="mt-4 flex-1">
                    <CharacterChips characters={l.characters} />
                  </div>
                  <div className="mt-4 flex items-end justify-between border-t border-line pt-3">
                    <div className="text-xs text-faint">
                      <p>{t("chars", { count: l.characters.length })}</p>
                      <p>
                        {t("zeny")} {nf.format(l.totalZeny)}
                      </p>
                    </div>
                    <Price price={l.price} payment={l.payment} className="text-xl" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
