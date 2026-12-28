import type { Metadata } from "next";
import Image from "next/image";
import { setRequestLocale } from "next-intl/server";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { guideContent } from "@/modules/guide/content";
import { gradeGear, gradeItems, guideItem } from "@/modules/guide/data";
import { FaqList, GuideHero, ItemPicture, Points, Section, Steps } from "@/modules/guide/ui";

export async function generateMetadata({ params }: PageProps<"/[locale]/guide/enchant-grade">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const { grade } = guideContent(locale);
  return buildMetadata({ locale, path: "/guide/enchant-grade", title: grade.title, description: grade.subtitle });
}

const num = (v: number) => v.toLocaleString("en-US");
const TH = "whitespace-nowrap px-4 py-3 font-medium";
const TD = "whitespace-nowrap px-4 py-3 tabular-nums";

export default async function EnchantGradeGuide({ params }: PageProps<"/[locale]/guide/enchant-grade">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const { grade: t, membership, common } = guideContent(locale);
  // Chances, bonuses and ore amounts are the same for all gear, only the Zeny differs
  const { grades } = gradeGear[0];
  const refines = grades[0].chances.map((c) => c.refine);
  const ores = [...new Set(gradeGear.map((g) => g.grades[0].normal.item))];
  const gear = [...gradeGear].sort((a, b) => b.type.localeCompare(a.type) || a.level - b.level);

  return (
    <article className="mx-auto max-w-5xl px-4 py-12">
      <GuideHero back={common.back} icon="/guide/ui/grade.png" title={t.title} subtitle={t.subtitle} />
      <Section title={common.steps}>
        <Steps steps={t.steps} />
      </Section>
      <Section title={t.window}>
        <div className="grid items-center gap-6 lg:grid-cols-[3fr_2fr]">
          <Image src="/guide-grade-window.webp" alt={t.shot} width={1000} height={825} sizes="(min-width: 1024px) 580px, 100vw" className="h-auto w-full" />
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

      <Section title={t.items} note={t.itemsNote}>
        <div className="grid gap-8">
          {gradeItems.map(({ group, list }) => (
            <div key={group}>
              <h3 className="mb-3 font-medium text-gold-bright">
                {t.groups[group]} <span className="text-sm font-normal text-muted">({list.length})</span>
              </h3>
              <ul className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {list.map((x) => (
                  <li key={x.item} data-item={x.item} tabIndex={0} className="flex items-center gap-3">
                    <ItemPicture id={x.item} size={40} />
                    <span className="min-w-0">
                      {guideItem(x.item).name}
                      {x.slots > 0 && ` [${x.slots}]`}
                      {x.level && <span className="block text-xs text-muted">{t.weapon.replace("{n}", String(x.level))}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>

      <Section title={t.chances} note={t.chancesNote}>
        <div className="panel overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-muted">
                <th scope="col" className={TH}>{t.grade}</th>
                {refines.map((r) => (
                  <th key={r} scope="col" className={TH}>+{r}</th>
                ))}
                <th scope="col" className={TH}>{t.bonus}</th>
              </tr>
            </thead>
            <tbody>
              {grades.map((g) => (
                <tr key={g.to} className="border-t border-line/50">
                  <th scope="row" className="px-4 py-3 font-display text-lg text-gold-bright">{g.to}</th>
                  {refines.map((r) => {
                    const c = g.chances.find((x) => x.refine === r);
                    return (
                      <td key={r} className={TD}>
                        {c ? `${c.chance}%` : <span className="text-faint">–</span>}
                      </td>
                    );
                  })}
                  <td className={TD}>+{g.bonus}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title={t.materials} note={t.materialsNote}>
        <ul className="mb-5 flex flex-wrap gap-x-6 gap-y-3 text-sm">
          {[...ores, grades[0].catalyst.item].map((id) => (
            <li key={id} data-item={id} tabIndex={0} className="flex items-center gap-3">
              <ItemPicture id={id} size={40} />
              {guideItem(id).name}
            </li>
          ))}
        </ul>
        <div className="panel overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-muted">
                <th scope="col" className={TH}>{t.grade}</th>
                <th scope="col" className={TH}>{t.normal}</th>
                <th scope="col" className={TH}>{t.safe}</th>
              </tr>
            </thead>
            <tbody>
              {grades.map((g) => (
                <tr key={g.to} className="border-t border-line/50">
                  <th scope="row" className="px-4 py-3 font-display text-lg text-gold-bright">{g.to}</th>
                  <td className={TD}>× {g.normal.amount}</td>
                  <td className={TD}>× {g.safe.amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title={t.zeny}>
        <div className="grid gap-6">
          {(["normal", "safe"] as const).map((way) => (
            <div key={way} className="panel overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="px-4 pt-4 text-left font-medium text-gold-bright">{t[way]}</caption>
                <thead>
                  <tr className="text-muted">
                    <th scope="col" className={TH}>{t.gear}</th>
                    {grades.map((g) => (
                      <th key={g.to} scope="col" className={`${TH} text-right`}>{g.to}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {gear.map((x) => (
                    <tr key={x.type + x.level} className="border-t border-line/50">
                      <th scope="row" className={TH}>{x.type === "weapon" ? t.weapon.replace("{n}", String(x.level)) : t.armor}</th>
                      {x.grades.map((g) => (
                        <td key={g.to} className={`${TD} text-right`}>{num(g[way].zeny)}</td>
                      ))}
                    </tr>
                  ))}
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
