"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/core/admin/session";
import { audit } from "@/core/audit";
import { confirmScript, findMobs, restoreDraft, saveMap, type PickMob, type RowInput } from "@/modules/mob-spawn/service";

const PATH = "/admin/mob-spawn";
const go = (params: Record<string, string>): never => redirect(`${PATH}?${new URLSearchParams(params)}`);

export async function findMobsAction(q: string): Promise<PickMob[]> {
  await requireAdmin("ADMIN");
  return findMobs(String(q ?? ""));
}

/** Returns what is wrong, or goes back to the list */
export async function saveMapAction(map: string, rows: RowInput[]): Promise<{ error: string }> {
  const admin = await requireAdmin("ADMIN");
  const res = await saveMap(String(map), rows, admin.id);
  if (!res.ok) return { error: res.error };
  await audit({ adminId: admin.id, op: "UPDATE", action: "mobspawn.save", entity: "mobspawn", target: String(map), before: res.before, after: res.after });
  revalidatePath(PATH);
  return go({ done: `บันทึก ${map} แล้ว คัดลอกสคริปต์ด้านล่างไปวางใน server ได้เลย` });
}

/** The staff says: this script is in the game now */
export async function confirmAction(formData: FormData) {
  const admin = await requireAdmin("ADMIN");
  const res = await confirmScript(String(formData.get("version") ?? ""), admin.id);
  if (!res) return go({ err: "มีการแก้ตัวเลขหลังจากเปิดหน้านี้ ให้คัดลอกสคริปต์ใหม่แล้ววางอีกครั้ง" });
  await audit({ adminId: admin.id, op: "ACTION", action: "mobspawn.confirm", entity: "mobspawn", target: String(res.id), data: { entries: res.entries } });
  revalidatePath(PATH);
  go({ done: "บันทึกแล้ว หน้า /database จะแสดงตัวเลขชุดนี้ภายใน 10 วินาที" });
}

/** Without an id: throw away what is not in the game */
export async function restoreAction(formData: FormData) {
  const admin = await requireAdmin("ADMIN");
  const raw = formData.get("id");
  const id = raw === null ? null : Number(raw);
  if (id !== null && (!Number.isInteger(id) || id <= 0 || id > 2_147_483_647)) return go({ err: "ไม่พบครั้งนี้ในประวัติ" });
  const res = await restoreDraft(id, admin.id);
  if (!res) return go({ err: "ไม่พบครั้งนี้ในประวัติ" });
  await audit({ adminId: admin.id, op: "UPDATE", action: id === null ? "mobspawn.discard" : "mobspawn.restore", entity: "mobspawn", target: String(res.id), data: { entries: res.entries } });
  revalidatePath(PATH);
  go({ done: id === null ? "ยกเลิกที่แก้ค้างไว้แล้ว" : `เอาตัวเลขของครั้งที่ ${id} กลับมาแล้ว คัดลอกสคริปต์ไปวางใน server` });
}
