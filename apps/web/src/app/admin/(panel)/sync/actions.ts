"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit } from "@/core/audit";
import { requireAdmin } from "@/core/admin/session";
import type { SyncJob } from "@/generated/prisma/client";
import { cancelJob, retryAllFailed, syncAllPendingNow, syncJobNow } from "@/modules/sync/admin";
import { scrub } from "@/modules/sync/service";

/** Go back to where the button was pressed (Sync page or a user page), keeping its filters. */
function back(formData: FormData, params: Record<string, string>) {
  const raw = String(formData.get("back") ?? "/admin/sync");
  const path = raw.startsWith("/admin/") && !raw.startsWith("//") ? raw : "/admin/sync";
  const url = new URL(path, "http://x");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.pathname + url.search;
}

/** Sealed passwords stay out of the audit log. */
const noSecrets = (job: SyncJob) => ({ ...job, payload: scrub(job.payload) });

export async function syncJobAction(formData: FormData) {
  const admin = await requireAdmin("ADMIN");
  const id = String(formData.get("id") ?? "");
  const op = formData.get("op") === "cancel" ? "cancel" : "sync";
  const res = op === "cancel" ? await cancelJob(id) : await syncJobNow(id);
  if (!res.ok) redirect(back(formData, { err: res.error }));

  await audit({ adminId: admin.id, op: "ACTION", action: `sync.${op}`, entity: "sync", target: id, before: noSecrets(res.before), after: noSecrets(res.job) });
  revalidatePath("/admin/sync");
  redirect(back(formData, { done: op === "cancel" ? "ยกเลิกงานแล้ว" : "ส่งเข้าคิวซิงก์แล้ว agent จะทำภายในไม่กี่วินาที" }));
}

export async function syncBulkAction(formData: FormData) {
  const admin = await requireAdmin("ADMIN");
  const op = formData.get("op") === "retry-failed" ? "retry-failed" : "sync-pending";
  const count = op === "retry-failed" ? await retryAllFailed() : await syncAllPendingNow();
  await audit({ adminId: admin.id, op: "ACTION", action: `sync.${op}`, entity: "sync", data: { count } });
  revalidatePath("/admin/sync");
  redirect(back(formData, { done: `ส่งเข้าคิวซิงก์ ${count} งาน` }));
}
