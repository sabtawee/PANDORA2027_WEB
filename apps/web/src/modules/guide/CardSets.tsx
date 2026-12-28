"use client";

import { useState } from "react";
import { Link } from "@/core/i18n/navigation";
import type { GuideSet } from "./data";

type Labels = { search: string; reward: string; found: string; empty: string };

/** All card sets with a search box. Without JavaScript the full list is still there. */
export function CardSets({ sets, labels }: { sets: GuideSet[]; labels: Labels }) {
  const [find, setFind] = useState("");
  const word = find.trim().toLowerCase();
  const shown = word ? sets.filter((s) => [s.title, s.desc, ...s.rewards, ...s.cards.map((c) => c.name)].some((x) => x.toLowerCase().includes(word))) : sets;

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <input
          type="search"
          value={find}
          onChange={(e) => setFind(e.target.value)}
          placeholder={labels.search}
          aria-label={labels.search}
          className="w-full max-w-sm rounded-lg border border-line-strong bg-bg-sunken px-4 py-2.5 text-sm placeholder:text-faint"
        />
        <p role="status" className="text-sm text-faint">
          {word && (shown.length ? labels.found.replace("{n}", String(shown.length)) : labels.empty)}
        </p>
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        {shown.map((s) => (
          <article key={s.id} className="panel flex flex-col p-4 sm:p-5">
            <h3 className="font-medium text-gold-bright">{s.title}</h3>
            <p className="text-sm text-muted">{s.desc}</p>
            <ul className="mt-4 grid flex-1 grid-cols-5 gap-2">
              {s.cards.map((c) => (
                <li key={c.id}>
                  <Link href={`/database/items/${c.id}`} prefetch={false} data-item={c.id} className="group block text-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/guide/cards/${c.id}.jpg`} alt="" width={180} height={240} loading="lazy" className="w-full rounded border border-line group-hover:border-gold" />
                    <span className="mt-1.5 block text-xs leading-snug text-muted group-hover:text-gold-bright">{c.name.replace(/ Card$/, "")}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-4 flex flex-wrap justify-between gap-2 border-t border-line/60 pt-3 text-sm">
              <span className="text-muted">{labels.reward}</span>
              <strong className="font-medium text-gold-bright">{s.rewards.join(" · ")}</strong>
            </p>
          </article>
        ))}
      </div>
    </>
  );
}
