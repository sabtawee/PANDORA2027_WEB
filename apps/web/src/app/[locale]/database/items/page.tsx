import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { ITEM_SORTS, itemFilterOptions, searchItems, type ItemSort } from "@/modules/database/data";
import { pathWithQuery, requireDatabaseUser } from "@/modules/database/guard";
import { DatabaseTabs, fieldCls, FilterSelect, ItemIcon, Pager, stringParams } from "@/modules/database/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[locale]/database/items">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "database" });
  return buildMetadata({ locale, path: "/database/items", title: t("itemsTitle"), description: t("intro"), noindex: true });
}

export default async function ItemsPage({ params, searchParams }: PageProps<"/[locale]/database/items">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const sp = await searchParams;
  const enabled = await requireDatabaseUser(locale, pathWithQuery("/database/items", sp));
  const t = await getTranslations("database");
  const str = stringParams(sp);

  const sort = (ITEM_SORTS as readonly string[]).includes(str.sort) ? (str.sort as ItemSort) : "id";
  const slots = /^[0-4]$/.test(str.slots ?? "") ? Number(str.slots) : undefined;
  const [result, options] = enabled
    ? await Promise.all([
        searchItems({
          q: str.q,
          type: str.type,
          subType: str.subType,
          slots,
          dropped: str.dropped === "1",
          sort,
          desc: str.desc === "1",
          page: Number(str.page) || 1,
        }),
        itemFilterOptions(),
      ])
    : [null, null];
  const subTypes = options && str.type ? (options.subTypes[str.type] ?? []) : [];

  return (
    <section className="mx-auto max-w-6xl px-4 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl text-gilded">{t("title")}</h1>
          <p className="mt-2 text-sm text-muted">{t("intro")}</p>
        </div>
        <DatabaseTabs active="items" labels={{ monsters: t("tabs.monsters"), items: t("tabs.items"), world: t("tabs.world") }} />
      </div>

      {!result || !options ? (
        <p className="panel mt-8 p-6 text-sm text-muted">{t("disabled")}</p>
      ) : (
        <>
          <form className="panel mt-8 grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 lg:grid-cols-8">
            <label className="col-span-2 text-sm">
              <span className="text-xs text-faint">{t("search")}</span>
              <input name="q" defaultValue={str.q ?? ""} placeholder={t("itemSearchPlaceholder")} className={fieldCls} />
            </label>
            <FilterSelect name="type" label={t("col.type")} value={str.type} options={options.types} all={t("all")} />
            {subTypes.length > 0 ? (
              <FilterSelect name="subType" label={t("col.subType")} value={str.subType} options={subTypes} all={t("all")} />
            ) : (
              <label className="text-sm">
                <span className="text-xs text-faint">{t("col.subType")}</span>
                <select disabled className={`${fieldCls} opacity-50`} title={t("subTypeHint")}>
                  <option>{t("all")}</option>
                </select>
              </label>
            )}
            <label className="text-sm">
              <span className="text-xs text-faint">{t("col.slots")}</span>
              <select name="slots" defaultValue={slots === undefined ? "" : String(slots)} className={fieldCls}>
                <option value="">{t("all")}</option>
                {[0, 1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="text-xs text-faint">{t("sort")}</span>
              <select name="sort" defaultValue={sort} className={fieldCls}>
                {ITEM_SORTS.map((s) => (
                  <option key={s} value={s}>
                    {t(`sorts.${s}`)}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-col justify-end gap-1 pb-1 text-sm text-muted">
              <label className="flex items-center gap-2">
                <input type="checkbox" name="desc" value="1" defaultChecked={str.desc === "1"} className="accent-gold" />
                {t("descending")}
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="dropped" value="1" defaultChecked={str.dropped === "1"} className="accent-gold" />
                {t("droppedOnly")}
              </label>
            </div>
            <div className="col-span-2 flex items-end gap-2 sm:col-span-4 lg:col-span-8 lg:justify-end">
              <Link href="/database/items" className="btn-ghost text-sm">
                {t("reset")}
              </Link>
              <button className="btn-gold text-sm">{t("filter")}</button>
            </div>
          </form>

          <p className="mt-4 text-xs text-faint">{t("results", { total: result.total })}</p>

          {result.rows.length === 0 ? (
            <p className="panel mt-3 p-10 text-center text-sm text-muted">{t("empty")}</p>
          ) : (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {result.rows.map((it) => (
                <li key={it.id}>
                  <Link
                    href={`/database/items/${it.id}`}
                    className="panel flex items-center gap-3 px-3 py-2.5 text-sm transition hover:border-gold/50"
                  >
                    <ItemIcon src={it.icon} name={it.name} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-text">
                        {it.name}
                        {it.slots > 0 && <span className="text-muted"> [{it.slots}]</span>}
                      </span>
                      <span className="block truncate text-xs text-faint">
                        #{it.id} · {[it.type, it.subType].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <Pager
            pathname="/database/items"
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
