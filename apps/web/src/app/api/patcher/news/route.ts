import { pickLocale } from "@/core/i18n/localized";
import { SITE_URL } from "@/core/seo";
import { listPublishedNews, newsEnabled } from "@/modules/news/service";

export const dynamic = "force-dynamic";

/** The 3 newest posts for "Pandora Patcher.exe", one per line: date, title, link (tab separated). */
export async function GET() {
  const { posts } = (await newsEnabled()) ? await listPublishedNews({ pageSize: 3 }) : { posts: [] };
  const date = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "2-digit", timeZone: "Asia/Bangkok" });
  const lines = posts.map((p) =>
    [p.publishedAt ? date.format(p.publishedAt) : "", pickLocale(p.title, "th").replace(/\s+/g, " ").trim(), `${SITE_URL}/th/news/${encodeURIComponent(p.slug)}`].join("\t"),
  );
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=60" } });
}
