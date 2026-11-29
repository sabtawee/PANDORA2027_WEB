import { clientIp, verifyAgentRequest } from "@/modules/sync/auth";
import { runMarketMaintenance } from "@/modules/market/service";
import { claimJobs, parseTypes, recordAgentHeartbeat } from "@/modules/sync/service";

export const dynamic = "force-dynamic";

/** Sync agent polls this: GET /api/sync/jobs?types=CREATE_GAME_ACCOUNT&limit=10 */
export async function GET(req: Request) {
  const denied = verifyAgentRequest(req, "");
  if (denied) return denied;

  await recordAgentHeartbeat(clientIp(req)).catch(() => {});
  // Seller payouts / expiry run off the agent heartbeat (at most once a minute).
  await runMarketMaintenance().catch((err) => console.error("[market] maintenance failed", err));
  const sp = new URL(req.url).searchParams;
  const limit = Math.min(Math.max(Number(sp.get("limit")) || 10, 1), 50);
  const jobs = await claimJobs(parseTypes(sp.get("types")), limit);
  return Response.json({ jobs });
}
