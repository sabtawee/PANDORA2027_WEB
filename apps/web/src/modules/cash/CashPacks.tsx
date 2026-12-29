"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Link } from "@/core/i18n/navigation";
import { buyCashAction } from "./actions";

interface CashTexts {
  sendTo: string;
  agree: string;
  baht: string;
}

function Submit({ label, disabled }: { label: string; disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={disabled || pending} className="btn-gold w-full disabled:cursor-not-allowed disabled:opacity-50">
      {pending ? "…" : label}
    </button>
  );
}

/** Pick a pack, pick a game ID, tick the box, buy. The server checks every choice again. */
export function CashPacks({
  packs,
  accounts,
  balance,
  formKey,
  locale,
  t,
}: {
  /** Texts are per pack because the numbers in them are formatted on the server */
  packs: { baht: number; cash: number; cashText: string; confirm: string; notEnough: string }[];
  accounts: { id: string; username: string }[];
  balance: number;
  formKey: string;
  locale: string;
  t: CashTexts;
}) {
  const [baht, setBaht] = useState(packs[0].baht);
  const [agree, setAgree] = useState(false);
  const pack = packs.find((p) => p.baht === baht) ?? packs[0];
  const missing = pack.baht - balance;

  return (
    <form action={buyCashAction} className="mt-5">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="formKey" value={formKey} />
      <input type="hidden" name="cash" value={pack.cash} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {packs.map((p) => (
          <label
            key={p.baht}
            className="panel cursor-pointer px-3 py-5 text-center transition-colors hover:border-gold! has-checked:border-gold-bright! has-checked:shadow-[0_0_0_1px_var(--gold-bright)]! has-focus-visible:outline-2 has-focus-visible:outline-gold-bright"
          >
            <input type="radio" name="baht" value={p.baht} checked={p.baht === pack.baht} onChange={() => setBaht(p.baht)} className="sr-only" />
            <span className="block text-2xl font-semibold text-gold-bright tabular-nums">{p.cashText}</span>
            <span className="mt-1 block text-sm text-muted tabular-nums">
              {p.baht.toLocaleString("en-US")} {t.baht}
            </span>
          </label>
        ))}
      </div>
      <div className="panel mt-3 grid items-end gap-x-4 gap-y-3 p-5 text-sm md:grid-cols-[1fr_auto]">
        <label className="block">
          <span className="text-muted">{t.sendTo}</span>
          <select name="linkId" required className="mt-1 block h-11 w-full rounded-lg border border-line-strong bg-bg-sunken px-3 text-sm outline-none focus:border-gold">
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.username}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-start gap-2 text-xs text-muted md:row-start-2">
          <input type="checkbox" name="agree" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 accent-[var(--gold)]" />
          {t.agree}
        </label>
        {/* Same height as the ID field and on its line; on phones it comes after the checkbox */}
        <div className="grid *:h-11! *:py-0! md:col-start-2 md:row-start-1">
          {missing > 0 ? (
            <Link href={`/wallet?amount=${Math.max(10, missing)}`} className="btn-gold">
              {pack.notEnough}
            </Link>
          ) : (
            <Submit label={pack.confirm} disabled={!agree || !accounts.length} />
          )}
        </div>
      </div>
    </form>
  );
}
