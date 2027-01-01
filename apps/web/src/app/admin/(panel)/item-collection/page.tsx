import Link from "next/link";
import type { ApplyItemCollectionResult } from "@pandora/shared";
import { rewardText, totalRewards } from "@pandora/shared/item-collection";
import { requireAdmin } from "@/core/admin/session";
import { itemsOf, listReleases, listSets, pendingChanges } from "@/modules/item-collection/service";
import { agentStatus } from "@/modules/sync/admin";
import { ConfirmSubmit } from "../ConfirmSubmit";
import { Badge, Card, fmtDate, PageTitle } from "../ui";
import { moveSetAction, sendAction, toggleSetAction } from "./actions";

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
type Release = Awaited<ReturnType<typeof listReleases>>[number];

function ReleaseStatus({ r }: { r: Release }) {
  const j = r.job;
  if (!j) return <Badge>ไม่พบงาน</Badge>;
  if (j.status === "FAILED") return <ErrorNote label="ล้มเหลว" text={j.lastError} />;
  if (j.status !== "DONE") return j.lastError ? <ErrorNote label="กำลังลองใหม่" text={j.lastError} /> : <Badge>กำลังส่ง</Badge>;
  const res = (j.result ?? {}) as Partial<ApplyItemCollectionResult>;
  if (res.skipped) return <Badge>ข้าม มีชุดใหม่กว่าแล้ว</Badge>;
  return (
    <div className="space-y-1">
      {res.reload === "done" ? <Badge tone="success">ใช้ในเกมแล้ว</Badge> : <Badge tone="gold">เขียนแล้ว map-server จะโหลดเองเมื่อเปิด</Badge>}
      {res.problems?.map((p) => (
        <p key={p} className="text-xs text-ember">
          เกมไม่รับ: {p}
        </p>
      ))}
      {!!res.missingPictures && <p className="text-xs text-faint">ไม่มีรูป {res.missingPictures} ไอเท็ม</p>}
    </div>
  );
}

function ErrorNote({ label, text }: { label: string; text: string | null }) {
  return (
    <div>
      <Badge tone="danger">{label}</Badge>
      <p className="mt-1 text-xs break-words text-ember">{text}</p>
    </div>
  );
}

