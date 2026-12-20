"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@/core/i18n/navigation";
import type { WorldMap as WorldMapData, WorldMob } from "./data";
import { TILE } from "./world-layout";

export interface WorldTile extends WorldMapData {
  top: number;
  left: number;
}

export interface WorldLabels {
  search: string;
  placeholder: string;
  showMvp: string;
  showBoss: string;
  matches: string;
  dungeons: string;
  others: string;
  noMobs: string;
  pick: string;
  off: string;
  more: string;
  monsters: string;
  count: string;
  respawn: string;
  mvp: string;
  boss: string;
  openMonster: string;
  time: { instant: string; h: string; min: string; s: string };
}

function delayText(ms: number, l: WorldLabels["time"]) {
  if (ms <= 0) return l.instant;
  const total = Math.round(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h && `${h} ${l.h}`, m && `${m} ${l.min}`, !h && s && `${s} ${l.s}`].filter(Boolean).join(" ");
}

/** "Lv 12–34" of the ordinary monsters (all of them when there are only bosses). */
function levelRange(mobs: WorldMob[]) {
  const pool = mobs.some((m) => !m.boss) ? mobs.filter((m) => !m.boss) : mobs;
  if (!pool.length) return null;
  const lv = pool.map((m) => m.lv);
  const lo = Math.min(...lv);
  const hi = Math.max(...lv);
  return lo === hi ? `Lv ${lo}` : `Lv ${lo}–${hi}`;
}

function matches(m: WorldMapData, q: string) {
  if (m.off) return false;
  if (!q) return true;
  return m.map.includes(q) || (m.name ?? "").toLowerCase().includes(q) || m.mobs.some((x) => x.name.toLowerCase().includes(q));
}

function Kind({ mob, labels }: { mob: WorldMob; labels: WorldLabels }) {
  if (mob.mvp) return <span className="rounded bg-ember/20 px-1 text-[10px] font-semibold uppercase text-ember">{labels.mvp}</span>;
  if (mob.boss) return <span className="rounded bg-arcane/20 px-1 text-[10px] font-semibold uppercase text-arcane-bright">{labels.boss}</span>;
  return null;
}

function Minimap({ m, size, className = "" }: { m: WorldMapData; size: number; className?: string }) {
  return m.img ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={m.img} alt={m.name ?? m.map} width={size} height={size} draggable={false} loading="lazy" className={`block object-contain ${className}`} />
  ) : (
    <span className={`flex items-center justify-center bg-bg-sunken text-faint ${className}`} style={{ width: size, height: size }} aria-hidden>
      ?
    </span>
  );
}

