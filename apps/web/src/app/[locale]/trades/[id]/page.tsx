import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { auth } from "@/core/auth";
import { Link, redirect } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { AutoRefresh } from "@/modules/game-account/AutoRefresh";
import { buyerConfirmAction, cancelTradeAction, disputeAction, reserveAction, sellerConfirmAction } from "@/modules/market/actions";
import { CancelTradeButton } from "@/modules/market/CancelTradeButton";
import { tradeForUser } from "@/modules/market/queries";
import { CharacterTable, fieldCls, Flash, fmtTime, PaymentPill, Price, StatusPill } from "@/modules/market/ui";

export async function generateMetadata({ params }: PageProps<"/[locale]/trades/[id]">): Promise<Metadata> {
  const { locale, id } = (await params) as { locale: Locale; id: string };
  const t = await getTranslations({ locale, namespace: "trade" });
  return buildMetadata({ locale, path: `/trades/${id}`, title: t("listTitle"), description: t("listTitle"), noindex: true });
}

const STEPS = ["locked", "buyer", "confirm", "admin", "done"] as const;
const STEP_OF: Record<string, number> = { PENDING_LOCK: -1, LISTED: 0, RESERVED: 0, LOCKED: 1, AWAITING_ADMIN: 2, TRANSFERRING: 3, FAILED: 3, COMPLETED: 4 };

