import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/core/admin/session";
import { spawnMap } from "@/modules/mob-spawn/service";
import { PageTitle } from "../../ui";
import { SpawnEditor } from "./SpawnEditor";

export const dynamic = "force-dynamic";

export default async function MobSpawnMapPage({ params }: PageProps<"/admin/mob-spawn/[map]">) {
  await requireAdmin("ADMIN");
  const name = decodeURIComponent((await params).map);
  const map = await spawnMap(name);
  if (!map) notFound();

  return (
    <>
      <Link href="/admin/mob-spawn" className="mb-3 inline-block text-sm text-faint hover:text-text">
        ← มอนตามแมพ
      </Link>
      <div className="flex items-start gap-4">
        {map.img && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={map.img} alt="" width={64} height={64} className="size-16 shrink-0 rounded border border-line" />
        )}
        <PageTitle sub={map.map}>{map.name}</PageTitle>
      </div>
      <SpawnEditor map={map} />
    </>
  );
}
