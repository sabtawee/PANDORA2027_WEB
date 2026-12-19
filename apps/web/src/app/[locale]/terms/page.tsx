import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import type { Locale } from "@/core/i18n/routing";
import { buildMetadata } from "@/core/seo";
import { getLegalDoc } from "@/modules/legal/content";
import { LegalPage } from "@/modules/legal/LegalPage";

export async function generateMetadata({ params }: PageProps<"/[locale]/terms">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const doc = getLegalDoc("terms", locale);
  return buildMetadata({ locale, path: "/terms", title: doc.title, description: doc.description });
}

export default async function TermsPage({ params }: PageProps<"/[locale]/terms">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  return <LegalPage kind="terms" locale={locale} />;
}
