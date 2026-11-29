import { adminHasRole } from "@/core/admin/roles";
import { getCurrentAdmin } from "@/core/admin/session";
import { readPrivateImage } from "@/core/media/private";

/** Top-up slips: staff only, never cached by shared caches. */
export async function GET(_req: Request, ctx: RouteContext<"/admin/slips/[...key]">) {
  const admin = await getCurrentAdmin();
  if (!admin || admin.mustChangePassword || !adminHasRole(admin.role, "ADMIN")) return new Response("Not found", { status: 404 });
  const { key } = await ctx.params;
  const file = await readPrivateImage(key.join("/"));
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file.body), {
    headers: { "Content-Type": file.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