export function WorldMap({
  tiles,
  groups,
  others,
  initial,
  labels,
}: {
  tiles: WorldTile[];
  groups: { name: string; maps: WorldMapData[] }[];
  others: WorldMapData[];
  initial?: string;
  labels: WorldLabels;
}) {
  const all = useMemo(() => [...tiles, ...groups.flatMap((g) => g.maps), ...others], [tiles, groups, others]);
  const byMap = useMemo(() => new Map(all.map((m) => [m.map, m])), [all]);

  const [query, setQuery] = useState("");
  const [showMvp, setShowMvp] = useState(true);
  const [showBoss, setShowBoss] = useState(false);
  const [selected, setSelected] = useState<string | undefined>(initial && byMap.has(initial) && !byMap.get(initial)?.off ? initial : undefined);
  const [hover, setHover] = useState<{
    map: string;
    x: number;
    y: number;
  } | null>(null);
  const selectedRef = useRef<HTMLButtonElement | null>(null);
  const asideRef = useRef<HTMLElement | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);

  const q = query.trim().toLowerCase();
  const hit = useMemo(() => new Set(all.filter((m) => matches(m, q)).map((m) => m.map)), [all, q]);
  const current = selected ? byMap.get(selected) : undefined;
  const hovered = hover ? byMap.get(hover.map) : undefined;

  // Bring the map from ?map= into view once; otherwise start a narrow board scrolled to its middle.
  useEffect(() => {
    const board = boardRef.current;
    if (!selectedRef.current && board) board.scrollLeft = (board.scrollWidth - board.clientWidth) / 2;
    selectedRef.current?.scrollIntoView({
      block: "center",
      inline: "center",
      behavior: "smooth",
    });
  }, []);

  const select = (map: string) => {
    setSelected(map);
    const url = new URL(window.location.href);
    url.searchParams.set("map", map);
    window.history.replaceState(window.history.state, "", url);
    // On narrow screens the details sit above the board: bring them into view.
    if (window.innerWidth < 1024) asideRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const width = Math.max(...tiles.map((t) => t.left)) + TILE + 1;
  const height = Math.max(...tiles.map((t) => t.top)) + TILE + 1;
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;

  const hoverProps = (map: string) => ({
    onMouseEnter: (e: React.MouseEvent) => setHover({ map, x: e.clientX, y: e.clientY }),
    onMouseMove: (e: React.MouseEvent) => setHover({ map, x: e.clientX, y: e.clientY }),
    onMouseLeave: () => setHover(null),
  });

  const listButton = (m: WorldMapData) => (
    <button
      key={m.map}
      type="button"
      ref={m.map === selected ? selectedRef : undefined}
      disabled={m.off}
      title={m.off ? labels.off : undefined}
      onClick={() => select(m.map)}
      {...hoverProps(m.map)}
      className={`flex items-center gap-3 rounded-lg p-1.5 text-left transition hover:bg-bg-sunken disabled:cursor-not-allowed disabled:grayscale ${
        m.map === selected ? "bg-gold/10 ring-1 ring-gold/60" : ""
      } ${hit.has(m.map) ? "" : "opacity-25"}`}
    >
      <Minimap m={m} size={TILE} className="shrink-0 rounded border border-line" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{m.name ?? m.map}</span>
        <span className="block truncate text-xs text-faint">
          {m.map}
          {levelRange(m.mobs) && <> · {levelRange(m.mobs)}</>}
          {m.off && <> · {labels.off}</>}
        </span>
      </span>
    </button>
  );

  return (
    <div className="mt-8 space-y-6">
      <div className="panel flex flex-wrap items-end gap-4 p-4">
        <label className="min-w-60 flex-1 text-sm">
          <span className="text-xs text-faint">{labels.search}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={labels.placeholder}
            className="mt-1 w-full rounded-lg border border-line-strong bg-bg-sunken px-3 py-2 text-sm outline-none focus:border-gold"
          />
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" checked={showMvp} onChange={(e) => setShowMvp(e.target.checked)} className="accent-gold" />
          {labels.showMvp}
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" checked={showBoss} onChange={(e) => setShowBoss(e.target.checked)} className="accent-gold" />
          {labels.showBoss}
        </label>
        {q && <span className="pb-2 text-sm text-muted">{labels.matches.replace("{n}", String(hit.size))}</span>}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <div ref={boardRef} className="panel overflow-x-auto p-4">
            <div className="relative mx-auto min-w-[620px]" style={{ maxWidth: width, aspectRatio: `${width} / ${height}` }}>
              {tiles.map((m) => {
                const isSel = m.map === selected;
                const bosses = m.mobs.filter((x) => (showMvp && x.mvp) || (showBoss && x.boss && !x.mvp));
                return (
                  <button
                    key={m.map}
                    type="button"
                    ref={isSel ? selectedRef : undefined}
                    aria-label={m.name ?? m.map}
                    disabled={m.off}
                    title={m.off ? labels.off : undefined}
                    onClick={() => select(m.map)}
                    {...hoverProps(m.map)}
                    className={`absolute block border border-white/70 bg-bg-sunken p-0 transition-transform duration-150 enabled:hover:z-30 enabled:hover:scale-125 disabled:cursor-not-allowed ${
                      isSel ? "z-20 outline outline-2 outline-offset-1 outline-gold" : "z-10"
                    } ${hit.has(m.map) ? "" : "opacity-20 grayscale"}`}
                    style={{
                      top: pct(m.top, height),
                      left: pct(m.left, width),
                      width: pct(TILE, width),
                      height: pct(TILE, height),
                    }}
                  >
                    <Minimap m={m} size={TILE} className="h-full w-full" />
                    {bosses.length > 0 && bosses[0].img && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={bosses[0].img}
                        alt={bosses[0].name}
                        draggable={false}
                        className="pointer-events-none absolute -right-2 -top-3 max-h-[70%] max-w-[70%] object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <section className="panel p-5">
            <h2 className="font-display text-xl text-gilded">{labels.dungeons}</h2>
            <div className="mt-4 space-y-5">
              {[...groups, ...(others.length ? [{ name: labels.others, maps: others }] : [])].map((g) => (
                <div key={g.name}>
                  <h3 className="mb-2 text-sm font-semibold text-gold-bright">{g.name}</h3>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-1">{g.maps.map(listButton)}</div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside ref={asideRef} className="panel h-fit scroll-mt-20 p-5 max-lg:order-first lg:sticky lg:top-20">
          {current ? (
            <>
              <div className="flex items-start gap-4">
                <Minimap m={current} size={112} className="shrink-0 rounded-md border border-line" />
                <div className="min-w-0">
                  <h2 className="font-display text-lg leading-tight text-gilded">{current.name ?? current.map}</h2>
                  <p className="mt-1 text-xs text-faint">{current.map}</p>
                  {levelRange(current.mobs) && <p className="mt-1 text-sm text-muted">{levelRange(current.mobs)}</p>}
                </div>
              </div>
              <h3 className="mt-5 text-xs uppercase tracking-wide text-faint">
                {labels.monsters} ({current.mobs.length})
              </h3>
              {current.mobs.length === 0 ? (
                <p className="mt-2 text-sm text-muted">{labels.noMobs}</p>
              ) : (
                <ul className="mt-2 max-h-[60vh] space-y-1 overflow-y-auto pr-1">
                  {current.mobs.map((x) => (
                    <li key={x.id}>
                      <Link
                        href={`/database/monsters/${x.id}`}
                        title={labels.openMonster}
                        className="flex items-center gap-3 rounded-lg p-1.5 transition hover:bg-bg-sunken"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center">
                          {x.img ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={x.img} alt={x.name} loading="lazy" className="max-h-full max-w-full object-contain" />
                          ) : (
                            <span className="text-faint">?</span>
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5 text-sm">
                            <span className="truncate">{x.name}</span>
                            <Kind mob={x} labels={labels} />
                          </span>
                          <span className="block text-xs text-faint">
                            Lv {x.lv} · {labels.count} {x.count} · {labels.respawn} {delayText(x.delay, labels.time)}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="text-sm text-muted">{labels.pick}</p>
          )}
        </aside>
      </div>

      {hovered && hover && (
        <div
          className="pointer-events-none fixed z-50 w-72 rounded-lg border border-line-strong bg-bg-raised/95 p-3 text-xs shadow-2xl backdrop-blur"
          style={{
            left: Math.min(hover.x + 16, (typeof window !== "undefined" ? window.innerWidth : 1200) - 300),
            top: Math.min(hover.y + 16, (typeof window !== "undefined" ? window.innerHeight : 800) - 240),
          }}
        >
          <p className="font-semibold text-text">{hovered.name ?? hovered.map}</p>
          <p className="text-faint">
            {hovered.map}
            {levelRange(hovered.mobs) && <> · {levelRange(hovered.mobs)}</>}
          </p>
          <div className="mt-2 border-t border-line pt-2">
            {hovered.off ? (
              <p className="text-muted">{labels.off}</p>
            ) : hovered.mobs.length === 0 ? (
              <p className="text-muted">{labels.noMobs}</p>
            ) : (
              <table className="w-full">
                <thead className="text-faint">
                  <tr>
                    <th className="text-left font-normal">{labels.monsters}</th>
                    <th className="text-right font-normal">{labels.count}</th>
                    <th className="pl-2 text-right font-normal">{labels.respawn}</th>
                  </tr>
                </thead>
                <tbody>
                  {hovered.mobs.slice(0, 8).map((x) => (
                    <tr key={x.id}>
                      <td className={`truncate ${x.mvp ? "text-ember" : x.boss ? "text-arcane-bright" : "text-text"}`}>{x.name}</td>
                      <td className="text-right tabular-nums">{x.count}</td>
                      <td className="whitespace-nowrap pl-2 text-right text-muted">{delayText(x.delay, labels.time)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {hovered.mobs.length > 8 && <p className="mt-1 text-faint">{labels.more.replace("{n}", String(hovered.mobs.length - 8))}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
