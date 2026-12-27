import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { Link } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { guideContent } from "@/modules/guide/content";
import { FaqList, GuideHero, Points, Section, Steps } from "@/modules/guide/ui";

export async function generateMetadata({ params }: PageProps<"/[locale]/guide/party-pvp">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const { pvp } = guideContent(locale);
  return buildMetadata({ locale, path: "/guide/party-pvp", title: pvp.title, description: pvp.subtitle });
}

/** guild_vs3 without the closed outer ring, 1 unit = 1 cell */
function Arena({ label, middle, gate }: { label: string; middle: string; gate: string }) {
  return (
    <svg viewBox="0 0 78 46" role="img" aria-label={label} className="h-auto w-full">
      <g className="fill-gold/10 stroke-line-strong" strokeWidth={0.4}>
        <rect x={1} y={20} width={17} height={6} />
        <rect x={60} y={20} width={17} height={6} />
        <rect x={18} y={2} width={42} height={42} rx={1} />
      </g>
      <rect x={17.5} y={20} width={1} height={6} className="fill-gold" />
      <rect x={59.5} y={20} width={1} height={6} className="fill-gold" />
      <g textAnchor="middle" fontSize={3}>
        <circle cx={6} cy={23} r={2.4} fill="#4169e1" />
        <circle cx={72} cy={23} r={2.4} fill="#b22222" />
        <text x={6} y={24.1} fill="#fff">A</text>
        <text x={72} y={24.1} fill="#fff">B</text>
        <text x={39} y={24} className="fill-muted">{middle}</text>
        <text x={14} y={18} fontSize={2.4} className="fill-gold-bright">{gate}</text>
        <text x={64} y={18} fontSize={2.4} className="fill-gold-bright">{gate}</text>
      </g>
    </svg>
  );
}

export default async function PartyPvpGuide({ params }: PageProps<"/[locale]/guide/party-pvp">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const { pvp: t, common } = guideContent(locale);
  const results = [
    { name: t.win, points: 3, buff: t.buff },
    { name: t.draw, points: 1, buff: "-" },
    { name: t.loss, points: 0, buff: "-" },
  ];

  return (
    <article className="mx-auto max-w-5xl px-4 py-12">
      <GuideHero back={common.back} icon="/guide/ui/pvp.png" title={t.title} subtitle={t.subtitle}>
        <Link href="/pvp" className="btn-gold mt-6 inline-block">
          {t.ranking}
        </Link>
      </GuideHero>
      <Section title={common.steps}>
        <Steps steps={t.steps} />
      </Section>
      <Section title={t.arena} note={t.arenaNote}>
        <div className="grid items-start gap-6 md:grid-cols-2">
          <div className="panel p-5">
            <Arena label={t.arena} middle={t.middle} gate={t.gate} />
          </div>
          <dl className="space-y-4">
            {t.phases.map((p) => (
              <div key={p.title}>
                <dt className="font-medium">{p.title}</dt>
                <dd className="mt-1 text-sm leading-relaxed text-muted">{p.body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Section>
      <Section title={t.rewards}>
        <div className="panel max-w-2xl overflow-x-auto">
          <table className="w-full tabular-nums">
            <thead>
              <tr className="border-b border-line/60 text-sm text-muted">
                <th scope="col" className="px-5 py-3 text-left font-normal">{t.result}</th>
                <th scope="col" className="px-5 py-3 text-right font-normal">{t.points}</th>
                <th scope="col" className="px-5 py-3 text-left font-normal">{t.reward}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {results.map((r) => (
                <tr key={r.name}>
                  <th scope="row" className="px-5 py-3 text-left font-medium">{r.name}</th>
                  <td className="px-5 py-3 text-right text-gold-bright">{r.points}</td>
                  <td className="px-5 py-3 text-sm text-muted">{r.buff}</td>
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
