import "server-only";
import { createHash } from "node:crypto";
import { MOB_SPAWN_DEFAULT_RESPAWN, MOB_SPAWN_LIMITS, validateSpawn, type MobSpawnEntry } from "@pandora/shared/mob-spawn";
import { prisma } from "@/core/db/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { getFileMaps, getMobsByIds, mobImageUrl, searchMobs, type WorldMob } from "@/modules/database/data";

/*
 * Editor of the monsters on a map. MobSpawnEdit rows are the draft and hold only what differs from
 * the NPC files. They go into the game as a script (spawnScript) that the staff pastes over
 * npc/pandora/web_spawn.txt; confirmScript then stores them as a MobSpawnRelease.
 */

export interface SpawnRow {
  id: number;
  name: string;
  lv: number;
  img: string | null;
  mvp: boolean;
  boss: boolean;
  /** Numbers of the NPC files; null = not on this map there */
  file: { amount: number; respawn: number } | null;
  amount: number;
  respawn: number;
}

export interface SpawnMap {
  map: string;
  name: string;
  img: string | null;
  rows: SpawnRow[];
  /** Monsters on the map in the NPC files and now */
  fileTotal: number;
  total: number;
  edited: number;
}

const key = (e: { map: string; mobId: number }) => `${e.map}/${e.mobId}`;
const order = [{ map: "asc" as const }, { mobId: "asc" as const }];
const canon = (e: MobSpawnEntry): MobSpawnEntry => ({ map: e.map, mobId: e.mobId, amount: e.amount, respawn: e.respawn });

const listEdits = async (map?: string): Promise<MobSpawnEntry[]> => (await prisma.mobSpawnEdit.findMany({ where: { map }, orderBy: order })).map(canon);

const fileNumbers = (m: WorldMob) => ({ amount: m.count, respawn: Math.round(m.delay / 1000) });
const sum = (rows: { amount: number }[]) => rows.reduce((n, r) => n + r.amount, 0);

/** Every map (or one) with the draft numbers */
export async function spawnMaps(only?: string): Promise<SpawnMap[]> {
  const [maps, edits] = await Promise.all([getFileMaps(), listEdits(only)]);
  const mobs = await getMobsByIds(edits.map((e) => e.mobId));
  const byMap = new Map<string, MobSpawnEntry[]>();
  for (const e of edits) byMap.set(e.map, [...(byMap.get(e.map) ?? []), e]);

  const list = only ? (Object.hasOwn(maps, only) ? [maps[only]] : []) : Object.values(maps);
  return list.map((m) => {
    const mine = new Map((byMap.get(m.map) ?? []).map((e) => [e.mobId, e]));
    const rows: SpawnRow[] = m.mobs.map((x) => {
      const file = fileNumbers(x);
      const e = mine.get(x.id);
      mine.delete(x.id);
      return { id: x.id, name: x.name, lv: x.lv, img: x.img ?? null, mvp: x.mvp, boss: x.boss, file, amount: e?.amount ?? file.amount, respawn: e?.respawn ?? file.respawn };
    });
    for (const e of mine.values()) {
      const x = mobs.get(e.mobId);
      rows.push({ id: e.mobId, name: x?.name ?? `#${e.mobId}`, lv: x?.lv ?? 0, img: x?.img ? mobImageUrl(x.img) : null, mvp: x?.mvp ?? false, boss: x?.boss ?? false, file: null, amount: e.amount ?? 0, respawn: e.respawn ?? MOB_SPAWN_DEFAULT_RESPAWN });
    }
    return { map: m.map, name: m.name ?? m.map, img: m.img ?? null, rows, fileTotal: sum(rows.map((r) => ({ amount: r.file?.amount ?? 0 }))), total: sum(rows), edited: byMap.get(m.map)?.length ?? 0 };
  });
}

export async function spawnMap(map: string): Promise<SpawnMap | null> {
  return (await spawnMaps(map))[0] ?? null;
}

export type RowInput = { id: number; amount: number; respawn: number };
export type SaveResult = { ok: true; before: MobSpawnEntry[]; after: MobSpawnEntry[] } | { ok: false; error: string };

