import type { ShopPeriod } from "@/generated/prisma/client";

/** Thai time has no daylight saving: always UTC+7. */
const TH_OFFSET_MS = 7 * 3_600_000;
const DAY = 86_400_000;

export interface PeriodWindow {
  /** Stored on each purchase: "2026-W52", "2026-12" or "once" */
  key: string;
  /** null for ONCE */
  start: Date | null;
  end: Date | null;
}

/**
 * Which sale period `now` falls in. Always computed on the server, so a
 * player's clock (or a request sent just before midnight) can't pick the week.
 * Weeks are ISO weeks: Monday 00:00 → next Monday 00:00, Thai time.
 */
export function periodWindow(period: ShopPeriod, now = new Date()): PeriodWindow {
  if (period === "ONCE") return { key: "once", start: null, end: null };
  // Shift into Thai time and read the date with the UTC getters.
  const th = new Date(now.getTime() + TH_OFFSET_MS);
  const y = th.getUTCFullYear();
  const m = th.getUTCMonth();
  const d = th.getUTCDate();

  if (period === "MONTHLY") {
    return {
      key: `${y}-${String(m + 1).padStart(2, "0")}`,
      start: new Date(Date.UTC(y, m, 1) - TH_OFFSET_MS),
      end: new Date(Date.UTC(y, m + 1, 1) - TH_OFFSET_MS),
    };
  }

  const dow = (th.getUTCDay() + 6) % 7; // Monday = 0
  const mondayUtc = Date.UTC(y, m, d) - dow * DAY;
  // ISO week-year is the year of that week's Thursday.
  const thursday = new Date(mondayUtc + 3 * DAY);
  const isoYear = thursday.getUTCFullYear();
  const week = Math.floor((thursday.getTime() - Date.UTC(isoYear, 0, 1)) / (7 * DAY)) + 1;
  return {
    key: `${isoYear}-W${String(week).padStart(2, "0")}`,
    start: new Date(mondayUtc - TH_OFFSET_MS),
    end: new Date(mondayUtc + 7 * DAY - TH_OFFSET_MS),
  };
}
