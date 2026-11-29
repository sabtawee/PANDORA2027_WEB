import { z } from "zod";
import { verifyAgentRequest } from "@/modules/sync/auth";
import { ackJob } from "@/modules/sync/service";

export const dynamic = "force-dynamic";

const ackSchema = z.object({
  status: z.enum(["DONE", "FAILED"]),
  error: z.string().max(2000).optional(),
  retry: z.boolean().optional(),
  result: z.record(z.string(), z.unknown()).optional(),
});

/** Sync agent reports the outcome of a job it claimed. */
export async function POST(req: Request, ctx: RouteContext<"/api/sync/jobs/[id]/ack">) {
  const body = await req.text();
  const denied = verifyAgentRequest(req, body);
  if (denied) return denied;

  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }
  const parsed = ackSchema.safeParse(json);
  if (!parsed.success) return Response.json({ error: "bad ack" }, { status: 400 });

  const { id } = await ctx.params;
  const outcome = await ackJob(id, parsed.data);
  if (outcome === "not_found") return Response.json({ error: "not found" }, { status: 404 });
  return Response.json({ ok: true, outcome });
}
