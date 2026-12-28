import type { ReactNode } from "react";
import Image from "next/image";
import { Link } from "@/core/i18n/navigation";
import type { GuideContent } from "./content";
import { guideItem } from "./data";
import { FaqList, GuideHero, ItemPicture, Points, Section, Steps } from "./ui";

/** Shared parts of the two job change guides (first jobs and second jobs) */
export function Item({ id, amount, slots }: { id: number; amount?: number; slots?: number }) {
  return (
    <span data-item={id} tabIndex={0} className="flex w-fit items-center gap-2">
      <ItemPicture id={id} size={32} />
      <span>
        {guideItem(id).name}
        {!!slots && <span> [{slots}]</span>}
        {amount && <span className="text-muted"> × {amount}</span>}
      </span>
    </span>
  );
}

export function Table({ title, note, head, rows }: { title: string; note?: string; head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="mt-6">
      <h3 className="font-medium text-gold-bright">{title}</h3>
      {note && <p className="mt-1 text-sm text-muted">{note}</p>}
      <div className="mt-3 overflow-x-auto rounded-lg border border-line/60">
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="border-b border-line/60 text-muted">
              {head.map((h) => (
                <th key={h} scope="col" className="px-4 py-2.5 text-left font-normal whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line/60">
            {rows.map((cells, r) => (
              <tr key={r}>
                {cells.map((c, i) => (
                  <td key={i} className="px-4 py-2.5 align-top">{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export const place = (name: string, at: string) => (
  <>
    {name}
    <span className="block text-xs whitespace-nowrap text-muted">{at}</span>
  </>
);


type JobText = { name: string; text: string; where: string; test: string; gift: string; steps: string[]; tips: string[] };
type Text<K extends string> = {
  title: string; subtitle: string; steps: { title: string; body: string }[];
  pick: string; where: string; test: string; gift: string; how: string;
  jobs: Record<K, JobText>; rules: string[]; faq: { q: string; a: string }[];
};

export function JobGuide<K extends string>({ t, jobs, icon, common, tips, extra, gift, intro, other }: {
  t: Text<K>;
  jobs: K[];
  icon: string;
  common: GuideContent["common"];
  tips: string;
  /** What a job needs beyond its steps */
  extra: (job: K) => ReactNode;
  gift?: (job: K) => ReactNode;
  intro?: ReactNode;
  other: { href: "/guide/job-change" | "/guide/job-change-2"; title: string };
}) {
  return (
    <article className="mx-auto max-w-5xl px-4 py-12">
      <GuideHero back={common.back} icon={icon} title={t.title} subtitle={t.subtitle} />
      <Section title={common.steps}>
        <Steps steps={t.steps} />
      </Section>
      {intro}
      <Section title={t.pick}>
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {jobs.map((k) => (
            <li key={k}>
              <a href={`#${k}`} className="panel lift group flex h-full flex-col items-center p-4 text-center">
                <Image src={`/classes/${k}.png`} alt="" width={279} height={474} sizes="100px" className="h-32 w-auto object-contain" />
                <span className="mt-3 font-display text-lg group-hover:text-gold-bright">{t.jobs[k].name}</span>
              </a>
            </li>
          ))}
        </ul>
      </Section>

      {jobs.map((k) => {
        const j = t.jobs[k];
        const items = gift?.(k);
        return (
          <section key={k} id={k} className="mt-14 scroll-mt-24">
            <div className="flex items-center gap-4">
              <Image src={`/classes/${k}.png`} alt="" width={279} height={474} sizes="80px" className="h-24 w-auto shrink-0 object-contain" />
              <div>
                <h2 className="font-display text-2xl text-gilded">{j.name}</h2>
                <p className="mt-1 text-sm text-muted">{j.text}</p>
              </div>
            </div>
            <div className="panel mt-5 p-5 sm:p-6">
              <dl className="grid gap-4 md:grid-cols-[2fr_1fr_1fr]">
                {([[t.where, j.where], [t.test, j.test], [t.gift, j.gift]] as const).map(([name, value]) => (
                  <div key={name}>
                    <dt className="text-sm text-gold-bright">{name}</dt>
                    <dd className="mt-1 text-sm leading-relaxed">
                      {value}
                      {name === t.gift && items && <div className="mt-2 space-y-1.5">{items}</div>}
                    </dd>
                  </div>
                ))}
              </dl>
              <h3 className="mt-6 font-medium text-gold-bright">{t.how}</h3>
              <ol className="mt-3 list-decimal space-y-2 pl-5 leading-relaxed marker:text-gold-bright">
                {j.steps.map((s) => (
                  <li key={s} className="pl-1">{s}</li>
                ))}
              </ol>
              {extra(k)}
              <h3 className="mt-6 mb-3 font-medium text-gold-bright">{tips}</h3>
              <Points list={j.tips} />
            </div>
          </section>
        );
      })}

      <Section title={common.rules}>
        <Points list={t.rules} />
      </Section>
      <Section title={common.faq}>
        <FaqList list={t.faq} />
      </Section>
      <Link href={other.href} className="mt-8 inline-block text-gold-bright hover:underline">{other.title} →</Link>
      <p className="mt-8 text-sm text-faint">{common.note}</p>
    </article>
  );
}
