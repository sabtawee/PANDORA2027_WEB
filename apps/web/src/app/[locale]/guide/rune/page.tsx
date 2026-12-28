import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { Link } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { guideContent } from "@/modules/guide/content";
import { getRuneSets, guideItem, LAST_REWARD, type GuideCost } from "@/modules/guide/data";
import { FaqList, GuideHero, ItemPicture, Points, Section, Steps } from "@/modules/guide/ui";

export async function generateMetadata({ params }: PageProps<"/[locale]/guide/rune">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const { rune } = guideContent(locale);
  return buildMetadata({ locale, path: "/guide/rune", title: rune.title, description: rune.subtitle });
}

function Cost({ list }: { list: GuideCost[] }) {
  return (
    <ul className="space-y-1.5">
      {list.map((c) => (
        <li key={c.item}>
          <Link href={`/database/items/${c.item}`} prefetch={false} data-item={c.item} className="flex w-fit items-center gap-2 text-sm text-muted hover:text-gold-bright">
            <ItemPicture id={c.item} size={28} />
            <span>
              {guideItem(c.item).name} <span className="whitespace-nowrap text-gold">× {c.amount}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default async function RuneGuide({ params }: PageProps<"/[locale]/guide/rune">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const { rune: t, membership, common } = guideContent(locale);
  const sets = getRuneSets(locale);
  // Upgrade costs and the small rewards are the same for every set
  const [first] = sets;
  const need = (slot: number) => (slot === 1 ? t.needUnlock : slot === LAST_REWARD ? t.needAll : t.needRunes.replace("{n}", String(slot)));

  return (
    <article className="mx-auto max-w-5xl px-4 py-12">
      <GuideHero back={common.back} icon="/guide/ui/rune.png" title={t.title} subtitle={t.subtitle} />
      <Section title={common.steps}>
        <Steps steps={t.steps} />
      </Section>
      <Section title={common.rules}>
        <Points list={t.rules} />
      </Section>
      <Section title={membership.tips}>
        <Points list={t.tipList} />
      </Section>

      <Section title={t.sets} note={t.setsNote}>
        <div className="space-y-6">
          {sets.map((s) => (
            <section key={s.id} className="panel p-4 sm:p-6">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/guide/runes/${s.id}.webp`} alt="" width={142} height={160} loading="lazy" className="h-32 w-auto self-center" />
                <div className="flex-1">
                  <h3 className="font-display text-xl text-gold-bright">{s.name}</h3>
                  <dl className="mt-3 space-y-2 text-sm">
                    {s.bonuses.map((b) => (
                      <div key={b.runes} className="flex gap-4">
                        <dt className="w-16 shrink-0 text-muted">{t.count.replace("{n}", String(b.runes))}</dt>
                        <dd>
                          {b.text.map((x) => (
                            <span key={x} className="block">
                              {x}
                            </span>
                          ))}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <div>
                  <p className="mb-2 text-sm text-muted">{t.unlock}</p>
                  <Cost list={s.unlock} />
                </div>
              </div>
              <ul className="mt-5 grid gap-4 border-t border-line/60 pt-5 sm:grid-cols-2 lg:grid-cols-4">
                {s.runes.map((r) => (
                  <li key={r.id} className="flex gap-4 lg:flex-col lg:gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/guide/runes/${r.id}.webp`} alt="" width={180} height={240} loading="lazy" className="h-32 w-24 shrink-0 rounded border border-line bg-white object-cover lg:h-40 lg:w-[7.5rem]" />
                    <div>
                      <h4 className="mb-2 font-medium">{r.name}</h4>
                      <Cost list={r.cost} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </Section>

      <Section title={t.upgrade} note={t.upgradeNote}>
        <div className="panel overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-muted">
                <th scope="col" className="px-4 py-3 font-medium">{t.to}</th>
                <th scope="col" className="px-4 py-3 font-medium">{t.chance}</th>
                <th scope="col" className="px-4 py-3 font-medium">{t.cost}</th>
              </tr>
            </thead>
            <tbody>
              {first.upgrades.map((u) => (
                <tr key={u.to} className="border-t border-line/50">
                  <th scope="row" className="whitespace-nowrap px-4 py-3 font-medium tabular-nums">
                    +{u.from} – +{u.to}
                  </th>
                  <td className="px-4 py-3 tabular-nums">{u.chance}%</td>
                  <td className="px-4 py-3">
                    <Cost list={u.cost} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title={t.rewards} note={t.rewardsNote}>
        <ul className="panel divide-y divide-line/50">
          {first.rewards.map((r) => (
            <li key={r.slot} className="flex flex-col gap-2 px-4 py-3 text-sm sm:flex-row sm:items-center sm:gap-4">
              <span className="text-muted sm:w-56 sm:shrink-0">{need(r.slot)}</span>
              {r.slot === LAST_REWARD ? (
                <ul className="grid flex-1 gap-3 sm:grid-cols-2">
                  {sets.map((s) => {
                    const item = s.rewards.find((x) => x.slot === LAST_REWARD)?.item;
                    return (
                      item && (
                        <li key={s.id} data-item={item} tabIndex={0} className="flex items-center gap-3">
                          <ItemPicture id={item} size={48} />
                          <span>
                            {guideItem(item).name}
                            <span className="block text-xs text-muted">{s.name}</span>
                          </span>
                        </li>
                      )
                    );
                  })}
                </ul>
              ) : (
                <span data-item={r.item} tabIndex={0} className="flex w-fit items-center gap-3">
                  <ItemPicture id={r.item} size={36} />
                  {guideItem(r.item).name}
                </span>
              )}
            </li>
          ))}
        </ul>
      </Section>

      <Section title={common.faq}>
        <FaqList list={t.faq} />
      </Section>
      <p className="mt-8 text-sm text-faint">{common.note}</p>
    </article>
  );
}
