"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit } from "@/core/audit";
import { requireAdmin } from "@/core/admin/session";
import { adjustCredits, InsufficientCredits } from "@/modules/credits/service";
import { decideTopup } from "@/modules/credits/topup";

export async function decideTopupAction(fd: FormData) {
  const admin = await requireAdmin("ADMIN");
  const id = String(fd.get("id") ?? "");
  const approve = fd.get("decision") === "approve";
  const note = String(fd.get("note") ?? "").trim();
  const amountRaw = String(fd.get("amount") ?? "").trim();
  const amount = amountRaw ? z.coerce.number().int().min(1).max(100_000).parse(amountRaw) : undefined;
  const res = await decideTopup(admin.id, id, approve, note, approve ? amount : undefined);
  if (!res.ok) redirect(`/admin/credits?err=${encodeURIComponent(res.error)}`);
  await audit({ adminId: admin.id, op: "ACTION", action: approve ? "credit.topup.approve" : "credit.topup.reject", entity: "credit", target: id, before: res.before, after: res.after });
  revalidatePath("/admin/credits");
  redirect(`/admin/credits?done=${encodeURIComponent(approve ? `เติม ${res.after.amount.toLocaleString()} เครดิตแล้ว` : "ปฏิเสธคำขอแล้ว")}`);
}

export async function adjustCreditsAction(fd: FormData) {
  const admin = await requireAdmin("ADMIN");
  const userId = String(fd.get("userId") ?? "");
  const amount = z.coerce.number().int().min(-1_000_000).max(1_000_000).refine((n) => n !== 0).parse(fd.get("amount"));
  const note = z.string().trim().min(3).max(200).parse(fd.get("note"));
  try {
    const balance = await adjustCredits(admin.id, userId, amount, note);
    await audit({ adminId: admin.id, op: "UPDATE", action: "credit.adjust", entity: "credit", target: userId, data: { amount, note, balance } });
  } catch (err) {
    if (err instanceof InsufficientCredits) redirect(`/admin/users/${userId}?err=${encodeURIComponent("เครดิตไม่พอให้หัก")}`);
    throw err;
  }
  revalidatePath(`/admin/users/${userId}`);
  redirect(`/admin/users/${userId}?done=${encodeURIComponent("ปรับเครดิตแล้ว")}`);
}
