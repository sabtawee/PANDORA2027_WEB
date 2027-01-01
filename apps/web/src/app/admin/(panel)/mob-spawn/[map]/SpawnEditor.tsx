"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { MOB_SPAWN_DEFAULT_RESPAWN, MOB_SPAWN_LIMITS, validateSpawn } from "@pandora/shared/mob-spawn";
import type { PickMob, SpawnMap, SpawnRow } from "@/modules/mob-spawn/service";
import { Badge, Card, Field, inputCls } from "../../ui";
import { findMobsAction, saveMapAction } from "../actions";
import { timeText } from "../time";

/** Numbers stay text while typing, so a field can be empty for a moment */
type Row = Omit<SpawnRow, "amount" | "respawn"> & { amount: string; respawn: string };

const num = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s) : NaN);
const plain = "rounded-md border border-line-strong px-4 py-2 text-sm hover:border-gold disabled:opacity-40 disabled:hover:border-line-strong";
const small = "rounded-md border border-line px-2.5 py-2 text-xs whitespace-nowrap text-muted hover:border-gold hover:text-text";

export function SpawnEditor({ map }: { map: SpawnMap }) {
  const [rows, setRows] = useState<Row[]>(() => map.rows.map((r) => ({ ...r, amount: String(r.amount), respawn: String(r.respawn) })));
  const [times, setTimes] = useState("1.5");
  const [speed, setSpeed] = useState("2");
  const [withBoss, setWithBoss] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, startSaving] = useTransition();

  const patch = (id: number, p: Partial<Row>) => setRows(rows.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const total = rows.reduce((n, r) => n + (num(r.amount) || 0), 0);
  const changed = (r: Row) => !r.file || num(r.amount) !== r.file.amount || num(r.respawn) !== r.file.respawn;
  const edits = rows.filter(changed).length;
  const factor = (s: string) => {
    const f = Number(s.trim());
    return f > 0 && f <= 100 ? f : null;
  };

  /** Calculated from the numbers on the screen, so it can be used on top of earlier edits */
  function multiply(field: "amount" | "respawn", f: number) {
    setRows(
      rows.map((r) => {
        const n = num(r[field]);
        if (((r.boss || r.mvp) && !withBoss) || !n) return r; // 0 stays 0, an empty field stays empty
        return { ...r, [field]: String(Math.max(1, Math.round(n * f))) };
      }),
    );
  }

  function add(m: PickMob) {
    if (!rows.some((r) => r.id === m.id)) setRows([...rows, { ...m, file: null, amount: m.mvp ? "1" : "10", respawn: String(m.mvp ? 7200 : MOB_SPAWN_DEFAULT_RESPAWN) }]);
  }

  function save() {
    const input = rows.map((r) => ({ id: r.id, amount: num(r.amount), respawn: num(r.respawn) }));
    const errs = input.flatMap((r, n) => validateSpawn({ map: map.map, mobId: r.id, amount: r.amount, respawn: r.respawn }).map((e) => `${rows[n].name}: ${e}`));
    if (total > MOB_SPAWN_LIMITS.perMap) errs.push(`รวมทั้งแมพได้ไม่เกิน ${MOB_SPAWN_LIMITS.perMap.toLocaleString("en")} ตัว ตอนนี้ ${total.toLocaleString("en")}`);
    setErrors(errs);
    if (errs.length) return;
    startSaving(async () => {
      const res = await saveMapAction(map.map, input);
      if (res?.error) setErrors([res.error]);
    });
  }

  const f = factor(times);
  const s = factor(speed);
  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {rows.length > 0 && (
        <Card title="ปรับทั้งแมพ">
          <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
            <div className="flex items-end gap-2">
              <Field label="จำนวน คูณ">
                <input value={times} onChange={(e) => setTimes(e.target.value)} inputMode="decimal" className={`${inputCls} max-w-24 text-right tabular-nums`} />
              </Field>
              <button type="button" disabled={f === null} onClick={() => f && multiply("amount", f)} className={plain}>
                คูณ
              </button>
            </div>
            <div className="flex items-end gap-2">
              <Field label="เกิดเร็วขึ้นกี่เท่า">
                <input value={speed} onChange={(e) => setSpeed(e.target.value)} inputMode="decimal" className={`${inputCls} max-w-24 text-right tabular-nums`} />
              </Field>
              <button type="button" disabled={s === null} onClick={() => s && multiply("respawn", 1 / s)} className={plain}>
                ปรับเวลา
              </button>
            </div>
            <label className="flex items-center gap-2 pb-2 text-sm">
              <input type="checkbox" checked={withBoss} onChange={(e) => setWithBoss(e.target.checked)} className="size-4 accent-gold" />
              รวม Boss และ MVP
            </label>
          </div>
        </Card>
      )}

      <Card title={`${rows.length} ชนิด รวม ${total.toLocaleString("en")} ตัว${total !== map.fileTotal ? ` (ค่าเดิม ${map.fileTotal.toLocaleString("en")})` : ""}`}>
        <ul className="mb-4 divide-y divide-line">
          {rows.map((r) => (
            <li key={r.id} className={`flex flex-wrap items-center gap-x-3 gap-y-2 py-3 ${num(r.amount) === 0 ? "opacity-60" : ""}`}>
              <Picture src={r.img} />
              <span className="min-w-0 flex-1 basis-32 text-sm">
                <span className="flex flex-wrap items-center gap-2">
                  {r.name}
                  {r.mvp ? <Badge tone="danger">MVP</Badge> : r.boss ? <Badge>Boss</Badge> : null}
                  {!r.file ? <Badge tone="gold">เพิ่มเอง</Badge> : num(r.amount) === 0 ? <Badge>เอาออก</Badge> : null}
                </span>
                <span className="block text-xs text-faint">
                  Lv {r.lv} · {r.id}
                  {r.file && changed(r) && (
                    <span className="text-gold-bright">
                      {" "}
                      · เดิม {r.file.amount} ตัว {timeText(r.file.respawn)}
                    </span>
                  )}
                </span>
              </span>
              <label className="flex items-center gap-2 text-sm text-muted">
                <input value={r.amount} onChange={(e) => patch(r.id, { amount: e.target.value })} inputMode="numeric" aria-label={`จำนวน ${r.name}`} className={`${inputCls} max-w-20 text-right tabular-nums`} />
                ตัว
              </label>
              <label className="flex items-center gap-2 text-sm text-muted">
                <input value={r.respawn} onChange={(e) => patch(r.id, { respawn: e.target.value })} inputMode="numeric" aria-label={`เวลาเกิด ${r.name} (วินาที)`} className={`${inputCls} max-w-24 text-right tabular-nums`} />
                <span>
                  วินาที <span className="block text-xs whitespace-nowrap text-faint sm:w-24">{timeText(num(r.respawn))}</span>
                </span>
              </label>
              <span className="ml-auto text-right sm:w-20">
                {!r.file ? (
                  <button type="button" onClick={() => setRows(rows.filter((x) => x.id !== r.id))} className={small}>
                    เอาออก
                  </button>
                ) : changed(r) ? (
                  <button type="button" onClick={() => patch(r.id, { amount: String(r.file!.amount), respawn: String(r.file!.respawn) })} className={small}>
                    คืนค่าเดิม
                  </button>
                ) : (
                  <button type="button" onClick={() => patch(r.id, { amount: "0" })} className={small}>
                    เอาออก
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
        <MobSearch onPick={add} taken={rows.map((r) => r.id)} />
      </Card>

      {errors.length > 0 && (
        <ul role="alert" className="space-y-1 rounded-md border border-ember/40 bg-ember/10 px-3 py-2 text-sm text-ember">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={saving} className="btn-gold px-6 py-2 text-sm disabled:opacity-60">
          {saving ? "กำลังบันทึก" : "บันทึก"}
        </button>
        <span className="text-sm text-faint">ต่างจากค่าเดิม {edits} รายการ</span>
      </div>
    </form>
  );
}

function Picture({ src }: { src: string | null }) {
  return (
    <span className="flex size-10 shrink-0 items-center justify-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" loading="lazy" className="max-h-full max-w-full object-contain" /> : <span className="text-faint">?</span>}
    </span>
  );
}

function MobSearch({ onPick, taken }: { onPick: (m: PickMob) => void; taken: number[] }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ q: string; rows: PickMob[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef("");

  useEffect(() => {
    const words = q.trim();
    latest.current = words;
    if (!words) return;
    const timer = setTimeout(async () => {
      try {
        const rows = await findMobsAction(words);
        // An older, slower answer must not replace a newer one
        if (latest.current === words) {
          setFound({ q: words, rows });
          setFailed(false);
        }
      } catch {
        if (latest.current === words) setFailed(true);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [q]);

  const rows = q.trim() && found ? found.rows : [];
  return (
    <div>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault(); // Enter here must not save the map
        }}
        placeholder="เพิ่มมอนเตอร์ ค้นหาด้วยชื่ออังกฤษหรือเลข เช่น Poring, 1002"
        aria-label="เพิ่มมอนเตอร์"
        className={inputCls}
      />
      {failed && <p className="mt-2 text-sm text-ember">ค้นหาไม่สำเร็จ ลองใหม่อีกครั้ง</p>}
      {rows.length > 0 && (
        <ul className="mt-2 max-h-72 divide-y divide-line overflow-y-auto rounded-md border border-line">
          {rows.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                disabled={taken.includes(m.id)}
                onClick={() => {
                  onPick(m);
                  setQ("");
                }}
                className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-bg-raised disabled:opacity-40"
              >
                <Picture src={m.img} />
                <span className="flex-1">{m.name}</span>
                {m.mvp ? <Badge tone="danger">MVP</Badge> : m.boss ? <Badge>Boss</Badge> : null}
                <span className="text-xs text-faint">
                  Lv {m.lv} · {m.id}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {q.trim() && found?.q === q.trim() && !rows.length && <p className="mt-2 text-sm text-muted">ไม่พบมอนเตอร์</p>}
    </div>
  );
}
