import type { Metadata } from "next";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { warSeasons } from "@/modules/war/service";

export async function generateMetadata({ params }: PageProps<"/[locale]/war">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "war" });
  return buildMetadata({ locale, path: "/war", title: t("title"), description: t("subtitle") });
}

const MEDAL = ["#f1cf7a", "#c9cfd8", "#c08457"];

export default async function WarPage({ params, searchParams }: PageProps<"/[locale]/war">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const asked = (await searchParams).season;
  const [t, format, seasons] = await Promise.all([getTranslations("war"), getFormatter(), warSeasons()]);
  const season = seasons.find((s) => String(s.id) === asked) ?? seasons[0];
  const champions = seasons.filter((s) => s.finished && s.rows.length > 0);
  // The dates are Thai days already, so they are shown as they are
  const range = (from: string, to: string) =>
    format.dateTimeRange(new Date(`${from}T00:00:00Z`), new Date(`${to}T00:00:00Z`), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const num = "px-2 py-3 text-right sm:px-3";

  return (
    <section className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-center font-display text-3xl text-gilded sm:text-4xl">{t("title")}</h1>
      <p className="mx-auto mt-3 max-w-xl text-center text-muted">{t("subtitle")}</p>

      {seasons.length > 1 && (
        <nav aria-label={t("seasons")} className="mt-8 flex flex-wrap justify-center gap-2">
          {seasons.map((s) => (
            <Link
              key={s.id}
              href={s === seasons[0] ? "/war" : { pathname: "/war", query: { season: s.id } }}
              aria-current={s === season ? "page" : undefined}
              className={`rounded-full border px-4 py-1.5 text-sm ${s === season ? "border-gold text-gold-bright" : "border-line text-muted hover:text-text"}`}
            >
              {t("season", { id: s.id })}
            </Link>
          ))}
        </nav>
      )}

      <div className="panel mt-6 p-5">
        {season && (
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-medium">
              {t("season", { id: season.id })}
              <span className="ml-2 text-sm font-normal text-muted">{range(season.startsOn, season.endsOn)}</span>
            </h2>
            <p className="text-xs text-faint">
              {season.finished ? t("finished") : t("running")} · {t("rounds", { count: season.rounds })}
            </p>
          </div>
        )}
        {!season || season.rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-faint">{season ? t("empty") : t("none")}</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full tabular-nums">
              <thead>
                <tr className="border-b border-line/60 text-sm text-muted">
                  <th scope="col" className="w-12 py-3 text-left font-normal">{t("rank")}</th>
                  <th scope="col" className="px-3 py-3 text-left font-normal">{t("guild")}</th>
                  <th scope="col" className={`${num} font-normal`}>{t("points")}</th>
                  <th scope="col" className={`${num} font-normal`}>{t("ends")}</th>
                  <th scope="col" className={`${num} hidden font-normal sm:table-cell`}>{t("holds")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {season.rows.map((r, i) => (
                  <tr key={i}>
                    <td className="py-3">
                      <span
                        className="grid h-8 w-8 place-items-center rounded-full text-sm font-semibold"
                        style={i < 3 ? { background: MEDAL[i], color: "#1a1206" } : { border: "1px solid var(--line-strong)" }}
                      >
                        {i + 1}
                      </span>
                    </td>
                    <th scope="row" className="px-3 py-3 text-left font-medium">{r.guild}</th>
                    <td className={`${num} text-gold-bright`}>{r.points}</td>
                    <td className={`${num} text-sm`}>{r.ends}</td>
                    <td className={`${num} hidden text-sm text-muted sm:table-cell`}>{r.holds}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="mt-4 text-center text-xs text-faint">{t("hint")}</p>

      <h2 className="mt-12 text-center font-display text-2xl text-gilded">{t("hall")}</h2>
      {champions.length === 0 ? (
        <p className="mt-4 text-center text-sm text-faint">{t("noChampion")}</p>
      ) : (
        <ul className="panel mt-5 divide-y divide-line/60 px-5">
          {champions.map((s) => (
            <li key={s.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-4">
              <span className="text-sm text-muted">{t("season", { id: s.id })}</span>
              <span className="font-medium text-gold-bright">{s.rows[0].guild}</span>
              <span className="text-sm tabular-nums text-muted">{t("pointsOf", { count: s.rows[0].points })}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
