import { requireAdmin } from "@/core/admin/session";
import { WORLD_SKIP } from "@/modules/database/world-layout";
import { listReleases, pendingChanges, spawnMaps, spawnScript } from "@/modules/mob-spawn/service";
import { ConfirmSubmit } from "../ConfirmSubmit";
import { Badge, Card, fmtDate, PageTitle } from "../ui";
import { confirmAction, restoreAction } from "./actions";
import { CopyScript } from "./CopyScript";
import { MapList } from "./MapList";
import { timeText } from "./time";

export const dynamic = "force-dynamic";

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const plain = "rounded-md border border-line-strong px-4 py-2 text-sm hover:border-gold";

export default async function MobSpawnPage({ searchParams }: PageProps<"/admin/mob-spawn">) {
  await requireAdmin("ADMIN");
  const sp = await searchParams;
  const [maps, changes, releases, script] = await Promise.all([spawnMaps(), pendingChanges(), listReleases(), spawnScript()]);
  const shown = maps.filter((m) => m.edited || !WORLD_SKIP.test(m.map)).sort((a, b) => a.map.localeCompare(b.map));
  const moreMvp = changes.filter((c) => c.mvp && c.amount && c.amount[1] > c.amount[0]);
  const done = str(sp.done);
  const err = str(sp.err);

  return (
    <>
      <PageTitle sub="จำนวนและเวลาเกิดของมอนเตอร์ในแต่ละแมพ แก้เสร็จแล้วคัดลอกสคริปต์ไปวางใน server">มอนตามแมพ</PageTitle>
      {done && <p className="mb-4 rounded-md border border-success/40 bg-success/10 px-3 py-2 text-sm text-success">{done}</p>}
      {err && <p className="mb-4 rounded-md border border-ember/40 bg-ember/10 px-3 py-2 text-sm text-ember">{err}</p>}

      <div className="mb-6">
        <Card title={changes.length ? `ยังไม่อยู่ในเกม ${changes.length} รายการ` : "สคริปต์สำหรับ server"}>
          {changes.length ? (
            <div className="max-h-80 overflow-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-faint">
                  <tr>
                    <th className="pr-4 pb-2 font-normal">แมพ</th>
                    <th className="pr-4 pb-2 font-normal">มอนเตอร์</th>
                    <th className="pr-4 pb-2 font-normal">จำนวน</th>
                    <th className="pb-2 font-normal">เวลาเกิด</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {changes.map((c, n) => (
                    <tr key={n} className="align-top">
                      <td className="py-2 pr-4">
                        {c.mapName} <span className="text-xs text-faint">{c.map}</span>
                      </td>
                      <td className="py-2 pr-4">
                        {c.mob} {c.mvp && <Badge tone="danger">MVP</Badge>}
                      </td>
                      <td className="py-2 pr-4 whitespace-nowrap tabular-nums">{c.amount ? `${c.amount[0]} → ${c.amount[1]}` : "เท่าเดิม"}</td>
                      <td className="py-2 whitespace-nowrap">{c.respawn ? `${timeText(c.respawn[0])} → ${timeText(c.respawn[1])}` : "เท่าเดิม"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted">ตัวเลขในเว็บตรงกับที่ยืนยันว่าวางในเกมแล้ว</p>
          )}
          <ol className="mt-4 list-decimal space-y-4 pl-5 text-sm">
            <li>
              <p className="mb-2">คัดลอกสคริปต์นี้ มีทุกแมพที่แก้ไว้รวมอยู่แล้ว</p>
              <CopyScript key={script.version} text={script.text} />
            </li>
            <li>
              วางทับทั้งไฟล์ <code className="text-gold-bright">npc/pandora/web_spawn.txt</code> ใน server
            </li>
            <li>
              พิมพ์ <code className="text-gold-bright">@reloadscript</code> ในเกม
            </li>
            {changes.length > 0 && (
              <li>
                <p className="mb-2">กดยืนยัน เพื่อให้หน้า /database แสดงตัวเลขชุดนี้</p>
                <form action={confirmAction}>
                  <input type="hidden" name="version" value={script.version} />
                  <ConfirmSubmit
                    message={`วางสคริปต์และ @reloadscript แล้วใช่ไหม?${moreMvp.length ? ` ชุดนี้เพิ่มจำนวน MVP: ${moreMvp.map((c) => `${c.mob} ${c.amount![0]} → ${c.amount![1]}`).join(", ")}` : ""}`}
                    className={plain}
                  >
                    วางในเกมแล้ว
                  </ConfirmSubmit>
                </form>
              </li>
            )}
          </ol>
          {changes.length > 0 && (
            <form action={restoreAction} className="mt-4 border-t border-line pt-4">
              <ConfirmSubmit message="ทิ้งทุกอย่างที่แก้ไว้แต่ยังไม่อยู่ในเกม?" className={plain}>
                ยกเลิกที่แก้ค้างไว้
              </ConfirmSubmit>
            </form>
          )}
        </Card>
      </div>

      <div className="mb-6">
        <Card title="แมพ">
          {shown.length ? (
            <MapList maps={shown.map(({ rows, ...m }) => ({ ...m, mobs: rows.map((r) => r.name.toLowerCase()).join("\n") }))} />
          ) : (
            <p className="text-sm text-muted">ยังไม่มีข้อมูลแมพ ให้รัน mobs:build ก่อน</p>
          )}
        </Card>
      </div>

      <Card title="ประวัติที่วางในเกม">
        {releases.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-faint">
                <tr>
                  <th className="pr-4 pb-2 font-normal">ครั้งที่</th>
                  <th className="pr-4 pb-2 font-normal">เวลา</th>
                  <th className="pr-4 pb-2 font-normal">โดย</th>
                  <th className="pr-4 pb-2 font-normal whitespace-nowrap">ต่างจากค่าเดิม</th>
                  <th className="pb-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {releases.map((r, n) => (
                  <tr key={r.id} className="align-top">
                    <td className="py-2 pr-4 tabular-nums">{r.id}</td>
                    <td className="py-2 pr-4 whitespace-nowrap">{fmtDate(r.createdAt)}</td>
                    <td className="py-2 pr-4">{r.by}</td>
                    <td className="py-2 pr-4 tabular-nums">{r.entries}</td>
                    <td className="py-2 text-right whitespace-nowrap">
                      {n > 0 && (
                        <form action={restoreAction}>
                          <input type="hidden" name="id" value={r.id} />
                          <ConfirmSubmit message={`เอาตัวเลขของครั้งที่ ${r.id} กลับมาแทนทุกแมพ? ยังไม่มีผลในเกมจนกว่าจะวางสคริปต์`} className="text-gold-bright hover:underline">
                            ย้อนมาใช้ครั้งนี้
                          </ConfirmSubmit>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted">ยังไม่เคยวางสคริปต์ ตอนนี้ใช้ค่าจากไฟล์เซิร์ฟเวอร์ทั้งหมด</p>
        )}
      </Card>
    </>
  );
}
