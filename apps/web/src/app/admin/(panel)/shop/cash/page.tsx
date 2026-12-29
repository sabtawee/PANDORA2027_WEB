import Link from "next/link";
import { requireAdmin } from "@/core/admin/session";
import type { CashPurchaseStatus } from "@/generated/prisma/client";
import { listCashPurchases } from "@/modules/cash/admin";
import { cashSettings } from "@/modules/cash/service";
import { isShopEnabled } from "@/modules/shop/service";
import { ConfirmSubmit } from "../../ConfirmSubmit";
import { Badge, Card, Field, fmtDate, inputCls, PageTitle, Pager, SaveButton } from "../../ui";
import { refundCashAction, retryCashAction, saveCashSettings } from "./actions";

const LABEL: Record<CashPurchaseStatus, string> = {
  SENDING: "กำลังส่ง",
  WAITING: "รอผู้เล่นเข้าเกม",
  DELIVERED: "เข้าเกมแล้ว",
  FAILED: "ส่งไม่สำเร็จ",
  CANCELLING: "กำลังคืนเครดิต",
  REFUNDED: "คืนเครดิตแล้ว",
};
const TONE = { SENDING: "gold", WAITING: "gold", DELIVERED: "success", FAILED: "danger", CANCELLING: "default", REFUNDED: "default" } as const;
const STATUSES = Object.keys(LABEL) as CashPurchaseStatus[];
const PER_PAGE = 50;

export default async function CashAdminPage({ searchParams }: PageProps<"/admin/shop/cash">) {
  await requireAdmin("ADMIN");
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const status = STATUSES.find((s) => s === str("status"));
  const page = Math.max(1, Number(str("page")) || 1);
  const params = { status: status ?? "", q: str("q") };
  const [cfg, shopOn, { total, rows, sums }] = await Promise.all([cashSettings(), isShopEnabled(), listCashPurchases({ status, q: params.q, page, perPage: PER_PAGE })]);
  const here = `/admin/shop/cash?${new URLSearchParams({ ...params, page: String(page) })}`;
  const sold = sums.filter((r) => r.status !== "REFUNDED");
  const sum = (k: "price" | "cash") => sold.reduce((a, r) => a + (r._sum[k] ?? 0), 0).toLocaleString();

  return (
    <>
      <PageTitle sub={`ตามตัวกรองนี้: ${total.toLocaleString()} รายการ · ขายได้ (ไม่รวมที่คืนแล้ว) ${sum("price")} บาท = ${sum("cash")} CC`}>แพ็ก CC</PageTitle>
      {str("err") && <p className="mb-4 rounded-md border border-ember/50 bg-ember/10 px-3 py-2 text-sm text-ember">{str("err")}</p>}
      {str("done") && <p className="mb-4 rounded-md border border-success/40 bg-success/10 px-3 py-2 text-sm text-success">{str("done")}</p>}

      <Card title="ราคาและเรท">
        <form action={saveCashSettings} className="space-y-4">
          <input type="hidden" name="back" value={here} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="1 บาท ได้กี่ CC" hint="มีผลกับการซื้อครั้งต่อไป รายการที่ซื้อแล้วไม่เปลี่ยน">
              <input type="number" name="rate" min={1} max={10000} required defaultValue={cfg.rate} className={inputCls} />
            </Field>
            <Field label="ราคาแพ็ก (บาท)" hint="คั่นด้วยจุลภาค ไม่เกิน 8 แพ็ก">
              <input name="packs" required defaultValue={cfg.packs.join(", ")} className={inputCls} />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="enabled" defaultChecked={cfg.enabled} className="accent-[var(--gold)]" />
            เปิดขาย CC ในหน้าแพ็กเติมเงิน
          </label>
          {!shopOn && (
            <p className="text-sm text-ember">
              หน้าแพ็กเติมเงินปิดอยู่ เปิดได้ที่{" "}
              <Link href="/admin/settings" className="underline">
                ตั้งค่าเว็บ
              </Link>
            </p>
          )}
          <SaveButton />
        </form>
      </Card>

      <form className="mt-6 mb-4 flex flex-wrap gap-2">
        <select name="status" aria-label="สถานะ" defaultValue={status ?? ""} className={`${inputCls} w-auto`}>
          <option value="">ทุกสถานะ</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {LABEL[s]}
            </option>
          ))}
        </select>
        <input name="q" aria-label="ค้นหา" placeholder="ID เกม / อีเมล / account id" defaultValue={params.q} className={`${inputCls} w-72`} />
        <button className="btn-gold px-4 py-2 text-sm">กรอง</button>
      </form>

      <div className="panel overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-faint">
            <tr className="border-b border-line">
              <th className="p-3 font-normal">เวลา</th>
              <th className="p-3 font-normal">ผู้ซื้อ</th>
              <th className="p-3 font-normal">ID เกม</th>
              <th className="p-3 text-right font-normal">บาท</th>
              <th className="p-3 text-right font-normal">CC</th>
              <th className="p-3 font-normal">สถานะ</th>
              <th className="p-3 font-normal" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.id} className="align-top">
                <td className="p-3 whitespace-nowrap text-muted">{fmtDate(r.createdAt)}</td>
                <td className="p-3">
                  <Link href={`/admin/users/${r.user.id}`} className="hover:underline">
                    {r.user.name ?? "-"}
                  </Link>
                  <span className="block text-xs text-faint">{r.user.email}</span>
                </td>
                <td className="p-3">
                  {r.gameUsername} <span className="text-xs text-faint">#{r.rathenaAccountId}</span>
                </td>
                <td className="p-3 text-right tabular-nums">{r.price.toLocaleString()}</td>
                <td className="p-3 text-right tabular-nums">{r.cash.toLocaleString()}</td>
                <td className="p-3">
                  <Badge tone={TONE[r.status]}>{LABEL[r.status]}</Badge>
                  {(r.deliveredAt ?? r.refundedAt) && <span className="block text-xs text-faint">{fmtDate(r.deliveredAt ?? r.refundedAt)}</span>}
                  {r.error && <span className="block max-w-56 text-xs break-words text-ember">{r.error}</span>}
                  {r.adminNote && <span className="block text-xs text-muted">{r.adminNote}</span>}
                </td>
                <td className="space-y-2 p-3">
                  {r.status === "FAILED" && (
                    <form action={retryCashAction}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="back" value={here} />
                      <button className="text-xs text-gold-bright hover:underline">ส่งใหม่</button>
                    </form>
                  )}
                  {(r.status === "SENDING" || r.status === "WAITING" || r.status === "FAILED") && (
                    <form action={refundCashAction} className="flex gap-1">
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="back" value={here} />
                      <input name="note" aria-label="เหตุผล" placeholder="เหตุผล" className={`${inputCls} w-28 px-2 py-1 text-xs`} />
                      <ConfirmSubmit message={`ยกเลิก ${r.cash.toLocaleString()} CC และคืน ${r.price.toLocaleString()} เครดิต?`} className="text-xs whitespace-nowrap text-ember hover:underline">
                        คืนเครดิต
                      </ConfirmSubmit>
                    </form>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="p-6 text-center text-faint">
                  ยังไม่มีรายการ
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} pages={Math.ceil(total / PER_PAGE)} params={params} />
    </>
  );
}
