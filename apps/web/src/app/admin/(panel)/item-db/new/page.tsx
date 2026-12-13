import { redirect } from "next/navigation";
import { requireAdmin } from "@/core/admin/session";

/** "Add new item" box on /admin/item-db posts here (GET ?id=). */
export default async function NewItemPage({ searchParams }: PageProps<"/admin/item-db/new">) {
  await requireAdmin("ADMIN");
  const id = Number((await searchParams).id);
  if (!Number.isInteger(id) || id <= 0 || id > 2_147_483_647) redirect("/admin/item-db?err=" + encodeURIComponent("Item ID ไม่ถูกต้อง"));
  redirect(`/admin/item-db/${id}`);
}
