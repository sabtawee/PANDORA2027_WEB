import type { SyncJob } from "@/generated/prisma/client";
import { canRetry, jobTarget } from "@/modules/sync/admin";
import { Badge, fmtDate } from "../ui";
import { syncJobAction } from "./actions";

export const STATUS_TONE = { PENDING: "gold", PROCESSING: "default", DONE: "success", FAILED: "danger" } as const;
export const STATUS_LABEL = { PENDING: "รอซิงก์", PROCESSING: "กำลังซิงก์", DONE: "สำเร็จ", FAILED: "ล้มเหลว" } as const;
export const TYPE_LABEL: Record<string, string> = {
  CREATE_GAME_ACCOUNT: "สร้าง ID เกม",
  CHANGE_PASSWORD: "เปลี่ยนรหัส",
  DELIVER_REWARD: "ส่งของรางวัล",
  BAN: "แบนในเกม",
  UNBAN: "ปลดแบนในเกม",
  LOCK_ACCOUNT: "ล็อก ID (ขาย)",
  UNLOCK_ACCOUNT: "ปลดล็อก ID",
  TRANSFER_ACCOUNT: "ส่งมอบ ID",
  PULL_ITEM_DB: "ดึง Item DB",
  APPLY_ITEM_DB: "Publish Item DB",
  APPLY_ITEM_COLLECTION: "สมุดสะสมไอเท็ม",
  DELIVER_CASH: "ส่ง CC",
  CANCEL_CASH: "ยกเลิก CC (คืนเครดิต)",
};
const ERROR_LABEL: Record<string, string> = {
  USERNAME_TAKEN: "ID นี้มีในเกมแล้ว",
  CANCELLED_BY_ADMIN: "แอดมินยกเลิก",
  WRONG_PASSWORD: "รหัสผ่านปัจจุบันไม่ถูกต้อง",
  ACCOUNT_ONLINE: "ID ยังออนไลน์อยู่",
  NOT_LOCKED: "ID ไม่ได้ถูกล็อก",
  ACCOUNT_LOCKED: "ID ถูกล็อกเพื่อขายอยู่",
  ACCOUNT_NOT_FOUND: "ไม่พบ ID นี้ในเกม",
  ALREADY_PAID: "CC เข้าเกมแล้ว",
  CANCELLED: "ยกเลิกไปแล้ว",
};

/** One sync job with its Sync now / Cancel buttons. Used on the Sync page and the user page. */
export function JobRow({ job, back, now, showTarget = true }: { job: SyncJob; back: string; now: number; showTarget?: boolean }) {
  const waiting = job.status === "PENDING" && job.nextRunAt.getTime() > now;
  const result = (job.result ?? {}) as Record<string, unknown>;
  const retry = canRetry(job);

  return (
    <tr className="align-top">
      <td className="py-2 pr-3">
        <p>{TYPE_LABEL[job.type] ?? job.type}</p>
        {showTarget && <p className="font-mono text-xs text-gold-bright">{jobTarget(job)}</p>}
      </td>
      <td className="py-2 pr-3">
        <Badge tone={STATUS_TONE[job.status]}>{STATUS_LABEL[job.status]}</Badge>
        {waiting && <p className="mt-1 text-xs text-faint">ลองใหม่ {fmtDate(job.nextRunAt)}</p>}
        {job.status === "DONE" && typeof result.accountId === "number" && <p className="mt-1 text-xs text-faint">account_id {result.accountId}</p>}
      </td>
      <td className="py-2 pr-3 text-xs text-muted tabular-nums">{job.attempts}</td>
      <td className="max-w-64 py-2 pr-3 text-xs break-words text-ember">{job.lastError ? (ERROR_LABEL[job.lastError] ?? job.lastError) : ""}</td>
      <td className="py-2 pr-3 text-xs whitespace-nowrap text-muted">
        {fmtDate(job.createdAt)}
        {job.doneAt && <p className="text-success">✓ {fmtDate(job.doneAt)}</p>}
      </td>
      <td className="py-2 text-right whitespace-nowrap">
        {job.status !== "DONE" && (
          <form action={syncJobAction} className="inline-flex gap-1">
            <input type="hidden" name="id" value={job.id} />
            <input type="hidden" name="back" value={back} />
            {retry && (
              <button name="op" value="sync" className="btn-gold px-3 py-1 text-xs" title="ให้ agent ทำงานนี้ทันที">
                {job.status === "FAILED" ? "ลองใหม่" : "ซิงก์ตอนนี้"}
              </button>
            )}
            {job.status !== "PROCESSING" && job.lastError !== "CANCELLED_BY_ADMIN" && (
              <button name="op" value="cancel" className="rounded-md border border-ember/60 px-3 py-1 text-xs text-ember hover:bg-ember/10">
                ยกเลิก
              </button>
            )}
          </form>
        )}
      </td>
    </tr>
  );
}

export function JobTable({ jobs, back, now, showTarget = true }: { jobs: SyncJob[]; back: string; now: number; showTarget?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-faint">
          <tr>
            <th className="pb-2 font-normal">งาน</th>
            <th className="pb-2 font-normal">สถานะ</th>
            <th className="pb-2 font-normal">ครั้ง</th>
            <th className="pb-2 font-normal">ข้อผิดพลาด</th>
            <th className="pb-2 font-normal">เวลา</th>
            <th className="pb-2" />
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {jobs.map((j) => (
            <JobRow key={j.id} job={j} back={back} now={now} showTarget={showTarget} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
