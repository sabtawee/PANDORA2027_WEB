/**
 * Number and respawn time of the monsters on a map, edited in the web admin.
 * Only what differs from the NPC files of the game server is kept.
 */

export interface MobSpawnEntry {
  map: string;
  mobId: number;
  /** Monsters on the whole map, 0 = none, null = as in the NPC files */
  amount: number | null;
  /** Seconds until a dead one comes back, null = as in the NPC files */
  respawn: number | null;
}

export const MOB_SPAWN_LIMITS = { entries: 5000, perMap: 1000, respawn: 7 * 24 * 3600 } as const;
/** Respawn of a monster that the NPC files do not have on the map, when the staff gives none (seconds) */
export const MOB_SPAWN_DEFAULT_RESPAWN = 5;

const isInt = (v: unknown, min: number, max: number) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** What is wrong with an entry (Thai, for the form). Empty = fine. Accepts any input, also from a request. */
export function validateSpawn(e: MobSpawnEntry): string[] {
  const errs: string[] = [];
  const L = MOB_SPAWN_LIMITS;
  if (typeof e?.map !== "string" || !/^[a-z0-9_@-]{1,15}$/.test(e.map)) errs.push("ชื่อแมพไม่ถูกต้อง");
  if (!isInt(e?.mobId, 1, 32_767)) errs.push("เลขมอนเตอร์ไม่ถูกต้อง");
  if (e?.amount !== null && !isInt(e?.amount, 0, L.perMap)) errs.push(`จำนวนต้องเป็น 0 ถึง ${L.perMap.toLocaleString("en")}`);
  if (e?.respawn !== null && !isInt(e?.respawn, 1, L.respawn)) errs.push(`เวลาเกิดต้องเป็น 1 ถึง ${L.respawn.toLocaleString("en")} วินาที`);
  return errs;
}
