import type { Metadata } from "next";
import Image from "next/image";
import { setRequestLocale } from "next-intl/server";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { guideContent } from "@/modules/guide/content";
import { titles, type GuideTitle } from "@/modules/guide/data";
import { FaqList, GuideHero, Points, Section, Steps } from "@/modules/guide/ui";

export async function generateMetadata({ params }: PageProps<"/[locale]/guide/titles">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const { titles: t } = guideContent(locale);
  return buildMetadata({ locale, path: "/guide/titles", title: t.title, description: t.subtitle });
}

const n = (v: number) => v.toLocaleString("en-US");
const th = "px-4 py-3 font-normal";

function TierTable({ icon, title, how, names, list, head }: { icon: string; title: string; how: string; names: string[]; list: GuideTitle[]; head: { name: string; points: string; bonus: string } }) {
  return (
    <div>
      <div className="flex items-center gap-3">
        <Image src={icon} alt="" width={32} height={32} unoptimized className="h-12 w-12 shrink-0 [image-rendering:pixelated]" />
        <div>
          <h3 className="font-display text-xl">{title}</h3>
          <p className="text-sm text-muted">{how}</p>
        </div>
      </div>
      <div className="panel mt-4 overflow-x-auto">
        <table className="w-full tabular-nums">
          <thead>
            <tr className="border-b border-line/60 text-sm text-muted">
              <th scope="col" className={`${th} text-left`}>{head.name}</th>
              <th scope="col" className={`${th} text-right`}>{head.points}</th>
              <th scope="col" className={`${th} text-right`}>{head.bonus}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/60">
            {list.map((x, i) => (
              <tr key={x.name}>
                <th scope="row" className="px-4 py-3 text-left font-medium">
                  <span className="mr-2 text-sm text-faint">{i + 1}</span>
                  {x.name}
                  {names[i] && <span className="block pl-5 text-sm font-normal text-muted">{names[i]}</span>}
                </th>
                <td className="px-4 py-3 text-right">{n(x.points)}</td>
                <td className="px-4 py-3 text-right text-gold-bright">+{x.bonus}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default async function TitlesGuide({ params }: PageProps<"/[locale]/guide/titles">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const { titles: t, common } = guideContent(locale);
  const examples = [...[20, 40, 60, 80].map((level) => ({ level, mvp: false })), { level: 80, mvp: true }];

  return (
    <article className="mx-auto max-w-5xl px-4 py-12">
      <GuideHero back={common.back} icon="/guide/ui/title-hunter.png" title={t.title} subtitle={t.subtitle} />
      <Section title={common.steps}>
        <Steps steps={t.steps} />
      </Section>
      <Section title={t.tiers} note={t.tiersNote}>
        <div className="grid items-start gap-8 md:grid-cols-2">
          <TierTable icon="/guide/ui/title-hunter.png" title={t.hunter} how={t.hunterHow} names={t.hunterNames} list={titles.hunter} head={{ name: t.name, points: t.points, bonus: t.drop }} />
          <TierTable icon="/guide/ui/title-killer.png" title={t.killer} how={t.killerHow} names={t.killerNames} list={titles.killer} head={{ name: t.name, points: t.points, bonus: t.hpsp }} />
        </div>
      </Section>
      <Section title={t.gain} note={t.gainNote}>
        <div className="panel max-w-xl overflow-x-auto">
          <table className="w-full tabular-nums">
            <thead>
              <tr className="border-b border-line/60 text-sm text-muted">
                <th scope="col" className={`${th} text-left`}>{t.monster}</th>
                <th scope="col" className={`${th} text-right`}>{t.perKill}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {examples.map((x) => (
                <tr key={`${x.level}${x.mvp}`}>
                  <th scope="row" className="px-4 py-3 text-left font-medium">{x.mvp ? "MVP " : ""}Lv {x.level}</th>
                  <td className="px-4 py-3 text-right text-gold-bright">+{((x.level * x.level) / 1000) * (x.mvp ? titles.mvp : 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <Section title={t.sell} note={t.sellNote}>
        <div className="panel max-w-xl overflow-x-auto">
          <table className="w-full tabular-nums">
            <thead>
              <tr className="border-b border-line/60 text-sm text-muted">
                <th scope="col" className={`${th} text-left`}>{t.item}</th>
                <th scope="col" className={`${th} text-right`}>{t.taken}</th>
                <th scope="col" className={`${th} text-right`}>{t.fee}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {titles.items.map((x) => (
                <tr key={`${x.kind}${x.points}`}>
                  <th scope="row" className="px-4 py-3 text-left font-medium">
                    {x.kind === "hunter" ? "Hunter" : "Killer"} Points {n(x.points)}
                  </th>
                  <td className="px-4 py-3 text-right">{n(x.points)}</td>
                  <td className="px-4 py-3 text-right text-gold-bright">{n(x.fee)} z</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <Section title={common.rules}>
        <Points list={t.rules} />
      </Section>
      <Section title={common.faq}>
        <FaqList list={t.faq} />
      </Section>
      <p className="mt-8 text-sm text-faint">{common.note}</p>
    </article>
  );
}
