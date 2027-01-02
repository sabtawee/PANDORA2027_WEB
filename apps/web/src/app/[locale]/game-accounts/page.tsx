import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { auth } from "@/core/auth";
import { redirect } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { GameAccountsDashboard } from "@/modules/game-account/GameAccountsDashboard";
import { isGameAccountEnabled } from "@/modules/game-account/service";

export async function generateMetadata({ params }: PageProps<"/[locale]/game-accounts">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "gameAccount" });
  return buildMetadata({ locale, path: "/game-accounts", title: t("pageTitle"), description: t("pageTitle"), noindex: true });
}

export default async function GameAccountsPage({ params, searchParams }: PageProps<"/[locale]/game-accounts">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);

  const session = await auth();
  if (!session?.user) return redirect({ href: "/login", locale });

  const [t, sp, enabled] = await Promise.all([getTranslations("gameAccount"), searchParams, isGameAccountEnabled()]);

  return (
    <section className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-display text-3xl text-gilded">{t("pageTitle")}</h1>
      <p className="mt-2 text-sm text-muted">{t("pageIntro")}</p>
      {enabled ? (
        <GameAccountsDashboard
          userId={session.user.id}
          locale={locale}
          result={typeof sp.game === "string" ? sp.game : undefined}
          passwordError={typeof sp.pw === "string" ? sp.pw : undefined}
          selectedId={typeof sp.id === "string" ? sp.id : undefined}
        />
      ) : (
        <p className="panel mt-6 p-6 text-sm text-muted">{t("result.disabled")}</p>
      )}
    </section>
  );
}
