import "server-only";
import type { ApplyItemCollectionPayload } from "@pandora/shared";
import { ITEM_COL_LIMITS, rewardText, validateItemSet, type ItemColSet } from "@pandora/shared/item-collection";
import { prisma } from "@/core/db/prisma";
import { Prisma, type ItemColSet as Row } from "@/generated/prisma/client";
import { searchItems } from "@/modules/item-db/service";
import { getItemInfos, itemImageUrl } from "@/modules/items/catalog";
import { enqueueJob } from "@/modules/sync/service";

/*
 * Editor of the in-game item book. ItemColSet rows are the draft; "send" stores all of them as an
 * ItemColRelease and queues APPLY_ITEM_COLLECTION, so the last release is what the game shows.
 */

export type SetInput = Pick<ItemColSet, "title" | "description" | "items" | "rewards"> & { enabled: boolean };

const toSet = (r: Row): ItemColSet => ({
  id: r.id,
  sort: r.sort,
  enabled: r.enabled,
  title: r.title,
  description: r.description,
  items: r.items as unknown as ItemColSet["items"],
  rewards: r.rewards as unknown as ItemColSet["rewards"],
});

const order = [{ sort: "asc" as const }, { id: "asc" as const }];

export async function listSets(): Promise<ItemColSet[]> {
  return (await prisma.itemColSet.findMany({ orderBy: order })).map(toSet);
}

export async function getSet(id: number): Promise<ItemColSet | null> {
  const row = await prisma.itemColSet.findUnique({ where: { id } });
  return row && toSet(row);
}

/** Only known fields, whatever the request held */
function clean(input: SetInput): SetInput {
  return {
    enabled: input.enabled === true,
    title: String(input.title ?? "").trim(),
    description: String(input.description ?? "").trim(),
    items: (Array.isArray(input.items) ? input.items : []).map((i) => ({ itemId: i?.itemId, amount: i?.amount })),
    rewards: (Array.isArray(input.rewards) ? input.rewards : []).map((r) => ({ bonus: r?.bonus, param: r?.param ?? "", value: r?.value })),
  };
}

export type SaveResult = { ok: true; id: number; before: ItemColSet | null; after: ItemColSet } | { ok: false; error: string };

export async function saveSet(id: number | null, raw: SetInput, adminId: string): Promise<SaveResult> {
  const input = clean(raw);
  const errs = validateItemSet(input);
  if (errs.length) return { ok: false, error: errs.slice(0, 5).join(" · ") };
  const unknown = await unknownItems(input.items.map((i) => i.itemId));
  if (unknown.length) return { ok: false, error: `ไม่มีไอเท็มเลข ${unknown.join(", ")} ในเซิร์ฟเวอร์` };

  const data = {
    enabled: input.enabled,
    title: input.title,
    description: input.description,
    items: input.items as unknown as Prisma.InputJsonValue,
    rewards: input.rewards as unknown as Prisma.InputJsonValue,
    updatedById: adminId,
  };
  if (id !== null) {
    const before = await getSet(id);
    if (!before) return { ok: false, error: "ชุดนี้ถูกลบไปแล้ว" };
    return { ok: true, id, before, after: toSet(await prisma.itemColSet.update({ where: { id }, data })) };
  }
  if ((await prisma.itemColSet.count()) >= ITEM_COL_LIMITS.sets) return { ok: false, error: `สร้างได้ไม่เกิน ${ITEM_COL_LIMITS.sets} ชุด` };
  const last = await prisma.itemColSet.aggregate({ _max: { sort: true } });
  const row = await prisma.itemColSet.create({ data: { ...data, sort: (last._max.sort ?? 0) + 10 } });
  return { ok: true, id: row.id, before: null, after: toSet(row) };
}

/** Ids the game server does not have (nothing to check against before the first item_db upload) */
async function unknownItems(ids: number[]): Promise<number[]> {
  if (!(await prisma.itemDbBase.count())) return [];
  const [base, web] = await Promise.all([
    prisma.itemDbBase.findMany({ where: { id: { in: ids } }, select: { id: true } }),
    prisma.itemDbOverride.findMany({ where: { itemId: { in: ids }, NOT: { published: { equals: Prisma.DbNull } } }, select: { itemId: true } }),
  ]);
  const known = new Set([...base.map((b) => b.id), ...web.map((w) => w.itemId)]);
  return ids.filter((id) => !known.has(id));
}

