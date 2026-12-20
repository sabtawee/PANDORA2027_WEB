import Link from "next/link";
import { requireAdmin } from "@/core/admin/session";
import { prisma } from "@/core/db/prisma";
import { getSetting } from "@/core/settings";
import { ImageField } from "@/core/ui/ImageField";
import type { ShopPack, ShopPackTier } from "@/generated/prisma/client";
import { getItemInfos } from "@/modules/items/catalog";
import { formatItemLines, type RewardItem } from "@/modules/rewards/items";
import { periodWindow } from "@/modules/shop/period";
import { packOnSale } from "@/modules/shop/service";
import { ConfirmSubmit } from "../ConfirmSubmit";
import { Badge, Card, Field, Flash, fmtDate, inputCls, PageTitle, SaveButton } from "../ui";
import { createSamplePack, deletePack, deleteTier, savePack, saveTier, togglePackActive } from "./actions";

type Localized = Record<string, string>;
const PERIOD_LABEL = { WEEKLY: "รายสัปดาห์ (รีเซ็ตวันจันทร์ 00:00)", MONTHLY: "รายเดือน (รีเซ็ตวันที่ 1)", ONCE: "ครั้งเดียวตลอดไป" } as const;

/** Date → value for <input type="datetime-local"> in Thai time. */
function thaiInput(d: Date | null) {
  if (!d) return "";
  return new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 16);
}

