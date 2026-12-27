import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { guideContent } from "@/modules/guide/content";
import { partyTiers } from "@/modules/guide/data";
import { FaqList, GuideHero, Points, Section, Steps } from "@/modules/guide/ui";

export async function generateMetadata({ params }: PageProps<"/[locale]/guide/party-bonus">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const { party } = guideContent(locale);
  return buildMetadata({ locale, path: "/guide/party-bonus", title: party.title, description: party.subtitle });
}

/** "6-7", or "12" for the last step */
const range = (i: number) => {
  const from = partyTiers[i].members;
  const to = (partyTiers[i + 1]?.members ?? 13) - 1;
  return to > from ? `${from}-${to}` : String(from);
};

export default async function PartyBonusGuide({ params }: PageProps<"/[locale]/guide/party-bonus">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const { party: t, common } = guideContent(locale);
  const { drop } = partyTiers[0];
  const rules = t.rules.map((r) => r.replace("{drop}", String(drop)).replace("{result}", String((100 + drop) / 10)));

  return (
    <article className="mx-auto max-w-5xl px-4 py-12">
      <GuideHero back={common.back} icon="/guide/ui/party.png" title={t.title} subtitle={t.subtitle} />
      <Section title={common.steps}>
        <Steps steps={t.steps} />
      </Section>
      <Section title={t.table} note={t.tableNote}>
        <div className="panel max-w-xl overflow-x-auto">
          <table className="w-full tabular-nums">
            <thead>
              <tr className="border-b border-line/60 text-sm text-muted">
                <th scope="col" className="px-5 py-3 text-left font-normal">{t.members}</th>
                <th scope="col" className="px-5 py-3 text-right font-normal">{t.exp}</th>
                <th scope="col" className="px-5 py-3 text-right font-normal">{t.drop}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {partyTiers.map((x, i) => (
                <tr key={x.members}>
                  <th scope="row" className="px-5 py-3 text-left font-medium">{t.people.replace("{n}", range(i))}</th>
                  <td className="px-5 py-3 text-right text-gold-bright">+{x.exp}%</td>
                  <td className="px-5 py-3 text-right text-gold-bright">+{x.drop}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <Section title={common.rules}>
        <Points list={rules} />
      </Section>
      <Section title={common.faq}>
        <FaqList list={t.faq} />
      </Section>
      <p className="mt-8 text-sm text-faint">{common.note}</p>
    </article>
  );
}