export default async function TradePage({ params, searchParams }: PageProps<"/[locale]/trades/[id]">) {
  const { locale, id } = (await params) as { locale: Locale; id: string };
  setRequestLocale(locale);
  const session = await auth();
  if (!session?.user) return redirect({ href: "/login", locale });
  const [t, sp, view] = await Promise.all([getTranslations("trade"), searchParams, tradeForUser(session.user.id, id)]);
  if (!view) notFound();
  const { trade, role, snapshot } = view;
  const nf = new Intl.NumberFormat(locale === "th" ? "th-TH" : "en-US");
  const ended = ["CANCELLED", "REJECTED"].includes(trade.status);
  const current = STEP_OF[trade.status] ?? 0;
  const fee = Math.floor((trade.price * trade.feePercent) / 100);
  const busy = ["PENDING_LOCK", "TRANSFERRING"].includes(trade.status);
  const canCancel = ["PENDING_LOCK", "LISTED", "LOCKED"].includes(trade.status);
  // A buyer leaving a market listing only drops out; the listing stays (frozen) for others.
  const cancelNote =
    role === "buyer" ? t("cancelNoteBuyer") : trade.status === "LOCKED" ? t("cancelNoteSellerBuyer") : t("cancelNoteSeller");
  const cancelLabel = role === "buyer" ? (trade.mode === "MARKET" ? t("cancelPurchase") : t("declineOffer")) : trade.status === "LOCKED" ? t("cancelConfirm") : t("withdraw");
  const offerForMe = role === "buyer" && trade.status === "LISTED" && trade.mode === "DIRECT";
  const hidden = (k: string, v: string) => <input type="hidden" name={k} value={v} />;

  return (
    <section className="mx-auto max-w-4xl px-4 py-12">
      {busy && <AutoRefresh everyMs={5000} />}
      <p className="mb-4 text-sm">
        <Link href="/trades" className="text-faint hover:text-text">
          ← {t("listTitle")}
        </Link>
      </p>
      <Flash ns="trade" sp={sp} />

      {/* ───── Header ───── */}
      <div className="panel mt-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs text-faint">{t(`role.${role}`)}</p>
            <h1 className="font-mono text-2xl text-gilded">{view.username ?? "🔒"}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PaymentPill payment={trade.payment} />
            <StatusPill status={trade.status} />
            {canCancel && !offerForMe && <CancelTradeButton tradeId={trade.id} locale={locale} label={cancelLabel} note={cancelNote} />}
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
          <Info label={t("price")} value={<Price price={trade.price} payment={trade.payment} />} />
          {role === "seller" && trade.payment === "CREDIT" && trade.feePercent > 0 && (
            <Info label={t("fee", { fee: trade.feePercent })} value={<span className="text-xs">{t("net", { net: trade.price - fee })}</span>} />
          )}
          <Info label={t("counterpart")} value={role === "seller" ? (view.buyerName ?? "-") : view.sellerName} />
          {view.sellerContact && role === "buyer" && <Info label={t("sellerContact")} value={view.sellerContact} />}
          {view.buyerContact && role === "seller" && <Info label={t("buyerContact")} value={view.buyerContact} />}
        </dl>

        {!ended && (
          <ol className="mt-6 grid grid-cols-5 gap-1 text-center text-[11px]">
            {STEPS.map((s, i) => (
              <li key={s}>
                <span className={`block h-1.5 rounded-full ${i <= current ? "bg-gold" : "bg-line"}`} />
                <span className={`mt-1 block ${i <= current ? "text-text" : "text-faint"}`}>{t(`step.${s}`)}</span>
              </li>
            ))}
          </ol>
        )}
      </div>

      {/* ───── What happens now ───── */}
      <div className="mt-4 space-y-4">
        {offerForMe && (
          <div className="panel flex flex-wrap items-center justify-between gap-3 p-6">
            <p className="font-medium">{t("offerListed")}</p>
            <div className="flex gap-2">
              <form action={reserveAction}>
                {hidden("id", trade.id)}
                {hidden("locale", locale)}
                {hidden("from", "trade")}
                {hidden("agree", "on")}
                <button className="btn-gold text-sm">{t("acceptOffer")}</button>
              </form>
              <form action={cancelTradeAction}>
                {hidden("id", trade.id)}
                {hidden("locale", locale)}
                <button className="btn-ghost text-sm">{t("declineOffer")}</button>
              </form>
            </div>
          </div>
        )}

        {trade.status === "PENDING_LOCK" && <p className="panel p-6 text-sm text-muted">⏳ {t("waitLock")}</p>}
        {trade.status === "LISTED" && role === "seller" && <p className="panel p-6 text-sm text-success">🔒 {t(trade.mode === "MARKET" ? "listedLocked" : "offerLocked")}</p>}

        {snapshot && !ended && (
          <div className="panel p-6">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-medium">🔒 {t("snapshotTitle")}</h2>
              <p className="text-xs text-faint">
                {fmtTime(trade.lockedAt, locale)} · {t("storage", { stacks: snapshot.storage?.stacks ?? 0, items: snapshot.storage?.items ?? 0 })}
              </p>
            </div>
            <CharacterTable characters={(snapshot.snapshot?.characters ?? []).map((c) => ({ ...c, guildName: c.guildName }))} nf={nf} />
          </div>
        )}

        {trade.status === "LOCKED" && (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="panel p-6">
              {trade.buyerConfirmedAt ? (
                <p className="text-sm text-success">✓ {t("buyerDone")}</p>
              ) : role === "buyer" ? (
                <form action={buyerConfirmAction} className="space-y-3">
                  {hidden("id", trade.id)}
                  {hidden("locale", locale)}
                  <h2 className="font-medium">{t("buyerStepTitle")}</h2>
                  <p className="text-xs text-muted">{t("buyerStepHint")}</p>
                  <label className="block text-sm">
                    <span className="text-muted">{t("newPassword")}</span>
                    <input name="password" type="password" required minLength={6} maxLength={24} autoComplete="new-password" className={fieldCls} />
                  </label>
                  <label className="block text-sm">
                    <span className="text-muted">{t("confirmPassword")}</span>
                    <input name="confirm" type="password" required minLength={6} maxLength={24} autoComplete="new-password" className={fieldCls} />
                  </label>
                  <button className="btn-gold w-full">{t("buyerConfirm")}</button>
                </form>
              ) : (
                <p className="text-sm text-muted">⏳ {t("waitBuyer")}</p>
              )}
            </div>
            <div className="panel p-6">
              {trade.sellerConfirmedAt ? (
                <p className="text-sm text-success">✓ {t("sellerDone")}</p>
              ) : role === "seller" ? (
                <form action={sellerConfirmAction} className="space-y-3">
                  {hidden("id", trade.id)}
                  {hidden("locale", locale)}
                  <h2 className="font-medium">{t("sellerStepTitle")}</h2>
                  <p className="text-xs text-muted">{t("sellerStepHint")}</p>
                  <button className="btn-gold w-full">{t("sellerConfirm")}</button>
                </form>
              ) : (
                <p className="text-sm text-muted">⏳ {t("waitSeller")}</p>
              )}
            </div>
          </div>
        )}

        {trade.status === "AWAITING_ADMIN" && <p className="panel p-6 text-sm text-gold-bright">🛡 {t("awaitingAdmin")}</p>}
        {trade.status === "TRANSFERRING" && <p className="panel p-6 text-sm text-arcane-bright">⏳ {t("transferring")}</p>}
        {trade.status === "FAILED" && <p className="panel p-6 text-sm text-ember">{t("failed")}</p>}

        {trade.status === "COMPLETED" && (
          <div className="panel space-y-3 p-6">
            <p className="font-medium text-success">✓ {role === "buyer" ? t("completedBuyer", { username: view.username ?? "" }) : t("completedSeller")}</p>
            {trade.payment === "CREDIT" && trade.price > 0 && (
              <p className="text-sm text-muted">{trade.paidOutAt ? t("paidOut") : trade.disputedAt ? t("disputed") : t("payoutAt", { time: fmtTime(trade.payoutAt, locale) })}</p>
            )}
            {trade.refundedAt && <p className="text-sm text-muted">{t("refunded")}</p>}
            {role === "buyer" && trade.payment === "CREDIT" && !trade.paidOutAt && !trade.disputedAt && trade.payoutAt && (
              <details className="border-t border-line pt-3">
                <summary className="cursor-pointer text-sm text-ember">{t("dispute")}</summary>
                <form action={disputeAction} className="mt-3 space-y-3">
                  {hidden("id", trade.id)}
                  {hidden("locale", locale)}
                  <p className="text-xs text-muted">{t("disputeHint", { time: fmtTime(trade.payoutAt, locale) })}</p>
                  <textarea name="note" required minLength={5} maxLength={500} rows={3} placeholder={t("disputeNote")} className={fieldCls} />
                  <button className="rounded-md border border-ember/60 px-4 py-2 text-sm text-ember hover:bg-ember/10">{t("dispute")}</button>
                </form>
              </details>
            )}
          </div>
        )}

        {ended && (
          <p className="panel p-6 text-sm text-muted">
            {t("cancelledBy", { by: t(`by.${(trade.cancelledBy ?? "SYSTEM") as "SELLER" | "BUYER" | "ADMIN" | "SYSTEM"}`) })}
            {trade.cancelReason && <> · {trade.cancelReason}</>}
            {trade.refundedAt && <> · {t("refunded")}</>}
          </p>
        )}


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
