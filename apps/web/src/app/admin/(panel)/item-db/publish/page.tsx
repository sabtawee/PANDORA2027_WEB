import Link from "next/link";
import type { ApplyItemDbResult } from "@pandora/shared";
import { adminHasRole } from "@/core/admin/roles";
import { requireAdmin } from "@/core/admin/session";
import { listDrafts, listReleases } from "@/modules/item-db/service";
import { ConfirmSubmit } from "../../ConfirmSubmit";
import { Badge, Card, fmtDate, inputCls, PageTitle } from "../../ui";
import { publishAction, republishAction, rollbackAction } from "../actions";
import { ItemDiff } from "../ItemDiff";

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

type Release = Awaited<ReturnType<typeof listReleases>>[number];

function ReleaseStatus({ r }: { r: Release }) {
  const j = r.job;
  if (!j) return <Badge>ไม่พบงาน</Badge>;
  if (j.status === "PENDING" || j.status === "PROCESSING")
    return (
      <span>
        <Badge>{j.status === "PENDING" ? "รอ agent" : "กำลังเขียน"}</Badge>
        {j.lastError && <span className="mt-1 block text-xs text-ember">ลองใหม่: {j.lastError}</span>}
      </span>
    );
  if (j.status === "FAILED")
    return (
      <span>
        <Badge tone="danger">ล้มเหลว</Badge>
        <span className="mt-1 block max-w-xs text-xs break-words text-ember">{j.lastError}</span>
      </span>
    );
  const res = (j.result ?? {}) as Partial<ApplyItemDbResult>;
  if (res.skipped) return <Badge>ข้าม (มีชุดใหม่กว่าแล้ว)</Badge>;
  return (
    <span className="flex flex-wrap gap-1">
      <Badge tone="success">เขียนไฟล์แล้ว</Badge>
      {res.reload === "done" && <Badge tone="success">reload แล้ว</Badge>}
      {res.reload === "pending" && <Badge tone="gold">รอ reload (NPC ไม่ตอบ)</Badge>}
      {res.reload === "not_requested" && <Badge>มีผลตอนรีสตาร์ท</Badge>}
    </span>
  );
}

