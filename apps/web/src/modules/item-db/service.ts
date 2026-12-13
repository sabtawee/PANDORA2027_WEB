import "server-only";
import type { ItemDbPush } from "@pandora/shared";
import {
  applyOverride,
  diffEntry,
  ITEM_SCRIPT_KEYS,
  validateOverride,
  type ItemDbEntry,
  type ItemDbFields,
} from "@pandora/shared/item-db";
import { z } from "zod";
import { prisma } from "@/core/db/prisma";
import { getSetting } from "@/core/settings";
import { Prisma, type ItemDbOverride } from "@/generated/prisma/client";
import { enqueueJob } from "@/modules/sync/service";

/*
 * Web editor for rAthena's item_db. The game server keeps item_db as YAML
 * (use_sql_db: no), so edits never touch the game DB directly:
 *   save   → ItemDbOverride.draft
 *   publish→ ItemDbRelease + SyncJob APPLY_ITEM_DB → agent writes
 *            db/import/item_db_web.yml → web_reload NPC runs @reloaditemdb
 */

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const asFields = (v: Prisma.JsonValue | null | undefined): ItemDbFields | null => (isObj(v) ? (v as ItemDbFields) : null);
const json = (v: ItemDbFields | null) => (v === null ? Prisma.DbNull : (v as Prisma.InputJsonValue));

// ───────────────────────────── Agent upload ─────────────────────────────

export const itemDbPushSchema = z.object({
  revision: z.string().min(8).max(64),
  part: z.number().int().min(0),
  final: z.boolean(),
  total: z.number().int().min(0),
  mode: z.enum(["renewal", "prerenewal"]),
  items: z.array(z.object({ Id: z.number().int().positive() }).passthrough()).max(2000),
});

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** Store one chunk of the base item_db; after the final chunk, drop rows of older uploads. */
export async function applyItemDbPush(push: ItemDbPush) {
  const ids = push.items.map((i) => i.Id);
  await prisma.$transaction([
    prisma.itemDbBase.deleteMany({ where: { id: { in: ids } } }),
    prisma.itemDbBase.createMany({
      data: push.items.map((it) => ({
        id: it.Id,
        aegis: str(it.AegisName, 64),
        name: str(it.Name, 120),
        type: str(it.Type, 20) || "Etc",
        data: it as Prisma.InputJsonValue,
        revision: push.revision,
      })),
    }),
  ]);
  if (!push.final) return { stored: ids.length };

  const { count: removed } = await prisma.itemDbBase.deleteMany({ where: { revision: { not: push.revision } } });
  const value = { revision: push.revision, total: push.total, mode: push.mode, pulledAt: new Date().toISOString() };
  await prisma.setting.upsert({ where: { key: "itemdb.base" }, update: { value }, create: { key: "itemdb.base", value } });
  // An item that used to be "new" may now exist on the server (or the other way round).
  const baseIds = new Set((await prisma.itemDbBase.findMany({ where: { id: { in: await overrideIds() } }, select: { id: true } })).map((r) => r.id));
  for (const id of await overrideIds()) await prisma.itemDbOverride.update({ where: { itemId: id }, data: { isNew: !baseIds.has(id) } });
  return { stored: ids.length, removed };
}

async function overrideIds() {
  return (await prisma.itemDbOverride.findMany({ select: { itemId: true } })).map((r) => r.itemId);
}

export async function baseStatus() {
  return getSetting("itemdb.base");
}

/** Queue PULL_ITEM_DB (one at a time: an unfinished one is reused). */
export async function requestPull(adminName: string) {
  const open = await prisma.syncJob.findFirst({ where: { type: "PULL_ITEM_DB", status: { in: ["PENDING", "PROCESSING"] } } });
  if (open) return open;
  return prisma.$transaction((tx) => enqueueJob(tx, "PULL_ITEM_DB", `item-db-pull:${Date.now()}`, { requestedBy: adminName }));
}

export async function lastPullJob() {
  return prisma.syncJob.findFirst({ where: { type: "PULL_ITEM_DB" }, orderBy: { createdAt: "desc" } });
}

// ───────────────────────────── Browse ─────────────────────────────

export type ItemFilter = "all" | "edited" | "draft" | "new";

export interface ItemRow {
  id: number;
  aegis: string;
  name: string;
  type: string;
  live: boolean;
  draft: boolean;
  isNew: boolean;
}

