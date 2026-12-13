/** rAthena pre-renewal job ids → display names (official English names, used in both languages). */
const JOBS: Record<number, string> = {
  0: "Novice", 1: "Swordman", 2: "Mage", 3: "Archer", 4: "Acolyte", 5: "Merchant", 6: "Thief",
  7: "Knight", 8: "Priest", 9: "Wizard", 10: "Blacksmith", 11: "Hunter", 12: "Assassin", 13: "Knight",
  14: "Crusader", 15: "Monk", 16: "Sage", 17: "Rogue", 18: "Alchemist", 19: "Bard", 20: "Dancer", 21: "Crusader",
  22: "Wedding", 23: "Super Novice", 24: "Gunslinger", 25: "Ninja", 26: "Xmas", 27: "Summer",
  4001: "High Novice", 4002: "High Swordman", 4003: "High Mage", 4004: "High Archer", 4005: "High Acolyte",
  4006: "High Merchant", 4007: "High Thief", 4008: "Lord Knight", 4009: "High Priest", 4010: "High Wizard",
  4011: "Whitesmith", 4012: "Sniper", 4013: "Assassin Cross", 4014: "Lord Knight", 4015: "Paladin",
  4016: "Champion", 4017: "Professor", 4018: "Stalker", 4019: "Creator", 4020: "Clown", 4021: "Gypsy", 4022: "Paladin",
  4023: "Baby Novice", 4024: "Baby Swordman", 4025: "Baby Mage", 4026: "Baby Archer", 4027: "Baby Acolyte",
  4028: "Baby Merchant", 4029: "Baby Thief", 4030: "Baby Knight", 4031: "Baby Priest", 4032: "Baby Wizard",
  4033: "Baby Blacksmith", 4034: "Baby Hunter", 4035: "Baby Assassin", 4036: "Baby Knight", 4037: "Baby Crusader",
  4038: "Baby Monk", 4039: "Baby Sage", 4040: "Baby Rogue", 4041: "Baby Alchemist", 4042: "Baby Bard",
  4043: "Baby Dancer", 4044: "Baby Crusader", 4045: "Super Baby", 4046: "Taekwon", 4047: "Star Gladiator",
  4048: "Star Gladiator", 4049: "Soul Linker",
};

export function jobName(id: number) {
  return JOBS[id] ?? `Job #${id}`;
}

/** Rough class tier for the card accent: novice, 1st, 2nd, transcendent. */
export function jobTier(id: number): "novice" | "first" | "second" | "trans" {
  if (id === 0 || id === 4001 || id === 4023) return "novice";
  if ((id >= 1 && id <= 6) || (id >= 4002 && id <= 4007) || (id >= 4024 && id <= 4029) || id === 4046 || id === 24 || id === 25) return "first";
  if (id >= 4008 && id <= 4022) return "trans";
  return "second";
}

/** Base job (0–23) → artwork in public/classes. 13/21 are the mounted Knight/Crusader. */
const ART: Record<number, string> = {
  0: "novice", 1: "swordman", 2: "mage", 3: "archer", 4: "acolyte", 5: "merchant", 6: "thief",
  7: "knight", 8: "priest", 9: "wizard", 10: "blacksmith", 11: "hunter", 12: "assassin", 13: "knight",
  14: "crusader", 15: "monk", 16: "sage", 17: "rogue", 18: "alchemist", 19: "bard", 20: "dancer", 21: "crusader",
  23: "supernovice",
};

/**
 * Artwork path for a job, or null when we have none (Gunslinger, Ninja, Taekwon line, costumes).
 * Transcendent (4001–4022) and baby (4023–4044) jobs reuse their base job's art.
 */
export function jobArt(id: number): string | null {
  let base = id;
  if (id >= 4001 && id <= 4022) base = id - 4001;
  else if (id >= 4023 && id <= 4044) base = id - 4023;
  else if (id === 4045) base = 23;
  const key = ART[base];
  return key ? `/classes/${key}.png` : null;
}
