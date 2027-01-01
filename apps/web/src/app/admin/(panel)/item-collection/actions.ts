"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/core/admin/session";
import { audit } from "@/core/audit";
import { deleteSet, findItems, moveSet, saveSet, sendToGame, setEnabled, type PickItem, type SetInput } from "@/modules/item-collection/service";

const PATH = "/admin/item-collection";
const go = (params: Record<string, string>): never => redirect(`${PATH}?${new URLSearchParams(params)}`);

function idOf(formData: FormData): number {
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0 || id > 2_147_483_647) go({ err: "ไม่พบชุดนี้" });
  return id;
}

export async function findItemsAction(q: string): Promise<PickItem[]> {
  await requireAdmin("ADMIN");
  return findItems(String(q ?? ""));
}

/** Returns what is wrong, or goes back to the list */
export async function saveSetAction(id: number | null, input: SetInput): Promise<{ error: string }> {
  const admin = await requireAdmin("ADMIN");
  if (id !== null && (!Number.isInteger(id) || id <= 0)) return { error: "ไม่พบชุดนี้" };
  const res = await saveSet(id, input ?? {}, admin.id);
  if (!res.ok) return { error: res.error };
  await audit({ adminId: admin.id, op: res.before ? "UPDATE" : "CREATE", action: "itemcol.save", entity: "itemcol", target: String(res.id), before: res.before, after: res.after });
  revalidatePath(PATH);
  return go({ done: `บันทึก "${res.after.title}" แล้ว ยังไม่มีผลในเกมจนกว่าจะกดส่งเข้าเกม` });
}

export async function toggleSetAction(formData: FormData) {
  const admin = await requireAdmin("ADMIN");
  const id = idOf(formData);
  const enabled = formData.get("enabled") === "1";
  if (await setEnabled(id, enabled, admin.id)) await audit({ adminId: admin.id, op: "UPDATE", action: "itemcol.toggle", entity: "itemcol", target: String(id), before: { enabled: !enabled }, after: { enabled } });
  revalidatePath(PATH);
}

export async function moveSetAction(formData: FormData) {
  const admin = await requireAdmin("ADMIN");
  const id = idOf(formData);
  const up = formData.get("dir") === "up";
  if (await moveSet(id, up)) await audit({ adminId: admin.id, op: "UPDATE", action: "itemcol.move", entity: "itemcol", target: String(id), data: { dir: up ? "up" : "down" } });
  revalidatePath(PATH);
}

export async function deleteSetAction(formData: FormData) {
  const admin = await requireAdmin("ADMIN");
  const before = await deleteSet(idOf(formData));
  if (!before) return go({ err: "ชุดนี้ถูกลบไปแล้ว" });
  await audit({ adminId: admin.id, op: "DELETE", action: "itemcol.delete", entity: "itemcol", target: String(before.id), before });
  revalidatePath(PATH);
  go({ done: `ลบ "${before.title}" แล้ว ในเกมยังอยู่จนกว่าจะกดส่งเข้าเกม` });
}

export async function sendAction() {
  const admin = await requireAdmin("ADMIN");
  const res = await sendToGame(admin.id);
  if (!res.ok) return go({ err: res.error });
  await audit({ adminId: admin.id, op: "ACTION", action: "itemcol.send", entity: "itemcol", target: String(res.id), data: { sets: res.sets, enabled: res.enabled } });
  revalidatePath(PATH);
  go({ done: `ส่งครั้งที่ ${res.id} แล้ว ดูผลที่ "ประวัติการส่ง"` });
}
