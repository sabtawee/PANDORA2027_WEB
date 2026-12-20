import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { getSetting } from "@/core/settings";
import { getWorldSections, type WorldMap as WorldMapData } from "@/modules/database/data";
import { pathWithQuery, requireDatabaseUser } from "@/modules/database/guard";
import { DatabaseTabs } from "@/modules/database/ui";
import { WorldMap } from "@/modules/database/WorldMap";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[locale]/database/world">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "database" });
  return buildMetadata({ locale, path: "/database/world", title: t("worldTitle"), description: t("world.intro"), noindex: true });
}

export default async function WorldPage({ params, searchParams }: PageProps<"/[locale]/database/world">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const sp = await searchParams;
  const enabled = await requireDatabaseUser(locale, pathWithQuery("/database/world", sp));
  const t = await getTranslations("database");

  let content: React.ReactNode = <p className="panel mt-8 p-6 text-sm text-muted">{t("disabled")}</p>;
  if (enabled) {
    const [{ tiles, groups, others }, disabledList] = await Promise.all([getWorldSections(), getSetting("worldmap.disabled")]);
    // Switched-off maps stay on the board (greyed out) but carry no monster data.
    const disabled = new Set(disabledList);
    const shown = <T extends WorldMapData>(m: T): T => (disabled.has(m.map) ? { ...m, mobs: [], off: true } : m);
    const initial = typeof sp.map === "string" ? sp.map.toLowerCase() : undefined;
    content = (
      <WorldMap
        tiles={tiles.map(shown)}
        groups={groups.map((g) => ({ name: g.name, maps: g.maps.map(shown) }))}
        others={others.filter((m) => !disabled.has(m.map))}
        initial={initial}
        labels={{
          search: t("search"),
          placeholder: t("world.placeholder"),
          showMvp: t("world.showMvp"),
          showBoss: t("world.showBoss"),
          matches: t.raw("world.matches") as string,
          dungeons: t("world.dungeons"),
          others: t("world.others"),
          noMobs: t("world.noMobs"),
          pick: t("world.pick"),
          off: t("world.off"),
          more: t.raw("world.more") as string,
          monsters: t("col.monster"),
          count: t("count"),
          respawn: t("respawn"),
          mvp: t("mvp"),
          boss: t("boss"),
          openMonster: t("world.openMonster"),
          time: { instant: t("time.instant"), h: t("time.h"), min: t("time.min"), s: t("time.s") },
        }}
      />
    );
  }

  return (
    <section className="mx-auto max-w-7xl px-4 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl text-gilded">{t("worldTitle")}</h1>
          <p className="mt-2 text-sm text-muted">{t("world.intro")}</p>
        </div>
        <DatabaseTabs active="world" labels={{ monsters: t("tabs.monsters"), items: t("tabs.items"), world: t("tabs.world") }} />
      </div>
      {content}
    </section>
  );
}
