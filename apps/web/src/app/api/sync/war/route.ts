import { verifyAgentRequest } from "@/modules/sync/auth";
import { applyWarSeasons, warPushSchema } from "@/modules/war/service";

export const dynamic = "force-dynamic";

/** Agent pushes the War season ranking. */
export async function POST(req: Request) {
  const body = await req.text();
  const denied = verifyAgentRequest(req, body);
  if (denied) return denied;

  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }
  const parsed = warPushSchema.safeParse(json);
  if (!parsed.success) return Response.json({ error: "bad payload", issues: parsed.error.issues.slice(0, 5) }, { status: 400 });

  return Response.json({ ok: true, ...(await applyWarSeasons(parsed.data.seasons)) });
}
