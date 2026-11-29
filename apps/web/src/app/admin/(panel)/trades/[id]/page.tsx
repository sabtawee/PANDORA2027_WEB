import Link from "next/link";
import { notFound } from "next/navigation";
import type { LockAccountResult } from "@pandora/shared";
import { prisma } from "@/core/db/prisma";
import { requireAdmin } from "@/core/admin/session";
import { jobName } from "@/modules/game-account/jobs";
import { recentTradeCounts } from "@/modules/market/admin";
import { TRADE_KEY } from "@/modules/market/service";
import { Badge, Card, Field, fmtDate, inputCls, PageTitle } from "../../ui";
import { decideTradeAction, resolveDisputeAction } from "../actions";
import { TRADE_LABEL, TRADE_TONE } from "../labels";

export default async function AdminTradePage({ params, searchParams }: PageProps<"/admin/trades/[id]">) {
  await requireAdmin("ADMIN");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const trade = await prisma.gameAccountTrade.findUnique({
    where: { id },
    include: {
      link: { include: { characters: { orderBy: { slot: "asc" } } } },
      seller: { select: { id: true, name: true, email: true, createdAt: true, signupIp: true, signupFingerprint: true, status: true } },
      buyer: { select: { id: true, name: true, email: true, createdAt: true, signupIp: true, signupFingerprint: true, status: true } },
    },
  });
  if (!trade) notFound();
  const snap = (trade.snapshot ?? null) as LockAccountResult | null;
  const s = trade.seller;
  const b = trade.buyer;
  const jobs = await prisma.syncJob.findMany({ where: { idempotencyKey: { in: Object.values(TRADE_KEY).map((k) => k + trade.id) } }, orderBy: { createdAt: "asc" } });
  const { sellerSales, buyerBuys } = await recentTradeCounts(s.id, b?.id ?? null);

  // Signals worth a second look. Same IP can be a net café; same device is much stronger.
  const flags: { text: string; tone: "danger" | "gold" }[] = [];
  if (b && s.signupFingerprint && s.signupFingerprint === b.signupFingerprint) flags.push({ text: "ผู้ขายกับผู้ซื้อสมัครจากเครื่องเดียวกัน", tone: "danger" });
  if (b && s.signupIp && s.signupIp === b.signupIp) flags.push({ text: "ผู้ขายกับผู้ซื้อสมัครจาก IP เดียวกัน", tone: "gold" });
  if (s.status !== "ACTIVE") flags.push({ text: "ผู้ขายถูกแบน", tone: "danger" });
  if (b && b.status !== "ACTIVE") flags.push({ text: "ผู้ซื้อถูกแบน", tone: "danger" });
  if (sellerSales >= 3) flags.push({ text: `ผู้ขายขาย ID ไปแล้ว ${sellerSales} ครั้งใน 30 วัน`, tone: "gold" });
  if (buyerBuys >= 3) flags.push({ text: `ผู้ซื้อซื้อ ID ไปแล้ว ${buyerBuys} ครั้งใน 30 วัน`, tone: "gold" });
  if (trade.price === 0) flags.push({ text: "โอนฟรี (ราคา 0)", tone: "gold" });
  const lockedZeny = snap?.snapshot?.characters?.reduce((n, c) => n + c.zeny, 0) ?? 0;
  const nowZeny = trade.link.characters.reduce((n, c) => n + c.zeny, 0);

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/trades" className="text-faint hover:text-text">
          ← ซื้อขาย ID
        </Link>
      </p>
      <PageTitle sub={`${trade.mode === "MARKET" ? "ขายในตลาด" : "โอนตรง"} · สร้าง ${fmtDate(trade.createdAt)}`}>
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono">{trade.link.username}</span>
          <Badge tone={TRADE_TONE[trade.status]}>{TRADE_LABEL[trade.status]}</Badge>
          {trade.payment === "OFFSITE" ? <Badge tone="danger">จ่ายกันเอง</Badge> : <Badge tone="success">เครดิต (ถือกลาง)</Badge>}
        </span>
      </PageTitle>
      {typeof sp.done === "string" && <p className="mb-4 rounded-md border border-success/40 bg-success/10 px-3 py-2 text-sm text-success">{sp.done} ✓</p>}
      {typeof sp.err === "string" && <p className="mb-4 rounded-md border border-ember/40 bg-ember/10 px-3 py-2 text-sm text-ember">{sp.err}</p>}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {flags.length > 0 && (
            <Card title="สัญญาณที่ควรตรวจ">
              <div className="flex flex-wrap gap-2">
                {flags.map((f) => (
                  <Badge key={f.text} tone={f.tone}>
                    {f.text}
                  </Badge>
                ))}
              </div>
            </Card>
          )}

          <Card title="รายละเอียด">
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <Info label="ราคา" value={`${trade.price.toLocaleString()} ${trade.payment === "CREDIT" ? "เครดิต" : "บาท"}`} />
              <Info label="ค่าธรรมเนียม" value={trade.payment === "CREDIT" ? `${trade.feePercent}% (${Math.floor((trade.price * trade.feePercent) / 100).toLocaleString()} เครดิต)` : "-"} />
              <Info label="ผู้ขาย" value={<Person p={s} />} />
              <Info label="ผู้ซื้อ" value={b ? <Person p={b} /> : "-"} />
              <Info label="ติดต่อผู้ขาย" value={trade.sellerContact ?? "-"} />
              <Info label="ติดต่อผู้ซื้อ" value={trade.buyerContact ?? "-"} />
              <Info label="ผู้ซื้อกดซื้อ" value={fmtDate(trade.reservedAt)} />
              <Info label="ล็อก ID (ตอนลงขาย)" value={fmtDate(trade.lockedAt)} />
              <Info label="ผู้ซื้อยืนยัน" value={fmtDate(trade.buyerConfirmedAt)} />
              <Info label="ผู้ขายยืนยัน" value={fmtDate(trade.sellerConfirmedAt)} />
              <Info label="ส่งมอบสำเร็จ" value={fmtDate(trade.completedAt)} />
              <Info label="จ่ายผู้ขาย" value={trade.paidOutAt ? fmtDate(trade.paidOutAt) : trade.payoutAt ? `กำหนด ${fmtDate(trade.payoutAt)}` : "-"} />
              {trade.refundedAt && <Info label="คืนเครดิตผู้ซื้อ" value={fmtDate(trade.refundedAt)} />}
              {trade.cancelledBy && <Info label="ยกเลิกโดย" value={`${trade.cancelledBy} · ${trade.cancelReason ?? ""}`} />}
              {trade.adminNote && <Info label="หมายเหตุทีมงาน" value={trade.adminNote} />}
            </dl>
            {trade.title && <p className="mt-4 text-sm font-medium">{trade.title}</p>}
            {trade.description && <p className="mt-1 text-sm whitespace-pre-line text-muted">{trade.description}</p>}
          </Card>

          <Card title={snap ? `Snapshot ตอนล็อก (${fmtDate(trade.lockedAt)})` : "ตัวละคร (ข้อมูลล่าสุดจากเกม)"}>
            {snap && (
              <p className="mb-3 text-xs text-muted">
                คลัง {snap.storage?.stacks ?? 0} ช่อง / {snap.storage?.items ?? 0} ชิ้น · Zeny รวมตอนล็อก {lockedZeny.toLocaleString()}
                {nowZeny !== lockedZeny && <span className="text-ember"> · ตอนนี้ {nowZeny.toLocaleString()}</span>}
              </p>
            )}
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-faint">
                <tr>
                  <th className="pb-2 font-normal">ชื่อ</th>
                  <th className="pb-2 font-normal">อาชีพ</th>
                  <th className="pb-2 text-right font-normal">Lv</th>
                  <th className="pb-2 text-right font-normal">Zeny</th>
                  <th className="pb-2 pl-3 font-normal">กิลด์</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(snap?.snapshot?.characters ?? trade.link.characters).map((c) => (
                  <tr key={c.charId}>
                    <td className="py-1.5">{c.name}</td>
                    <td className="py-1.5 text-gold-bright">{jobName(c.jobId)}</td>
                    <td className="py-1.5 text-right tabular-nums">
                      {c.baseLevel}/{c.jobLevel}
                    </td>
                    <td className="py-1.5 text-right tabular-nums">{c.zeny.toLocaleString()}</td>
                    <td className="py-1.5 pl-3 text-muted">{c.guildName ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card title="งานซิงก์ของรายการนี้">
            {jobs.length === 0 ? (
              <p className="text-sm text-faint">ยังไม่มี</p>
            ) : (
              <ul className="divide-y divide-line text-sm">
                {jobs.map((j) => (
                  <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      {j.type} <span className="text-xs text-faint">ครั้งที่ {j.attempts}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      {j.lastError && <span className="text-xs text-ember">{j.lastError}</span>}
                      <Badge tone={j.status === "DONE" ? "success" : j.status === "FAILED" ? "danger" : "gold"}>{j.status}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-faint">
              ลองใหม่ / ยกเลิกงานได้ที่{" "}
              <Link href="/admin/sync" className="text-gold-bright hover:underline">
                ซิงก์เกม
              </Link>
            </p>
          </Card>
        </div>

        <div className="space-y-6">
          {trade.status === "AWAITING_ADMIN" && (
            <Card title="อนุมัติการส่งมอบ">
              <form action={decideTradeAction} className="space-y-3">
                <input type="hidden" name="id" value={trade.id} />
                <p className="text-xs text-muted">
                  อนุมัติแล้ว agent จะเปลี่ยนรหัสผ่าน (ที่ผู้ซื้อตั้ง) ล้าง PIN เปลี่ยนอีเมลเป็นของผู้ซื้อ แล้วปลดล็อก ID
                  {trade.payment === "CREDIT" ? " · ผู้ขายได้เครดิตหลังพ้นช่วงแจ้งปัญหา" : " · รายการนี้จ่ายกันเอง ตรวจหลักฐานการโอนเงินจากทั้งสองฝ่ายก่อน"}
                </p>
                <Field label="หมายเหตุ (ผู้เล่นเห็นถ้าไม่อนุมัติ)">
                  <input name="note" maxLength={255} className={inputCls} />
                </Field>
                <div className="flex gap-2">
                  <button name="decision" value="approve" className="btn-gold px-4 py-2 text-sm">
                    อนุมัติ
                  </button>
                  <button name="decision" value="reject" className="rounded-md border border-ember/60 px-4 py-2 text-sm text-ember hover:bg-ember/10">
                    ไม่อนุมัติ
                  </button>
                </div>
              </form>
            </Card>
          )}

          {["PENDING_LOCK", "LISTED", "RESERVED", "LOCKED", "FAILED"].includes(trade.status) && (
            <Card title="ยกเลิกรายการ">
              <form action={decideTradeAction} className="space-y-3">
                <input type="hidden" name="id" value={trade.id} />
                <input type="hidden" name="decision" value="reject" />
                <p className="text-xs text-muted">ปลดล็อก ID คืนผู้ขาย และคืนเครดิตผู้ซื้อ (ถ้ามี)</p>
                <Field label="เหตุผล (บังคับ)">
                  <input name="note" required minLength={3} maxLength={255} className={inputCls} />
                </Field>
                <button className="rounded-md border border-ember/60 px-4 py-2 text-sm text-ember hover:bg-ember/10">ยกเลิกรายการ</button>
              </form>
            </Card>
          )}

          {trade.status === "COMPLETED" && trade.payment === "CREDIT" && trade.price > 0 && !trade.paidOutAt && !trade.refundedAt && (
            <Card title={trade.disputedAt ? "ผู้ซื้อแจ้งปัญหา" : "การจ่ายเครดิต"}>
              {trade.disputedAt && (
                <p className="mb-3 rounded-md border border-ember/40 bg-ember/10 px-3 py-2 text-sm text-ember">
                  {fmtDate(trade.disputedAt)} · {trade.disputeNote}
                </p>
              )}
              <form action={resolveDisputeAction} className="space-y-3">
                <input type="hidden" name="id" value={trade.id} />
                <p className="text-xs text-muted">ID ส่งมอบแล้ว · คืนเครดิตผู้ซื้อไม่ได้โอน ID กลับให้อัตโนมัติ ต้องจัดการ ID เองถ้าจำเป็น</p>
                <Field label="หมายเหตุ">
                  <input name="note" maxLength={255} className={inputCls} />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <button name="decision" value="payout" className="btn-gold px-4 py-2 text-sm">
                    จ่ายผู้ขายตอนนี้
                  </button>
                  <button name="decision" value="refund" className="rounded-md border border-ember/60 px-4 py-2 text-sm text-ember hover:bg-ember/10">
                    คืนเครดิตผู้ซื้อ
                  </button>
                </div>
              </form>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function Person({ p }: { p: { id: string; name: string | null; email: string | null; createdAt: Date } }) {
  return (
    <Link href={`/admin/users/${p.id}`} className="text-gold-bright hover:underline">
      {p.name || p.email} <span className="text-xs text-faint">(สมัคร {fmtDate(p.createdAt, false)})</span>
    </Link>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-faint">{label}</dt>
      <dd className="mt-0.5">{value}</dd>
    </div>
  );
}
