import type { Metadata } from "next";
import Image from "next/image";
import { setRequestLocale } from "next-intl/server";
import { Link } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { guideContent } from "@/modules/guide/content";

export async function generateMetadata({ params }: PageProps<"/[locale]/guide">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const { hub } = guideContent(locale);
  return buildMetadata({ locale, path: "/guide", title: hub.title, description: hub.subtitle });
}

export default async function GuidePage({ params }: PageProps<"/[locale]/guide">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const { hub, job, job2, cards, membership, rune, grade, laphine, reform, party, pvp, titles } = guideContent(locale);
  const groups = [
    {
      id: "start",
      title: hub.groups.start,
      guides: [
        { href: "/guide/job-change", icon: "/guide/ui/job.png", title: job.title, text: hub.job },
        { href: "/guide/job-change-2", icon: "/guide/ui/job2.png", title: job2.title, text: hub.job2 },
      ],
    },
    {
      id: "gear",
      title: hub.groups.gear,
      guides: [
        { href: "/guide/enchant-grade", icon: "/guide/ui/grade.png", title: grade.title, text: hub.grade },
        { href: "/guide/laphine-upgrade", icon: "/guide/ui/laphine.png", title: laphine.title, text: hub.laphine },
        { href: "/guide/item-reform", icon: "/guide/ui/reform.png", title: reform.title, text: hub.reform },
      ],
    },
    {
      id: "collect",
      title: hub.groups.collect,
      guides: [
        { href: "/guide/card-collection", icon: "/guide/ui/card.png", title: cards.title, text: hub.cards },
        { href: "/guide/rune", icon: "/guide/ui/rune.png", title: rune.title, text: hub.rune },
        { href: "/guide/titles", icon: "/guide/ui/title-hunter.png", title: titles.title, text: hub.titles },
        { href: "/guide/kafra-membership", icon: "/guide/ui/membership.png", title: membership.title, text: hub.membership },
      ],
    },
    {
      id: "party",
      title: hub.groups.party,
      guides: [
        { href: "/guide/party-bonus", icon: "/guide/ui/party.png", title: party.title, text: hub.party },
        { href: "/guide/party-pvp", icon: "/guide/ui/pvp.png", title: pvp.title, text: hub.pvp },
      ],
    },
  ];
  return (
    <section className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="text-center font-display text-3xl text-gilded sm:text-4xl">{hub.title}</h1>
      <p className="mx-auto mt-3 max-w-xl text-center text-muted">{hub.subtitle}</p>
      <nav aria-label={hub.groupNav} className="mt-6 flex flex-wrap justify-center gap-2">
        {groups.map((g) => (
          <a key={g.id} href={`#${g.id}`} className="rounded-full border border-line-strong px-4 py-1.5 text-sm text-muted hover:border-gold hover:text-gold-bright">
            {g.title}
          </a>
        ))}
      </nav>
      {groups.map((group) => (
        <section key={group.id} id={group.id} aria-labelledby={`${group.id}-title`} className="mt-12 scroll-mt-24">
          <h2 id={`${group.id}-title`} className="font-display text-2xl text-gilded">{group.title}</h2>
          <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {group.guides.map((g) => (
              <Link key={g.href} href={g.href} className="panel lift group flex flex-col p-6">
                <Image src={g.icon} alt="" width={43} height={43} unoptimized className="h-20 w-20 [image-rendering:pixelated]" />
                <h3 className="mt-5 font-display text-xl group-hover:text-gold-bright">{g.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{g.text}</p>
                <span className="mt-5 text-sm text-gold-bright">{hub.read} →</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
      <p className="mt-8 text-center text-sm text-faint">{hub.where}</p>
    </section>
  );
}
