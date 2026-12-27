import type { Metadata } from "next";
import Image from "next/image";
import { setRequestLocale } from "next-intl/server";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { CardSets } from "@/modules/guide/CardSets";
import { guideContent } from "@/modules/guide/content";
import { getSets } from "@/modules/guide/data";
import { FaqList, GuideHero, Points, Section, Steps } from "@/modules/guide/ui";

export async function generateMetadata({ params }: PageProps<"/[locale]/guide/card-collection">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const { cards } = guideContent(locale);
  return buildMetadata({ locale, path: "/guide/card-collection", title: cards.title, description: cards.subtitle });
}

export default async function CardCollectionGuide({ params }: PageProps<"/[locale]/guide/card-collection">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const { cards: t, common } = guideContent(locale);
  return (
    <article className="mx-auto max-w-5xl px-4 py-12">
      <GuideHero back={common.back} icon="/guide/ui/card.png" title={t.title} subtitle={t.subtitle} />
      <figure className="mt-8">
        <Image src="/guide-card-window.webp" alt={t.shot} width={1040} height={712} sizes="(min-width: 1024px) 992px, 100vw" className="h-auto w-full rounded-xl border border-line-strong" />
        <figcaption className="mt-2 text-center text-xs text-faint">{t.shot}</figcaption>
      </figure>
      <Section title={common.steps}>
        <Steps steps={t.steps} />
      </Section>
      <Section title={common.rules}>
        <Points list={t.rules} />
      </Section>
      <Section title={t.all} note={t.drop}>
        <CardSets sets={getSets(locale)} labels={{ search: t.search, reward: t.reward, found: t.found, empty: t.empty }} />
      </Section>
      <Section title={common.faq}>
        <FaqList list={t.faq} />
      </Section>
      <p className="mt-8 text-sm text-faint">{common.note}</p>
    </article>
  );
}
