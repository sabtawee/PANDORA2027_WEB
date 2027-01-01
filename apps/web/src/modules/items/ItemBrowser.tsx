"use client";

import { useMemo, useState } from "react";
import type { EquipGroup, ItemCategory, ItemView, SlotName } from "./view";

export interface ItemBrowserLabels {
  tabs: Record<"inventory" | "cart" | "storage", string>;
  filters: Record<"all" | ItemCategory, string>;
  groups: Record<EquipGroup, string>;
  slots: Record<SlotName, string>;
  empty: string;
  emptySlot: string;
  pick: string;
  stats: Record<"type" | "weight" | "atk" | "matk" | "def" | "range" | "equipLevel" | "weaponLevel" | "armorLevel" | "amount" | "cards" | "options" | "enchant", string>;
  broken: string;
  bound: string;
  crafted: string;
  expires: string;
  noInfo: string;
  option: string;
}

type Tab = "inventory" | "cart" | "storage";
type Slots = Record<EquipGroup, { name: SlotName; item: ItemView | null }[]>;

/**
 * Item descriptions use the client's ^RRGGBB colour codes (^000000 = default).
 * Dark client colours are lifted so they stay readable on the dark theme.
 */
export function ColoredLine({ line }: { line: string }) {
  const parts = line.split(/\^([0-9a-fA-F]{6})/);
  const out: React.ReactNode[] = [];
  let color: string | null = null;
  parts.forEach((p, i) => {
    if (i % 2 === 1) {
      color = p.toLowerCase() === "000000" ? null : readable(p);
      return;
    }
    if (p) out.push(color ? <span key={i} style={{ color }}>{p}</span> : <span key={i}>{p}</span>);
  });
  return <>{out.length ? out : " "}</>;
}

function readable(hex: string) {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  return `hsl(${Math.round(h * 60 + 360) % 360} ${Math.round(s * 100)}% ${Math.round(Math.max(l, 0.68) * 100)}%)`;
}

function Icon({ item, size = 48 }: { item: ItemView; size?: number }) {
  return item.icon ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={item.icon} alt="" width={size} height={size} className="[image-rendering:pixelated]" loading="lazy" />
  ) : (
    <span style={{ width: size, height: size }} className="grid place-items-center rounded bg-bg text-xs text-faint">?</span>
  );
}

