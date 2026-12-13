import Link from "next/link";
import { requireAdmin } from "@/core/admin/session";
import { getItemInfos, itemImageUrl } from "@/modules/items/catalog";
import { baseStatus, lastPullJob, listDrafts, searchItems, itemTypes, type ItemFilter } from "@/modules/item-db/service";
import { agentStatus } from "@/modules/sync/admin";
import { Badge, Card, fmtDate, inputCls, PageTitle, Pager } from "../ui";
import { pullItemDbAction } from "./actions";

const PER_PAGE = 50;
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const FILTERS: { key: ItemFilter; label: string }[] = [
  { key: "all", label: "ทั้งหมด" },
  { key: "edited", label: "แก้แล้ว (ใช้อยู่)" },
  { key: "draft", label: "รอ Publish" },
  { key: "new", label: "ไอเทมใหม่" },
];

export default async function ItemDbPage({ searchParams }: PageProps<"/admin/item-db">) {
  await requireAdmin("ADMIN");
  const sp = await searchParams;
  const q = str(sp.q).trim().slice(0, 64);
  const filter = (FILTERS.find((f) => f.key === str(sp.f))?.key ?? "all") as ItemFilter;
  const type = str(sp.type).slice(0, 20);
  const page = Math.max(1, Number(str(sp.page)) || 1);

  const [base, pull, agent, drafts, types, { total, rows }] = await Promise.all([
    baseStatus(),
    lastPullJob(),
    agentStatus(),
    listDrafts(),
    itemTypes(),
    searchItems({ q, filter, type: type || undefined, page, perPage: PER_PAGE }),
  ]);
  const infos = await getItemInfos(rows.map((r) => r.id));
  const params = { q, f: filter === "all" ? "" : filter, type };
  const pulling = pull && (pull.status === "PENDING" || pull.status === "PROCESSING");

  return (
    <>
      <PageTitle sub="แก้ item_db ของ rAthena (ไฟล์ YAML บนเครื่องเกม) — บันทึกเป็น draft แล้ว Publish ให้ sync agent เขียน db/import/item_db_web.yml และ reload ในเกม">
        Item DB
      </PageTitle>
      {str(sp.done) && <p className="mb-4 rounded-md border border-success/40 bg-success/10 px-3 py-2 text-sm text-success">{str(sp.done)} ✓</p>}
      {str(sp.err) && <p className="mb-4 rounded-md border border-ember/40 bg-ember/10 px-3 py-2 text-sm text-ember">{str(sp.err)}</p>}

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <Card title="ข้อมูลจากเซิร์ฟเวอร์">
          {base.revision ? (
            <p className="text-sm">
              {base.total.toLocaleString()} ไอเทม · <span className="text-muted">{base.mode}</span>
              <span className="mt-1 block text-xs text-faint">ดึงล่าสุด {fmtDate(base.pulledAt ? new Date(base.pulledAt) : null)}</span>
            </p>
          ) : (
            <p className="text-sm text-ember">ยังไม่เคยดึง item_db — กดปุ่มด้านล่างก่อนเริ่มแก้</p>
          )}
          <form action={pullItemDbAction} className="mt-3">
            <button className="w-full rounded-md border border-line-strong px-4 py-2 text-sm hover:border-gold disabled:opacity-50" disabled={!!pulling}>
              {pulling ? "กำลังรอ agent…" : "ดึง item_db จากเซิร์ฟเวอร์"}
            </button>
          </form>
          {pull?.status === "FAILED" && <p className="mt-2 text-xs text-ember">ดึงไม่สำเร็จ: {pull.lastError}</p>}
          {!agent.online && <p className="mt-2 text-xs text-faint">sync agent ออฟไลน์ — คำขอจะรอในคิว</p>}
        </Card>

        <Card title="รอ Publish">
          <p className={`text-2xl font-semibold tabular-nums ${drafts.length ? "text-gold-bright" : ""}`}>{drafts.length}</p>
          <p className="text-xs text-faint">รายการที่บันทึก draft แล้วแต่ยังไม่ใช้ในเกม</p>
          <Link href="/admin/item-db/publish" className="btn-gold mt-3 inline-block px-4 py-2 text-sm">
            ตรวจและ Publish →
          </Link>
        </Card>

        <Card title="เพิ่มไอเทมใหม่">
          <form action="/admin/item-db/new" className="flex gap-2">
            <input name="id" type="number" min={1} required placeholder="Item ID ที่ยังไม่มี" className={inputCls} />
            <button className="rounded-md border border-line-strong px-4 py-2 text-sm whitespace-nowrap hover:border-gold">สร้าง</button>
          </form>
          <p className="mt-2 text-xs text-faint">ไอเทม ID ใหม่ต้อง patch client (itemInfo + รูป) ด้วย ไม่งั้นผู้เล่นจะเห็นเป็นไอเทมไม่รู้จัก</p>
        </Card>
      </div>

      <Card title={`${total.toLocaleString()} ไอเทม`}>
        <div className="mb-3 flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={`/admin/item-db?${new URLSearchParams(Object.entries({ ...params, f: f.key === "all" ? "" : f.key }).filter(([, v]) => v))}`}
              className={`rounded-md border px-3 py-1 text-sm ${f.key === filter ? "border-gold text-gold-bright" : "border-line text-muted hover:border-gold"}`}
            >
              {f.label}
            </Link>
          ))}
        </div>
        <form className="mb-4 flex flex-wrap gap-2">
          {filter !== "all" && <input type="hidden" name="f" value={filter} />}
          <input name="q" defaultValue={q} placeholder="ID / AegisName / ชื่อ" className={`${inputCls} w-64`} />
          <select name="type" defaultValue={type} className={`${inputCls} w-auto`}>
            <option value="">ทุก Type</option>
            {types.map((t) => (
              <option key={t.type} value={t.type}>
                {t.type} ({t.count.toLocaleString()})
              </option>
            ))}
          </select>
          <button className="btn-gold px-5 py-2 text-sm">ค้นหา</button>
          {(q || type) && (
            <Link href={`/admin/item-db${filter !== "all" ? `?f=${filter}` : ""}`} className="px-2 py-2 text-sm text-faint hover:text-text">
              ล้าง
            </Link>
          )}
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-faint">
              <tr>
                <th className="w-10 pb-2 font-normal" />
                <th className="pb-2 font-normal">ID</th>
                <th className="pb-2 font-normal">ชื่อ (client / server)</th>
                <th className="pb-2 font-normal">AegisName</th>
                <th className="pb-2 font-normal">Type</th>
                <th className="pb-2 font-normal">สถานะ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => {
                const info = infos.get(r.id);
                return (
                  <tr key={r.id}>
                    <td className="py-1.5">
                      {info?.icon && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={itemImageUrl("icon", info.icon)} alt="" width={24} height={24} className="[image-rendering:pixelated]" />
                      )}
                    </td>
                    <td className="py-1.5 font-mono text-xs">
                      <Link href={`/admin/item-db/${r.id}`} className="text-gold-bright hover:underline">
                        {r.id}
                      </Link>
                    </td>
                    <td className="py-1.5">
                      <Link href={`/admin/item-db/${r.id}`} className="hover:underline">
                        {info?.name ?? r.name}
                      </Link>
                      {info?.name && info.name !== r.name && <span className="block text-xs text-faint">{r.name}</span>}
                    </td>
                    <td className="py-1.5 font-mono text-xs text-muted">{r.aegis}</td>
                    <td className="py-1.5 text-xs text-muted">{r.type}</td>
                    <td className="py-1.5">
                      <span className="flex flex-wrap gap-1">
                        {r.isNew && <Badge tone="gold">ใหม่</Badge>}
                        {r.live && <Badge tone="success">แก้แล้ว</Badge>}
                        {r.draft && <Badge tone="danger">draft</Badge>}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && <p className="py-6 text-center text-sm text-faint">{base.revision ? "ไม่พบไอเทม" : "ยังไม่มีข้อมูล — ดึง item_db จากเซิร์ฟเวอร์ก่อน"}</p>}
        </div>
        <Pager page={page} pages={Math.ceil(total / PER_PAGE)} params={params} />
      </Card>
    </>
  );
}
