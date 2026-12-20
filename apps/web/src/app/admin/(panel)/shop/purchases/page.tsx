import Link from "next/link";
import { requireAdmin } from "@/core/admin/session";
import type { ShopPurchaseStatus } from "@/generated/prisma/client";
import type { RewardItem } from "@/modules/rewards/items";
import { listPurchases } from "@/modules/shop/admin";
import { ConfirmSubmit } from "../../ConfirmSubmit";
import { Badge, fmtDate, inputCls, PageTitle, Pager } from "../../ui";
import { refundAction, retryDeliveryAction } from "../actions";

type Localized = Record<string, string>;
const STATUSES: ShopPurchaseStatus[] = ["DELIVERING", "DELIVERED", "FAILED", "REFUNDED"];
const LABEL: Record<ShopPurchaseStatus, string> = { DELIVERING: "กำลังส่ง", DELIVERED: "ส่งแล้ว", FAILED: "ส่งไม่สำเร็จ", REFUNDED: "คืนเครดิตแล้ว" };
const TONE = { DELIVERING: "gold", DELIVERED: "success", FAILED: "danger", REFUNDED: "default" } as const;
const PER_PAGE = 50;

export default async function ShopPurchasesPage({ searchParams }: PageProps<"/admin/shop/purchases">) {
  await requireAdmin("ADMIN");
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const status = STATUSES.includes(str("status") as ShopPurchaseStatus) ? (str("status") as ShopPurchaseStatus) : undefined;
  const page = Math.max(1, Number(str("page")) || 1);
  const params = { status: status ?? "", q: str("q"), period: str("period") };
  const { total, rows, sums } = await listPurchases({ status, q: params.q, period: params.period, page, perPage: PER_PAGE });
  const here = `/admin/shop/purchases?${new URLSearchParams({ ...params, page: String(page) })}`;
  const revenue = sums.filter((r) => r.status !== "REFUNDED").reduce((a, r) => a + (r._sum.price ?? 0), 0);

  return (
    <>
      <PageTitle
        sub={
          <>
            <Link href="/admin/shop" className="text-gold-bright hover:underline">
              ← แพ็กเติมเงิน
            </Link>{" "}
            · ตามตัวกรองนี้: {total.toLocaleString()} รายการ · รายได้ (ไม่รวมที่คืนแล้ว) {revenue.toLocaleString()} เครดิต
          </>
        }
      >
        รายการซื้อแพ็ก
      </PageTitle>
      {str("err") && <p className="mb-4 rounded-md border border-ember/50 bg-ember/10 px-3 py-2 text-sm text-ember">{str("err")}</p>}
      {str("done") && <p className="mb-4 rounded-md border border-success/40 bg-success/10 px-3 py-2 text-sm text-success">{str("done")}</p>}

      <form className="mb-4 flex flex-wrap gap-2">
        <select name="status" defaultValue={status ?? ""} className={`${inputCls} w-auto`}>
          <option value="">ทุกสถานะ</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {LABEL[s]}
            </option>
          ))}
        </select>
        <input name="period" placeholder="รอบ เช่น 2026-W52" defaultValue={params.period} className={`${inputCls} w-44`} />
        <input name="q" placeholder="ID เกม / ชื่อตัวละคร / อีเมล / account id" defaultValue={params.q} className={`${inputCls} w-72`} />
        <button className="btn-gold px-4 py-2 text-sm">กรอง</button>
      </form>

      <div className="panel overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-faint">
            <tr className="border-b border-line">
              <th className="p-3 font-normal">เวลา</th>
              <th className="p-3 font-normal">ผู้ซื้อ</th>
              <th className="p-3 font-normal">แพ็ก / ขั้น</th>
              <th className="p-3 font-normal">ส่งให้</th>
              <th className="p-3 text-right font-normal">ราคา</th>
              <th className="p-3 font-normal">สถานะ</th>
              <th className="p-3 font-normal" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => {
              const canRefund = (r.status === "FAILED" || r.status === "DELIVERING") && r.job?.status !== "PROCESSING" && r.job?.status !== "DONE";
              const canRetry = r.status === "FAILED" || (r.status === "DELIVERING" && r.job?.status === "PENDING");
              return (
                <tr key={r.id} className="align-top">
                  <td className="p-3 whitespace-nowrap text-muted">
                    {fmtDate(r.createdAt)}
                    <span className="block font-mono text-xs text-faint">{r.periodKey}</span>
                  </td>
                  <td className="p-3">
                    <Link href={`/admin/users/${r.user.id}`} className="hover:underline">
                      {r.user.name ?? "-"}
                    </Link>
                    <span className="block text-xs text-faint">{r.user.email}</span>
                    {r.ip && <span className="block font-mono text-xs text-faint">{r.ip}</span>}
                  </td>
                  <td className="p-3">
                    {(r.pack.title as Localized).th} · {(r.title as Localized).th}
                    <span className="block text-xs text-faint">
                      {(r.items as RewardItem[]).map((i) => `${i.itemId}×${i.amount}`).join(", ")}
                    </span>
                  </td>
                  <td className="p-3">
                    {r.gameUsername} <span className="text-xs text-faint">#{r.rathenaAccountId}</span>
                    <span className="block text-xs text-muted">
                      {r.charName} <span className="text-faint">#{r.charId}</span>
                    </span>
                  </td>
                  <td className="p-3 text-right tabular-nums">{r.price.toLocaleString()}</td>
                  <td className="p-3">
                    <Badge tone={TONE[r.status]}>{LABEL[r.status]}</Badge>
                    {r.deliveredAt && <span className="block text-xs text-faint">{fmtDate(r.deliveredAt)}</span>}
                    {r.error && <span className="block max-w-56 text-xs break-words text-ember">{r.error}</span>}
                    {r.job && r.status === "DELIVERING" && <span className="block text-xs text-faint">job: {r.job.status} · ครั้งที่ {r.job.attempts}</span>}
                    {r.adminNote && <span className="block text-xs text-muted">{r.adminNote}</span>}
                  </td>
                  <td className="space-y-2 p-3">
                    {canRetry && (
                      <form action={retryDeliveryAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="back" value={here} />
                        <button className="text-xs text-gold-bright hover:underline">ส่งใหม่</button>
                      </form>
                    )}
                    {canRefund && (
                      <form action={refundAction} className="flex gap-1">
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="back" value={here} />
                        <input name="note" placeholder="เหตุผล" className={`${inputCls} w-28 px-2 py-1 text-xs`} />
                        <ConfirmSubmit message={`คืน ${r.price} เครดิตให้ผู้ซื้อ และยกเลิกการส่งของ?`} className="text-xs whitespace-nowrap text-ember hover:underline">
                          คืนเครดิต
                        </ConfirmSubmit>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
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
