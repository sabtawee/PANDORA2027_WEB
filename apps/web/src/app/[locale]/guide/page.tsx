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
  const { hub, cards, membership, rune, grade, laphine, reform, party, pvp } = guideContent(locale);
  const guides = [
    { href: "/guide/card-collection", icon: "/guide/ui/card.png", title: cards.title, text: hub.cards },
    { href: "/guide/kafra-membership", icon: "/guide/ui/membership.png", title: membership.title, text: hub.membership },
    { href: "/guide/rune", icon: "/guide/ui/rune.png", title: rune.title, text: hub.rune },
    { href: "/guide/enchant-grade", icon: "/guide/ui/grade.png", title: grade.title, text: hub.grade },
    { href: "/guide/laphine-upgrade", icon: "/guide/ui/laphine.png", title: laphine.title, text: hub.laphine },
    { href: "/guide/item-reform", icon: "/guide/ui/reform.png", title: reform.title, text: hub.reform },
    { href: "/guide/party-bonus", icon: "/guide/ui/party.png", title: party.title, text: hub.party },
    { href: "/guide/party-pvp", icon: "/guide/ui/pvp.png", title: pvp.title, text: hub.pvp },
  ];
  return (
    <section className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="text-center font-display text-3xl text-gilded sm:text-4xl">{hub.title}</h1>
      <p className="mx-auto mt-3 max-w-xl text-center text-muted">{hub.subtitle}</p>
      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {guides.map((g) => (
          <Link key={g.href} href={g.href} className="panel lift group flex flex-col p-6">
            <Image src={g.icon} alt="" width={43} height={43} unoptimized className="h-20 w-20 [image-rendering:pixelated]" />
            <h2 className="mt-5 font-display text-xl group-hover:text-gold-bright">{g.title}</h2>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{g.text}</p>
            <span className="mt-5 text-sm text-gold-bright">{hub.read} →</span>
          </Link>
        ))}
      </div>
      <p className="mt-8 text-center text-sm text-faint">{hub.where}</p>
    </section>
  );
}
