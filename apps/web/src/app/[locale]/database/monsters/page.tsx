import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { MOB_SORTS, mobFilterOptions, searchMobs, type MobKind, type MobSort } from "@/modules/database/data";
import { pathWithQuery, requireDatabaseUser } from "@/modules/database/guard";
import { DatabaseTabs, fieldCls, FilterSelect, MobBadges, MobPicture, Pager, stringParams } from "@/modules/database/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[locale]/database/monsters">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "database" });
  return buildMetadata({ locale, path: "/database/monsters", title: t("monstersTitle"), description: t("intro"), noindex: true });
}

const KINDS = ["normal", "boss", "mvp"] as const;

export default async function MonstersPage({ params, searchParams }: PageProps<"/[locale]/database/monsters">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const sp = await searchParams;
  const enabled = await requireDatabaseUser(locale, pathWithQuery("/database/monsters", sp));
  const t = await getTranslations("database");
  const str = stringParams(sp);
  const nf = new Intl.NumberFormat(locale === "th" ? "th-TH" : "en-US");

  const sort = (MOB_SORTS as readonly string[]).includes(str.sort) ? (str.sort as MobSort) : "id";
  const kind: MobKind = (KINDS as readonly string[]).includes(str.kind) ? (str.kind as MobKind) : "";
  const num = (v: string | undefined) => (v && /^\d+$/.test(v) ? Math.min(999, Number(v)) : undefined);
  const [result, options] = enabled
    ? await Promise.all([
        searchMobs({
          q: str.q,
          race: str.race,
          element: str.element,
          size: str.size,
          kind,
          lvMin: num(str.lvMin),
          lvMax: num(str.lvMax),
          sort,
          desc: str.desc === "1",
          page: Number(str.page) || 1,
        }),
        mobFilterOptions(),
      ])
    : [null, null];

  return (
    <section className="mx-auto max-w-6xl px-4 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl text-gilded">{t("title")}</h1>
          <p className="mt-2 text-sm text-muted">{t("intro")}</p>
        </div>
        <DatabaseTabs active="monsters" labels={{ monsters: t("tabs.monsters"), items: t("tabs.items"), world: t("tabs.world") }} />
      </div>

      {!result || !options ? (
        <p className="panel mt-8 p-6 text-sm text-muted">{t("disabled")}</p>
      ) : (
        <>
          <form className="panel mt-8 grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 lg:grid-cols-8">
            <label className="col-span-2 text-sm">
              <span className="text-xs text-faint">{t("search")}</span>
              <input name="q" defaultValue={str.q ?? ""} placeholder={t("mobSearchPlaceholder")} className={fieldCls} />
            </label>
            <FilterSelect name="race" label={t("col.race")} value={str.race} options={options.races} all={t("all")} />
            <FilterSelect name="element" label={t("col.element")} value={str.element} options={options.elements} all={t("all")} />
            <FilterSelect name="size" label={t("col.size")} value={str.size} options={options.sizes} all={t("all")} />
            <label className="text-sm">
              <span className="text-xs text-faint">{t("kind")}</span>
              <select name="kind" defaultValue={kind} className={fieldCls}>
                <option value="">{t("all")}</option>
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(`kinds.${k}`)}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex gap-2 text-sm">
              <label className="flex-1">
                <span className="text-xs text-faint">{t("lvMin")}</span>
                <input type="number" name="lvMin" min={1} max={999} defaultValue={str.lvMin ?? ""} className={fieldCls} />
              </label>
              <label className="flex-1">
                <span className="text-xs text-faint">{t("lvMax")}</span>
                <input type="number" name="lvMax" min={1} max={999} defaultValue={str.lvMax ?? ""} className={fieldCls} />
              </label>
            </div>
            <label className="text-sm">
              <span className="text-xs text-faint">{t("sort")}</span>
              <select name="sort" defaultValue={sort} className={fieldCls}>
                {MOB_SORTS.map((s) => (
                  <option key={s} value={s}>
                    {t(`sorts.${s}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-end gap-2 pb-2 text-sm text-muted">
              <input type="checkbox" name="desc" value="1" defaultChecked={str.desc === "1"} className="accent-gold" />
              {t("descending")}
            </label>
            <div className="col-span-2 flex items-end gap-2 sm:col-span-4 lg:col-span-2 lg:justify-end">
              <Link href="/database/monsters" className="btn-ghost text-sm">
                {t("reset")}
              </Link>
              <button className="btn-gold text-sm">{t("filter")}</button>
            </div>
          </form>

          <p className="mt-4 text-xs text-faint">{t("results", { total: result.total })}</p>

          {result.rows.length === 0 ? (
            <p className="panel mt-3 p-10 text-center text-sm text-muted">{t("empty")}</p>
          ) : (
            <div className="panel mt-3 overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="border-b border-line text-left text-xs text-faint">
                  <tr>
                    <th className="px-3 py-2 font-normal">{t("col.monster")}</th>
                    <th className="px-3 py-2 text-right font-normal">{t("col.lv")}</th>
                    <th className="px-3 py-2 text-right font-normal">{t("col.hp")}</th>
                    <th className="px-3 py-2 font-normal">{t("col.race")}</th>
                    <th className="px-3 py-2 font-normal">{t("col.element")}</th>
                    <th className="px-3 py-2 font-normal">{t("col.size")}</th>
                    <th className="px-3 py-2 text-right font-normal">{t("col.baseExp")}</th>
                    <th className="px-3 py-2 text-right font-normal">{t("col.jobExp")}</th>
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((m) => (
                    <tr key={m.id} className="border-b border-line/50 last:border-0 hover:bg-bg-raised/60">
                      <td className="px-3 py-2">
                        <Link href={`/database/monsters/${m.id}`} className="flex items-center gap-3">
                          <MobPicture mob={m} box={56} />
                          <span>
                            <span className="flex items-center gap-2 font-medium text-text hover:text-gold-bright">
                              {m.name} <MobBadges mob={m} labels={{ mvp: t("mvp"), boss: t("boss") }} />
                            </span>
                            <span className="text-xs text-faint">#{m.id}</span>
                          </span>
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{m.lv}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{nf.format(m.hp)}</td>
                      <td className="px-3 py-2">{m.race}</td>
                      <td className="px-3 py-2">
                        {m.element} {m.elementLv}
                      </td>
                      <td className="px-3 py-2">{m.size}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{nf.format(m.baseExp)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{nf.format(m.jobExp)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <Pager
            pathname="/database/monsters"
            sp={str}
            page={result.page}
            pages={result.pages}
            labels={{ prev: t("prev"), next: t("next"), page: t("page", { page: result.page, pages: result.pages }) }}
          />
        </>
      )}
    </section>
  );
}