export async function searchItems(f: { q: string; filter: ItemFilter; type?: string; page: number; perPage: number }) {
  const q = f.q.trim();
  const idQ = /^\d+$/.test(q) ? Number(q) : null;

  if (f.filter !== "all") {
    const where: Prisma.ItemDbOverrideWhereInput =
      f.filter === "draft" ? { hasDraft: true } : f.filter === "new" ? { isNew: true } : { NOT: { published: { equals: Prisma.DbNull } } };
    const ovs = await prisma.itemDbOverride.findMany({ where, orderBy: { itemId: "asc" } });
    const bases = new Map((await prisma.itemDbBase.findMany({ where: { id: { in: ovs.map((o) => o.itemId) } }, select: { id: true, aegis: true, name: true, type: true } })).map((b) => [b.id, b]));
    let rows = ovs.map((o) => rowOf(o.itemId, bases.get(o.itemId), o));
    if (q) rows = rows.filter((r) => r.id === idQ || r.aegis.toLowerCase().includes(q.toLowerCase()) || r.name.toLowerCase().includes(q.toLowerCase()));
    if (f.type) rows = rows.filter((r) => r.type === f.type);
    return { total: rows.length, rows: rows.slice((f.page - 1) * f.perPage, f.page * f.perPage) };
  }

  const where: Prisma.ItemDbBaseWhereInput = {
    ...(q ? { OR: [...(idQ !== null ? [{ id: idQ }] : []), { aegis: { contains: q } }, { name: { contains: q } }] } : {}),
    ...(f.type ? { type: f.type } : {}),
  };
  const [total, bases] = await Promise.all([
    prisma.itemDbBase.count({ where }),
    prisma.itemDbBase.findMany({ where, orderBy: { id: "asc" }, skip: (f.page - 1) * f.perPage, take: f.perPage, select: { id: true, aegis: true, name: true, type: true } }),
  ]);
  const ovs = new Map((await prisma.itemDbOverride.findMany({ where: { itemId: { in: bases.map((b) => b.id) } } })).map((o) => [o.itemId, o]));
  const rows = bases.map((b) => rowOf(b.id, b, ovs.get(b.id)));
  // A new (web-only) item matching the id search
  if (idQ !== null && !rows.some((r) => r.id === idQ)) {
    const o = await prisma.itemDbOverride.findUnique({ where: { itemId: idQ } });
    if (o) rows.unshift(rowOf(o.itemId, undefined, o));
  }
  return { total, rows };
}

function rowOf(id: number, b: { aegis: string; name: string; type: string } | undefined, o: ItemDbOverride | undefined): ItemRow {
  const cur = asFields(o?.hasDraft ? o.draft : o?.published) ?? {};
  return {
    id,
    aegis: String(cur.AegisName ?? b?.aegis ?? ""),
    name: String(cur.Name ?? b?.name ?? ""),
    type: String(cur.Type ?? b?.type ?? ""),
    live: !!asFields(o?.published),
    draft: !!o?.hasDraft,
    isNew: !!o?.isNew,
  };
}

export async function itemTypes() {
  const rows = await prisma.itemDbBase.groupBy({ by: ["type"], _count: { _all: true }, orderBy: { type: "asc" } });
  return rows.map((r) => ({ type: r.type, count: r._count._all }));
}

// ───────────────────────────── One item ─────────────────────────────

export interface ItemDetail {
  id: number;
  base: ItemDbEntry | null;
  /** Live override keys */
  published: ItemDbFields | null;
  /** Pending override keys (undefined = no draft; null = "remove override") */
  draft: ItemDbFields | null | undefined;
  /** What the form starts from: base + (draft ?? published) */
  current: ItemDbFields;
  /** base + published (what the game has now, once applied) */
  live: ItemDbFields;
  isNew: boolean;
  note: string | null;
  updatedAt: Date | null;
  publishedAt: Date | null;
}

export async function getItem(id: number): Promise<ItemDetail> {
  const [b, o] = await Promise.all([prisma.itemDbBase.findUnique({ where: { id } }), prisma.itemDbOverride.findUnique({ where: { itemId: id } })]);
  const base = b ? (b.data as ItemDbEntry) : null;
  const published = asFields(o?.published);
  const draft = o?.hasDraft ? asFields(o.draft) : undefined;
  const pending = draft === undefined ? published : draft;
  return {
    id,
    base,
    published,
    draft,
    current: pending ? applyOverride(base ?? undefined, pending) : { ...(base ?? {}) },
    live: published ? applyOverride(base ?? undefined, published) : { ...(base ?? {}) },
    isNew: !base,
    note: o?.note ?? null,
    updatedAt: o?.updatedAt ?? null,
    publishedAt: o?.publishedAt ?? null,
  };
}

const NEW_REQUIRED = ["AegisName", "Name", "Type"] as const;

export type SaveResult = { ok: true; override: ItemDbFields | null; before: ItemDbFields | null | undefined } | { ok: false; error: string };

/**
 * Save the form as a draft. `desired` is the full item as the admin wants it;
 * only what differs from the base is kept. Script keys need SUPER_ADMIN.
 */
