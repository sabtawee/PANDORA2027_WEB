import Link from "next/link";
import { notFound } from "next/navigation";
import {
  groupOf,
  ITEM_EDITABLE_KEYS,
  ITEM_GROUPS,
  ITEM_SCALARS,
  ITEM_SCRIPTS,
  scalarOf,
  type ItemDbFields,
  type ItemScalarField,
} from "@pandora/shared/item-db";
import { adminHasRole } from "@/core/admin/roles";
import { requireAdmin } from "@/core/admin/session";
import { getItemInfos, itemImageUrl } from "@/modules/items/catalog";
import { baseStatus, getItem } from "@/modules/item-db/service";
import { ConfirmSubmit } from "../../ConfirmSubmit";
import { Badge, Card, fmtDate, inputCls, PageTitle } from "../../ui";
import { saveItemAction } from "../actions";
import { groupName, scalarName } from "../form";
import { fmtValue, ItemDiff } from "../ItemDiff";

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function ScalarInput({ f, cur, base, showBase, name, readOnly }: { f: ItemScalarField; cur: unknown; base: unknown; showBase: boolean; name: string; readOnly?: boolean }) {
  const changed = showBase && !same(cur, base);
  const label = (
    <span className={`text-sm ${changed ? "text-gold-bright" : "text-muted"}`}>
      {f.label}
      {changed && <span className="ml-2 text-xs text-faint">เซิร์ฟเวอร์: {fmtValue(base)}</span>}
    </span>
  );
  if (f.kind === "bool") {
    return (
      <label className="flex items-center gap-2">
        <input type="checkbox" name={name} defaultChecked={cur === true} disabled={readOnly} className="size-4 accent-gold" />
        {label}
      </label>
    );
  }
  return (
    <label className="block">
      {label}
      <div className="mt-1">
        {f.kind === "enum" && f.open ? (
          <>
            <input name={name} list={`dl-${name}`} defaultValue={String(cur)} readOnly={readOnly} className={inputCls} />
            <datalist id={`dl-${name}`}>
              {f.options!.map((o) => (
                <option key={o} value={o} />
              ))}
            </datalist>
          </>
        ) : f.kind === "enum" ? (
          <select name={name} defaultValue={String(cur)} className={inputCls} disabled={readOnly}>
            {f.options!.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        ) : f.kind === "script" ? (
          <textarea
            name={readOnly ? undefined : name}
            defaultValue={String(cur ?? "")}
            readOnly={readOnly}
            rows={Math.min(14, Math.max(3, String(cur ?? "").split("\n").length + 1))}
            spellCheck={false}
            className={`${inputCls} font-mono text-xs ${readOnly ? "opacity-70" : ""}`}
          />
        ) : (
          <input
            name={name}
            type={f.kind === "int" ? "number" : "text"}
            min={f.kind === "int" ? f.min : undefined}
            max={f.kind === "int" ? f.max : undefined}
            defaultValue={String(cur ?? "")}
            readOnly={readOnly}
            className={`${inputCls} ${f.kind === "int" ? "tabular-nums" : ""}`}
          />
        )}
      </div>
      {f.hint && <span className="mt-1 block text-xs text-faint">{f.hint}</span>}
    </label>
  );
}

export default async function ItemEditPage({ params, searchParams }: PageProps<"/admin/item-db/[id]">) {
  const admin = await requireAdmin("ADMIN");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0 || id > 2_147_483_647) notFound();
  const sp = await searchParams;
  const canScripts = adminHasRole(admin.role, "SUPER_ADMIN");

  const [item, status, infos] = await Promise.all([getItem(id), baseStatus(), getItemInfos([id])]);
  const info = infos.get(id);
  const base: ItemDbFields | undefined = item.base ?? undefined;
  const cur = item.current;
  const pulled = !!status.revision;
  const hasOverride = !!item.published || item.draft !== undefined;
  const otherKeys = Object.keys(base ?? {}).filter((k) => k !== "Id" && !ITEM_EDITABLE_KEYS.has(k));

  return (
    <>
      <Link href="/admin/item-db" className="mb-3 inline-block text-sm text-faint hover:text-text">
        ← Item DB
      </Link>
      <PageTitle
        sub={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono">#{id}</span>
            {base && <span className="font-mono">{String(base.AegisName ?? "")}</span>}
            {item.isNew && <Badge tone="gold">ไอเทมใหม่ (ไม่มีในเซิร์ฟเวอร์)</Badge>}
            {item.published && <Badge tone="success">แก้แล้ว · publish {fmtDate(item.publishedAt)}</Badge>}
            {item.draft !== undefined && <Badge tone="danger">มี draft</Badge>}
          </span>
        }
      >
        <span className="flex items-center gap-3">
          {info?.icon && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={itemImageUrl("icon", info.icon)} alt="" width={32} height={32} />
          )}
          {info?.name ?? String(cur.Name ?? "") ?? `Item ${id}`}
        </span>
      </PageTitle>

      {str(sp.done) && <p className="mb-4 rounded-md border border-success/40 bg-success/10 px-3 py-2 text-sm text-success">{str(sp.done)} ✓</p>}
      {str(sp.err) && <p className="mb-4 rounded-md border border-ember/40 bg-ember/10 px-3 py-2 text-sm text-ember">{str(sp.err)}</p>}
      {!pulled && (
        <p className="mb-4 rounded-md border border-ember/40 bg-ember/10 px-3 py-2 text-sm text-ember">
          ยังไม่ได้ดึง item_db จากเซิร์ฟเวอร์ ทุกไอเทมจะดูเหมือน &quot;ไอเทมใหม่&quot; — <Link href="/admin/item-db" className="underline">ไปดึงก่อน</Link>
        </p>
      )}

      {item.draft !== undefined && (
        <div className="mb-6">
          <Card title="Draft ที่ยังไม่ publish">
            <ItemDiff base={base ?? null} before={item.published} after={item.draft} />
            <div className="mt-3 flex gap-2">
              <Link href="/admin/item-db/publish" className="btn-gold px-4 py-2 text-sm">
                ไปหน้า Publish →
              </Link>
              <form action={saveItemAction}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="op" value="discard" />
                <ConfirmSubmit message="ทิ้ง draft ของไอเทมนี้?" className="rounded-md border border-line-strong px-4 py-2 text-sm hover:border-ember">
                  ทิ้ง draft
                </ConfirmSubmit>
              </form>
            </div>
          </Card>
        </div>
      )}

      <form action={saveItemAction} className="space-y-6">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="op" value="save" />

        <Card title="ข้อมูลหลัก">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ITEM_SCALARS.map((f) => (
              <div key={f.key} className={f.kind === "bool" ? "flex items-end pb-2" : ""}>
                <ScalarInput f={f} cur={scalarOf(cur, f)} base={scalarOf(base, f)} showBase={!!base} name={scalarName(f)} />
              </div>
            ))}
          </div>
        </Card>

        {ITEM_GROUPS.map((g) => {
          const gc = groupOf(cur, g);
          const gb = groupOf(base, g);
          const changed = !!base && !same(gc, gb);
          return (
            <Card
              key={g.key}
              title={
                <span className={changed ? "text-gold-bright" : ""}>
                  {g.label}
                  {changed && <span className="ml-2 text-xs font-normal text-faint">เซิร์ฟเวอร์: {fmtValue(gb) || "(ไม่มี)"}</span>}
                </span>
              }
            >
              <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
                {g.sub.map((s) => (
                  <ScalarInput key={s.key} f={s} cur={gc[s.key] ?? s.dflt} base={gb[s.key] ?? s.dflt} showBase={false} name={groupName(g.key, s)} />
                ))}
              </div>
              {g.key === "Jobs" && <p className="mt-2 text-xs text-faint">ติ๊ก All = ทุกอาชีพ · ติ๊ก All แล้วเลือกอาชีพเพิ่ม = ไม่มีผล · ไม่ติ๊ก All = เฉพาะอาชีพที่เลือก</p>}
            </Card>
          );
        })}

        <Card title={canScripts ? "Script" : "Script (แก้ได้เฉพาะ Super Admin)"}>
          <div className="space-y-4">
            {ITEM_SCRIPTS.map((f) => (
              <ScalarInput key={f.key} f={f} cur={scalarOf(cur, f)} base={scalarOf(base, f)} showBase={!!base} name={scalarName(f)} readOnly={!canScripts} />
            ))}
          </div>
          <p className="mt-2 text-xs text-faint">rAthena script ตรวจ syntax ตอน reload เท่านั้น ถ้าผิดจะเห็น error ใน log ของ map-server</p>
        </Card>

        {otherKeys.length > 0 && (
          <Card title="ค่าอื่นจากเซิร์ฟเวอร์ (แก้ผ่านเว็บไม่ได้)">
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              {otherKeys.map((k) => (
                <div key={k}>
                  <dt className="font-mono text-xs text-faint">{k}</dt>
                  <dd className="font-mono text-xs break-all">{fmtValue(base?.[k])}</dd>
                </div>
              ))}
            </dl>
          </Card>
        )}

        <Card>
          <label className="block">
            <span className="text-sm text-muted">บันทึกย่อ (ไม่บังคับ)</span>
            <input name="note" defaultValue={item.note ?? ""} maxLength={255} placeholder="เช่น ปรับราคาตามแพตช์ 1.2" className={`${inputCls} mt-1`} />
          </label>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="submit" className="btn-gold px-5 py-2 text-sm" disabled={!pulled}>
              บันทึก draft
            </button>
          </div>
          <p className="mt-2 text-xs text-faint">บันทึกแล้วยังไม่มีผลในเกม จนกว่าจะกด Publish · เก็บเฉพาะค่าที่ต่างจากเซิร์ฟเวอร์</p>
        </Card>
      </form>

      {hasOverride && (
        <form action={saveItemAction} className="mt-4">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="op" value="revert" />
          <ConfirmSubmit
            message={item.isNew ? "ตั้ง draft ให้ลบไอเทมใหม่นี้ออกจากเซิร์ฟเวอร์?" : "ตั้ง draft ให้ไอเทมนี้กลับไปใช้ค่าของเซิร์ฟเวอร์ทั้งหมด?"}
            className="rounded-md border border-line-strong px-4 py-2 text-sm text-muted hover:border-ember hover:text-ember"
          >
            {item.isNew ? "ลบไอเทมใหม่นี้" : "คืนค่าเซิร์ฟเวอร์ทั้งหมด"}
          </ConfirmSubmit>
        </form>
      )}
    </>
  );
}
