import Link from "next/link";
import { SYNC_JOB_STATUSES, SYNC_JOB_TYPES, type SyncJobStatus, type SyncJobType } from "@pandora/shared";
import { requireAdmin } from "@/core/admin/session";
import { agentStatus, jobCounts, listJobs } from "@/modules/sync/admin";
import { Badge, Card, fmtDate, inputCls, PageTitle, Pager } from "../ui";
import { syncBulkAction } from "./actions";
import { JobTable, STATUS_LABEL, TYPE_LABEL } from "./JobRow";

const PER_PAGE = 50;
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function SyncPage({ searchParams }: PageProps<"/admin/sync">) {
  await requireAdmin("ADMIN");
  const sp = await searchParams;
  const status = SYNC_JOB_STATUSES.find((s) => s === str(sp.status)) as SyncJobStatus | undefined;
  const type = SYNC_JOB_TYPES.find((t) => t === str(sp.type)) as SyncJobType | undefined;
  const q = str(sp.q).trim().slice(0, 64);
  const page = Math.max(1, Number(str(sp.page)) || 1);

  const [agent, counts, { total, jobs, now }] = await Promise.all([agentStatus(), jobCounts(), listJobs({ status, type, q, page, perPage: PER_PAGE })]);
  const params = { status: status ?? "", type: type ?? "", q };
  const back = `/admin/sync?${new URLSearchParams(Object.entries({ ...params, page: String(page) }).filter(([, v]) => v))}`;

  return (
    <>
      <PageTitle sub="งานที่เว็บส่งให้ sync agent บนเครื่องเกม (สร้าง ID เกม, ส่งของ ฯลฯ) · agent มาดึงงานทุกไม่กี่วินาที">ซิงก์เกม</PageTitle>
      {str(sp.done) && <p className="mb-4 rounded-md border border-success/40 bg-success/10 px-3 py-2 text-sm text-success">{str(sp.done)} ✓</p>}
      {str(sp.err) && <p className="mb-4 rounded-md border border-ember/40 bg-ember/10 px-3 py-2 text-sm text-ember">{str(sp.err)}</p>}

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <Card title="Sync agent">
          <p className="flex items-center gap-2 text-sm">
            <span className={`inline-block size-2.5 rounded-full ${agent.online ? "bg-success" : "bg-ember"}`} />
            {agent.online ? "ออนไลน์" : "ออฟไลน์"}
          </p>
          <p className="mt-2 text-xs text-muted">
            ติดต่อล่าสุด {agent.lastSeenAt ? fmtDate(agent.lastSeenAt) : "ยังไม่เคย"}
            {agent.ip && <> · IP {agent.ip}</>}
          </p>
          {!agent.configured && (
            <p className="mt-2 text-xs text-ember">ยังไม่ได้ตั้ง SYNC_SECRET / SYNC_AGENT_PUBLIC_KEY ใน .env ของเว็บ — ระบบซิงก์ปิดอยู่</p>
          )}
          {agent.configured && !agent.online && (
            <p className="mt-2 text-xs text-faint">
              งานจะรอในคิวจนกว่า agent จะกลับมา · บนเครื่องเกมรัน <code>npm start -w sync-agent</code>
            </p>
          )}
        </Card>

        <Card title="คิวงาน">
          <div className="grid grid-cols-2 gap-3 text-sm">
            {(["PENDING", "PROCESSING", "FAILED", "DONE"] as const).map((s) => (
              <Link key={s} href={`/admin/sync?status=${s}`} className="rounded-md border border-line px-3 py-2 hover:border-gold">
                <p className="text-xs text-faint">{STATUS_LABEL[s]}</p>
                <p className={`text-xl font-semibold tabular-nums ${s === "FAILED" && counts.FAILED ? "text-ember" : ""}`}>{counts[s].toLocaleString()}</p>
              </Link>
            ))}
          </div>
          {counts.waitingBackoff > 0 && <p className="mt-2 text-xs text-faint">{counts.waitingBackoff} งานรอลองใหม่ (backoff)</p>}
        </Card>

        <Card title="ซิงก์ด้วยมือ">
          <form action={syncBulkAction} className="space-y-2">
            <input type="hidden" name="back" value={back} />
            <button name="op" value="sync-pending" className="btn-gold w-full px-4 py-2 text-sm" disabled={!counts.waitingBackoff}>
              ซิงก์งานที่รอทั้งหมดตอนนี้ ({counts.waitingBackoff})
            </button>
            <button
              name="op"
              value="retry-failed"
              className="w-full rounded-md border border-line-strong px-4 py-2 text-sm hover:border-gold disabled:opacity-50"
              disabled={!counts.FAILED}
            >
              ลองใหม่ทุกงานที่ล้มเหลว
            </button>
            <p className="text-xs text-faint">ไม่รวมงานที่ยกเลิกแล้ว และ ID ที่มีคนใช้ในเกมแล้ว · ทำซ้ำได้ปลอดภัย ไม่สร้าง ID ซ้ำ</p>
          </form>
        </Card>
      </div>

      <Card title={`งานทั้งหมด ${total.toLocaleString()} รายการ`}>
        <form className="mb-4 flex flex-wrap gap-2">
          <select name="status" defaultValue={status ?? ""} className={`${inputCls} w-auto`}>
            <option value="">ทุกสถานะ</option>
            {SYNC_JOB_STATUSES.map((s) => (
              <option key={s} value={s}>{STATUS_LABEL[s]}</option>
            ))}
          </select>
          <select name="type" defaultValue={type ?? ""} className={`${inputCls} w-auto`}>
            <option value="">ทุกประเภท</option>
            {SYNC_JOB_TYPES.map((t) => (
              <option key={t} value={t}>{TYPE_LABEL[t] ?? t}</option>
            ))}
          </select>
          <input name="q" defaultValue={q} placeholder="ค้นหา ID เกม / job id" className={`${inputCls} w-56`} />
          <button className="rounded-md border border-line-strong px-4 py-2 text-sm hover:border-gold">กรอง</button>
          {(status || type || q) && <Link href="/admin/sync" className="px-2 py-2 text-sm text-faint hover:text-text">ล้าง</Link>}
        </form>
        {jobs.length === 0 ? <p className="py-6 text-center text-sm text-faint">ไม่มีงาน</p> : <JobTable jobs={jobs} back={back} now={now} />}
        <Pager page={page} pages={Math.ceil(total / PER_PAGE)} params={params} />
        <p className="mt-4 text-xs text-faint">
          <Badge>ครั้ง</Badge> = จำนวนครั้งที่ agent ลองแล้ว · ล้มเหลวชั่วคราวจะลองใหม่เองแบบเว้นระยะ (30 วิ → 1 ชม.) สูงสุด 8 ครั้ง
        </p>
      </Card>
    </>
  );
}
