"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { CASH_MAX } from "@pandora/shared";
import { z } from "zod";
import { audit } from "@/core/audit";
import { requireAdmin } from "@/core/admin/session";
import { prisma } from "@/core/db/prisma";
import { cashJob, refundCash } from "@/modules/cash/admin";
import { cashSettings } from "@/modules/cash/service";
import { syncJobNow } from "@/modules/sync/admin";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "");

function back(fd: FormData, params: Record<string, string>) {
  const raw = s(fd, "back");
  const url = new URL(raw.startsWith("/admin/shop/cash") ? raw : "/admin/shop/cash", "http://x");
  url.searchParams.delete("err");
  url.searchParams.delete("done");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.pathname + url.search;
}

const schema = z
  .object({
    enabled: z.boolean(),
    rate: z.coerce.number().int().min(1, "เรทต้องเป็นจำนวนเต็ม 1 ขึ้นไป").max(10_000, "เรทสูงเกินไป"),
    packs: z
      .string()
      .transform((v) => [...new Set(v.split(/[\s,]+/).filter(Boolean).map(Number))].sort((a, b) => a - b))
      .refine((v) => v.length >= 1 && v.length <= 8 && v.every((n) => Number.isInteger(n) && n >= 1 && n <= 100_000), "ใส่ราคา 1-8 แพ็ก เป็นจำนวนเต็มบาท คั่นด้วยจุลภาค"),
  })
  .refine((v) => v.packs.every((b) => b * v.rate <= CASH_MAX.amount), `แพ็กใหญ่สุดต้องไม่เกิน ${CASH_MAX.amount.toLocaleString()} CC`);

export async function saveCashSettings(fd: FormData) {
  const admin = await requireAdmin("ADMIN");
  const parsed = schema.safeParse({ enabled: fd.get("enabled") === "on", rate: s(fd, "rate"), packs: s(fd, "packs") });
  if (!parsed.success) redirect(back(fd, { err: parsed.error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง" }));
  const before = await cashSettings();
  const value = parsed.data!;
  await prisma.setting.upsert({ where: { key: "shop.cash" }, update: { value }, create: { key: "shop.cash", value } });
  await audit({ adminId: admin.id, op: "UPDATE", action: "cash.settings", entity: "settings", target: "shop.cash", before, after: value });
  revalidatePath("/", "layout");
  redirect(back(fd, { done: "บันทึกแล้ว" }));
}

export async function refundCashAction(fd: FormData) {
  const admin = await requireAdmin("ADMIN");
  const id = s(fd, "id");
  const res = await refundCash(admin.id, id, s(fd, "note").trim());
  if (!res.ok) redirect(back(fd, { err: res.error }));
  await audit({ adminId: admin.id, op: "ACTION", action: "cash.refund", entity: "shop", target: id, before: res.before, after: res.after });
  revalidatePath("/admin/shop/cash");
  redirect(back(fd, { done: "กำลังยกเลิก CC ในเกม เครดิตจะคืนเองเมื่อเกมยืนยันว่ายังไม่ได้จ่าย" }));
}

export async function retryCashAction(fd: FormData) {
  const admin = await requireAdmin("ADMIN");
  const id = s(fd, "id");
  const job = await cashJob(id);
  if (!job) redirect(back(fd, { err: "ไม่พบงานส่ง CC ของรายการนี้" }));
  const res = await syncJobNow(job!.id);
  if (!res.ok) redirect(back(fd, { err: res.error }));
  await audit({ adminId: admin.id, op: "ACTION", action: "cash.retry", entity: "shop", target: id, before: res.before, after: res.job });
  revalidatePath("/admin/shop/cash");
  redirect(back(fd, { done: "ส่งเข้าคิวแล้ว" }));
}