export async function setEnabled(id: number, enabled: boolean, adminId: string) {
  const { count } = await prisma.itemColSet.updateMany({ where: { id, enabled: !enabled }, data: { enabled, updatedById: adminId } });
  return count > 0;
}

/** Swap a set with its neighbour and number all of them again */
export async function moveSet(id: number, up: boolean) {
  return prisma.$transaction(async (tx) => {
    const ids = (await tx.itemColSet.findMany({ orderBy: order, select: { id: true } })).map((r) => r.id);
    const from = ids.indexOf(id);
    const to = from + (up ? -1 : 1);
    if (from < 0 || to < 0 || to >= ids.length) return false;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    for (const [i, x] of ids.entries()) await tx.itemColSet.update({ where: { id: x }, data: { sort: (i + 1) * 10 } });
    return true;
  });
}

export async function deleteSet(id: number) {
  const before = await getSet(id);
  if (before) await prisma.itemColSet.deleteMany({ where: { id } });
  return before;
}

// ───────────────────────────── Items in the form ─────────────────────────────

export interface PickItem {
  id: number;
  name: string;
  type: string;
  icon: string | null;
}

export async function findItems(q: string): Promise<PickItem[]> {
  const words = q.trim().slice(0, 64);
  if (!words) return [];
  const { rows } = await searchItems({ q: words, filter: "all", page: 1, perPage: 100 });
  // Best match first: the id, the exact name, names that start with the words
  const low = words.toLowerCase();
  const rank = (r: { id: number; name: string }) => {
    const n = r.name.toLowerCase();
    return String(r.id) === words ? 0 : n === low ? 1 : n.startsWith(low) ? 2 : 3;
  };
  const best = [...rows].sort((a, b) => rank(a) - rank(b) || a.id - b.id).slice(0, 15);
  return withPictures(best);
}

async function withPictures(rows: { id: number; name: string; type: string }[]): Promise<PickItem[]> {
  const infos = await getItemInfos(rows.map((r) => r.id));
  return rows.map((r) => {
    const icon = infos.get(r.id)?.icon;
    return { id: r.id, name: r.name || infos.get(r.id)?.name || `#${r.id}`, type: r.type, icon: icon ? itemImageUrl("icon", icon) : null };
  });
}

/** Names and icons of the items in these sets */
export async function itemsOf(sets: Pick<ItemColSet, "items">[]): Promise<Record<number, PickItem>> {
  const ids = [...new Set(sets.flatMap((s) => s.items.map((i) => i.itemId)))];
  const base = new Map((await prisma.itemDbBase.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, type: true } })).map((b) => [b.id, b]));
  const list = await withPictures(ids.map((id) => base.get(id) ?? { id, name: "", type: "" }));
  return Object.fromEntries(list.map((i) => [i.id, i]));
}

// ───────────────────────────── Send to the game ─────────────────────────────

const JOB_PREFIX = "item-collection:";

