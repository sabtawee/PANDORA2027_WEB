import { Link } from "@/core/i18n/navigation";
import { mapImageUrl, mobImageUrl, type Mob } from "./data";

export const fieldCls = "mt-1 w-full rounded-lg border border-line-strong bg-bg-sunken px-3 py-2 text-sm outline-none focus:border-gold";

/** Drop chance (1/10000) as a percentage: 7000 → "70%", 1 → "0.01%", 0.5 → "0.005%". */
export function rateText(rate: number) {
  const pct = rate / 100;
  return `${pct.toLocaleString("en-US", { maximumFractionDigits: 3 })}%`;
}

type DatabaseTab = "monsters" | "items" | "world";

export function DatabaseTabs({ active, labels }: { active: DatabaseTab; labels: Record<DatabaseTab, string> }) {
  const tab = (key: DatabaseTab) =>
    `rounded-full px-4 py-1.5 text-sm transition ${active === key ? "bg-gold/15 text-gold-bright ring-1 ring-gold/40" : "text-muted hover:text-text"}`;
  return (
    <nav className="flex gap-2">
      <Link href="/database/monsters" className={tab("monsters")}>
        {labels.monsters}
      </Link>
      <Link href="/database/items" className={tab("items")}>
        {labels.items}
      </Link>
      <Link href="/database/world" className={tab("world")}>
        {labels.world}
      </Link>
    </nav>
  );
}

/** Monster picture, scaled down (never up) to fit a box. */
export function MobPicture({ mob, box, className = "" }: { mob: Pick<Mob, "img" | "name">; box: number; className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center justify-center ${className}`} style={{ width: box, height: box }}>
      {mob.img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mobImageUrl(mob.img)} alt={mob.name} loading="lazy" className="max-h-full max-w-full object-contain" />
      ) : (
        <span className="text-2xl text-faint" aria-hidden>
          ?
        </span>
      )}
    </span>
  );
}

export function ItemIcon({ src, name, size = 24 }: { src: string | null | undefined; name: string; size?: number }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={name} width={size} height={size} loading="lazy" className="shrink-0 [image-rendering:pixelated]" />
  ) : (
    <span className="inline-block shrink-0 rounded bg-bg-sunken" style={{ width: size, height: size }} aria-hidden />
  );
}

export function MobBadges({ mob, labels }: { mob: Pick<Mob, "mvp" | "boss">; labels: { mvp: string; boss: string } }) {
  if (mob.mvp) return <span className="rounded bg-ember/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ember">{labels.mvp}</span>;
  if (mob.boss) return <span className="rounded bg-arcane/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-arcane-bright">{labels.boss}</span>;
  return null;
}

/** Previous / next page links that keep the other query parameters. */
export function Pager({
  pathname,
  sp,
  page,
  pages,
  labels,
}: {
  pathname: string;
  sp: Record<string, string>;
  page: number;
  pages: number;
  labels: { prev: string; next: string; page: string };
}) {
  if (pages <= 1) return null;
  const href = (p: number) => {
    const qs = new URLSearchParams({ ...sp, page: String(p) });
    if (p === 1) qs.delete("page");
    const s = qs.toString();
    return s ? `${pathname}?${s}` : pathname;
  };
  const btn = "btn-ghost text-sm";
  return (
    <div className="mt-6 flex items-center justify-center gap-3 text-sm">
      {page > 1 ? (
        <Link href={href(page - 1)} className={btn}>
          ← {labels.prev}
        </Link>
      ) : (
        <span className={`${btn} pointer-events-none opacity-40`}>← {labels.prev}</span>
      )}
      <span className="text-muted">{labels.page}</span>
      {page < pages ? (
        <Link href={href(page + 1)} className={btn}>
          {labels.next} →
        </Link>
      ) : (
        <span className={`${btn} pointer-events-none opacity-40`}>{labels.next} →</span>
      )}
    </div>
  );
}

/** Respawn delay in ms → "1 h 30 min" style text. */
export function delayText(ms: number, l: { instant: string; h: string; min: string; s: string }) {
  if (ms <= 0) return l.instant;
  const total = Math.round(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h && `${h} ${l.h}`, m && `${m} ${l.min}`, !h && s && `${s} ${l.s}`].filter(Boolean).join(" ");
}

/** Only the query parameters that are plain strings. */
export function stringParams(sp: Record<string, string | string[] | undefined>): Record<string, string> {
  return Object.fromEntries(Object.entries(sp).filter((e): e is [string, string] => typeof e[1] === "string" && e[1] !== ""));
}

export function FilterSelect({ name, label, value, options, all }: { name: string; label: string; value?: string; options: string[]; all: string }) {
  return (
    <label className="text-sm">
      <span className="text-xs text-faint">{label}</span>
      <select name={name} defaultValue={value ?? ""} className={fieldCls}>
        <option value="">{all}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Minimap thumbnail; grows on hover and opens full size on click. */
export function MapPicture({ map, img }: { map: string; img?: string }) {
  if (!img)
    return (
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md border border-line bg-bg-sunken text-lg text-faint" aria-hidden>
        ?
      </span>
    );
  return (
    <a href={mapImageUrl(img)} target="_blank" rel="noopener" className="relative block h-14 w-14 shrink-0">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={mapImageUrl(img)}
        alt={map}
        width={56}
        height={56}
        loading="lazy"
        className="absolute left-0 top-0 h-14 w-14 origin-left rounded-md border border-line bg-bg-sunken shadow-lg transition-transform duration-200 hover:z-20 hover:scale-[3.5]"
      />
    </a>
  );
}
