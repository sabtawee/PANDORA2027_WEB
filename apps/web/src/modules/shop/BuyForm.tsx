"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { buyTierAction } from "./actions";

export interface BuyAccount {
  linkId: string;
  username: string;
  /** This ID already has this tier in the current period */
  bought: boolean;
  /** stepUp pack and the previous tier is missing for this ID */
  locked: boolean;
  characters: { charId: number; name: string; level: number; job: string }[];
}

export interface BuyTexts {
  sendTo: string;
  character: string;
  pick: string;
  bought: string;
  stepUp: string;
  noChars: string;
  agree: string;
  confirm: string;
  notEnough: string;
  allBought: string;
}

function Submit({ label, disabled }: { label: string; disabled: boolean }) {
  // Disabled while the request runs, so a double click sends one purchase.
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={disabled || pending} className="btn-gold w-full disabled:cursor-not-allowed disabled:opacity-50">
      {pending ? "…" : label}
    </button>
  );
}

/** Pick game ID → character, tick the box, buy. The server checks every choice again. */
export function BuyForm({ tierId, locale, accounts, canAfford, t }: { tierId: string; locale: string; accounts: BuyAccount[]; canAfford: boolean; t: BuyTexts }) {
  const firstOpen = accounts.find((a) => !a.bought && !a.locked && a.characters.length);
  const [linkId, setLinkId] = useState(firstOpen?.linkId ?? "");
  const account = accounts.find((a) => a.linkId === linkId);
  const [charId, setCharId] = useState<number | "">(firstOpen?.characters[0]?.charId ?? "");
  const [agree, setAgree] = useState(false);

  if (!accounts.some((a) => !a.bought)) return <p className="text-sm text-success">✓ {t.allBought}</p>;
  const selectCls = "mt-1 w-full rounded-lg border border-line-strong bg-bg-sunken px-3 py-2 text-sm outline-none focus:border-gold";

  return (
    <form action={buyTierAction} className="space-y-3 text-sm">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="tierId" value={tierId} />
      <label className="block">
        <span className="text-muted">{t.sendTo}</span>
        <select
          name="linkId"
          required
          value={linkId}
          onChange={(e) => {
            setLinkId(e.target.value);
            setCharId(accounts.find((a) => a.linkId === e.target.value)?.characters[0]?.charId ?? "");
          }}
          className={selectCls}
        >
          <option value="">{t.pick}</option>
          {accounts.map((a) => (
            <option key={a.linkId} value={a.linkId} disabled={a.bought || a.locked || !a.characters.length}>
              {a.username}
              {a.bought ? ` (${t.bought})` : a.locked ? ` (${t.stepUp})` : !a.characters.length ? ` (${t.noChars})` : ""}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="text-muted">{t.character}</span>
        <select name="charId" required value={charId} onChange={(e) => setCharId(Number(e.target.value) || "")} disabled={!account} className={selectCls}>
          <option value="">{t.pick}</option>
          {account?.characters.map((c) => (
            <option key={c.charId} value={c.charId}>
              {c.name} · {c.job} Lv.{c.level}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-start gap-2 text-xs text-muted">
        <input type="checkbox" name="agree" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 accent-[var(--gold)]" />
        {t.agree}
      </label>
      <Submit label={canAfford ? t.confirm : t.notEnough} disabled={!canAfford || !linkId || !charId || !agree} />
    </form>
  );
}