async function lastRelease() {
  return prisma.itemColRelease.findFirst({ orderBy: { id: "desc" } });
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const canon = (s: ItemColSet): ItemColSet => ({
  id: s.id,
  sort: s.sort,
  enabled: s.enabled,
  title: s.title,
  description: s.description,
  items: s.items.map((i) => ({ itemId: i.itemId, amount: i.amount })),
  rewards: s.rewards.map((r) => ({ bonus: r.bonus, param: r.param, value: r.value })),
});

export interface SetChange {
  id: number;
  title: string;
  text: string;
  /** Players who had this set complete lose the bonus until they hand in more, or for good */
  warn: boolean;
}

/** What the next send changes for the players. Sets that are off in both are left out. */
export async function pendingChanges(sets: ItemColSet[]): Promise<{ changes: SetChange[]; dirty: boolean }> {
  const rel = await lastRelease();
  const live = new Map(((rel?.sets as unknown as ItemColSet[]) ?? []).map((s) => [s.id, canon(s)]));
  const changes: SetChange[] = [];
  const add = (s: ItemColSet, text: string, warn = false) => changes.push({ id: s.id, title: s.title, text, warn });

  for (const raw of sets) {
    const s = canon(raw);
    const old = live.get(s.id);
    const was = old?.enabled ?? false;
    if (!was && !s.enabled) continue;
    if (!was) add(s, "เปิดให้สะสม");
    else if (!s.enabled) add(s, "ปิดชุด ผู้เล่นที่ครบแล้วจะไม่ได้พลังจนกว่าจะเปิดใหม่ ของที่ส่งไปยังนับอยู่", true);
    else if (old) {
      const before = new Map(old.items.map((i) => [i.itemId, i.amount]));
      const harder = s.items.some((i) => i.amount > (before.get(i.itemId) ?? 0));
      if (harder) add(s, "เพิ่มไอเท็มหรือจำนวน ผู้เล่นที่ครบแล้วจะไม่ได้พลังจนกว่าจะส่งเพิ่มให้ครบ", true);
      else if (!same(s.items, old.items)) add(s, "แก้รายการไอเท็ม");
      if (!same(s.rewards, old.rewards)) add(s, `ค่าพลัง: ${old.rewards.map(rewardText).join(", ")} → ${s.rewards.map(rewardText).join(", ")}`);
      if (s.title !== old.title || s.description !== old.description) add(s, "แก้ชื่อหรือคำอธิบาย");
      if (s.sort !== old.sort) add(s, "เปลี่ยนลำดับ");
    }
  }
  const now = new Set(sets.map((s) => s.id));
  for (const old of live.values()) if (!now.has(old.id) && old.enabled) add(old, "ลบชุด ผู้เล่นที่ครบแล้วจะเสียพลังนี้", true);

  return { changes, dirty: changes.length > 0 };
}

/** Store every set as a release and queue the job that writes it into the game */
export async function sendToGame(adminId: string) {
  const sets = (await listSets()).map(canon);
  for (const s of sets) {
    const errs = validateItemSet(s);
    if (errs.length) return { ok: false as const, error: `${s.title}: ${errs[0]}` };
  }
  const infos = await getItemInfos(sets.flatMap((s) => s.items.map((i) => i.itemId)));
  const pictures: Record<string, string> = {};
  for (const [id, info] of infos) {
    const key = info.big ?? info.icon;
    if (key) pictures[id] = key;
  }
  const rel = await prisma.$transaction(async (tx) => {
    const r = await tx.itemColRelease.create({ data: { sets: sets as unknown as Prisma.InputJsonValue, jobKey: `pending:${Date.now()}:${Math.random()}`, createdById: adminId } });
    const jobKey = `${JOB_PREFIX}${r.id}`;
    await tx.itemColRelease.update({ where: { id: r.id }, data: { jobKey } });
    const payload: ApplyItemCollectionPayload = { releaseId: r.id, sets, pictures };
    await enqueueJob(tx, "APPLY_ITEM_COLLECTION", jobKey, payload);
    return r;
  });
  return { ok: true as const, id: rel.id, sets: sets.length, enabled: sets.filter((s) => s.enabled).length };
}

export async function listReleases(take = 10) {
  const rels = await prisma.itemColRelease.findMany({ orderBy: { id: "desc" }, take });
  const [jobs, admins] = await Promise.all([
    prisma.syncJob.findMany({ where: { idempotencyKey: { in: rels.map((r) => r.jobKey) } }, select: { idempotencyKey: true, status: true, lastError: true, result: true } }),
    prisma.adminUser.findMany({ where: { id: { in: rels.map((r) => r.createdById).filter((x): x is string => !!x) } }, select: { id: true, displayName: true } }),
  ]);
  return rels.map((r) => ({
    id: r.id,
    createdAt: r.createdAt,
    by: admins.find((a) => a.id === r.createdById)?.displayName ?? "-",
    enabled: (r.sets as unknown as ItemColSet[]).filter((s) => s.enabled).length,
    job: jobs.find((j) => j.idempotencyKey === r.jobKey) ?? null,
  }));
}
