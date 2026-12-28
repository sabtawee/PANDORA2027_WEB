import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { guideContent } from "@/modules/guide/content";
import { boxContent, getMissions, guideDate, guideItem, membership as km, type GuideReward, type MissionTab } from "@/modules/guide/data";
import { membershipPhase } from "@/modules/guide/phase";
import { FaqList, GuideHero, ItemPicture, Points, Section, Steps } from "@/modules/guide/ui";

// The event status changes with the date
export const revalidate = 3600;

const TABS: MissionTab[] = ["daily", "weekly", "season"];

export async function generateMetadata({ params }: PageProps<"/[locale]/guide/kafra-membership">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const { membership } = guideContent(locale);
  return buildMetadata({ locale, path: "/guide/kafra-membership", title: membership.title, description: membership.subtitle });
}

export default async function KafraMembershipGuide({ params }: PageProps<"/[locale]/guide/kafra-membership">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const { membership: t, common } = guideContent(locale);
  const num = new Intl.NumberFormat("en-US");
  const date = new Intl.DateTimeFormat(locale === "th" ? "th-TH" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
  const phase = membershipPhase();
  const levels = Array.from({ length: km.maxLevel }, (_, i) => i + 1);

  const reward = (list: GuideReward[], level: number) => {
    const r = list.find((x) => x.level === level);
    if (!r) return <span className="text-faint">–</span>;
    const inside = boxContent(r.item);
    return (
      <span data-item={r.item} tabIndex={0} className="flex w-fit items-center gap-3">
        <ItemPicture id={r.item} size={36} />
        <span>
          {guideItem(r.item).name} <span className="whitespace-nowrap text-gold">× {r.amount}</span>
          {inside && (
            <span data-item={inside} tabIndex={0} className="block text-xs text-muted">
              {t.inside} {guideItem(inside).name}
            </span>
          )}
        </span>
      </span>
    );
  };

  return (
    <article className="mx-auto max-w-5xl px-4 py-12">
      <GuideHero back={common.back} icon="/guide/ui/membership.png" title={t.title} subtitle={t.subtitle}>
        <div className="panel mt-6 p-5">
          <p className={`font-medium ${phase === "missions" ? "text-success" : "text-gold-bright"}`}>{t.phase[phase]}</p>
          <dl className="mt-3 grid gap-4 text-sm sm:grid-cols-3">
            {(["begin", "reward", "expire"] as const).map((k) => (
              <div key={k}>
                <dt className="text-muted">{t.dates[k]}</dt>
                <dd className="mt-0.5">{date.format(guideDate(km[k]))}</dd>
              </div>
            ))}
          </dl>
        </div>
      </GuideHero>

      <Section title={common.steps}>
        <Steps steps={t.steps} />
      </Section>
      <Section title={common.rules}>
        <Points list={t.rules} />
      </Section>
      <Section title={t.tips}>
        <Points list={t.tipList} />
      </Section>

      <Section title={t.missions}>
        <div className="space-y-8">
          {TABS.map((tab) => (
            <section key={tab}>
              <h3 className="text-lg font-semibold text-gold-bright">{t.tabs[tab].title}</h3>
              <p className="text-sm text-muted">{t.tabs[tab].note}</p>
              <ul className="panel mt-3 divide-y divide-line/50">
                {getMissions(tab, locale).map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-4 px-4 py-3">
                    <div className="min-w-0">
                      <p className="font-medium">
                        {m.name}
                        {m.party && <span className="ml-2 inline-block rounded-full border border-arcane px-2 text-xs font-normal text-arcane-bright">{t.party}</span>}
                      </p>
                      <p className="text-sm text-muted">{m.text}</p>
                    </div>
                    <span className="shrink-0 text-sm text-gold tabular-nums">{num.format(m.exp)} EXP</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </Section>

      <Section title={t.rewards} note={t.ticketsTotal}>
        <div className="panel mb-5 p-5">
          <h3 className="font-medium text-gold-bright">{t.special.title}</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted">{t.special.body}</p>
        </div>
        <div className="panel max-h-[36rem] overflow-auto" tabIndex={0} role="region" aria-label={t.rewards}>
          <table className="w-full min-w-[34rem] text-left text-sm">
            <thead className="sticky top-0 bg-bg-raised">
              <tr className="text-muted">
                <th scope="col" className="w-20 px-4 py-3 font-medium">{t.level}</th>
                <th scope="col" className="px-4 py-3 font-medium">{t.basic}</th>
                <th scope="col" className="px-4 py-3 font-medium">{t.specialTrack}</th>
              </tr>
            </thead>
            <tbody>
              {levels.map((l) => (
                <tr key={l} className="border-t border-line/50">
                  <th scope="row" className="px-4 py-2 font-medium tabular-nums">{l}</th>
                  <td className="px-4 py-2">{reward(km.basic, l)}</td>
                  <td className="px-4 py-2">{reward(km.special, l)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title={t.shop} note={t.shopNote}>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {km.shop.map((s) => (
            <li key={s.item} data-item={s.item} tabIndex={0} className="panel flex items-center gap-4 p-3">
              <ItemPicture id={s.item} size={76} />
              <div className="min-w-0 text-sm">
                <p>{guideItem(s.item).name}</p>
                <p className="mt-1 text-gold">
                  {s.price} {t.ticket}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={common.faq}>
        <FaqList list={t.faq} />
      </Section>
      <p className="mt-8 text-sm text-faint">{common.note}</p>
    </article>
  );
}
