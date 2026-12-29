import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { auth } from "@/core/auth";
import { redirect } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { creditBalance, creditHistory } from "@/modules/credits/service";
import { myTopups, TOPUP_MAX, TOPUP_MIN } from "@/modules/credits/topup";
import { topupAction } from "@/modules/market/actions";
import { marketSettings } from "@/modules/market/service";
import { fieldCls, Flash, fmtTime } from "@/modules/market/ui";

export async function generateMetadata({ params }: PageProps<"/[locale]/wallet">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "wallet" });
  return buildMetadata({ locale, path: "/wallet", title: t("title"), description: t("intro"), noindex: true });
}

const TOPUP_TONE = { PENDING: "text-gold-bright", APPROVED: "text-success", REJECTED: "text-ember" } as const;

export default async function WalletPage({ params, searchParams }: PageProps<"/[locale]/wallet">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const session = await auth();
  if (!session?.user) return redirect({ href: "/login", locale });
  const userId = session.user.id;
  const [t, sp, balance, history, topups, cfg] = await Promise.all([
    getTranslations("wallet"),
    searchParams,
    creditBalance(userId),
    creditHistory(userId),
    myTopups(userId),
    marketSettings(),
  ]);
  const nf = new Intl.NumberFormat(locale === "th" ? "th-TH" : "en-US");

  return (
    <section className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="font-display text-3xl text-gilded">{t("title")}</h1>
      <p className="mt-2 text-sm text-muted">{t("intro")}</p>
      <div className="mt-4">
        <Flash ns="wallet" sp={sp} />
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-[16rem_1fr]">
        <div className="panel p-6">
          <p className="text-xs text-faint">{t("balance")}</p>
          <p className="mt-1 text-4xl font-semibold text-gold-bright tabular-nums">{nf.format(balance)}</p>
        </div>

        <form action={topupAction} className="panel space-y-4 p-6">
          <input type="hidden" name="locale" value={locale} />
          <h2 className="font-medium">{t("topupTitle")}</h2>
          <p className="text-xs text-muted">{t("topupHint")}</p>
          <p className="rounded-lg border border-line-strong bg-bg-sunken p-3 text-sm whitespace-pre-line">{cfg.topupInfo || t("noTopupInfo")}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="text-muted">{t("amount")}</span>
              <input type="number" name="amount" required min={TOPUP_MIN} max={TOPUP_MAX} defaultValue={typeof sp.amount === "string" && /^\d{1,6}$/.test(sp.amount) ? sp.amount : undefined} className={fieldCls} />
            </label>
            <label className="block text-sm">
              <span className="text-muted">{t("reference")}</span>
              <input name="reference" maxLength={200} className={fieldCls} />
            </label>
          </div>
          <label className="block text-sm">
            <span className="text-muted">{t("slip")}</span>
            <input type="file" name="slip" required accept="image/png,image/jpeg,image/webp,image/gif" className="mt-1 block w-full text-sm text-muted file:mr-3 file:rounded-md file:border-0 file:bg-bg-raised file:px-3 file:py-2 file:text-text" />
            <span className="mt-1 block text-xs text-faint">{t("slipHint")}</span>
          </label>
          <button className="btn-gold">{t("submit")}</button>
        </form>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <div className="panel p-6">
          <h2 className="mb-3 font-medium">{t("requests")}</h2>
          {topups.length === 0 ? (
            <p className="text-sm text-faint">{t("empty")}</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {topups.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    <span className="tabular-nums">{nf.format(r.amount)}</span>
                    <span className="ml-2 text-xs text-faint">{fmtTime(r.createdAt, locale)}</span>
                    {r.adminNote && <span className="block text-xs text-muted">{r.adminNote}</span>}
                  </span>
                  <span className={`text-xs ${TOPUP_TONE[r.status]}`}>{t(`status.${r.status}`)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="panel p-6">
          <h2 className="mb-3 font-medium">{t("history")}</h2>
          {history.length === 0 ? (
            <p className="text-sm text-faint">{t("empty")}</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {history.map((h) => (
                <li key={h.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="min-w-0">
                    <span>{t(`reason.${h.reason}`)}</span>
                    <span className="block truncate text-xs text-faint">
                      {fmtTime(h.createdAt, locale)}
                      {h.note && <> · {h.note}</>}
                    </span>
                  </span>
                  <span className={`shrink-0 tabular-nums ${h.amount < 0 ? "text-ember" : "text-success"}`}>
                    {h.amount > 0 ? "+" : ""}
                    {nf.format(h.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