export default async function ItemDbPublishPage({ searchParams }: PageProps<"/admin/item-db/publish">) {
  const admin = await requireAdmin("ADMIN");
  const sp = await searchParams;
  const [drafts, releases] = await Promise.all([listDrafts(), listReleases()]);
  const scriptDrafts = drafts.filter((d) => ["Script", "EquipScript", "UnEquipScript"].some((k) => k in (d.after ?? {}) || k in (d.before ?? {})));

  return (
    <>
      <Link href="/admin/item-db" className="mb-3 inline-block text-sm text-faint hover:text-text">
        ← Item DB
      </Link>
      <PageTitle sub="Publish = ส่งทุกค่าที่แก้ (ทั้งของเก่าและ draft) ให้ sync agent เขียนทับ db/import/item_db_web.yml ทั้งไฟล์">Publish Item DB</PageTitle>
      {str(sp.done) && <p className="mb-4 rounded-md border border-success/40 bg-success/10 px-3 py-2 text-sm text-success">{str(sp.done)} ✓</p>}
      {str(sp.err) && <p className="mb-4 rounded-md border border-ember/40 bg-ember/10 px-3 py-2 text-sm text-ember">{str(sp.err)}</p>}

      <div className="space-y-6">
        <Card title={`Draft ${drafts.length} รายการ`}>
          {drafts.length === 0 ? (
            <p className="py-4 text-center text-sm text-faint">ไม่มี draft</p>
          ) : (
            <div className="space-y-5">
              {drafts.map((d) => (
                <div key={d.itemId} className="rounded-md border border-line p-3">
                  <p className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                    <Link href={`/admin/item-db/${d.itemId}`} className="font-mono text-gold-bright hover:underline">
                      #{d.itemId}
                    </Link>
                    <span>{d.name}</span>
                    {!d.base && <Badge tone="gold">ใหม่</Badge>}
                    {d.after === null && <Badge tone="danger">ลบ override</Badge>}
                    <span className="text-xs text-faint">แก้ {fmtDate(d.updatedAt)}</span>
                  </p>
                  <ItemDiff base={d.base} before={d.before} after={d.after} />
                </div>
              ))}
            </div>
          )}
        </Card>

        {drafts.length > 0 && (
          <Card title="Publish">
            <form action={publishAction} className="space-y-3">
              <div className="flex flex-wrap gap-4 text-sm">
                <label className="flex items-center gap-2">
                  <input type="radio" name="reload" value="now" defaultChecked className="accent-gold" />
                  Reload ทันที (@reloaditemdb ผ่าน NPC web_reload)
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" name="reload" value="restart" className="accent-gold" />
                  เขียนไฟล์อย่างเดียว มีผลตอนรีสตาร์ท map-server
                </label>
              </div>
              <input name="note" maxLength={255} placeholder="บันทึกย่อของรอบนี้ (ไม่บังคับ)" className={inputCls} />
              {scriptDrafts.length > 0 && <p className="text-xs text-ember">มี {scriptDrafts.length} รายการที่เปลี่ยน Script — ตรวจให้ดีก่อน publish</p>}
              <ConfirmSubmit message={`Publish ${drafts.length} รายการเข้าเกม?`} className="btn-gold px-5 py-2 text-sm">
                Publish {drafts.length} รายการ
              </ConfirmSubmit>
              <p className="text-xs text-faint">reload ตอนคนออนไลน์เยอะอาจกระตุกสั้น ๆ · ตรวจผลในเกมได้ด้วย @iteminfo &lt;id&gt;</p>
            </form>
          </Card>
        )}

        <Card title="ประวัติ Publish">
          {releases.length === 0 ? (
            <p className="py-4 text-center text-sm text-faint">ยังไม่เคย publish</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-faint">
                  <tr>
                    <th className="pb-2 font-normal">#</th>
                    <th className="pb-2 font-normal">เมื่อ / โดย</th>
                    <th className="pb-2 font-normal">เปลี่ยน</th>
                    <th className="pb-2 font-normal">สถานะ</th>
                    <th className="pb-2 font-normal" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line align-top">
                  {releases.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 font-mono text-xs">{r.id}</td>
                      <td className="py-2 text-xs">
                        {fmtDate(r.createdAt)}
                        <span className="block text-faint">
                          {r.by}
                          {r.note && <> · {r.note}</>}
                        </span>
                      </td>
                      <td className="py-2 text-xs">
                        {r.changes.length ? (
                          <span className="flex flex-wrap gap-1">
                            {r.changes.slice(0, 12).map((c) => (
                              <Link key={c.itemId} href={`/admin/item-db/${c.itemId}`} className="font-mono text-gold-bright hover:underline">
                                {c.itemId}
                              </Link>
                            ))}
                            {r.changes.length > 12 && <span className="text-faint">+{r.changes.length - 12}</span>}
                          </span>
                        ) : (
                          <span className="text-faint">ส่งซ้ำ</span>
                        )}
                        <span className="block text-faint">ทั้งไฟล์ {r.entries} ไอเทม</span>
                      </td>
                      <td className="py-2">
                        <ReleaseStatus r={r} />
                      </td>
                      <td className="py-2 text-right">
                        {adminHasRole(admin.role, "SUPER_ADMIN") && r.id !== releases[0].id && (
                          <form action={rollbackAction}>
                            <input type="hidden" name="release" value={r.id} />
                            <ConfirmSubmit message={`สร้าง draft เพื่อย้อนกลับไปเหมือน #${r.id}? (ยังไม่มีผลจนกว่าจะ publish)`} className="text-xs text-muted hover:text-ember">
                              ย้อนกลับไปชุดนี้
                            </ConfirmSubmit>
                          </form>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <form action={republishAction} className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <select name="reload" defaultValue="now" className={`${inputCls} w-auto`}>
              <option value="now">reload ทันที</option>
              <option value="restart">ตอนรีสตาร์ท</option>
            </select>
            <button className="rounded-md border border-line-strong px-4 py-2 text-sm hover:border-gold">ส่งชุดที่ใช้อยู่ซ้ำ</button>
            <span className="text-xs text-faint">ใช้เมื่อไฟล์บนเครื่องเกมหาย หรือ reload ครั้งก่อนไม่สำเร็จ</span>
          </form>
        </Card>
      </div>
    </>
  );
}
