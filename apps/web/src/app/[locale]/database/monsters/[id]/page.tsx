import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { getSetting } from "@/core/settings";
import { getMob, type MobDrop } from "@/modules/database/data";
import { requireDatabaseUser } from "@/modules/database/guard";
import { DatabaseTabs, delayText, ItemIcon, MapPicture, MobBadges, MobPicture, rateText } from "@/modules/database/ui";
import { WORLD_SKIP } from "@/modules/database/world-layout";
import { getItemInfos, itemImageUrl } from "@/modules/items/catalog";

export const dynamic = "force-dynamic";

const parseId = (raw: string) => (/^\d{1,6}$/.test(raw) ? Number(raw) : null);

export async function generateMetadata({ params }: PageProps<"/[locale]/database/monsters/[id]">): Promise<Metadata> {
  const { locale, id } = await params;
  const t = await getTranslations({ locale: locale as Locale, namespace: "database" });
  return buildMetadata({ locale: locale as Locale, path: `/database/monsters/${id}`, title: t("monstersTitle"), description: t("intro"), noindex: true });
}

export default async function MonsterPage({ params }: PageProps<"/[locale]/database/monsters/[id]">) {
  const { locale: l, id: rawId } = await params;
  const locale = l as Locale;
  setRequestLocale(locale);
  const enabled = await requireDatabaseUser(locale, `/database/monsters/${rawId}`);
  const t = await getTranslations("database");
  const id = parseId(rawId);
  const [mob, worldOff] = await Promise.all([enabled && id !== null ? getMob(id) : null, getSetting("worldmap.disabled").then((l) => new Set(l))]);
  if (enabled && !mob) notFound();

  const nf = new Intl.NumberFormat(locale === "th" ? "th-TH" : "en-US");
  const items = mob ? await getItemInfos([...mob.drops, ...mob.mvpDrops].map((d) => d.id)) : new Map();
  const time = { instant: t("time.instant"), h: t("time.h"), min: t("time.min"), s: t("time.s") };

  const stats: [string, string | number][] = mob
    ? [
        [t("stat.hp"), nf.format(mob.hp)],
        [t("stat.sp"), nf.format(mob.sp)],
        [t("stat.atk"), `${nf.format(mob.atk1)} – ${nf.format(mob.atk2)}`],
        [t("stat.def"), mob.def],
        [t("stat.mdef"), mob.mdef],
        [t("stat.baseExp"), nf.format(mob.baseExp)],
        [t("stat.jobExp"), nf.format(mob.jobExp)],
        ...(mob.mvpExp ? ([[t("stat.mvpExp"), nf.format(mob.mvpExp)]] as [string, string][]) : []),
        [t("stat.range"), mob.range],
        [t("stat.skillRange"), mob.skillRange],
        [t("stat.chaseRange"), mob.chaseRange],
        [t("stat.walkSpeed"), mob.walkSpeed],
        [t("stat.attackDelay"), `${nf.format(mob.attackDelay)} ms`],
        [t("stat.attackMotion"), `${nf.format(mob.attackMotion)} ms`],
        [t("stat.damageMotion"), `${nf.format(mob.damageMotion)} ms`],
      ]
    : [];

  const dropList = (drops: MobDrop[], title: string) => (
    <section className="panel p-5">
      <h2 className="font-display text-lg text-gilded">{title}</h2>
      {drops.length === 0 ? (
        <p className="mt-3 text-sm text-muted">{t("noDrops")}</p>
      ) : (
        <ul className="mt-3 divide-y divide-line/50">
          {drops.map((d, i) => {
            const info = items.get(d.id);
            const name = info ? `${info.name}${info.slots ? ` [${info.slots}]` : ""}` : `#${d.id}`;
            return (
              <li key={`${d.id}-${i}`} className="flex items-center gap-3 py-2 text-sm">
                <ItemIcon src={info?.icon ? itemImageUrl("icon", info.icon) : null} name={name} />
                <Link href={`/database/items/${d.id}`} className="min-w-0 flex-1 truncate hover:text-gold-bright">
                  {name}
                </Link>
                {d.noSteal && <span className="text-[10px] text-faint" title={t("noSteal")}>🔒</span>}
                <span className="tabular-nums text-gold">{rateText(d.rate)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  return (
    <section className="mx-auto max-w-6xl px-4 py-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link href="/database/monsters" className="text-sm text-muted hover:text-text">
          ← {t("backMonsters")}
        </Link>
        <DatabaseTabs active="monsters" labels={{ monsters: t("tabs.monsters"), items: t("tabs.items"), world: t("tabs.world") }} />
      </div>

      {!mob ? (
        <p className="panel mt-8 p-6 text-sm text-muted">{t("disabled")}</p>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[320px_1fr]">
          <aside className="space-y-6">
            <div className="panel flex flex-col items-center p-6 text-center">
              <MobPicture mob={mob} box={240} />
              <h1 className="mt-4 flex items-center gap-2 font-display text-2xl text-gilded">
                {mob.name} <MobBadges mob={mob} labels={{ mvp: t("mvp"), boss: t("boss") }} />
              </h1>
              <p className="mt-1 text-xs text-faint">
                #{mob.id} · {mob.aegis}
              </p>
              <dl className="mt-5 grid w-full grid-cols-2 gap-2 text-left text-sm">
                {(
                  [
                    [t("col.lv"), mob.lv],
                    [t("col.race"), mob.race],
                    [t("col.element"), `${mob.element} ${mob.elementLv}`],
                    [t("col.size"), mob.size],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k} className="rounded-lg bg-bg-sunken px-3 py-2">
                    <dt className="text-[11px] text-faint">{k}</dt>
                    <dd className="font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <section className="panel p-5">
              <h2 className="font-display text-lg text-gilded">{t("attributes")}</h2>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
                {(["str", "agi", "vit", "int", "dex", "luk"] as const).map((k) => (
                  <div key={k} className="rounded-lg bg-bg-sunken py-2">
                    <dt className="text-[11px] uppercase text-faint">{k}</dt>
                    <dd className="font-medium tabular-nums">{mob[k]}</dd>
                  </div>
                ))}
              </dl>
              {(mob.modes.length > 0 || mob.raceGroups?.length) && (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {[...mob.modes, ...(mob.raceGroups ?? [])].map((m) => (
                    <span key={m} className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted">
                      {m}
                    </span>
                  ))}
                </div>
              )}
            </section>
          </aside>

          <div className="space-y-6">
            <section className="panel p-5">
              <h2 className="font-display text-lg text-gilded">{t("stats")}</h2>
              <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
                {stats.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3 border-b border-line/40 py-1">
                    <dt className="text-muted">{k}</dt>
                    <dd className="tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <div className="grid gap-6 md:grid-cols-2">
              {dropList(mob.drops, t("drops"))}
              {mob.mvpDrops.length > 0 ? dropList(mob.mvpDrops, t("mvpDrops")) : spawnList()}
            </div>
            {mob.mvpDrops.length > 0 && spawnList()}
            <p className="text-xs text-faint">{t("rateNote")}</p>
          </div>
        </div>
      )}
    </section>
  );

  function spawnList() {
    if (!mob) return null;
    return (
      <section className="panel p-5">
        <h2 className="font-display text-lg text-gilded">{t("spawns")}</h2>
        {mob.spawns.length === 0 ? (
          <p className="mt-3 text-sm text-muted">{t("noSpawns")}</p>
        ) : (
          <table className="mt-3 w-full text-sm">
            <thead className="text-left text-xs text-faint">
              <tr>
                <th className="py-1 font-normal">{t("map")}</th>
                <th className="whitespace-nowrap py-1 pl-2 text-right font-normal">{t("count")}</th>
                <th className="whitespace-nowrap py-1 pl-2 text-right font-normal">{t("respawn")}</th>
              </tr>
            </thead>
            <tbody>
              {mob.spawns.map((s) => (
                <tr key={s.map} className="border-t border-line/40">
                  <td className="py-2">
                    <div className="flex items-center gap-3">
                      <MapPicture map={s.map} img={s.img} />
                      <span className="min-w-0">
                        <span className="block font-medium">{s.mapName ?? s.map}</span>
                        {s.mapName && <span className="block text-xs text-faint">{s.map}</span>}
                        {!WORLD_SKIP.test(s.map) && !worldOff.has(s.map) && (
                          <Link href={`/database/world?map=${encodeURIComponent(s.map)}`} className="text-xs text-gold hover:text-gold-bright">
                            🗺 {t("world.viewOnMap")}
                          </Link>
                        )}
                      </span>
                    </div>
                  </td>
                  <td className="py-2 text-right tabular-nums">{s.count}</td>
                  <td className="whitespace-nowrap py-2 pl-2 text-right text-muted">{delayText(s.delay, time)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    );
  }
}
