import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { getDroppedBy } from "@/modules/database/data";
import { requireDatabaseUser } from "@/modules/database/guard";
import { DatabaseTabs, ItemIcon, MobBadges, MobPicture, rateText } from "@/modules/database/ui";
import { getItemInfos, itemImageUrl } from "@/modules/items/catalog";
import { ColoredLine } from "@/modules/items/ItemBrowser";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[locale]/database/items/[id]">): Promise<Metadata> {
  const { locale, id } = await params;
  const t = await getTranslations({ locale: locale as Locale, namespace: "database" });
  return buildMetadata({ locale: locale as Locale, path: `/database/items/${id}`, title: t("itemsTitle"), description: t("intro"), noindex: true });
}

export default async function ItemPage({ params }: PageProps<"/[locale]/database/items/[id]">) {
  const { locale: l, id: rawId } = await params;
  const locale = l as Locale;
  setRequestLocale(locale);
  const enabled = await requireDatabaseUser(locale, `/database/items/${rawId}`);
  const t = await getTranslations("database");
  const id = /^\d{1,7}$/.test(rawId) ? Number(rawId) : null;
  const item = enabled && id !== null ? ((await getItemInfos([id])).get(id) ?? null) : null;
  if (enabled && !item) notFound();
  const desc = (locale === "th" && item?.th) || item?.desc;
  const droppedBy = item && id !== null ? await getDroppedBy(id) : [];
  const nf = new Intl.NumberFormat(locale === "th" ? "th-TH" : "en-US", { maximumFractionDigits: 1 });

  const stats: [string, string | number][] = item
    ? (
        [
          [t("col.type"), [item.type, item.subType].filter(Boolean).join(" · ")],
          [t("item.weight"), nf.format(item.weight / 10)],
          item.atk !== undefined && [t("item.atk"), item.atk],
          item.matk !== undefined && [t("item.matk"), item.matk],
          item.def !== undefined && [t("item.def"), item.def],
          item.range !== undefined && [t("item.range"), item.range],
          item.wLv !== undefined && [t("item.weaponLevel"), item.wLv],
          item.aLv !== undefined && [t("item.armorLevel"), item.aLv],
          item.eLv !== undefined && [t("item.equipLevel"), item.eLv],
          item.slots > 0 && [t("col.slots"), item.slots],
          item.refine !== undefined && [t("item.refine"), item.refine ? t("yes") : t("no")],
          item.loc?.length && [t("item.location"), item.loc.join(", ")],
        ] as ([string, string | number] | false | undefined | 0)[]
      ).filter((x): x is [string, string | number] => Array.isArray(x))
    : [];

  return (
    <section className="mx-auto max-w-6xl px-4 py-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link href="/database/items" className="text-sm text-muted hover:text-text">
          ← {t("backItems")}
        </Link>
        <DatabaseTabs active="items" labels={{ monsters: t("tabs.monsters"), items: t("tabs.items"), world: t("tabs.world") }} />
      </div>

      {!item ? (
        <p className="panel mt-8 p-6 text-sm text-muted">{t("disabled")}</p>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_380px]">
          <div className="space-y-6">
            <article className="panel overflow-hidden">
              <header className="flex items-center gap-4 border-b border-line p-5">
                <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-bg-sunken">
                  <ItemIcon src={item.icon ? itemImageUrl("icon", item.icon) : null} name={item.name} size={32} />
                </span>
                <div className="min-w-0">
                  <h1 className="font-display text-2xl text-gilded">
                    {item.name}
                    {item.slots > 0 && <span className="text-muted"> [{item.slots}]</span>}
                  </h1>
                  <p className="text-xs text-faint">#{id}</p>
                </div>
              </header>
              <div className="grid gap-5 p-5 sm:grid-cols-[auto_1fr]">
                {item.big && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={itemImageUrl("collection", item.big)}
                    alt={item.name}
                    className="mx-auto h-auto max-w-[150px] self-start rounded-lg bg-bg-sunken p-2 [image-rendering:pixelated]"
                  />
                )}
                <div className="text-sm leading-relaxed">
                  {desc?.length ? (
                    desc.map((line, i) => (
                      <p key={i} className="min-h-[1em]">
                        <ColoredLine line={line} />
                      </p>
                    ))
                  ) : (
                    <p className="text-muted">{t("item.noDesc")}</p>
                  )}
                </div>
              </div>
            </article>

            <section className="panel p-5">
              <h2 className="font-display text-lg text-gilded">{t("stats")}</h2>
              <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                {stats.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3 border-b border-line/40 py-1">
                    <dt className="text-muted">{k}</dt>
                    <dd className="text-right tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>

          <aside>
            <section className="panel p-5">
              <h2 className="font-display text-lg text-gilded">{t("item.droppedBy")}</h2>
              {droppedBy.length === 0 ? (
                <p className="mt-3 text-sm text-muted">{t("item.noDroppers")}</p>
              ) : (
                <ul className="mt-3 divide-y divide-line/50">
                  {droppedBy.map(({ mob, rate, mvp }, i) => (
                    <li key={`${mob.id}-${i}`}>
                      <Link href={`/database/monsters/${mob.id}`} className="flex items-center gap-3 py-2 text-sm hover:text-gold-bright">
                        <MobPicture mob={mob} box={48} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2 truncate">
                            {mob.name} <MobBadges mob={mob} labels={{ mvp: t("mvp"), boss: t("boss") }} />
                          </span>
                          <span className="text-xs text-faint">
                            {t("col.lv")} {mob.lv}
                            {mvp && ` · ${t("mvpDrops")}`}
                          </span>
                        </span>
                        <span className="tabular-nums text-gold">{rateText(rate)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-4 text-xs text-faint">{t("rateNote")}</p>
            </section>
          </aside>
        </div>
      )}
    </section>
  );
}