export async function saveDraft(id: number, desired: ItemDbFields, actor: { id: string; canEditScripts: boolean }, note: string | null): Promise<SaveResult> {
  const item = await getItem(id);
  const before = item.draft === undefined ? item.published : item.draft;

  let ov = diffEntry(item.base ?? undefined, desired);
  if (item.isNew) {
    // A brand-new id: rAthena needs the identity keys even when they equal the default.
    ov = { ...Object.fromEntries(NEW_REQUIRED.map((k) => [k, desired[k]])), ...ov };
  }
  const errs = validateOverride(ov, item.isNew);
  if (errs.length) return { ok: false, error: errs.slice(0, 5).join(" · ") };

  if (!actor.canEditScripts) {
    const prev = before ?? {};
    for (const k of ITEM_SCRIPT_KEYS) {
      if (JSON.stringify(prev[k]) !== JSON.stringify(ov[k])) return { ok: false, error: `แก้ ${k} ได้เฉพาะ Super Admin` };
    }
  }
  if (item.isNew && (await prisma.itemDbBase.count({ where: { aegis: String(ov.AegisName) } }))) {
    return { ok: false, error: `AegisName ${ov.AegisName} มีอยู่แล้วในเซิร์ฟเวอร์` };
  }

  const next = Object.keys(ov).length ? ov : null;
  return writeDraft(id, item, next, actor.id, note, before);
}

/** Draft that removes the web override (back to the server's own values). */
export async function draftRevert(id: number, actor: { id: string; canEditScripts: boolean }): Promise<SaveResult> {
  const item = await getItem(id);
  const before = item.draft === undefined ? item.published : item.draft;
  if (!actor.canEditScripts && before && [...ITEM_SCRIPT_KEYS].some((k) => k in before)) return { ok: false, error: "override นี้มี Script — คืนค่าได้เฉพาะ Super Admin" };
  return writeDraft(id, item, null, actor.id, null, before);
}

async function writeDraft(id: number, item: ItemDetail, next: ItemDbFields | null, adminId: string, note: string | null, before: ItemDbFields | null | undefined): Promise<SaveResult> {
  const same = JSON.stringify(next) === JSON.stringify(item.published);
  if (same && !item.published) {
    // Nothing live and nothing wanted: forget the item.
    await prisma.itemDbOverride.deleteMany({ where: { itemId: id } });
  } else {
    const data = same ? { draft: Prisma.DbNull, hasDraft: false } : { draft: json(next), hasDraft: true };
    await prisma.itemDbOverride.upsert({
      where: { itemId: id },
      create: { itemId: id, isNew: item.isNew, updatedById: adminId, note, ...data },
      update: { updatedById: adminId, ...(note !== null ? { note } : {}), ...data },
    });
  }
  return { ok: true, override: next, before };
}

export async function discardDraft(id: number) {
  const o = await prisma.itemDbOverride.findUnique({ where: { itemId: id } });
  if (!o?.hasDraft) return null;
  if (!asFields(o.published)) await prisma.itemDbOverride.delete({ where: { itemId: id } });
  else await prisma.itemDbOverride.update({ where: { itemId: id }, data: { draft: Prisma.DbNull, hasDraft: false } });
  return asFields(o.draft);
}

// ───────────────────────────── Publish ─────────────────────────────

export interface DraftChange {
  itemId: number;
  name: string;
  base: ItemDbEntry | null;
  before: ItemDbFields | null;
  after: ItemDbFields | null;
  updatedAt: Date;
}

export async function listDrafts(): Promise<DraftChange[]> {
  const ovs = await prisma.itemDbOverride.findMany({ where: { hasDraft: true }, orderBy: { updatedAt: "desc" } });
  const bases = new Map((await prisma.itemDbBase.findMany({ where: { id: { in: ovs.map((o) => o.itemId) } } })).map((b) => [b.id, b]));
  return ovs.map((o) => {
    const b = bases.get(o.itemId);
    const after = asFields(o.draft);
    return {
      itemId: o.itemId,
      name: String(after?.Name ?? b?.name ?? ""),
      base: b ? (b.data as ItemDbEntry) : null,
      before: asFields(o.published),
      after,
      updatedAt: o.updatedAt,
    };
  });
}

export const ITEM_DB_JOB_PREFIX = "item-db:";

/** Turn every draft live and queue the file write. Returns null when there is nothing to publish. */
export async function publish(adminId: string, reload: "now" | "restart", note: string | null) {
  return prisma.$transaction(async (tx) => {
    const drafts = await tx.itemDbOverride.findMany({ where: { hasDraft: true } });
    if (!drafts.length) return null;
    const changes = drafts.map((d) => ({ itemId: d.itemId, before: asFields(d.published), after: asFields(d.draft) }));
    const now = new Date();
    for (const d of drafts) {
      const after = asFields(d.draft);
      if (after) await tx.itemDbOverride.update({ where: { itemId: d.itemId }, data: { published: json(after), draft: Prisma.DbNull, hasDraft: false, publishedAt: now } });
      else await tx.itemDbOverride.delete({ where: { itemId: d.itemId } });
    }
    return createRelease(tx, adminId, reload, note, changes);
  });
}

