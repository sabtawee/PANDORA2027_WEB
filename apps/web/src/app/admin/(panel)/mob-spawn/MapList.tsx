"use client";

import Link from "next/link";
import { useState } from "react";

export interface MapRow {
  map: string;
  name: string;
  img: string | null;
  fileTotal: number;
  total: number;
  edited: number;
  /** Names of the monsters, lower case, for the search */
  mobs: string;
}

export function MapList({ maps }: { maps: MapRow[] }) {
  const [q, setQ] = useState("");
  const [only, setOnly] = useState(false);
  const words = q.trim().toLowerCase();
  const shown = maps.filter((m) => (!only || m.edited > 0) && (!words || m.map.includes(words) || m.name.toLowerCase().includes(words) || m.mobs.includes(words)));
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-4">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="ค้นหาแมพหรือมอนเตอร์ เช่น prt_fild08, Poring"
          aria-label="ค้นหาแมพหรือมอนเตอร์"
          className="min-w-0 flex-1 basis-64 rounded-md border border-line bg-bg-sunken px-3 py-2 text-sm placeholder:text-faint focus:border-gold focus:outline-none"
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} className="size-4 accent-gold" />
          เฉพาะแมพที่แก้
        </label>
        <span className="text-sm text-faint">{shown.length} แมพ</span>
      </div>
      {shown.length ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-1">
          {shown.map((m) => (
            <li key={m.map}>
              <Link href={`/admin/mob-spawn/${encodeURIComponent(m.map)}`} className="flex items-center gap-3 rounded-md p-2 hover:bg-bg-sunken">
                {m.img ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.img} alt="" width={40} height={40} loading="lazy" className="size-10 shrink-0 rounded border border-line" />
                ) : (
                  <span className="size-10 shrink-0 rounded border border-line bg-bg-sunken" />
                )}
                <span className="min-w-0">
                  <span className="block truncate text-sm">{m.name}</span>
                  <span className="block truncate text-xs text-faint">
                    {m.map} ·{" "}
                    {m.edited ? (
                      <span className="text-gold-bright">
                        {m.fileTotal === m.total ? `${m.total} ตัว` : `${m.fileTotal} → ${m.total} ตัว`} · แก้ {m.edited}
                      </span>
                    ) : (
                      `${m.total} ตัว`
                    )}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">ไม่พบแมพ</p>
      )}
    </>
  );
}
