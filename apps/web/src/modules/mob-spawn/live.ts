import "server-only";
import { MOB_SPAWN_DEFAULT_RESPAWN, type MobSpawnEntry } from "@pandora/shared/mob-spawn";
import { prisma } from "@/core/db/prisma";
import type { Mob } from "@/modules/database/data";

const RECHECK_MS = 10_000;

interface Live {
  /** Changes when other numbers go live */
  release: string;
  entries: MobSpawnEntry[];
}

let live: Live = { release: "", entries: [] };
let checkedAt = 0;
let running: Promise<Live> | null = null;

/** The numbers the staff has last confirmed to be in the game */
export async function liveSpawns(): Promise<Live> {
  if (Date.now() - checkedAt < RECHECK_MS) return live;
  running ??= (async () => {
    try {
      const last = await prisma.mobSpawnRelease.findFirst({ orderBy: { id: "desc" }, select: { id: true } });
      if (!last) live = { release: "", entries: [] };
      else if (String(last.id) !== live.release) {
        const rel = await prisma.mobSpawnRelease.findUnique({ where: { id: last.id }, select: { entries: true } });
        live = { release: String(last.id), entries: (rel?.entries as unknown as MobSpawnEntry[] | undefined) ?? [] };
      }
    } catch (err) {
      console.error("mob spawns: showing the last known numbers", err); // the database pages work without them
    }
    checkedAt = Date.now();
    running = null;
    return live;
  })();
  return running;
}

/** The monsters with these numbers in place of those of the NPC files. Untouched monsters stay the same objects. */
export function withSpawns(mobs: Mob[], entries: MobSpawnEntry[], world: Record<string, { name?: string; img?: string }>): Mob[] {
  if (!entries.length) return mobs;
  const byMob = new Map<number, MobSpawnEntry[]>();
  for (const e of entries) byMob.set(e.mobId, [...(byMob.get(e.mobId) ?? []), e]);
  return mobs.map((m) => {
    const edits = byMob.get(m.id);
    if (!edits) return m;
    const spawns = m.spawns.map((s) => ({ ...s }));
    for (const e of edits) {
      const s = spawns.find((x) => x.map.toLowerCase() === e.map);
      if (s) {
        s.count = e.amount ?? s.count;
        if (e.respawn !== null) s.delay = e.respawn * 1000;
      } else if (e.amount) spawns.push({ map: e.map, mapName: world[e.map]?.name, img: world[e.map]?.img, count: e.amount, delay: (e.respawn ?? MOB_SPAWN_DEFAULT_RESPAWN) * 1000 });
    }
    const left = spawns.filter((s) => s.count > 0);
    return { ...m, spawns: left, hidden: left.length ? undefined : m.hidden };
  });
}