export function ItemBrowser({ equipment, lists, labels, locale }: { equipment: Slots; lists: Record<Tab, ItemView[]>; labels: ItemBrowserLabels; locale: string }) {
  const [tab, setTab] = useState<Tab>("inventory");
  const [filter, setFilter] = useState<"all" | ItemCategory>("all");
  const firstWorn = (Object.values(equipment).flat().find((s) => s.item)?.item ?? lists.inventory[0] ?? null) as ItemView | null;
  const [selected, setSelected] = useState<ItemView | null>(firstWorn);
  const nf = useMemo(() => new Intl.NumberFormat(locale === "th" ? "th-TH" : "en-US"), [locale]);
  const shown = lists[tab].filter((i) => filter === "all" || i.category === filter);
  const isSel = (i: ItemView | null) => !!i && selected?.rowId === i.rowId;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="min-w-0 space-y-6">
        {/* ───── Equipment ───── */}
        <div className="grid gap-4 md:grid-cols-3">
          {(Object.keys(equipment) as EquipGroup[]).map((g) =>
            // Costume slots always show, like in the game. Shadow gear only when some is worn
            g === "shadow" && equipment[g].every((s) => !s.item) ? null : (
              <section key={g} className={`panel p-3 ${g !== "shadow" ? "md:col-span-3" : ""}`}>
                <h3 className="mb-2 px-1 text-xs tracking-wide text-faint uppercase">{labels.groups[g]}</h3>
                <ul className={`grid gap-1.5 ${g !== "shadow" ? "sm:grid-cols-2" : ""}`}>
                  {equipment[g].map((s) => (
                    <li key={s.name}>
                      <button
                        type="button"
                        disabled={!s.item}
                        onClick={() => s.item && setSelected(s.item)}
                        className={`flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left text-sm transition-colors ${
                          isSel(s.item) ? "border-gold bg-bg-raised" : "border-line bg-bg-sunken enabled:hover:border-line-strong"
                        }`}
                      >
                        {s.item ? <Icon item={s.item} size={32} /> : <span className="size-8 rounded border border-dashed border-line" />}
                        <span className="min-w-0 flex-1">
                          <span className="block text-[10px] text-faint">{labels.slots[s.name]}</span>
                          <span className={`block truncate ${s.item ? "" : "text-faint"}`}>{s.item ? s.item.displayName : labels.emptySlot}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ),
          )}
        </div>

        {/* ───── Bags ───── */}
        <section className="panel p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="tablist" className="flex gap-1">
              {(["inventory", "cart", "storage"] as const).map((k) => (
                <button
                  key={k}
                  role="tab"
                  type="button"
                  aria-selected={tab === k}
                  onClick={() => setTab(k)}
                  className={`rounded-md px-3 py-1.5 text-sm ${tab === k ? "bg-bg-raised text-gold-bright" : "text-muted hover:text-text"}`}
                >
                  {labels.tabs[k]} <span className="text-xs text-faint tabular-nums">{lists[k].length}</span>
                </button>
              ))}
            </div>
            <div className="flex gap-1">
              {(["all", "usable", "equip", "etc"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className={`rounded-full border px-2.5 py-0.5 text-xs ${filter === f ? "border-gold text-gold-bright" : "border-line text-muted hover:border-line-strong"}`}
                >
                  {labels.filters[f]}
                </button>
              ))}
            </div>
          </div>

          {shown.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">{labels.empty}</p>
          ) : (
            <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(3.5rem,1fr))] gap-1.5">
              {shown.map((i) => (
                <li key={i.rowId}>
                  <button
                    type="button"
                    onClick={() => setSelected(i)}
                    title={i.displayName}
                    aria-label={`${i.displayName} × ${i.amount}`}
                    className={`relative grid aspect-square w-full place-items-center rounded-md border transition-colors ${
                      isSel(i) ? "border-gold bg-bg-raised" : "border-line bg-bg-sunken hover:border-line-strong"
                    } ${i.broken ? "opacity-60" : ""}`}
                  >
                    <Icon item={i} size={36} />
                    {i.amount > 1 && <span className="absolute right-1 bottom-0.5 text-[10px] font-semibold tabular-nums text-text [text-shadow:0_0_3px_#000]">{nf.format(i.amount)}</span>}
                    {i.refine > 0 && <span className="absolute top-0.5 left-1 text-[10px] font-semibold text-gold-bright [text-shadow:0_0_3px_#000]">+{i.refine}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* ───── Detail ───── */}
      <aside className="lg:sticky lg:top-24 lg:self-start">
        {selected ? <ItemDetail item={selected} labels={labels} nf={nf} locale={locale} /> : <p className="panel p-6 text-center text-sm text-muted">{labels.pick}</p>}
      </aside>
    </div>
  );
}

function ItemDetail({ item, labels, nf, locale }: { item: ItemView; labels: ItemBrowserLabels; nf: Intl.NumberFormat; locale: string }) {
  const s = labels.stats;
  const rows: [string, React.ReactNode][] = [
    [s.type, [item.type, item.subType].filter(Boolean).join(" · ")],
    [s.amount, item.amount > 1 ? nf.format(item.amount) : null],
    [s.atk, item.atk],
    [s.matk, item.matk],
    [s.def, item.def],
    [s.range, item.range && item.range > 1 ? item.range : null],
    [s.weaponLevel, item.weaponLevel],
    [s.armorLevel, item.armorLevel],
    [s.equipLevel, item.equipLevel],
    [s.weight, item.weight ? nf.format(item.weight / 10) : null],
    [s.enchant, item.enchantGrade > 0 ? item.enchantGrade : null],
  ];
  return (
    <article className="panel overflow-hidden">
      <header className="flex gap-3 border-b border-line p-4">
        <div className="grid size-16 shrink-0 place-items-center rounded-lg bg-bg-sunken">
          <Icon item={item} size={48} />
        </div>
        <div className="min-w-0">
          <h3 className="font-medium leading-snug text-gilded">{item.displayName}</h3>
          <p className="mt-0.5 text-xs text-faint">#{item.itemId}</p>
          <div className="mt-1 flex flex-wrap gap-1 text-[10px]">
            {item.broken && <span className="rounded border border-ember/60 px-1 text-ember">{labels.broken}</span>}
            {item.bound && <span className="rounded border border-arcane/60 px-1 text-arcane-bright">{labels.bound}</span>}
            {item.crafted && <span className="rounded border border-line-strong px-1 text-muted">{labels.crafted}</span>}
            {item.expireTime > 0 && (
              <span className="rounded border border-gold/50 px-1 text-gold-bright">
                {labels.expires} {new Date(item.expireTime * 1000).toLocaleString(locale === "th" ? "th-TH" : "en-GB", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" })}
              </span>
            )}
          </div>
        </div>
      </header>

      {item.picture && (
        <div className="grid place-items-center bg-bg-sunken py-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.picture} alt="" width={75} height={100} className="h-[150px] w-auto [image-rendering:pixelated]" loading="lazy" />
        </div>
      )}

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 p-4 text-sm">
        {rows
          .filter(([, v]) => v !== null && v !== undefined && v !== "")
          .map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-xs text-faint">{k}</dt>
              <dd className="truncate tabular-nums">{v}</dd>
            </div>
          ))}
      </dl>

      {item.slots > 0 && (
        <div className="border-t border-line p-4">
          <p className="mb-2 text-xs text-faint">{s.cards}</p>
          <ul className="space-y-1">
            {Array.from({ length: item.slots }, (_, i) => item.cards[i] ?? null).map((c, i) => (
              <li key={i} className="flex items-center gap-2 text-sm">
                {c?.icon ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.icon} alt="" width={24} height={24} className="[image-rendering:pixelated]" />
                ) : (
                  <span className="size-6 rounded border border-dashed border-line" />
                )}
                <span className={c ? "" : "text-faint"}>{c ? c.name : labels.emptySlot}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {item.options.length > 0 && (
        <div className="border-t border-line p-4">
          <p className="mb-2 text-xs text-faint">{s.options}</p>
          <ul className="space-y-0.5 text-sm text-arcane-bright">
            {item.options.map((o, i) => (
              <li key={i}>
                {labels.option} #{o.id}: {o.value > 0 ? "+" : ""}
                {o.value}
              </li>
            ))}
          </ul>
        </div>
      )}

      {item.desc.length > 0 ? (
        <div className="max-h-80 space-y-0.5 overflow-y-auto border-t border-line p-4 text-xs leading-relaxed text-muted">
          {item.desc.map((l, i) => (
            <p key={i}>
              <ColoredLine line={l} />
            </p>
          ))}
        </div>
      ) : (
        !item.known && <p className="border-t border-line p-4 text-xs text-faint">{labels.noInfo}</p>
      )}
    </article>
  );
}