/** Store the numbers of one map. Monsters of the NPC files that are not in `input` keep their file numbers. */
export async function saveMap(map: string, input: RowInput[], adminId: string): Promise<SaveResult> {
  const now = await spawnMap(map);
  if (!now) return { ok: false, error: "ไม่พบแมพนี้" };
  if (!Array.isArray(input) || input.length > 500) return { ok: false, error: "ข้อมูลไม่ถูกต้อง" };
  const files = new Map(now.rows.filter((r) => r.file).map((r) => [r.id, r.file!]));
  const known = await getMobsByIds(input.map((r) => Number(r?.id)));

  const after: MobSpawnEntry[] = [];
  const seen = new Set<number>();
  let total = 0;
  for (const r of input) {
    const e: MobSpawnEntry = { map, mobId: r?.id, amount: r?.amount, respawn: r?.respawn };
    const name = known.get(e.mobId)?.name ?? `เลข ${e.mobId}`;
    // null means "as in the file" and comes only from the comparison below
    const errs = e.amount === null || e.respawn === null ? ["ใส่ตัวเลขให้ครบ"] : validateSpawn(e);
    if (errs.length) return { ok: false, error: `${name}: ${errs[0]}` };
    if (!known.has(e.mobId)) return { ok: false, error: `ไม่มีมอนเตอร์เลข ${e.mobId} ในเซิร์ฟเวอร์` };
    if (seen.has(e.mobId)) return { ok: false, error: `${name} ซ้ำในแมพ` };
    seen.add(e.mobId);
    total += e.amount!;
    const file = files.get(e.mobId);
    if (!file) {
      if (e.amount! > 0) after.push(e);
      continue;
    }
    if (e.amount === file.amount) e.amount = null;
    if (e.respawn === file.respawn) e.respawn = null;
    if (e.amount !== null || e.respawn !== null) after.push(e);
  }
  for (const [id, f] of files) if (!seen.has(id)) total += f.amount;
  if (total > MOB_SPAWN_LIMITS.perMap) return { ok: false, error: `รวมทั้งแมพได้ไม่เกิน ${MOB_SPAWN_LIMITS.perMap.toLocaleString("en")} ตัว ตอนนี้ ${total.toLocaleString("en")}` };
  after.sort((a, b) => a.mobId - b.mobId);

  const before = await listEdits(map);
  const others = await prisma.mobSpawnEdit.count({ where: { map: { not: map } } });
  if (others + after.length > MOB_SPAWN_LIMITS.entries) return { ok: false, error: `แก้รวมทุกแมพได้ไม่เกิน ${MOB_SPAWN_LIMITS.entries.toLocaleString("en")} รายการ` };
  await prisma.$transaction([prisma.mobSpawnEdit.deleteMany({ where: { map } }), prisma.mobSpawnEdit.createMany({ data: after.map((e) => ({ ...e, updatedById: adminId })) })]);
  return { ok: true, before, after };
}

export interface PickMob {
  id: number;
  name: string;
  lv: number;
  img: string | null;
  mvp: boolean;
  boss: boolean;
}

export async function findMobs(q: string): Promise<PickMob[]> {
  const words = q.trim().slice(0, 64);
  if (!words) return [];
  const { rows } = await searchMobs({ q: words, perPage: 15, sort: "lv" });
  return rows.map((m) => ({ id: m.id, name: m.name, lv: m.lv, img: m.img ? mobImageUrl(m.img) : null, mvp: m.mvp, boss: m.boss }));
}

// ───────────────────────────── Script for the game ─────────────────────────────

const entriesOf = (r: { entries: Prisma.JsonValue } | null) => ((r?.entries as unknown as MobSpawnEntry[]) ?? []).map(canon);
const lastRelease = () => prisma.mobSpawnRelease.findFirst({ orderBy: { id: "desc" } });

export interface SpawnChange {
  map: string;
  mapName: string;
  mob: string;
  mvp: boolean;
  amount: [number, number] | null;
  /** seconds */
  respawn: [number, number] | null;
}

