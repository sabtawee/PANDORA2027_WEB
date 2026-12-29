import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { auth } from "@/core/auth";
import { Link, redirect } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { jobName } from "@/modules/game-account/jobs";
import { ItemBrowser, type ItemBrowserLabels } from "@/modules/items/ItemBrowser";
import { characterItemsForUser } from "@/modules/items/queries";
import { EQUIP_SLOTS } from "@/modules/items/view";

export async function generateMetadata({ params }: PageProps<"/[locale]/game-accounts/characters/[charId]">): Promise<Metadata> {
  const { locale, charId } = (await params) as { locale: Locale; charId: string };
  const t = await getTranslations({ locale, namespace: "items" });
  return buildMetadata({ locale, path: `/game-accounts/characters/${charId}`, title: t("pageTitle"), description: t("pageTitle"), noindex: true });
}

export default async function CharacterItemsPage({ params }: PageProps<"/[locale]/game-accounts/characters/[charId]">) {
  const { locale, charId } = (await params) as { locale: Locale; charId: string };
  setRequestLocale(locale);
  const session = await auth();
  if (!session?.user) return redirect({ href: "/login", locale });

  const id = Number(charId);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [t, view] = await Promise.all([getTranslations("items"), characterItemsForUser(session.user.id, id, locale)]);
  if (!view) notFound();
  const { character: c } = view;

  const slotNames = [...new Set(Object.values(EQUIP_SLOTS).flatMap((g) => g.map(([n]) => n)))];
  const labels: ItemBrowserLabels = {
    tabs: { inventory: t("tab.inventory"), cart: t("tab.cart"), storage: t("tab.storage") },
    filters: { all: t("filter.all"), usable: t("filter.usable"), equip: t("filter.equip"), etc: t("filter.etc") },
    groups: { main: t("group.main"), costume: t("group.costume"), shadow: t("group.shadow") },
    slots: Object.fromEntries(slotNames.map((n) => [n, t(`slot.${n}`)])) as ItemBrowserLabels["slots"],
    empty: t("empty"),
    emptySlot: t("emptySlot"),
    pick: t("pick"),
    stats: {
      type: t("stat.type"),
      weight: t("stat.weight"),
      atk: t("stat.atk"),
      matk: t("stat.matk"),
      def: t("stat.def"),
      range: t("stat.range"),
      equipLevel: t("stat.equipLevel"),
      weaponLevel: t("stat.weaponLevel"),
      armorLevel: t("stat.armorLevel"),
      amount: t("stat.amount"),
      cards: t("stat.cards"),
      options: t("stat.options"),
      enchant: t("stat.enchant"),
    },
    broken: t("broken"),
    bound: t("bound"),
    crafted: t("crafted"),
    expires: t("expires"),
    noInfo: t("noInfo"),
    option: t("option"),
  };
  const synced = c.account.gameSyncedAt?.toLocaleString(locale === "th" ? "th-TH" : "en-GB", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" });

  return (
    <section className="mx-auto max-w-6xl px-4 py-12">
      <Link href={{ pathname: "/game-accounts", query: { id: c.account.id } }} className="text-sm text-muted hover:text-gold-bright">
        ← {c.account.username}
      </Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-gilded">{c.name}</h1>
          <p className="text-sm text-gold-bright">
            {jobName(c.jobId)} · Base Lv {c.baseLevel} / Job Lv {c.jobLevel}
          </p>
        </div>
        <p className="max-w-sm text-right text-xs text-faint">
          {synced ? t("syncedAt", { time: synced }) : t("notSynced")}
          <br />
          {t("delayNote")}
        </p>
      </div>
      <div className="mt-6">
        <ItemBrowser equipment={view.equipment} lists={{ inventory: view.inventory, cart: view.cart, storage: view.storage }} labels={labels} locale={locale} />
      </div>
    </section>
  );
}
