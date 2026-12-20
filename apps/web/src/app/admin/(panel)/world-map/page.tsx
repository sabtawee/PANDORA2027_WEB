import { requireAdmin } from "@/core/admin/session";
import { getSetting } from "@/core/settings";
import { getWorldSections, type WorldMap } from "@/modules/database/data";
import { Badge, Card, Flash, PageTitle, SaveButton } from "../ui";
import { saveWorldMaps } from "./actions";
import { GroupToggle } from "./GroupToggle";

export const dynamic = "force-dynamic";

export default async function WorldMapAdminPage({ searchParams }: PageProps<"/admin/world-map">) {
  await requireAdmin("ADMIN");
  const { ok } = await searchParams;
  const [{ tiles, groups, others }, disabledList] = await Promise.all([getWorldSections(), getSetting("worldmap.disabled")]);
  const disabled = new Set(disabledList);

  const sections: { name: string; maps: WorldMap[] }[] = [
    { name: "บนบอร์ดแผนที่โลก", maps: [...tiles].sort((a, b) => a.map.localeCompare(b.map)) },
    ...groups,
    ...(others.length ? [{ name: "แมพอื่น ๆ", maps: others }] : []),
  ];
  const all = sections.flatMap((s) => s.maps.map((m) => m.map));
  const offCount = all.filter((m) => disabled.has(m)).length;

  return (
    <>
      <PageTitle sub="แมพที่ปิดจะเป็นสีเทาบนหน้า /database/world กดดูไม่ได้ และไม่แสดงรายชื่อมอน เหมาะกับพื้นที่ของ episode ที่ยังไม่เปิด">
        แผนที่โลก
      </PageTitle>
      <Flash ok={ok} />

      {tiles.every((t) => !t.img) ? (
        <Card>
          <p className="text-sm text-muted">ยังไม่มีข้อมูลแผนที่ ให้รัน mobs:build แล้วอัปโหลด item-assets ก่อน</p>
        </Card>
      ) : null}

      <form action={saveWorldMaps} className="space-y-4">
        <input type="hidden" name="maps" value={all.join(",")} />
        <div className="panel sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm text-muted">
            เปิดอยู่ {all.length - offCount} / {all.length} แมพ {offCount > 0 && <Badge tone="danger">ปิด {offCount}</Badge>}
          </p>
          <SaveButton />
        </div>

        {sections.map((s) => (
          <fieldset key={s.name} className="panel p-5">
            <legend className="sr-only">{s.name}</legend>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-medium">
                {s.name} <span className="text-sm text-faint">({s.maps.length})</span>
              </h2>
              <GroupToggle on="เปิดทั้งกลุ่ม" off="ปิดทั้งกลุ่ม" />
            </div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-1">
              {s.maps.map((m) => (
                <label key={m.map} className="flex cursor-pointer items-center gap-3 rounded-md p-1.5 hover:bg-bg-sunken has-[input:not(:checked)]:opacity-50">
                  <input type="checkbox" name={`on.${m.map}`} defaultChecked={!disabled.has(m.map)} className="accent-gold" />
                  {m.img ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.img} alt="" width={36} height={36} loading="lazy" className="h-9 w-9 shrink-0 rounded border border-line" />
                  ) : (
                    <span className="h-9 w-9 shrink-0 rounded border border-line bg-bg-sunken" />
                  )}
                  <span className="min-w-0">
                    <span className="block truncate text-sm">{m.name ?? m.map}</span>
                    <span className="block truncate text-xs text-faint">
                      {m.map} · มอน {m.mobs.length}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </form>
    </>
  );
}
