"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { adminHasRole } from "@/core/admin/roles";
import { requireAdmin } from "@/core/admin/session";
import { audit } from "@/core/audit";
import { discardDraft, draftRevert, draftRollback, getItem, publish, republish, requestPull, saveDraft } from "@/modules/item-db/service";
import { parseItemForm } from "./form";

const go = (path: string, params: Record<string, string>) => redirect(`${path}?${new URLSearchParams(params)}`);

function itemIdOf(formData: FormData): number {
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0 || id > 2_147_483_647) redirect("/admin/item-db?err=" + encodeURIComponent("Item ID ไม่ถูกต้อง"));
  return id;
}

/** Ask the agent to upload the server's item_db again. */
export async function pullItemDbAction() {
  const admin = await requireAdmin("ADMIN");
  const job = await requestPull(admin.displayName);
  await audit({ adminId: admin.id, op: "ACTION", action: "itemdb.pull", entity: "itemdb", target: job.id });
  revalidatePath("/admin/item-db");
  go("/admin/item-db", { done: "ส่งคำขอแล้ว agent จะอัปโหลด item_db ภายในไม่กี่วินาที" });
}

export async function saveItemAction(formData: FormData) {
  const admin = await requireAdmin("ADMIN");
  const id = itemIdOf(formData);
  const actor = { id: admin.id, canEditScripts: adminHasRole(admin.role, "SUPER_ADMIN") };
  const op = String(formData.get("op") ?? "save");
  const path = `/admin/item-db/${id}`;

  if (op === "discard") {
    const dropped = await discardDraft(id);
    await audit({ adminId: admin.id, op: "DELETE", action: "itemdb.discard", entity: "itemdb", target: String(id), before: dropped });
    revalidatePath(path);
    go(path, { done: "ยกเลิก draft แล้ว" });
  }

  const res =
    op === "revert"
      ? await draftRevert(id, actor)
      : await saveDraft(id, parseItemForm(formData, (await getItem(id)).current, actor.canEditScripts), actor, String(formData.get("note") ?? "").trim().slice(0, 255) || null);
  if (!res.ok) go(path, { err: res.error });
  else {
    await audit({ adminId: admin.id, op: "UPDATE", action: op === "revert" ? "itemdb.revert" : "itemdb.draft", entity: "itemdb", target: String(id), before: res.before, after: res.override });
    revalidatePath(path);
    revalidatePath("/admin/item-db");
    go(path, { done: op === "revert" ? "ตั้ง draft คืนค่าเดิมของเซิร์ฟเวอร์แล้ว — กด Publish เพื่อใช้จริง" : "บันทึก draft แล้ว — กด Publish เพื่อใช้จริง" });
  }
}

export async function publishAction(formData: FormData) {
  const admin = await requireAdmin("ADMIN");
  const reload = formData.get("reload") === "restart" ? "restart" : "now";
  const note = String(formData.get("note") ?? "").trim().slice(0, 255) || null;
  const rel = await publish(admin.id, reload, note);
  if (!rel) go("/admin/item-db/publish", { err: "ไม่มี draft ให้ publish" });
  else {
    await audit({ adminId: admin.id, op: "ACTION", action: "itemdb.publish", entity: "itemdb", target: String(rel.id), data: { reload, changes: rel.changes, entries: rel.entries, note } });
    revalidatePath("/admin/item-db");
    go("/admin/item-db/publish", { done: `Publish #${rel.id} แล้ว (${rel.changes} รายการ) — รอ agent เขียนไฟล์${reload === "now" ? "และ reload" : ""}` });
  }
}

export async function republishAction(formData: FormData) {
  const admin = await requireAdmin("ADMIN");
  const reload = formData.get("reload") === "restart" ? "restart" : "now";
  const rel = await republish(admin.id, reload);
  await audit({ adminId: admin.id, op: "ACTION", action: "itemdb.republish", entity: "itemdb", target: String(rel.id), data: { reload, entries: rel.entries } });
  revalidatePath("/admin/item-db/publish");
  go("/admin/item-db/publish", { done: `ส่งชุดปัจจุบันซ้ำเป็น #${rel.id} แล้ว` });
}

export async function rollbackAction(formData: FormData) {
  const admin = await requireAdmin("SUPER_ADMIN");
  const id = Number(formData.get("release"));
  const res = Number.isInteger(id) ? await draftRollback(id, admin.id) : null;
  if (!res) go("/admin/item-db/publish", { err: "ไม่พบ release" });
  else {
    await audit({ adminId: admin.id, op: "ACTION", action: "itemdb.rollback", entity: "itemdb", target: String(id), data: res });
    revalidatePath("/admin/item-db");
    go("/admin/item-db/publish", { done: `สร้าง draft ${res.drafts} รายการเพื่อย้อนกลับไป #${id} แล้ว — ตรวจแล้วกด Publish` });
  }
}
