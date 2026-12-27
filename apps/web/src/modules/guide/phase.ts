import { guideDate, membership } from "./data";

export type Phase = "soon" | "missions" | "claim" | "over";

/** Where the running membership event is right now */
export function membershipPhase(now = Date.now()): Phase {
  if (now < guideDate(membership.begin).getTime()) return "soon";
  if (now < guideDate(membership.reward).getTime()) return "missions";
  return now < guideDate(membership.expire).getTime() ? "claim" : "over";
}
