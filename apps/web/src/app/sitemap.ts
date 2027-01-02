import type { MetadataRoute } from "next";
import { routing } from "@/core/i18n/routing";
import { languageAlternates, localeUrl } from "@/core/seo";
import { allPublishedSlugs, newsEnabled } from "@/modules/news/service";

export const revalidate = 3600;

const PUBLIC_PATHS = [
  { path: "", priority: 1, changeFrequency: "daily" as const },
  { path: "/guide", priority: 0.7, changeFrequency: "weekly" as const },
  { path: "/guide/job-change", priority: 0.7, changeFrequency: "weekly" as const },
  { path: "/guide/job-change-2", priority: 0.7, changeFrequency: "weekly" as const },
  { path: "/guide/card-collection", priority: 0.7, changeFrequency: "weekly" as const },
  { path: "/guide/rune", priority: 0.7, changeFrequency: "weekly" as const },
  { path: "/guide/enchant-grade", priority: 0.7, changeFrequency: "weekly" as const },
  { path: "/guide/laphine-upgrade", priority: 0.7, changeFrequency: "weekly" as const },
  { path: "/guide/item-reform", priority: 0.7, changeFrequency: "weekly" as const },
  { path: "/guide/party-bonus", priority: 0.7, changeFrequency: "weekly" as const },
  { path: "/guide/party-pvp", priority: 0.7, changeFrequency: "weekly" as const },
  { path: "/guide/titles", priority: 0.7, changeFrequency: "weekly" as const },
  { path: "/guide/kafra-membership", priority: 0.7, changeFrequency: "weekly" as const },
  { path: "/pvp", priority: 0.5, changeFrequency: "daily" as const },
  { path: "/war", priority: 0.6, changeFrequency: "weekly" as const },
  { path: "/leaderboard", priority: 0.5, changeFrequency: "daily" as const },
  { path: "/terms", priority: 0.2, changeFrequency: "weekly" as const },
  { path: "/privacy", priority: 0.2, changeFrequency: "weekly" as const },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: { path: string; priority: number; changeFrequency: "daily" | "weekly"; lastModified?: Date }[] = [...PUBLIC_PATHS];
  if (await newsEnabled()) {
    pages.push({ path: "/news", priority: 0.8, changeFrequency: "daily" });
    for (const p of await allPublishedSlugs()) {
      pages.push({ path: `/news/${p.slug}`, priority: 0.6, changeFrequency: "weekly", lastModified: p.updatedAt });
    }
  }

  return pages.flatMap(({ path, priority, changeFrequency, lastModified }) =>
    routing.locales.map((locale) => ({
      url: localeUrl(locale, path),
      lastModified: lastModified ?? new Date(),
      changeFrequency,
      priority,
      alternates: { languages: languageAlternates(path) },
    })),
  );
}
