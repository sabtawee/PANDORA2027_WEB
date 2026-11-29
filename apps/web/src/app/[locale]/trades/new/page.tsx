import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { auth } from "@/core/auth";
import { prisma } from "@/core/db/prisma";
import { Link, redirect } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { createTradeAction } from "@/modules/market/actions";
import { isMarketEnabled, marketSettings, sellBlock } from "@/modules/market/service";
import { fieldCls, Flash, fmtTime } from "@/modules/market/ui";

export async function generateMetadata({ params }: PageProps<"/[locale]/trades/new">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "trade" });
  return buildMetadata({ locale, path: "/trades/new", title: t("newTitle"), description: t("newTitle"), noindex: true });
}

export default async function NewTradePage({ params, searchParams }: PageProps<"/[locale]/trades/new">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const session = await auth();
  if (!session?.user) return redirect({ href: "/login", locale });
  const [t, sp, enabled, cfg] = await Promise.all([getTranslations("trade"), searchParams, isMarketEnabled(), marketSettings()]);
  const linkId = typeof sp.link === "string" ? sp.link : "";
  const link = linkId ? await prisma.gameAccountLink.findFirst({ where: { id: linkId, userId: session.user.id, status: "ACTIVE" } }) : null;
  const block = await sellBlock(link, cfg);
  const tg = await getTranslations("gameAccount");
  const radio = "flex cursor-pointer items-start gap-3 rounded-lg border border-line-strong p-3 has-[:checked]:border-gold has-[:checked]:bg-bg-raised";

  return (
    <section className="mx-auto max-w-2xl px-4 py-12">
      <p className="mb-4 text-sm">
        <Link href={{ pathname: "/game-accounts", query: link ? { id: link.id } : {} }} className="text-faint hover:text-text">
          ←
        </Link>
      </p>
      <h1 className="font-display text-3xl text-gilded">{t("newTitle")}</h1>
      {link && <p className="mt-2 font-mono text-muted">{t("newIntro", { username: link.username })}</p>}
      <div className="mt-4">
        <Flash ns="trade" sp={sp} />
      </div>

      {!enabled || !link || block ? (
        <p className="panel mt-6 p-6 text-sm text-muted">
          {!enabled
            ? t("err.disabled")
            : block?.code === "inTrade"
              ? t("err.inTrade")
              : block && block.code !== "notFound"
                ? tg(`sellBlocked.${block.code}`, { ...block.params, date: fmtTime(block.until, locale) })
                : t("cannotSell")}
        </p>
      ) : (
        <form action={createTradeAction} className="panel mt-6 space-y-6 p-6">
          <input type="hidden" name="linkId" value={link.id} />
          <input type="hidden" name="locale" value={locale} />

          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm text-muted">{t("mode")}</legend>
            <label className={radio}>
              <input type="radio" name="mode" value="MARKET" defaultChecked className="mt-1 accent-[var(--gold)]" />
              <span>
                <span className="block font-medium">{t("modeMarket")}</span>
                <span className="text-xs text-faint">{t("modeMarketHint")}</span>
              </span>
            </label>
            <label className={radio}>
              <input type="radio" name="mode" value="DIRECT" className="mt-1 accent-[var(--gold)]" />
              <span>
                <span className="block font-medium">{t("modeDirect")}</span>
                <span className="text-xs text-faint">{t("modeDirectHint")}</span>
              </span>
            </label>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm text-muted">{t("payment")}</legend>
            <label className={radio}>
              <input type="radio" name="payment" value="CREDIT" defaultChecked className="mt-1 accent-[var(--gold)]" />
              <span>
                <span className="block font-medium">🛡 {t("payCredit")}</span>
                <span className="text-xs text-faint">{t("payCreditHint", { fee: cfg.feePercent })}</span>
              </span>
            </label>
            <label className={radio}>
              <input type="radio" name="payment" value="OFFSITE" className="mt-1 accent-[var(--gold)]" />
              <span>
                <span className="block font-medium">⚠ {t("payOffsite")}</span>
                <span className="text-xs text-faint">{t("payOffsiteHint")}</span>
              </span>
            </label>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="text-muted">{t("price")}</span>
              <input type="number" name="price" required min={0} max={cfg.maxPrice} className={fieldCls} />
              <span className="mt-1 block text-xs text-faint">
                {t("priceHintCredit")} · {t("priceHintOffsite")}
              </span>
            </label>
            <label className="block text-sm">
              <span className="text-muted">{t("buyerCode")}</span>
              <input name="buyerCode" maxLength={12} className={`${fieldCls} uppercase`} />
              <span className="mt-1 block text-xs text-faint">{t("buyerCodeHint")}</span>
            </label>
          </div>

          <label className="block text-sm">
            <span className="text-muted">{t("listTitleField")}</span>
            <input name="title" maxLength={80} className={fieldCls} />
          </label>
          <label className="block text-sm">
            <span className="text-muted">{t("descriptionField")}</span>
            <textarea name="description" maxLength={2000} rows={4} className={fieldCls} />
          </label>
          <label className="block text-sm">
            <span className="text-muted">{t("contact")}</span>
            <input name="contact" maxLength={100} className={fieldCls} />
            <span className="mt-1 block text-xs text-faint">{t("contactHint")}</span>
          </label>

          <label className="block rounded-lg border border-gold/40 bg-gold/5 p-4 text-sm">
            <span className="font-medium">🔑 {t("currentPassword")}</span>
            <input name="currentPassword" type="password" required minLength={6} maxLength={24} autoComplete="current-password" className={fieldCls} />
            <span className="mt-1 block text-xs text-faint">{t("currentPasswordHint")}</span>
          </label>

          <p className="text-xs text-faint">{t("rules", { age: cfg.minAccountAgeDays })}</p>
          <button className="btn-gold">{t("submit")}</button>
        </form>
      )}
    </section>
  );
}
