"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { DELIVER_LIMITS } from "@pandora/shared";
import { audit } from "@/core/audit";
import { requireAdmin } from "@/core/admin/session";
import { prisma } from "@/core/db/prisma";
import { deleteImage, imageFromForm } from "@/core/media/storage";
import { Prisma } from "@/generated/prisma/client";
import { parseItemLines } from "@/modules/rewards/items";
import { refundPurchase } from "@/modules/shop/admin";
import { syncJobNow } from "@/modules/sync/admin";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "");
const back = (path: string, params: Record<string, string>) => `${path}?${new URLSearchParams(params)}`;

/** <input type="datetime-local"> is entered in Thai time. */
function thaiDate(v: string): Date | null {
  if (!v) return null;
  const d = new Date(`${v}:00+07:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function revalidateShop() {
  revalidatePath("/admin/shop");
  revalidatePath("/", "layout");
}

// ───────────────────────────── Packs ─────────────────────────────

const packSchema = z.object({
  id: z.string().optional(),
  key: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,30}$/, "key: a-z 0-9 - (2-30 ตัว)"),
  titleTh: z.string().trim().min(1).max(80),
  titleEn: z.string().trim().max(80),
  descTh: z.string().trim().max(1000),
  descEn: z.string().trim().max(1000),
  period: z.enum(["WEEKLY", "MONTHLY", "ONCE"]),
  stepUp: z.boolean(),
  isActive: z.boolean(),
  startsAt: z.string(),
  endsAt: z.string(),
  sortOrder: z.coerce.number().int().min(0).max(9999),
});

export async function savePack(fd: FormData) {
  const admin = await requireAdmin("ADMIN");
  const parsed = packSchema.safeParse({
    id: s(fd, "id") || undefined,
    key: s(fd, "key"),
    titleTh: s(fd, "titleTh"),
    titleEn: s(fd, "titleEn"),
    descTh: s(fd, "descTh"),
    descEn: s(fd, "descEn"),
    period: s(fd, "period"),
    stepUp: fd.get("stepUp") === "on",
    isActive: fd.get("isActive") === "on",
    startsAt: s(fd, "startsAt"),
    endsAt: s(fd, "endsAt"),
    sortOrder: s(fd, "sortOrder") || "0",
  });
  if (!parsed.success) redirect(back("/admin/shop", { error: parsed.error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง" }));
  const p = parsed.data!;

  const before = p.id ? await prisma.shopPack.findUnique({ where: { id: p.id } }) : null;
  // Changing the period of a pack that already sold would put this week's buyers in a different bucket.
  if (before && before.period !== p.period && (await prisma.shopPurchase.count({ where: { packId: before.id } }))) {
    redirect(back("/admin/shop", { error: "แพ็กนี้มีคนซื้อแล้ว เปลี่ยนรอบรีเซ็ตไม่ได้ ให้ปิดแพ็กนี้แล้วสร้างแพ็กใหม่" }));
  }
  const img = await imageFromForm(fd, "shop");
  if (img.error) redirect(back("/admin/shop", { error: `อัปโหลดรูปไม่สำเร็จ: ${img.error}` }));
  const data = {
    key: p.key,
    title: { th: p.titleTh, en: p.titleEn },
    description: { th: p.descTh, en: p.descEn },
    period: p.period,
    stepUp: p.stepUp,
    isActive: p.isActive,
    startsAt: thaiDate(p.startsAt),
    endsAt: thaiDate(p.endsAt),
    sortOrder: p.sortOrder,
    ...(img.image !== undefined ? { image: img.image } : {}),
  };
  let saved;
  try {
    saved = p.id ? await prisma.shopPack.update({ where: { id: p.id }, data }) : await prisma.shopPack.create({ data });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") redirect(back("/admin/shop", { error: `key "${p.key}" ถูกใช้แล้ว` }));
    throw err;
  }
  if (img.image !== undefined && before?.image && before.image !== saved.image) await deleteImage(before.image);
  await audit({ adminId: admin.id, op: p.id ? "UPDATE" : "CREATE", action: p.id ? "shop.pack.update" : "shop.pack.create", entity: "shop", target: saved.key, before, after: saved });
  revalidateShop();
  redirect(back("/admin/shop", { ok: "1" }));
}

/** One-click open / close from the pack header, so the switch can't be lost in the big form. */
export async function togglePackActive(fd: FormData) {
  const admin = await requireAdmin("ADMIN");
  const id = z.string().min(1).parse(fd.get("id"));
  const before = await prisma.shopPack.findUniqueOrThrow({ where: { id } });
  const after = await prisma.shopPack.update({ where: { id }, data: { isActive: !before.isActive } });
  await audit({ adminId: admin.id, op: "UPDATE", action: after.isActive ? "shop.pack.open" : "shop.pack.close", entity: "shop", target: after.key, before, after });
  revalidateShop();
  redirect(back("/admin/shop", { ok: "1" }));
}

export async function deletePack(fd: FormData) {
  const admin = await requireAdmin("ADMIN");
  const id = z.string().min(1).parse(fd.get("id"));
  if (await prisma.shopPurchase.count({ where: { packId: id } })) {
    redirect(back("/admin/shop", { error: "แพ็กนี้มีประวัติการซื้อแล้ว ลบไม่ได้ (เก็บไว้เป็นหลักฐาน) ให้ปิดใช้งานแทน" }));
  }
  const before = await prisma.shopPack.delete({ where: { id }, include: { tiers: true } });
  await Promise.all([deleteImage(before.image), ...before.tiers.map((t) => deleteImage(t.image))]);
  await audit({ adminId: admin.id, op: "DELETE", action: "shop.pack.delete", entity: "shop", target: before.key, before });
  revalidateShop();
  redirect(back("/admin/shop", { ok: "1" }));
}

/** One click: a switched-off "weekly" pack with 19 / 49 / 99 tiers to edit. */
export async function createSamplePack() {
  const admin = await requireAdmin("ADMIN");
  if (await prisma.shopPack.findUnique({ where: { key: "weekly" } })) redirect(back("/admin/shop", { error: 'มีแพ็ก key "weekly" อยู่แล้ว' }));
  const pack = await prisma.shopPack.create({
    data: {
      key: "weekly",
      title: { th: "แพ็กสนับสนุนประจำสัปดาห์", en: "Weekly Supporter Pack" },
      description: { th: "ซื้อได้ ID ละ 1 ครั้งต่อระดับต่อสัปดาห์ รีเซ็ตทุกวันจันทร์ 00:00", en: "Each game ID can buy each tier once a week. Resets every Monday 00:00 (GMT+7)." },
      period: "WEEKLY",
      isActive: false,
      tiers: {
        create: [
          { level: 1, price: 19, title: { th: "ขั้นที่ 1", en: "Tier 1" }, items: [{ itemId: 607, amount: 5 }] },
          { level: 2, price: 49, title: { th: "ขั้นที่ 2", en: "Tier 2" }, items: [{ itemId: 607, amount: 10 }, { itemId: 12208, amount: 1 }] },
          { level: 3, price: 99, title: { th: "ขั้นที่ 3", en: "Tier 3" }, items: [{ itemId: 607, amount: 20 }, { itemId: 12208, amount: 3 }, { itemId: 12210, amount: 2 }] },
        ],
      },
    },
    include: { tiers: true },
  });
  await audit({ adminId: admin.id, op: "CREATE", action: "shop.pack.sample", entity: "shop", target: pack.key, after: pack });
  revalidateShop();
  redirect(back("/admin/shop", { ok: "1" }));
}

// ───────────────────────────── Tiers ─────────────────────────────

const tierSchema = z.object({
  id: z.string().optional(),
  packId: z.string().min(1),
  level: z.coerce.number().int().min(1).max(20),
  titleTh: z.string().trim().min(1).max(60),
  titleEn: z.string().trim().max(60),
  price: z.coerce.number().int().min(1, "ราคาต้องมากกว่า 0").max(100_000),
  items: z.string().transform((t, ctx) => {
    try {
      return parseItemLines(t);
    } catch (err) {
      ctx.addIssue({ code: "custom", message: (err as Error).message });
      return z.NEVER;
    }
  }),
  isActive: z.boolean(),
});

export async function saveTier(fd: FormData) {
  const admin = await requireAdmin("ADMIN");
  const parsed = tierSchema.safeParse({
    id: s(fd, "id") || undefined,
    packId: s(fd, "packId"),
    level: s(fd, "level"),
    titleTh: s(fd, "titleTh"),
    titleEn: s(fd, "titleEn"),
    price: s(fd, "price"),
    items: s(fd, "items"),
    isActive: fd.get("isActive") === "on",
  });
  if (!parsed.success) redirect(back("/admin/shop", { error: parsed.error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง" }));
  const t = parsed.data!;
  if (!t.items.length) redirect(back("/admin/shop", { error: "ต้องมีไอเทมอย่างน้อย 1 รายการ" }));
  if (t.items.length > DELIVER_LIMITS.maxLines || t.items.some((i) => i.itemId <= 0 || i.amount < 1 || i.amount > DELIVER_LIMITS.maxAmount)) {
    redirect(back("/admin/shop", { error: `ไอเทมได้ไม่เกิน ${DELIVER_LIMITS.maxLines} บรรทัด จำนวน 1-${DELIVER_LIMITS.maxAmount} ต่อบรรทัด` }));
  }
  const img = await imageFromForm(fd, "shop");
  if (img.error) redirect(back("/admin/shop", { error: `อัปโหลดรูปไม่สำเร็จ: ${img.error}` }));
  const data = {
    packId: t.packId,
    level: t.level,
    title: { th: t.titleTh, en: t.titleEn },
    price: t.price,
    items: t.items,
    isActive: t.isActive,
    ...(img.image !== undefined ? { image: img.image } : {}),
  };
  const before = t.id ? await prisma.shopPackTier.findUnique({ where: { id: t.id } }) : null;
  let saved;
  try {
    saved = t.id ? await prisma.shopPackTier.update({ where: { id: t.id }, data }) : await prisma.shopPackTier.create({ data });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") redirect(back("/admin/shop", { error: `แพ็กนี้มีขั้นที่ ${t.level} อยู่แล้ว` }));
    throw err;
  }
  if (img.image !== undefined && before?.image && before.image !== saved.image) await deleteImage(before.image);
  await audit({ adminId: admin.id, op: t.id ? "UPDATE" : "CREATE", action: t.id ? "shop.tier.update" : "shop.tier.create", entity: "shop", target: saved.id, before, after: saved });
  revalidateShop();
  redirect(back("/admin/shop", { ok: "1" }));
}

export async function deleteTier(fd: FormData) {
  const admin = await requireAdmin("ADMIN");
  const id = z.string().min(1).parse(fd.get("id"));
  if (await prisma.shopPurchase.count({ where: { tierId: id } })) {
    redirect(back("/admin/shop", { error: "ขั้นนี้มีคนซื้อแล้ว ลบไม่ได้ ให้ปิดใช้งานแทน" }));
  }
  const before = await prisma.shopPackTier.delete({ where: { id } });
  await deleteImage(before.image);
  await audit({ adminId: admin.id, op: "DELETE", action: "shop.tier.delete", entity: "shop", target: id, before });
  revalidateShop();
  redirect(back("/admin/shop", { ok: "1" }));
}

// ───────────────────────────── Purchases ─────────────────────────────

function purchasesBack(fd: FormData, params: Record<string, string>) {
  const raw = s(fd, "back");
  const url = new URL(raw.startsWith("/admin/shop/purchases") ? raw : "/admin/shop/purchases", "http://x");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.pathname + url.search;
}

export async function refundAction(fd: FormData) {
  const admin = await requireAdmin("ADMIN");
  const id = s(fd, "id");
  const res = await refundPurchase(admin.id, id, s(fd, "note").trim());
  if (!res.ok) redirect(purchasesBack(fd, { err: res.error }));
  await audit({ adminId: admin.id, op: "ACTION", action: "shop.refund", entity: "shop", target: id, before: res.before, after: res.after });
  revalidatePath("/admin/shop/purchases");
  redirect(purchasesBack(fd, { done: "คืนเครดิตแล้ว ID นี้ซื้อขั้นนี้ใหม่ได้" }));
}

export async function retryDeliveryAction(fd: FormData) {
  const admin = await requireAdmin("ADMIN");
  const p = await prisma.shopPurchase.findUnique({ where: { id: s(fd, "id") } });
  const job = p ? await prisma.syncJob.findUnique({ where: { idempotencyKey: p.jobKey } }) : null;
  if (!job) redirect(purchasesBack(fd, { err: "ไม่พบงานส่งของของรายการนี้" }));
  const res = await syncJobNow(job!.id);
  if (!res.ok) redirect(purchasesBack(fd, { err: res.error }));
  await audit({ adminId: admin.id, op: "ACTION", action: "shop.retry", entity: "shop", target: p!.id, before: res.before, after: res.job });
  revalidatePath("/admin/shop/purchases");
  redirect(purchasesBack(fd, { done: "ส่งเข้าคิวแล้ว agent จะส่งของภายในไม่กี่วินาที" }));
}
