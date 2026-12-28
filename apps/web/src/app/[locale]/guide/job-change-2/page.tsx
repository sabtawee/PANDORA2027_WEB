import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { guideContent, type GuideContent } from "@/modules/guide/content";
import { jobChange2 as jc, jobQuiz, type Job2Key } from "@/modules/guide/data";
import itemInfo from "@/modules/guide/item-info.json";
import { Item, JobGuide, place, Table } from "@/modules/guide/job";
import { Section } from "@/modules/guide/ui";

type Text = GuideContent["job2"];
type Amount = number[];

export async function generateMetadata({ params }: PageProps<"/[locale]/guide/job-change-2">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const { job2 } = guideContent(locale);
  return buildMetadata({ locale, path: "/guide/job-change-2", title: job2.title, description: job2.subtitle });
}

const slots = (id: number) => (itemInfo as Record<string, { slots: number }>)[id]?.slots;

function Items({ list }: { list: Amount[] }) {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2">
      {list.map(([id, amount]) => <Item key={id} id={id} amount={amount} slots={slots(id)} />)}
    </div>
  );
}

/** Answers the NPC takes, as they are written in the game */
function Quiz({ npc, t, locale }: { npc: keyof typeof jobQuiz; t: Text; locale: Locale }) {
  const sets = jobQuiz[npc];
  return (
    <div className="mt-6">
      <h3 className="font-medium text-gold-bright">{t.quiz[npc].title}</h3>
      <p className="mt-1 text-sm text-muted">{t.quiz[npc].note}</p>
      <div className="mt-3 divide-y divide-line/60 rounded-lg border border-line/60">
        {sets.map((questions, i) => (
          <details key={i} className="p-4">
            <summary className="cursor-pointer marker:text-gold hover:text-gold-bright">
              {sets.length > 1 ? `${t.set} ${i + 1}: ${questions[0][locale].q}` : t.showAnswers}
            </summary>
            <ol className="mt-3 list-decimal space-y-3 pl-6 text-sm marker:text-muted">
              {questions.map((x, k) => (
                <li key={k}>
                  <span className="text-muted">{x[locale].q}</span>
                  <span className="block font-medium">{x[locale].a.join(t.or)}</span>
                </li>
              ))}
            </ol>
          </details>
        ))}
      </div>
    </div>
  );
}

function Extra({ job, t, locale }: { job: Job2Key; t: Text; locale: Locale }) {
  const sets = (list: Amount[][]) => list.map((s, i) => [i + 1, <Items key="i" list={s} />]);
  switch (job) {
    case "knight":
      return (
        <>
          <Table title={t.items} note={t.itemsNote.knight} head={[t.set, t.bring]} rows={sets(jc.sets.knight)} />
          <Quiz npc="siracuse" t={t} locale={locale} />
          <Quiz npc="amy" t={t} locale={locale} />
        </>
      );
    case "wizard":
      return (
        <>
          <Table title={t.items} note={t.itemsNote.wizard} head={[t.set, t.bring]} rows={sets(jc.sets.wizard)} />
          <Table title={t.rooms} note={t.roomsNote} head={[t.room, t.monsters, t.guards, t.use]} rows={t.roomList.map((r) => [r.name, r.monsters, r.guards, r.use])} />
          <Quiz npc="raulel" t={t} locale={locale} />
        </>
      );
    case "hunter":
      return (
        <>
          <Table title={t.items} note={t.itemsNote.hunter} head={[t.set, t.bring]} rows={sets(jc.sets.hunter)} />
          <Quiz npc="sherin" t={t} locale={locale} />
        </>
      );
    case "priest":
      return (
        <>
          <Table title={t.pilgrimage} head={[t.order, t.father, t.place]} rows={t.fatherList.map((f, i) => [i + 1, f.name, place(f.place, f.at)])} />
          <Table title={t.oath} note={t.oathNote} head={[t.order, t.question, t.answer]} rows={t.oathList.map(([q, a], i) => [i + 1, q, a])} />
        </>
      );
    case "blacksmith":
      return (
        <>
          <Table
            title={t.items}
            note={t.itemsNote.blacksmith}
            head={[t.set, t.bring, t.receiver]}
            rows={jc.sets.blacksmith.map((s, i) => [i + 1, <Items key="i" list={s} />, place(`${jc.receivers[i].name}, ${jc.receivers[i].city}`, jc.receivers[i].at)])}
          />
          <Quiz npc="geschupenschte" t={t} locale={locale} />
          <Quiz npc="guildsman" t={t} locale={locale} />
        </>
      );
    case "assassin":
      return <Quiz npc="anonymous" t={t} locale={locale} />;
  }
}

function Gift({ job, t }: { job: Job2Key; t: Text }) {
  const g = jc.gifts[job];
  return (
    <>
      <Items list={g.quest} />
      {"better" in g && (
        <>
          <p className="pt-2">{t.better[job as keyof Text["better"]]}</p>
          <Items list={g.better} />
        </>
      )}
    </>
  );
}

export default async function JobChange2Guide({ params }: PageProps<"/[locale]/guide/job-change-2">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const { job, job2: t, common, membership } = guideContent(locale);
  const jobs = jc.jobs as Job2Key[];
  return (
    <JobGuide
      t={t}
      jobs={jobs}
      icon="/guide/ui/job2.png"
      common={common}
      tips={membership.tips}
      extra={(k) => <Extra job={k} t={t} locale={locale} />}
      gift={(k) => <Gift job={k} t={t} />}
      other={{ href: "/guide/job-change", title: job.title }}
      intro={
        jc.skipAt50 && (
          <Section title={t.skip} note={t.skipNote}>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {jobs.map((k) => (
                <li key={k} className="panel p-4">
                  <span className="text-sm text-muted">{t.jobs[k].name}</span>
                  <div className="mt-2"><Item id={jc.gifts[k].skip} slots={slots(jc.gifts[k].skip)} /></div>
                </li>
              ))}
            </ul>
          </Section>
        )
      }
    />
  );
}
