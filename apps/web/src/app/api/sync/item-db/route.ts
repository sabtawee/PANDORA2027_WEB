import { verifyAgentRequest } from "@/modules/sync/auth";
import { applyItemDbPush, itemDbPushSchema } from "@/modules/item-db/service";

export const dynamic = "force-dynamic";

/** Agent uploads rAthena's item_db (PULL_ITEM_DB) in chunks. */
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
  const parsed = itemDbPushSchema.safeParse(json);
  if (!parsed.success) return Response.json({ error: "bad payload", issues: parsed.error.issues.slice(0, 5) }, { status: 400 });

  return Response.json({ ok: true, ...(await applyItemDbPush(parsed.data)) });
}