async function createRelease(
  tx: Prisma.TransactionClient,
  adminId: string,
  reload: "now" | "restart",
  note: string | null,
  changes: { itemId: number; before: ItemDbFields | null; after: ItemDbFields | null }[],
) {
  const live = await tx.itemDbOverride.findMany({ where: { NOT: { published: { equals: Prisma.DbNull } } }, orderBy: { itemId: "asc" } });
  const entries = live.map((o) => ({ Id: o.itemId, ...(asFields(o.published) ?? {}) }));
  // Reserve the id first: the job key and the agent's "newer release wins" check use it.
  const rel = await tx.itemDbRelease.create({
    data: { entries: entries as Prisma.InputJsonValue, changes: changes as unknown as Prisma.InputJsonValue, reload, note, jobKey: `pending:${Date.now()}:${Math.random()}`, createdById: adminId },
  });
  const jobKey = `${ITEM_DB_JOB_PREFIX}${rel.id}`;
  await tx.itemDbRelease.update({ where: { id: rel.id }, data: { jobKey } });
  await enqueueJob(tx, "APPLY_ITEM_DB", jobKey, { releaseId: rel.id, reload, entries });
  return { ...rel, jobKey, entries: entries.length, changes: changes.length };
}

/** Send the current live set again (e.g. the file was lost, or a reload is wanted now). */
export async function republish(adminId: string, reload: "now" | "restart") {
  return prisma.$transaction((tx) => createRelease(tx, adminId, reload, "republish", []));
}

/**
 * Make drafts that bring the live set back to what release `id` wrote.
 * Nothing goes live until the admin reviews and publishes them.
 */
export async function draftRollback(id: number, adminId: string) {
  const rel = await prisma.itemDbRelease.findUnique({ where: { id } });
  if (!rel) return null;
  const target = new Map(((rel.entries as ItemDbEntry[]) ?? []).map(({ Id, ...rest }) => [Id, rest as ItemDbFields]));
  const all = await prisma.itemDbOverride.findMany();
  const baseIds = new Set((await prisma.itemDbBase.findMany({ where: { id: { in: [...target.keys()] } }, select: { id: true } })).map((b) => b.id));
  let n = 0;
  await prisma.$transaction(async (tx) => {
    for (const o of all) {
      const want = target.get(o.itemId) ?? null;
      if (JSON.stringify(want) === JSON.stringify(asFields(o.published))) {
        if (o.hasDraft) await tx.itemDbOverride.update({ where: { itemId: o.itemId }, data: { draft: Prisma.DbNull, hasDraft: false } });
        if (!want && !asFields(o.published)) await tx.itemDbOverride.delete({ where: { itemId: o.itemId } });
        continue;
      }
      await tx.itemDbOverride.update({ where: { itemId: o.itemId }, data: { draft: json(want), hasDraft: true, updatedById: adminId } });
      n++;
    }
    for (const [itemId, want] of target) {
      if (all.some((o) => o.itemId === itemId)) continue;
      await tx.itemDbOverride.create({ data: { itemId, draft: json(want), hasDraft: true, isNew: !baseIds.has(itemId), updatedById: adminId, note: `rollback:${id}` } });
      n++;
    }
  });
  return { drafts: n };
}

export async function listReleases(take = 20) {
  const rels = await prisma.itemDbRelease.findMany({ orderBy: { id: "desc" }, take });
  const jobs = new Map((await prisma.syncJob.findMany({ where: { idempotencyKey: { in: rels.map((r) => r.jobKey) } } })).map((j) => [j.idempotencyKey, j]));
  const admins = new Map(
    (await prisma.adminUser.findMany({ where: { id: { in: rels.map((r) => r.createdById).filter((x): x is string => !!x) } }, select: { id: true, displayName: true } })).map((a) => [a.id, a.displayName]),
  );
  return rels.map((r) => ({
    id: r.id,
    createdAt: r.createdAt,
    reload: r.reload,
    note: r.note,
    by: r.createdById ? (admins.get(r.createdById) ?? "?") : "-",
    entries: Array.isArray(r.entries) ? r.entries.length : 0,
    changes: (Array.isArray(r.changes) ? r.changes : []) as { itemId: number; before: ItemDbFields | null; after: ItemDbFields | null }[],
    job: jobs.get(r.jobKey) ?? null,
  }));
}
