import type { Metadata } from "next";
import Image from "next/image";
import { setRequestLocale } from "next-intl/server";
import { Link } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { guideContent } from "@/modules/guide/content";
import { guideItem, laphineStones } from "@/modules/guide/data";
import { FaqList, GuideHero, ItemPicture, Points, Section, Steps } from "@/modules/guide/ui";

export async function generateMetadata({ params }: PageProps<"/[locale]/guide/laphine-upgrade">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const { laphine } = guideContent(locale);
  return buildMetadata({ locale, path: "/guide/laphine-upgrade", title: laphine.title, description: laphine.subtitle });
}

const num = (v: number) => v.toLocaleString("en-US");
const TH = "whitespace-nowrap px-4 py-3 font-medium";
const TD = "whitespace-nowrap px-4 py-3 tabular-nums";

export default async function LaphineUpgradeGuide({ params }: PageProps<"/[locale]/guide/laphine-upgrade">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const { laphine: t, grade, membership, common } = guideContent(locale);

  return (
    <article className="mx-auto max-w-5xl px-4 py-12">
      <GuideHero back={common.back} icon="/guide/ui/laphine.png" title={t.title} subtitle={t.subtitle} />
      <Section title={common.steps}>
        <Steps steps={t.steps} />
      </Section>
      <Section title={t.window} note={t.shotNote}>
        <div className="grid items-center gap-6 lg:grid-cols-[3fr_2fr]">
          <Image src="/guide-laphine-window.webp" alt={t.shot} width={1000} height={625} sizes="(min-width: 1024px) 580px, 100vw" className="h-auto w-full" />
          <ol className="space-y-4">
            {t.parts.map((p, i) => (
              <li key={p.title} className="flex gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-gold/50 text-sm font-medium text-gold-bright">{i + 1}</span>
                <div>
                  <h3 className="font-medium">{p.title}</h3>
                  <p className="text-sm leading-relaxed text-muted">{p.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Section>
      <Section title={common.rules}>
        <Points list={t.rules} />
      </Section>

      <Section title={t.stones} note={t.stonesNote}>
        <ul className="grid gap-4 lg:grid-cols-3">
          {laphineStones.map((s) => (
            <li key={s.item} className="panel p-5">
              <div data-item={s.item} tabIndex={0} className="flex w-fit items-center gap-3">
                <ItemPicture id={s.item} />
                <h3 className="font-medium text-gold-bright">{guideItem(s.item).name}</h3>
              </div>
              <p className="mt-4 text-sm text-muted">{t.use}</p>
              <p className="text-sm leading-relaxed">{s.groups.map((g) => grade.groups[g]).join(", ")}</p>
              <p className="mt-4 text-sm text-muted">{t.cost}</p>
              <ul className="mt-1 space-y-2 text-sm">
                {s.cost.map((c) => (
                  <li key={c.item} data-item={c.item} tabIndex={0} className="flex w-fit items-center gap-3">
                    <ItemPicture id={c.item} size={32} />
                    {guideItem(c.item).name} × {c.amount}
                  </li>
                ))}
                <li className="tabular-nums">{num(s.zeny)} Zeny</li>
              </ul>
            </li>
          ))}
        </ul>
        <p className="mt-5 text-sm">
          <Link href="/guide/enchant-grade" className="text-gold-bright hover:underline">
            {t.itemsLink} →
          </Link>
        </p>
      </Section>

      <Section title={t.options} note={t.optionsNote}>
        <div className="grid items-start gap-6 lg:grid-cols-2">
          {laphineStones.map((s) => (
            <div key={s.item} className="panel overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="px-4 pt-4 text-left font-medium text-gold-bright">{guideItem(s.item).name}</caption>
                <thead>
                  <tr className="text-muted">
                    <th scope="col" className={TH}>{t.option}</th>
                    <th scope="col" className={TH}>{t.value}</th>
                    <th scope="col" className={`${TH} text-right`}>{t.chance}</th>
                  </tr>
                </thead>
                <tbody>
                  {s.options.map((o) => {
                    // "SP Recovery +%d%" -> name and unit
                    const [name, unit] = o.text.split(" +%d");
                    return (
                      <tr key={o.key} className="border-t border-line/50">
                        <th scope="row" className="px-4 py-2 font-normal">{t.names[o.key] ?? name}</th>
                        <td className={TD}>+{o.min === o.max ? o.min : `${o.min}–${o.max}`}{unit}</td>
                        <td className={`${TD} text-right`}>{o.chance}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      </Section>

      <Section title={membership.tips}>
        <Points list={t.tipList} />
      </Section>
      <Section title={common.faq}>
        <FaqList list={t.faq} />
      </Section>
      <p className="mt-8 text-sm text-faint">{common.note}</p>
    </article>
  );
}
