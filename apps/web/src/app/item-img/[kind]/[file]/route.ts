import { readFile } from "node:fs/promises";
import path from "node:path";
import { itemAssetDir } from "@/modules/items/catalog";

const KINDS = new Set(["icon", "collection", "mob", "map"]);
const FILE_RE = /^[0-9a-f]{16}\.png$/;

/** Item icons / collection pictures monster pictures and minimaps (mob/, map/, from mobs:build) from ITEM_ASSET_DIR. Names are content keys, so they cache for a long time. */
export async function GET(_req: Request, ctx: RouteContext<"/item-img/[kind]/[file]">) {
  const { kind, file } = await ctx.params;
  if (!KINDS.has(kind) || !FILE_RE.test(file)) return new Response("Not found", { status: 404 });
  try {
    const body = await readFile(path.join(itemAssetDir(), kind, file));
    return new Response(new Uint8Array(body), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=2592000",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
