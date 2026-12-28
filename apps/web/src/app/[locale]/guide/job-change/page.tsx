import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { guideContent, type GuideContent } from "@/modules/guide/content";
import { jobChange as jc, type JobKey } from "@/modules/guide/data";
import { Item, JobGuide, place, Table } from "@/modules/guide/job";
import { ItemPicture } from "@/modules/guide/ui";

type Text = GuideContent["job"];

export async function generateMetadata({ params }: PageProps<"/[locale]/guide/job-change">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const { job } = guideContent(locale);
  return buildMetadata({ locale, path: "/guide/job-change", title: job.title, description: job.subtitle });
}

/** What a job needs beyond its steps. The Swordman test needs nothing. */
function Extra({ job, t }: { job: JobKey; t: Text }) {
  switch (job) {
    case "archer":
      return (
        <Table
          title={t.trunks}
          note={t.trunksNote}
          head={[t.item, t.points, t.arrows, t.chance]}
          rows={jc.archer.trunks.map((x) => [<Item key="i" id={x.item} />, x.points, x.arrows, `${x.chance}%`])}
        />
      );
    case "mage":
      return (
        <Table
          title={t.solutions}
          head={[t.solution, t.ingredients, t.water, t.code, t.stone]}
          rows={jc.mage.solutions.map((s, i) => [
            // The client calls all four "Unknown Test Tube", only the number tells them apart
            <span key="i" data-item={s.item} tabIndex={0} className="flex w-fit items-center gap-2 whitespace-nowrap">
              <ItemPicture id={s.item} size={32} />
              No. {i + 1}
            </span>,
            <div key="c" className="space-y-1.5">{s.cost.map(([id, amount]) => <Item key={id} id={id} amount={amount} />)}</div>,
            s.water ? <Item key="w" id={s.water} /> : t.noWater,
            <strong key="n" className="font-medium text-gold-bright">{s.code}</strong>,
            s.stone,
          ])}
        />
      );
    case "acolyte":
      return <Table title={t.fathers} head={[t.father, t.place]} rows={t.fatherList.map((f) => [f.name, place(f.place, f.at)])} />;
    case "merchant":
      return (
        <Table
          title={t.parcels}
          note={t.parcelsNote}
          head={[t.to, t.receiver, t.serial]}
          rows={jc.merchant.places.map((p) => {
            const text = t.places[p.key as keyof Text["places"]];
            return [text.name, place(text.who, p.at), p.serials.join(" / ")];
          })}
        />
      );
    case "thief":
      return (
        <Table
          title={t.mushrooms}
          note={t.mushroomsNote}
          head={[t.item, t.points, t.zeny, t.chance]}
          rows={jc.thief.mushrooms.map((x) => [<Item key="i" id={x.item} />, x.points, x.zeny, `${x.chance}%`])}
        />
      );
    default:
      return null;
  }
}

export default async function JobChangeGuide({ params }: PageProps<"/[locale]/guide/job-change">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const { job: t, job2, common, membership } = guideContent(locale);
  return (
    <JobGuide
      t={t}
      jobs={jc.jobs as JobKey[]}
      icon="/guide/ui/job.png"
      common={common}
      tips={membership.tips}
      extra={(k) => <Extra job={k} t={t} />}
      gift={(k) => k === "merchant" && <Item id={jc.merchant.ticket} amount={1} />}
      other={{ href: "/guide/job-change-2", title: job2.title }}
    />
  );
}