/** What the script changes in the game */
export async function pendingChanges(): Promise<SpawnChange[]> {
  const [edits, rel, maps] = await Promise.all([listEdits(), lastRelease(), getFileMaps()]);
  const sent = new Map(entriesOf(rel).map((e) => [key(e), e]));
  const draft = new Map(edits.map((e) => [key(e), e]));
  const all = [...new Map([...sent, ...draft]).values()].sort((a, b) => a.map.localeCompare(b.map) || a.mobId - b.mobId);
  const mobs = await getMobsByIds(all.map((e) => e.mobId));
  const out: SpawnChange[] = [];
  for (const e of all) {
    const m = maps[e.map];
    const f = m?.mobs.find((x) => x.id === e.mobId);
    const file = f ? fileNumbers(f) : { amount: 0, respawn: MOB_SPAWN_DEFAULT_RESPAWN };
    const numbers = (x?: MobSpawnEntry) => ({ amount: x?.amount ?? file.amount, respawn: x?.respawn ?? file.respawn });
    const a = numbers(sent.get(key(e)));
    const b = numbers(draft.get(key(e)));
    const amount = a.amount !== b.amount;
    const respawn = a.respawn !== b.respawn && b.amount > 0;
    if (!amount && !respawn) continue;
    const mob = mobs.get(e.mobId);
    out.push({ map: e.map, mapName: m?.name ?? e.map, mob: mob?.name ?? `#${e.mobId}`, mvp: mob?.mvp ?? false, amount: amount ? [a.amount, b.amount] : null, respawn: respawn ? [a.respawn, b.respawn] : null });
  }
  return out;
}

/** The whole file npc/pandora/web_spawn.txt with the draft numbers. `version` names exactly this text. ASCII only. */
export async function spawnScript(): Promise<{ text: string; version: string; entries: MobSpawnEntry[] }> {
  const entries = await listEdits();
  const mobs = await getMobsByIds(entries.map((e) => e.mobId));
  const lines = entries.map((e) => {
    const name = (mobs.get(e.mobId)?.name ?? "").replace(/[^\x20-\x7e]/g, "");
    return `\twebspawn "${e.map}",${e.mobId},${e.amount ?? -1},${e.respawn ?? -1};${name && ` // ${name}`}\n`;
  });
  const text = `//===== PANDORA: monsters per map =============================
//= Made by the web admin (menu "mob-spawn"). Do not edit by hand:
//= copy the script there, replace this whole file, @reloadscript
//= webspawn "<map>",<monster>,<amount>,<respawn in seconds>;
//= -1 = as in the NPC files
//=============================================================
-\tscript\tWebSpawn\t-1,{
\tend;
OnInit:
${lines.join("")}\tend;
}
`;
  return { text, version: createHash("sha256").update(text).digest("hex").slice(0, 16), entries };
}

/** The staff has pasted this script: keep its numbers as the ones in the game. null = the draft is no longer what was copied. */
export async function confirmScript(version: string, adminId: string) {
  const script = await spawnScript();
  if (script.version !== version) return null;
  const r = await prisma.mobSpawnRelease.create({ data: { entries: script.entries as unknown as Prisma.InputJsonValue, createdById: adminId } });
  return { id: r.id, entries: script.entries.length };
}

/** Make the draft the same as an older release, or (null) as the newest one: throws away what is not in the game */
export async function restoreDraft(releaseId: number | null, adminId: string): Promise<{ id: number; entries: number } | null> {
  const rel = releaseId === null ? await lastRelease() : await prisma.mobSpawnRelease.findUnique({ where: { id: releaseId } });
  if (!rel && releaseId !== null) return null;
  const entries = entriesOf(rel);
  await prisma.$transaction([prisma.mobSpawnEdit.deleteMany(), prisma.mobSpawnEdit.createMany({ data: entries.map((e) => ({ ...e, updatedById: adminId })) })]);
  return { id: rel?.id ?? 0, entries: entries.length };
}

export async function listReleases(take = 10) {
  const rels = await prisma.mobSpawnRelease.findMany({ orderBy: { id: "desc" }, take });
  const admins = await prisma.adminUser.findMany({ where: { id: { in: rels.map((r) => r.createdById).filter((x): x is string => !!x) } }, select: { id: true, displayName: true } });
  return rels.map((r) => ({
    id: r.id,
    createdAt: r.createdAt,
    by: admins.find((a) => a.id === r.createdById)?.displayName ?? "-",
    entries: entriesOf(r).length,
  }));
}
