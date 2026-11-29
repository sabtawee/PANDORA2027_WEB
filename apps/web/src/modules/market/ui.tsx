import { getTranslations } from "next-intl/server";
import type { GameCharacter, TradePayment, TradeStatus } from "@/generated/prisma/client";
import { jobName } from "@/modules/game-account/jobs";

export const fieldCls = "mt-1 w-full rounded-lg border border-line-strong bg-bg-sunken px-3 py-2 outline-none focus:border-gold";

const STATUS_TONE: Record<TradeStatus, string> = {
  PENDING_LOCK: "border-arcane/60 text-arcane-bright",
  LISTED: "border-gold/50 text-gold-bright",
  RESERVED: "border-arcane/60 text-arcane-bright",
  LOCKED: "border-arcane/60 text-arcane-bright",
  AWAITING_ADMIN: "border-gold/50 text-gold-bright",
  TRANSFERRING: "border-arcane/60 text-arcane-bright",
  COMPLETED: "border-success/50 text-success",
  CANCELLED: "border-line-strong text-muted",
  REJECTED: "border-ember/60 text-ember",
  FAILED: "border-ember/60 bg-ember/10 text-ember",
};

export async function StatusPill({ status }: { status: TradeStatus }) {
  const t = await getTranslations("trade");
  return <span className={`inline-block shrink-0 rounded border px-1.5 py-0.5 text-xs ${STATUS_TONE[status]}`}>{t(`status.${status}`)}</span>;
}

export async function PaymentPill({ payment }: { payment: TradePayment }) {
  const t = await getTranslations("market");
  return payment === "CREDIT" ? (
    <span className="inline-block rounded border border-success/50 px-1.5 py-0.5 text-xs text-success">🛡 {t("payCredit")}</span>
  ) : (
    <span className="inline-block rounded border border-ember/60 px-1.5 py-0.5 text-xs text-ember">⚠ {t("payOffsite")}</span>
  );
}

export async function Price({ price, payment, className = "" }: { price: number; payment: TradePayment; className?: string }) {
  const t = await getTranslations("market");
  return <span className={`font-semibold text-gold-bright tabular-nums ${className}`}>{t(payment === "CREDIT" ? "priceCredit" : "priceOffsite", { price })}</span>;
}

/** Success / error banner from ?ok= / ?err= (+ ?p_<name>= params). */
export async function Flash({ ns, sp }: { ns: "trade" | "wallet"; sp: Record<string, string | string[] | undefined> }) {
  // Keys come from the URL, so look them up untyped and only show known ones.
  const t = (await getTranslations(ns)) as unknown as { has(key: string): boolean; (key: string, values?: Record<string, string>): string };
  const ok = typeof sp.ok === "string" ? sp.ok : null;
  const err = typeof sp.err === "string" ? sp.err : null;
  const params = Object.fromEntries(Object.entries(sp).filter(([k, v]) => k.startsWith("p_") && typeof v === "string").map(([k, v]) => [k.slice(2), v as string]));
  const msg = (key: string) => (t.has(key) ? t(key, params) : null);
  if (err) {
    const text = msg(`err.${err}`);
    return text ? <p className="rounded-lg border border-ember/40 bg-ember/10 px-4 py-2 text-sm text-ember">{text}</p> : null;
  }
  if (ok) {
    const text = msg(`ok.${ok}`);
    return text ? <p className="rounded-lg border border-success/40 bg-success/10 px-4 py-2 text-sm text-success">{text}</p> : null;
  }
  return null;
}

type MiniChar = Pick<GameCharacter, "charId" | "name" | "jobId" | "baseLevel" | "jobLevel">;

export function CharacterChips({ characters, max = 3 }: { characters: MiniChar[]; max?: number }) {
  return (
    <ul className="space-y-1 text-sm">
      {characters.slice(0, max).map((c) => (
        <li key={c.charId} className="flex items-baseline justify-between gap-2">
          <span className="truncate">
            {c.name} <span className="text-xs text-gold-bright">{jobName(c.jobId)}</span>
          </span>
          <span className="shrink-0 text-xs text-muted tabular-nums">
            {c.baseLevel}/{c.jobLevel}
          </span>
        </li>
      ))}
      {characters.length > max && <li className="text-xs text-faint">+{characters.length - max}</li>}
    </ul>
  );
}

/** Full character table (listing detail, trade snapshot). */
export function CharacterTable({
  characters,
  nf,
}: {
  characters: Pick<GameCharacter, "charId" | "name" | "jobId" | "baseLevel" | "jobLevel" | "zeny" | "lastMap" | "guildName">[];
  nf: Intl.NumberFormat;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-faint">
          <tr>
            <th className="pb-2 font-normal">Name</th>
            <th className="pb-2 font-normal">Job</th>
            <th className="pb-2 text-right font-normal">Base / Job</th>
            <th className="pb-2 text-right font-normal">Zeny</th>
            <th className="pb-2 pl-4 font-normal">Map</th>
            <th className="pb-2 font-normal">Guild</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {characters.map((c) => (
            <tr key={c.charId}>
              <td className="py-2">{c.name}</td>
              <td className="py-2 text-gold-bright">{jobName(c.jobId)}</td>
              <td className="py-2 text-right tabular-nums">
                {c.baseLevel} / {c.jobLevel}
              </td>
              <td className="py-2 text-right tabular-nums">{nf.format(c.zeny)}</td>
              <td className="py-2 pl-4 font-mono text-xs text-muted">{c.lastMap}</td>
              <td className="py-2 text-muted">{c.guildName ?? "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function fmtTime(d: Date | null | undefined, locale: string) {
  if (!d) return "-";
  return d.toLocaleString(locale === "th" ? "th-TH" : "en-GB", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" });
}
