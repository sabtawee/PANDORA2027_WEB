import Link from "next/link";
import type { TradeStatus } from "@/generated/prisma/client";
import { prisma } from "@/core/db/prisma";
import { requireAdmin } from "@/core/admin/session";
import { runMarketMaintenance } from "@/modules/market/service";
import { Badge, Card, fmtDate, PageTitle } from "../ui";
import { TRADE_LABEL, TRADE_TONE } from "./labels";

const STATUSES = Object.keys(TRADE_LABEL) as TradeStatus[];

export default async function AdminTradesPage({ searchParams }: PageProps<"/admin/trades">) {
  await requireAdmin("ADMIN");
  await runMarketMaintenance().catch(() => {});
  const sp = await searchParams;
  const status = STATUSES.find((x) => x === sp.status);
  const disputed = sp.view === "disputed";

  const [queue, counts, trades] = await Promise.all([
    prisma.gameAccountTrade.count({ where: { status: "AWAITING_ADMIN" } }),
    prisma.gameAccountTrade.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.gameAccountTrade.findMany({
      where: disputed ? { disputedAt: { not: null }, paidOutAt: null, refundedAt: null } : status ? { status } : {},
      orderBy: [{ updatedAt: "desc" }],
      take: 100,
      include: { link: { select: { username: true } }, seller: { select: { name: true, email: true } }, buyer: { select: { name: true, email: true } } },
    }),
  ]);
  const count = new Map(counts.map((c) => [c.status, c._count._all]));
  const openDisputes = await prisma.gameAccountTrade.count({ where: { disputedAt: { not: null }, paidOutAt: null, refundedAt: null } });

  return (
    <>
      <PageTitle sub="ทุกการซื้อขาย / โอน ID ต้องผ่านการอนุมัติที่นี่ก่อนส่งมอบ · ID ถูกล็อกในเกมตั้งแต่ผู้ซื้อกดซื้อ">ซื้อขาย ID</PageTitle>

      <div className="mb-6 flex flex-wrap gap-2 text-sm">
        <Link href="/admin/trades?status=AWAITING_ADMIN" className={`rounded-md border px-3 py-1.5 ${queue ? "border-gold text-gold-bright" : "border-line"}`}>
          รออนุมัติ {queue}
        </Link>
        <Link href="/admin/trades?view=disputed" className={`rounded-md border px-3 py-1.5 ${openDisputes ? "border-ember text-ember" : "border-line"}`}>
          แจ้งปัญหา {openDisputes}
        </Link>
        <Link href="/admin/trades?status=FAILED" className={`rounded-md border px-3 py-1.5 ${count.get("FAILED") ? "border-ember text-ember" : "border-line"}`}>
          ส่งมอบขัดข้อง {count.get("FAILED") ?? 0}
        </Link>
        <span className="mx-1 border-l border-line" />
        {STATUSES.filter((x) => !["AWAITING_ADMIN", "FAILED"].includes(x)).map((x) => (
          <Link key={x} href={`/admin/trades?status=${x}`} className={`rounded-md border px-3 py-1.5 ${status === x ? "border-gold" : "border-line"} text-muted`}>
            {TRADE_LABEL[x]} {count.get(x) ?? 0}
          </Link>
        ))}
        <Link href="/admin/trades" className="px-2 py-1.5 text-faint hover:text-text">
          ทั้งหมด
        </Link>
      </div>

      <Card>
        {trades.length === 0 ? (
          <p className="py-6 text-center text-sm text-faint">ไม่มีรายการ</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-faint">
                <tr>
                  <th className="pb-2 font-normal">ID เกม</th>
                  <th className="pb-2 font-normal">ผู้ขาย → ผู้ซื้อ</th>
                  <th className="pb-2 font-normal">ราคา</th>
                  <th className="pb-2 font-normal">สถานะ</th>
                  <th className="pb-2 font-normal">อัปเดต</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {trades.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2">
                      <Link href={`/admin/trades/${t.id}`} className="font-mono text-gold-bright hover:underline">
                        {t.link.username}
                      </Link>
                      <p className="text-xs text-faint">{t.mode === "MARKET" ? "ตลาด" : "โอนตรง"}</p>
                    </td>
                    <td className="py-2 text-xs">
                      {t.seller.name || t.seller.email} → {t.buyer ? t.buyer.name || t.buyer.email : "-"}
                    </td>
                    <td className="py-2 tabular-nums">
                      {t.price.toLocaleString()} {t.payment === "CREDIT" ? "เครดิต" : "บาท"}
                      {t.payment === "OFFSITE" && <p className="text-xs text-ember">จ่ายกันเอง</p>}
                    </td>
                    <td className="py-2">
                      <Badge tone={TRADE_TONE[t.status]}>{TRADE_LABEL[t.status]}</Badge>
                      {t.disputedAt && !t.paidOutAt && !t.refundedAt && <Badge tone="danger">แจ้งปัญหา</Badge>}
                    </td>
                    <td className="py-2 text-xs whitespace-nowrap text-muted">{fmtDate(t.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
