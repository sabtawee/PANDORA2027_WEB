import { getTranslations } from "next-intl/server";
import { cancelTradeAction } from "./actions";

/**
 * Cancel / withdraw with a second click to confirm (no JS: a <details> that
 * opens the real button), so a stray tap never unlocks or refunds anything.
 */
export async function CancelTradeButton({
  tradeId,
  locale,
  label,
  note,
  back,
  compact = false,
}: {
  tradeId: string;
  locale: string;
  label: string;
  note: string;
  /** Where to land afterwards (defaults to the trade page) */
  back?: string;
  compact?: boolean;
}) {
  const t = await getTranslations("trade");
  return (
    <details className="group relative">
      <summary
        className={`cursor-pointer list-none rounded-md border border-ember/60 text-ember hover:bg-ember/10 ${compact ? "px-2 py-0.5 text-xs" : "px-4 py-2 text-sm"}`}
      >
        {label}
      </summary>
      <form action={cancelTradeAction} className="panel absolute right-0 z-20 mt-2 w-72 space-y-3 p-4 text-left shadow-xl">
        <input type="hidden" name="id" value={tradeId} />
        <input type="hidden" name="locale" value={locale} />
        {back && <input type="hidden" name="back" value={back} />}
        <p className="text-sm">{note}</p>
        <button className="w-full rounded-md bg-ember px-4 py-2 text-sm font-medium text-bg hover:opacity-90">{t("confirmCancel")}</button>
      </form>
    </details>
  );
}
