"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit } from "@/core/audit";
import { requireAdmin } from "@/core/admin/session";
import { approveTrade, rejectTrade, resolveDispute, TradeError } from "@/modules/market/service";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "");

async function run(id: string, fn: () => Promise<unknown>, done: string) {
  try {
    await fn();
  } catch (err) {
    if (err instanceof TradeError) redirect(`/admin/trades/${id}?err=${encodeURIComponent(err.code)}`);
    throw err;
  }
  revalidatePath("/admin/trades");
  redirect(`/admin/trades/${id}?done=${encodeURIComponent(done)}`);
}

export async function decideTradeAction(fd: FormData) {
  const admin = await requireAdmin("ADMIN");
  const id = s(fd, "id");
  const note = s(fd, "note").trim();
  const approve = s(fd, "decision") === "approve";
  await run(
    id,
    async () => {
      const before = approve ? await approveTrade(admin.id, id, note) : await rejectTrade(admin.id, id, note);
      await audit({ adminId: admin.id, op: "ACTION", action: approve ? "trade.approve" : "trade.reject", entity: "trade", target: id, before, data: { note } });
    },
    approve ? "อนุมัติแล้ว กำลังส่งมอบ ID" : "ยกเลิกรายการแล้ว (ปลดล็อก ID และคืนเครดิต)",
  );
}

export async function resolveDisputeAction(fd: FormData) {
  const admin = await requireAdmin("ADMIN");
  const id = s(fd, "id");
  const note = s(fd, "note").trim();
  const decision = s(fd, "decision") === "refund" ? "refund" : "payout";
  await run(
    id,
    async () => {
      const before = await resolveDispute(admin.id, id, decision, note);
      await audit({ adminId: admin.id, op: "ACTION", action: `trade.dispute.${decision}`, entity: "trade", target: id, before, data: { note } });
    },
    decision === "payout" ? "จ่ายเครดิตให้ผู้ขายแล้ว" : "คืนเครดิตให้ผู้ซื้อแล้ว",
  );
}
