import Link from "next/link";
import { prisma } from "@/core/db/prisma";
import { requireAdmin } from "@/core/admin/session";
import { Badge, Card, fmtDate, inputCls, PageTitle } from "../ui";
import { decideTopupAction } from "./actions";

export default async function AdminCreditsPage({ searchParams }: PageProps<"/admin/credits">) {
  await requireAdmin("ADMIN");
  const sp = await searchParams;
  const [pending, recent, totals] = await Promise.all([
    prisma.creditTopup.findMany({ where: { status: "PENDING" }, orderBy: { createdAt: "asc" }, take: 50, include: { user: { select: { id: true, name: true, email: true } } } }),
    prisma.creditTopup.findMany({ where: { status: { not: "PENDING" } }, orderBy: { decidedAt: "desc" }, take: 30, include: { user: { select: { id: true, name: true, email: true } } } }),
    prisma.creditWallet.aggregate({ _sum: { balance: true }, _count: { _all: true } }),
  ]);

  return (
    <>
      <PageTitle sub="ผู้เล่นโอนเงินแล้วแนบสลิป · ตรวจยอดเข้าบัญชีจริงก่อนกดเติม (1 บาท = 1 เครดิต) · เครดิตใช้ซื้อ CC แพ็ก และ ID ถอนไม่ได้">เติมเครดิต</PageTitle>
      {typeof sp.done === "string" && <p className="mb-4 rounded-md border border-success/40 bg-success/10 px-3 py-2 text-sm text-success">{sp.done} ✓</p>}
      {typeof sp.err === "string" && <p className="mb-4 rounded-md border border-ember/40 bg-ember/10 px-3 py-2 text-sm text-ember">{sp.err}</p>}

      <p className="mb-4 text-sm text-muted">
        เครดิตคงค้างในระบบ <span className="font-semibold text-gold-bright">{(totals._sum.balance ?? 0).toLocaleString()}</span> ({totals._count._all} กระเป๋า)
      </p>

      <Card title={`รอตรวจ ${pending.length} รายการ`}>
        {pending.length === 0 ? (
          <p className="py-6 text-center text-sm text-faint">ไม่มีคำขอรอตรวจ ✓</p>
        ) : (
          <ul className="divide-y divide-line">
            {pending.map((r) => (
              <li key={r.id} className="grid gap-4 py-4 md:grid-cols-[10rem_1fr_auto]">
                <a href={`/admin/slips/${r.slipKey}`} target="_blank" rel="noreferrer" className="block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/admin/slips/${r.slipKey}`} alt="สลิป" className="h-40 w-40 rounded-md border border-line object-cover" />
                </a>
                <div className="text-sm">
                  <p className="text-2xl font-semibold tabular-nums">{r.amount.toLocaleString()} บาท</p>
                  <p className="mt-1">
                    <Link href={`/admin/users/${r.user.id}`} className="text-gold-bright hover:underline">
                      {r.user.name || r.user.email}
                    </Link>
                  </p>
                  {r.reference && <p className="mt-1 text-muted">{r.reference}</p>}
                  <p className="mt-1 text-xs text-faint">{fmtDate(r.createdAt)}</p>
                </div>
                <form action={decideTopupAction} className="space-y-2 md:w-56">
                  <input type="hidden" name="id" value={r.id} />
                  <input type="number" name="amount" min={1} placeholder={`ยอดที่เติม (${r.amount})`} className={inputCls} />
                  <input name="note" maxLength={255} placeholder="หมายเหตุ (ผู้เล่นเห็น)" className={inputCls} />
                  <div className="flex gap-2">
                    <button name="decision" value="approve" className="btn-gold flex-1 px-3 py-1.5 text-sm">
                      เติม
                    </button>
                    <button name="decision" value="reject" className="flex-1 rounded-md border border-ember/60 px-3 py-1.5 text-sm text-ember hover:bg-ember/10">
                      ปฏิเสธ
                    </button>
                  </div>
                </form>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="mt-6">
        <Card title="ตัดสินล่าสุด">
          <ul className="divide-y divide-line text-sm">
            {recent.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <Link href={`/admin/users/${r.user.id}`} className="hover:underline">
                    {r.user.name || r.user.email}
                  </Link>{" "}
                  <span className="tabular-nums">{r.amount.toLocaleString()}</span>
                  {r.adminNote && <span className="ml-2 text-xs text-muted">{r.adminNote}</span>}
                </span>
                <span className="flex items-center gap-2">
                  <a href={`/admin/slips/${r.slipKey}`} target="_blank" rel="noreferrer" className="text-xs text-gold-bright hover:underline">
                    สลิป
                  </a>
                  <Badge tone={r.status === "APPROVED" ? "success" : "danger"}>{r.status === "APPROVED" ? "เติมแล้ว" : "ปฏิเสธ"}</Badge>
                  <span className="text-xs text-faint">{fmtDate(r.decidedAt)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