function PackForm({ p }: { p?: ShopPack }) {
  const title = (p?.title ?? {}) as Localized;
  const desc = (p?.description ?? {}) as Localized;
  return (
    <form action={savePack} className="space-y-4">
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="key" hint="a-z 0-9 - ใช้อ้างอิงภายใน">
          <input name="key" required defaultValue={p?.key} className={inputCls} />
        </Field>
        <Field label="ชื่อแพ็ก (ไทย)">
          <input name="titleTh" required defaultValue={title.th ?? ""} className={inputCls} />
        </Field>
        <Field label="ชื่อแพ็ก (English)" hint="ใช้เป็นหัวจดหมาย RoDEX ในเกม (ตัวอักษรอังกฤษเท่านั้น)">
          <input name="titleEn" defaultValue={title.en ?? ""} className={inputCls} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="คำอธิบาย (ไทย)">
          <textarea name="descTh" rows={2} defaultValue={desc.th ?? ""} className={inputCls} />
        </Field>
        <Field label="คำอธิบาย (English)">
          <textarea name="descEn" rows={2} defaultValue={desc.en ?? ""} className={inputCls} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label="รอบรีเซ็ต" hint="ซื้อได้ 1 ครั้ง ต่อขั้น ต่อ ID เกม ในแต่ละรอบ">
          <select name="period" defaultValue={p?.period ?? "WEEKLY"} className={inputCls}>
            {Object.entries(PERIOD_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <Field label="เริ่มขาย (เวลาไทย)" hint="เว้นว่าง = ขายทันที">
          <input type="datetime-local" name="startsAt" defaultValue={thaiInput(p?.startsAt ?? null)} className={inputCls} />
        </Field>
        <Field label="หยุดขาย (เวลาไทย)" hint="เว้นว่าง = ไม่มีกำหนด">
          <input type="datetime-local" name="endsAt" defaultValue={thaiInput(p?.endsAt ?? null)} className={inputCls} />
        </Field>
        <Field label="ลำดับแสดง">
          <input type="number" name="sortOrder" min={0} defaultValue={p?.sortOrder ?? 0} className={inputCls} />
        </Field>
      </div>
      <ImageField current={p?.image} label="รูปปกแพ็ก" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-5">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="stepUp" defaultChecked={p?.stepUp ?? false} className="accent-[var(--gold)]" />
            ต้องซื้อไล่ขั้น (ขั้น 2 ซื้อได้หลังซื้อขั้น 1 ในรอบเดียวกัน)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="isActive" defaultChecked={p?.isActive ?? false} className="accent-[var(--gold)]" />
            เปิดขาย
          </label>
        </div>
        <SaveButton>{p ? "บันทึกแพ็ก" : "สร้างแพ็ก"}</SaveButton>
      </div>
    </form>
  );
}

function TierForm({ packId, t, nextLevel }: { packId: string; t?: ShopPackTier; nextLevel?: number }) {
  const title = (t?.title ?? {}) as Localized;
  return (
    <form action={saveTier} className="space-y-3">
      <input type="hidden" name="packId" value={packId} />
      {t && <input type="hidden" name="id" value={t.id} />}
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="ขั้นที่">
          <input type="number" name="level" required min={1} max={20} defaultValue={t?.level ?? nextLevel} className={inputCls} />
        </Field>
        <Field label="ราคา (เครดิต = บาท)">
          <input type="number" name="price" required min={1} defaultValue={t?.price} className={inputCls} />
        </Field>
        <Field label="ชื่อขั้น (ไทย)">
          <input name="titleTh" required defaultValue={title.th ?? ""} className={inputCls} />
        </Field>
        <Field label="ชื่อขั้น (English)">
          <input name="titleEn" defaultValue={title.en ?? ""} className={inputCls} />
        </Field>
      </div>
      <Field label="ไอเทมที่ได้รับ" hint="บรรทัดละ 1 รายการ รูปแบบ itemId:จำนวน เช่น 607:10 — ของแก้ภายหลังไม่กระทบคนที่ซื้อไปแล้ว">
        <textarea name="items" rows={4} required defaultValue={formatItemLines(t?.items)} className={`${inputCls} font-mono`} />
      </Field>
      <ImageField current={t?.image} label="รูปของขั้นนี้" />
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isActive" defaultChecked={t?.isActive ?? true} className="accent-[var(--gold)]" />
          เปิดขายขั้นนี้
        </label>
        <SaveButton>{t ? "บันทึกขั้น" : "เพิ่มขั้น"}</SaveButton>
      </div>
    </form>
  );
}

export default async function ShopAdminPage({ searchParams }: PageProps<"/admin/shop">) {
  await requireAdmin("ADMIN");
  const [sp, packs, modules] = await Promise.all([
    searchParams,
    prisma.shopPack.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], include: { tiers: { orderBy: { level: "asc" } } } }),
    getSetting("modules.enabled"),
  ]);
  const error = typeof sp.error === "string" ? sp.error : "";
  const sold = packs.length
    ? await prisma.shopPurchase.groupBy({
        by: ["tierId"],
        where: { status: { not: "REFUNDED" }, OR: packs.map((p) => ({ packId: p.id, periodKey: periodWindow(p.period).key })) },
        _count: { _all: true },
      })
    : [];
  const soldByTier = new Map(sold.map((r) => [r.tierId, r._count._all]));
  const infos = await getItemInfos(packs.flatMap((p) => p.tiers.flatMap((t) => (t.items as RewardItem[]).map((i) => i.itemId))));

  return (
    <>
      <PageTitle
        sub={
          <>
            ผู้เล่นจ่ายด้วยเครดิตเว็บ (เติมด้วยสลิปที่หน้าเติมเครดิต) แล้วเลือก ID + ตัวละครที่จะรับ · ของส่งเข้า RoDEX ผ่าน sync agent ·{" "}
            <Link href="/admin/shop/purchases" className="text-gold-bright hover:underline">
              ดูรายการซื้อ →
            </Link>
          </>
        }
      >
        แพ็กเติมเงิน
      </PageTitle>
      {!modules.shop && (
        <p className="mb-4 rounded-md border border-gold/40 bg-gold/10 px-3 py-2 text-sm text-gold-bright">
          โมดูลนี้ยังปิดอยู่ ผู้เล่นยังไม่เห็นหน้า /shop — เปิดได้ที่{" "}
          <Link href="/admin/settings" className="underline">
            ตั้งค่าเว็บ → โมดูล
          </Link>
        </p>
      )}
      <Flash ok={sp.ok} />
      {error && <p className="mb-4 rounded-md border border-ember/50 bg-ember/10 px-3 py-2 text-sm text-ember">{error}</p>}

      <div className="space-y-6">
        {packs.map((p) => {
          const w = periodWindow(p.period);
          const onSale = packOnSale(p);
          const now = new Date();
          // Why a switched-on pack is still not shown to players
          const why = !p.isActive
            ? "ยังไม่ได้เปิดขาย"
            : p.startsAt && p.startsAt > now
              ? `ยังไม่ถึงเวลาเริ่มขาย (${fmtDate(p.startsAt)})`
              : p.endsAt && p.endsAt <= now
                ? `เลยเวลาหยุดขายแล้ว (${fmtDate(p.endsAt)})`
                : !p.tiers.some((t) => t.isActive)
                  ? "ไม่มีขั้นที่เปิดขาย"
                  : "";
          return (
            <Card
              key={p.id}
              title={
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    {(p.title as Localized).th}
                    <Badge tone={onSale ? "success" : "default"}>{onSale ? "กำลังขาย" : "ไม่ได้ขาย"}</Badge>
                    <Badge>
                      รอบนี้ {w.key}
                      {w.end && <> · ถึง {fmtDate(w.end)}</>}
                    </Badge>
                  </span>
                  <span className="flex items-center gap-3">
                    <form action={togglePackActive}>
                      <input type="hidden" name="id" value={p.id} />
                      <button type="submit" className={p.isActive ? "rounded-md border border-line-strong px-3 py-1 text-xs text-muted hover:text-text" : "btn-gold px-3 py-1 text-xs"}>
                        {p.isActive ? "ปิดขาย" : "เปิดขายเลย"}
                      </button>
                    </form>
                    <form action={deletePack}>
                      <input type="hidden" name="id" value={p.id} />
                      <ConfirmSubmit message="ลบแพ็กนี้และทุกขั้น?" className="text-xs text-ember hover:underline">
                        ลบแพ็ก
                      </ConfirmSubmit>
                    </form>
                  </span>
                </span>
              }
            >
              {why && <p className="mb-4 rounded-md border border-gold/40 bg-gold/10 px-3 py-2 text-sm text-gold-bright">ผู้เล่นยังไม่เห็นแพ็กนี้: {why}</p>}
              <PackForm p={p} />
              <div className="mt-6 space-y-4 border-t border-line pt-5">
                <h3 className="text-sm font-medium text-muted">ขั้นของแพ็ก</h3>
                {p.tiers.map((t) => (
                  <div key={t.id} className="rounded-lg border border-line p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-gold-bright">
                          ขั้น {t.level} · {t.price.toLocaleString()} เครดิต
                        </span>
                        {!t.isActive && <Badge>ปิด</Badge>}
                        <Badge tone="gold">ขายรอบนี้ {soldByTier.get(t.id) ?? 0} ID</Badge>
                      </span>
                      <form action={deleteTier}>
                        <input type="hidden" name="id" value={t.id} />
                        <ConfirmSubmit message="ลบขั้นนี้?" className="text-xs text-ember hover:underline">
                          ลบขั้น
                        </ConfirmSubmit>
                      </form>
                    </div>
                    <ul className="mb-3 flex flex-wrap gap-2 text-xs">
                      {(t.items as RewardItem[]).map((i) => {
                        const info = infos.get(i.itemId);
                        return (
                          <li key={i.itemId} className={`rounded border px-2 py-1 ${info ? "border-line-strong text-muted" : "border-ember/60 text-ember"}`}>
                            {info?.name ?? `ไม่พบไอเทม #${i.itemId}`} × {i.amount}
                          </li>
                        );
                      })}
                    </ul>
                    <TierForm packId={p.id} t={t} />
                  </div>
                ))}
                <details className="rounded-lg border border-dashed border-line p-4">
                  <summary className="cursor-pointer text-sm text-gold-bright">+ เพิ่มขั้น</summary>
                  <div className="mt-3">
                    <TierForm packId={p.id} nextLevel={(p.tiers.at(-1)?.level ?? 0) + 1} />
                  </div>
                </details>
              </div>
            </Card>
          );
        })}

        <Card title="สร้างแพ็กใหม่">
          {packs.length === 0 && (
            <form action={createSamplePack} className="mb-5 rounded-lg border border-gold/40 bg-gold/5 p-4 text-sm">
              <p className="mb-3 text-muted">ยังไม่มีแพ็ก — สร้างแพ็กตัวอย่าง “ประจำสัปดาห์” 3 ขั้น 19 / 49 / 99 บาท (ปิดไว้ก่อน แก้ของแล้วค่อยเปิดขาย)</p>
              <SaveButton>สร้างแพ็กตัวอย่าง 19 / 49 / 99</SaveButton>
            </form>
          )}
          <PackForm />
        </Card>
      </div>
    </>
  );
}
