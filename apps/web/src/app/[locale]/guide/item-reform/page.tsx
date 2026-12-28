import type { Metadata } from "next";
import Image from "next/image";
import { setRequestLocale } from "next-intl/server";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { guideContent } from "@/modules/guide/content";
import { type GuideCost, guideItem, reformHammers } from "@/modules/guide/data";
import { FaqList, GuideHero, ItemPicture, Points, Section, Steps } from "@/modules/guide/ui";

export async function generateMetadata({ params }: PageProps<"/[locale]/guide/item-reform">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const { reform } = guideContent(locale);
  return buildMetadata({ locale, path: "/guide/item-reform", title: reform.title, description: reform.subtitle });
}

const num = (v: number) => v.toLocaleString("en-US");

function Cost({ title, list, zeny }: { title: string; list: GuideCost[]; zeny?: number }) {
  return (
    <>
      <p className="mt-4 text-sm text-muted">{title}</p>
      <ul className="mt-1 space-y-2 text-sm">
        {list.map((c) => (
          <li key={c.item} data-item={c.item} tabIndex={0} className="flex w-fit items-center gap-3">
            <ItemPicture id={c.item} size={32} />
            {guideItem(c.item).name} × {c.amount}
          </li>
        ))}
        {zeny && <li className="tabular-nums">{num(zeny)} Zeny</li>}
      </ul>
    </>
  );
}

export default async function ItemReformGuide({ params }: PageProps<"/[locale]/guide/item-reform">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const { reform: t, grade, membership, common } = guideContent(locale);

  return (
    <article className="mx-auto max-w-5xl px-4 py-12">
      <GuideHero back={common.back} icon="/guide/ui/reform.png" title={t.title} subtitle={t.subtitle} />
      <Section title={common.steps}>
        <Steps steps={t.steps} />
      </Section>
      <Section title={t.window} note={t.shotNote}>
        <div className="grid items-center gap-6 lg:grid-cols-[3fr_2fr]">
          <Image src="/guide-reform-window.webp" alt={t.shot} width={1000} height={591} sizes="(min-width: 1024px) 580px, 100vw" className="h-auto w-full" />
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

      <Section title={t.hammers} note={t.hammersNote}>
        <ul className="grid gap-4 lg:grid-cols-3">
          {reformHammers.map((h) => (
            <li key={h.item} className="panel p-5">
              <div data-item={h.item} tabIndex={0} className="flex w-fit items-center gap-3">
                <ItemPicture id={h.item} />
                <h3 className="font-medium text-gold-bright">{guideItem(h.item).name}</h3>
              </div>
              <Cost title={t.price} list={h.cost} zeny={h.zeny} />
              <Cost title={t.weapon} list={h.weapon} />
              <Cost title={t.armor} list={h.armor} />
            </li>
          ))}
        </ul>
      </Section>

      {reformHammers.map((h) => (
        <Section key={h.item} title={`${t.items}: ${guideItem(h.item).name}`}>
          <div className="space-y-8">
            {h.groups.map(({ group, list }) => (
              <div key={group}>
                <h3 className="mb-3 font-medium text-gold-bright">
                  {grade.groups[group]} <span className="text-sm font-normal text-muted">({list.length})</span>
                </h3>
                <ul className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                  {list.map((x) => (
                    <li key={x.item} data-item={x.item} tabIndex={0} className="flex items-center gap-3">
                      <ItemPicture id={x.item} size={40} />
                      <span className="min-w-0">
                        {guideItem(x.item).name}
                        <span className="block text-xs text-muted">{(x.from ? t.slots : t.noSlot).replace("{from}", String(x.from)).replace("{to}", String(x.to))}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Section>
      ))}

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
