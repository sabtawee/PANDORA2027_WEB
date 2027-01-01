import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/core/admin/session";
import { getSet, itemsOf } from "@/modules/item-collection/service";
import { ConfirmSubmit } from "../../ConfirmSubmit";
import { PageTitle } from "../../ui";
import { deleteSetAction } from "../actions";
import { SetEditor } from "./SetEditor";

export default async function ItemCollectionEditPage({ params }: PageProps<"/admin/item-collection/[id]">) {
  await requireAdmin("ADMIN");
  const { id } = await params;
  const isNew = id === "new";
  if (!isNew && !/^[1-9]\d{0,8}$/.test(id)) notFound();
  const set = isNew ? null : await getSet(Number(id));
  if (!isNew && !set) notFound();

  return (
    <>
      <Link href="/admin/item-collection" className="mb-3 inline-block text-sm text-faint hover:text-text">
        ← สมุดสะสมไอเท็ม
      </Link>
      <PageTitle>{set ? set.title : "สร้างชุดใหม่"}</PageTitle>
      <SetEditor set={set} known={set ? await itemsOf([set]) : {}} />
      {set && (
        <form action={deleteSetAction} className="mt-8 border-t border-line pt-5">
          <input type="hidden" name="id" value={set.id} />
          <ConfirmSubmit message={`ลบชุด "${set.title}"? ถ้าแค่ไม่อยากให้เห็นชั่วคราว ให้ปิดชุดแทน`} className="rounded-md border border-ember/60 px-4 py-2 text-sm text-ember hover:bg-ember/10">
            ลบชุดนี้
          </ConfirmSubmit>
        </form>
      )}
    </>
  );
}
