import type { Metadata } from "next";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { jobName } from "@/modules/game-account/jobs";
import { currentWeek, pvpRanking, pvpWeeks } from "@/modules/pvp/service";

export async function generateMetadata({ params }: PageProps<"/[locale]/pvp">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "pvp" });
  return buildMetadata({ locale, path: "/pvp", title: t("title"), description: t("subtitle") });
}

const MEDAL = ["#f1cf7a", "#c9cfd8", "#c08457"];
const DAY = 86_400_000;

export default async function PvpPage({ params, searchParams }: PageProps<"/[locale]/pvp">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const asked = (await searchParams).week;
  const [t, format, known] = await Promise.all([getTranslations("pvp"), getFormatter(), pvpWeeks()]);
  const now = currentWeek();
  const weeks = [now, ...known.filter((w) => w !== now)];
  const week = typeof asked === "string" && weeks.includes(asked) ? asked : now;
  const { matches, rows } = await pvpRanking(week);
  // The dates are Thai days already, so they are shown as they are
  const range = (w: string) => {
    const from = new Date(`${w}T00:00:00Z`);
    return format.dateTimeRange(from, new Date(from.getTime() + 6 * DAY), { day: "numeric", month: "short", timeZone: "UTC" });
  };
  const num = "px-2 py-3 text-right sm:px-3";

  return (
    <section className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-center font-display text-3xl text-gilded sm:text-4xl">{t("title")}</h1>
      <p className="mx-auto mt-3 max-w-xl text-center text-muted">{t("subtitle")}</p>

      <nav aria-label={t("weeks")} className="mt-8 flex flex-wrap justify-center gap-2">
        {weeks.map((w) => (
          <Link
            key={w}
            href={w === now ? "/pvp" : { pathname: "/pvp", query: { week: w } }}
            aria-current={w === week ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-sm ${w === week ? "border-gold text-gold-bright" : "border-line text-muted hover:text-text"}`}
          >
            {w === now ? t("thisWeek") : range(w)}
          </Link>
        ))}
      </nav>

      <div className="panel mt-6 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-medium">{range(week)}</h2>
          <p className="text-xs text-faint">{t("matches", { count: matches })}</p>
        </div>
        {rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-faint">{t("empty")}</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full tabular-nums">
              <thead>
                <tr className="border-b border-line/60 text-sm text-muted">
                  <th scope="col" className="w-12 py-3 text-left font-normal">{t("rank")}</th>
                  <th scope="col" className="px-3 py-3 text-left font-normal">{t("character")}</th>
                  <th scope="col" className={`${num} font-normal`}>{t("points")}</th>
                  <th scope="col" className={`${num} font-normal sm:whitespace-nowrap`}>{t("record")}</th>
                  <th scope="col" className={`${num} hidden font-normal sm:table-cell`}>{t("rate")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {rows.map((r, i) => (
                  <tr key={r.name}>
                    <td className="py-3">
                      <span
                        className="grid h-8 w-8 place-items-center rounded-full text-sm font-semibold"
                        style={i < 3 ? { background: MEDAL[i], color: "#1a1206" } : { border: "1px solid var(--line-strong)" }}
                      >
                        {i + 1}
                      </span>
                    </td>
                    <th scope="row" className="px-3 py-3 text-left font-medium">
                      {r.name}
                      <span className="block text-xs font-normal text-faint">
                        {jobName(r.jobId)} · Lv {r.level}
                      </span>
                    </th>
                    <td className={`${num} text-gold-bright`}>{r.points}</td>
                    <td className={`${num} whitespace-nowrap text-sm`}>
                      {r.wins} / {r.draws} / {r.losses}
                    </td>
                    <td className={`${num} hidden text-sm text-muted sm:table-cell`}>{Math.round((r.wins * 100) / (r.wins + r.draws + r.losses))}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="mt-4 text-center text-xs text-faint">{t("hint")}</p>

      <div className="mt-8 text-center">
        <Link href="/guide/party-pvp" className="btn-gold">
          {t("guide")}
        </Link>
      </div>
    </section>
  );
}
