"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { ITEM_COL_BONUSES, ITEM_COL_LIMITS, ITEM_COL_PARAMS, itemColBonus, validateItemSet, type ItemColSet } from "@pandora/shared/item-collection";
import type { PickItem } from "@/modules/item-collection/service";
import { Card, Field, inputCls } from "../../ui";
import { findItemsAction, saveSetAction } from "../actions";

/** Numbers stay text while typing, so a field can be empty for a moment */
type ItemRow = { itemId: number; amount: string };
type RewardRow = { bonus: string; param: string; value: string };

const num = (s: string) => (/^-?\d+$/.test(s.trim()) ? Number(s) : NaN);
const remove = "rounded-md border border-line px-3 py-2 text-sm text-muted hover:border-ember hover:text-ember";

export function SetEditor({ set, known }: { set: ItemColSet | null; known: Record<number, PickItem> }) {
  const [title, setTitle] = useState(set?.title ?? "");
  const [description, setDescription] = useState(set?.description ?? "");
  const [enabled, setEnabled] = useState(set?.enabled ?? false);
  const [items, setItems] = useState<ItemRow[]>(set?.items.map((i) => ({ itemId: i.itemId, amount: String(i.amount) })) ?? []);
  const [rewards, setRewards] = useState<RewardRow[]>(set?.rewards.map((r) => ({ ...r, value: String(r.value) })) ?? [{ bonus: "bMaxHP", param: "", value: "" }]);
  const [info, setInfo] = useState(known);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, startSaving] = useTransition();

  const patchItem = (n: number, amount: string) => setItems(items.map((i, k) => (k === n ? { ...i, amount } : i)));
  const patchReward = (n: number, p: Partial<RewardRow>) => setRewards(rewards.map((r, k) => (k === n ? { ...r, ...p } : r)));

  function pick(item: PickItem) {
    setInfo({ ...info, [item.id]: item });
    if (!items.some((i) => i.itemId === item.id)) setItems([...items, { itemId: item.id, amount: "1" }]);
  }

  function save() {
    const input = {
      title: title.trim(),
      description: description.trim(),
      enabled,
      items: items.map((i) => ({ itemId: i.itemId, amount: num(i.amount) })),
      rewards: rewards.map((r) => ({ bonus: r.bonus, param: r.param, value: num(r.value) })),
    };
    const errs = validateItemSet(input);
    setErrors(errs);
    if (errs.length) return;
    startSaving(async () => {
      const res = await saveSetAction(set?.id ?? null, input);
      if (res?.error) setErrors([res.error]);
    });
  }

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Card title="ชุด">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="ชื่อชุด">
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={ITEM_COL_LIMITS.title} className={inputCls} />
          </Field>
          <Field label="คำอธิบาย (ไม่บังคับ)">
            <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={ITEM_COL_LIMITS.description} className={inputCls} />
          </Field>
        </div>
        <label className="mt-4 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="size-4 accent-gold" />
          เปิดให้ผู้เล่นสะสม (มีผลเมื่อกดส่งเข้าเกม)
        </label>
      </Card>

      <Card title={`ไอเท็มที่ต้องส่ง ${items.length} / ${ITEM_COL_LIMITS.items}`}>
        <ul className="mb-4 space-y-2">
          {items.map((i, n) => (
            <li key={i.itemId} className="flex flex-wrap items-center gap-3">
              <Icon src={info[i.itemId]?.icon} />
              <span className="min-w-0 flex-1 basis-40 text-sm">
                {info[i.itemId]?.name ?? "ไอเท็ม"} <span className="text-xs text-faint">{i.itemId}</span>
              </span>
              <input
                value={i.amount}
                onChange={(e) => patchItem(n, e.target.value)}
                inputMode="numeric"
                aria-label={`จำนวน ${info[i.itemId]?.name ?? i.itemId}`}
                className={`${inputCls} max-w-28 text-right tabular-nums`}
              />
              <span className="text-sm text-muted">ชิ้น</span>
              <button type="button" onClick={() => setItems(items.filter((_, k) => k !== n))} className={remove}>
                เอาออก
              </button>
            </li>
          ))}
        </ul>
        {items.length < ITEM_COL_LIMITS.items ? <ItemSearch onPick={pick} taken={items.map((i) => i.itemId)} /> : <p className="text-sm text-muted">ครบจำนวนชนิดต่อชุดแล้ว</p>}
      </Card>

      <Card title="ค่าพลังเมื่อครบทั้งชุด">
        <ul className="space-y-3">
          {rewards.map((r, n) => {
            const b = itemColBonus(r.bonus);
            return (
              <li key={n} className="flex flex-wrap items-center gap-3">
                <select
                  value={r.bonus}
                  aria-label="ค่าพลัง"
                  onChange={(e) => {
                    const kind = itemColBonus(e.target.value)?.param;
                    patchReward(n, { bonus: e.target.value, param: kind ? ITEM_COL_PARAMS[kind][0].key : "" });
                  }}
                  className={`${inputCls} max-w-64`}
                >
                  {ITEM_COL_BONUSES.map((x) => (
                    <option key={x.key} value={x.key}>
                      {x.label}
                      {x.unit ? ` ${x.unit}` : ""}
                    </option>
                  ))}
                </select>
                {b?.param && (
                  <select value={r.param} aria-label="เป้าหมาย" onChange={(e) => patchReward(n, { param: e.target.value })} className={`${inputCls} max-w-40`}>
                    {ITEM_COL_PARAMS[b.param].map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                )}
                <input value={r.value} onChange={(e) => patchReward(n, { value: e.target.value })} inputMode="numeric" aria-label="ค่า" className={`${inputCls} max-w-28 text-right tabular-nums`} />
                <span className="text-xs text-faint">
                  ใส่ได้ {b?.min} ถึง {b?.max.toLocaleString("en")}
                  {b?.unit ?? ""}
                </span>
                {rewards.length > 1 && (
                  <button type="button" onClick={() => setRewards(rewards.filter((_, k) => k !== n))} className={remove}>
                    เอาออก
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {rewards.length < ITEM_COL_LIMITS.rewards && (
          <button
            type="button"
            onClick={() => setRewards([...rewards, { bonus: ITEM_COL_BONUSES.find((b) => !b.param && !rewards.some((r) => r.bonus === b.key))!.key, param: "", value: "" }])}
            className="mt-4 rounded-md border border-line-strong px-4 py-2 text-sm hover:border-gold"
          >
            เพิ่มค่าพลัง
          </button>
        )}
      </Card>

      {errors.length > 0 && (
        <ul role="alert" className="space-y-1 rounded-md border border-ember/40 bg-ember/10 px-3 py-2 text-sm text-ember">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <button type="submit" disabled={saving} className="btn-gold px-6 py-2 text-sm disabled:opacity-60">
        {saving ? "กำลังบันทึก" : "บันทึก"}
      </button>
    </form>
  );
}

function Icon({ src }: { src?: string | null }) {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded border border-line bg-bg-sunken">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" width={24} height={24} className="[image-rendering:pixelated]" />}
    </span>
  );
}

function ItemSearch({ onPick, taken }: { onPick: (item: PickItem) => void; taken: number[] }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ q: string; rows: PickItem[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef("");

  useEffect(() => {
    const words = q.trim();
    latest.current = words;
    if (!words) return;
    const timer = setTimeout(async () => {
      try {
        const rows = await findItemsAction(words);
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
          if (e.key !== "Enter") return;
          e.preventDefault(); // Enter here must not save the set
          const first = found?.q === q.trim() ? rows.find((r) => !taken.includes(r.id)) : undefined;
          if (first) {
            onPick(first);
            setQ("");
          }
        }}
        placeholder="ค้นหาไอเท็มด้วยชื่ออังกฤษหรือเลข เช่น Jellopy, 909"
        aria-label="ค้นหาไอเท็ม"
        className={inputCls}
      />
      {failed && <p className="mt-2 text-sm text-ember">ค้นหาไม่สำเร็จ ลองใหม่อีกครั้ง</p>}
      {rows.length > 0 && (
        <ul className="mt-2 max-h-72 divide-y divide-line overflow-y-auto rounded-md border border-line">
          {rows.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                disabled={taken.includes(r.id)}
                onClick={() => {
                  onPick(r);
                  setQ("");
                }}
                className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-bg-raised disabled:opacity-40"
              >
                <Icon src={r.icon} />
                <span className="flex-1">{r.name}</span>
                <span className="text-xs text-faint">
                  {r.type} · {r.id}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {q.trim() && found?.q === q.trim() && !rows.length && <p className="mt-2 text-sm text-muted">ไม่พบไอเท็ม ถ้าเป็นไอเท็มใหม่ ให้กดดึง item_db ที่เมนู Item DB ก่อน</p>}
    </div>
  );
}