export default async function ItemCollectionPage({ searchParams }: PageProps<"/admin/item-collection">) {
  await requireAdmin("ADMIN");
  const sp = await searchParams;
  const sets = await listSets();
  const [items, { changes, dirty }, releases, agent] = await Promise.all([itemsOf(sets), pendingChanges(sets), listReleases(), agentStatus()]);
  const total = totalRewards(sets);
  const warn = changes.some((c) => c.warn);
  const done = str(sp.done);
  const err = str(sp.err);

  return (
    <>
      <PageTitle sub="แท็บ ไอเท็ม ในหน้าต่าง Card Collection ของเกม ผู้เล่นส่งไอเท็มครบทั้งชุดแล้วได้ค่าพลังถาวรทั้ง ID">สมุดสะสมไอเท็ม</PageTitle>
      {done && <p className="mb-4 rounded-md border border-success/40 bg-success/10 px-3 py-2 text-sm text-success">{done}</p>}
      {err && <p className="mb-4 rounded-md border border-ember/40 bg-ember/10 px-3 py-2 text-sm text-ember">{err}</p>}

      <div className="mb-6 grid items-start gap-4 lg:grid-cols-2">
        <Card title="ส่งเข้าเกม">
          {dirty ? (
            <ul className="space-y-2 text-sm">
              {changes.map((c, i) => (
                <li key={i}>
                  <span className="font-medium">{c.title}</span>
                  <span className={`block text-xs ${c.warn ? "text-ember" : "text-muted"}`}>{c.text}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">ไม่มีอะไรที่ยังไม่ได้ส่ง</p>
          )}
          <form action={sendAction} className="mt-4">
            {warn ? (
              <ConfirmSubmit message="ผู้เล่นบางคนอาจเสียค่าพลังที่ได้ไปแล้วจากการแก้ครั้งนี้ ส่งเข้าเกมเลยไหม?" className="btn-gold px-5 py-2 text-sm">
                ส่งเข้าเกม
              </ConfirmSubmit>
            ) : (
              <button className={dirty ? "btn-gold px-5 py-2 text-sm" : "rounded-md border border-line-strong px-5 py-2 text-sm hover:border-gold"}>{dirty ? "ส่งเข้าเกม" : "ส่งซ้ำ"}</button>
            )}
          </form>
          {!agent.online && <p className="mt-2 text-xs text-ember">sync agent ออฟไลน์ งานจะรอในคิวจนกว่าจะเปิด</p>}
        </Card>

        <Card title="พลังรวมเมื่อครบทุกชุดที่เปิด">
          {total.length ? (
            <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {total.map((r) => (
                <li key={`${r.bonus}/${r.param}`}>{rewardText(r)}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">ยังไม่มีชุดที่เปิด</p>
          )}
          <p className="mt-3 text-xs text-faint">ไม่รวมพลังจากสมุดการ์ด</p>
        </Card>
      </div>

      <div className="mb-6">
        <Card title={`${sets.length} ชุด`}>
          <Link href="/admin/item-collection/new" className="btn-gold mb-4 inline-block px-4 py-2 text-sm">
            สร้างชุดใหม่
          </Link>
          <ul className="divide-y divide-line">
            {sets.map((s, n) => (
              <li key={s.id} className="flex flex-wrap items-start gap-x-4 gap-y-3 py-4">
                <form action={moveSetAction} className="flex flex-col">
                  <input type="hidden" name="id" value={s.id} />
                  <button name="dir" value="up" disabled={n === 0} aria-label={`เลื่อน ${s.title} ขึ้น`} className="px-2 text-muted hover:text-text disabled:opacity-25">
                    ▲
                  </button>
                  <button name="dir" value="down" disabled={n === sets.length - 1} aria-label={`เลื่อน ${s.title} ลง`} className="px-2 text-muted hover:text-text disabled:opacity-25">
                    ▼
                  </button>
                </form>
                <div className="min-w-0 flex-1 basis-64">
                  <p className="flex flex-wrap items-center gap-2">
                    <Link href={`/admin/item-collection/${s.id}`} className="font-medium text-gold-bright hover:underline">
                      {s.title}
                    </Link>
                    {s.enabled ? <Badge tone="success">เปิด</Badge> : <Badge>ปิด</Badge>}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                    {s.items.map((i) => (
                      <span key={i.itemId} className="flex items-center gap-1">
                        {items[i.itemId]?.icon && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={items[i.itemId].icon!} alt="" width={24} height={24} className="[image-rendering:pixelated]" />
                        )}
                        {items[i.itemId]?.name} × {i.amount.toLocaleString("en")}
                      </span>
                    ))}
                  </div>
                  <p className="mt-1 text-sm">{s.rewards.map(rewardText).join(" · ")}</p>
                </div>
                <form action={toggleSetAction}>
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="enabled" value={s.enabled ? "0" : "1"} />
                  <button className="rounded-md border border-line-strong px-4 py-1.5 text-sm hover:border-gold">{s.enabled ? "ปิดชุด" : "เปิดชุด"}</button>
                </form>
              </li>
            ))}
          </ul>
          {!sets.length && <p className="text-sm text-muted">ยังไม่มีชุด</p>}
        </Card>
      </div>

      <Card title="ประวัติการส่ง">
        {releases.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-faint">
                <tr>
                  <th className="pb-2 font-normal">ครั้งที่</th>
                  <th className="pb-2 font-normal">เวลา</th>
                  <th className="pb-2 font-normal">โดย</th>
                  <th className="pb-2 font-normal">ชุดที่เปิด</th>
                  <th className="pb-2 font-normal">ผล</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {releases.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="py-2 tabular-nums">{r.id}</td>
                    <td className="py-2 whitespace-nowrap">{fmtDate(r.createdAt)}</td>
                    <td className="py-2">{r.by}</td>
                    <td className="py-2 tabular-nums">{r.enabled}</td>
                    <td className="py-2">
                      <ReleaseStatus r={r} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted">ยังไม่เคยส่งเข้าเกม</p>
        )}
      </Card>
    </>
  );
}
