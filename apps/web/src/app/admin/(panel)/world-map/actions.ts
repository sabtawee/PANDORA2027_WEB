"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit } from "@/core/audit";
import { prisma } from "@/core/db/prisma";
import { requireAdmin } from "@/core/admin/session";
import { getSetting } from "@/core/settings";

const mapName = z.string().regex(/^[a-z0-9_@.-]{1,40}$/);

/**
 * The form lists every map it shows in "maps" and sends "on" for the ticked ones;
 * every listed map left unticked is switched off. Maps not on the form keep their state.
 */
export async function saveWorldMaps(formData: FormData) {
  const admin = await requireAdmin("ADMIN");
  const listed = z.array(mapName).max(2000).parse(String(formData.get("maps") ?? "").split(",").filter(Boolean));
  const listedSet = new Set(listed);

  const before = await getSetting("worldmap.disabled");
  const kept = before.filter((m) => !listedSet.has(m));
  const off = listed.filter((m) => formData.get(`on.${m}`) !== "on");
  const after = [...new Set([...kept, ...off])].sort();

  await prisma.setting.upsert({
    where: { key: "worldmap.disabled" },
    update: { value: after },
    create: { key: "worldmap.disabled", value: after },
  });
  await audit({ adminId: admin.id, op: "UPDATE", action: "settings.worldmap", entity: "settings", before, after });

  revalidatePath("/", "layout");
  redirect("/admin/world-map?ok=1");
}
