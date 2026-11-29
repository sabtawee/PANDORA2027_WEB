import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { auth } from "@/core/auth";
import { Link, redirect } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { myTrades } from "@/modules/market/queries";
import { fmtTime, PaymentPill, Price, StatusPill } from "@/modules/market/ui";

export async function generateMetadata({ params }: PageProps<"/[locale]/trades">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "trade" });
  return buildMetadata({ locale, path: "/trades", title: t("listTitle"), description: t("listTitle"), noindex: true });
}

export default async function TradesPage({ params }: PageProps<"/[locale]/trades">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const session = await auth();
  if (!session?.user) return redirect({ href: "/login", locale });
  const userId = session.user.id;
  const [t, trades] = await Promise.all([getTranslations("trade"), myTrades(userId)]);
  const offers = trades.filter((tr) => tr.mode === "DIRECT" && tr.status === "LISTED" && tr.buyerId === userId).length;

  return (
    <section className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="font-display text-3xl text-gilded">{t("listTitle")}</h1>
      {offers > 0 && <p className="mt-4 rounded-lg border border-gold/50 bg-gold/10 px-4 py-2 text-sm text-gold-bright">{t("offersForYou", { count: offers })}</p>}
      {trades.length === 0 ? (
        <p className="panel mt-6 p-10 text-center text-sm text-muted">{t("empty")}</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {trades.map((tr) => {
            const seller = tr.sellerId === userId;
            return (
              <li key={tr.id}>
                <Link href={`/trades/${tr.id}`} className="panel flex flex-wrap items-center gap-4 p-4 transition-colors hover:border-gold">
                  <span className={`rounded px-2 py-0.5 text-xs ${seller ? "bg-arcane/20 text-arcane-bright" : "bg-gold/15 text-gold-bright"}`}>
                    {seller ? t("selling") : t("buying")}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono">{seller || tr.status !== "LISTED" ? tr.link.username : (tr.title ?? t("offerListed"))}</span>
                    <span className="text-xs text-faint">{fmtTime(tr.updatedAt, locale)}</span>
                  </span>
                  <PaymentPill payment={tr.payment} />
                  <Price price={tr.price} payment={tr.payment} />
                  <StatusPill status={tr.status} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
