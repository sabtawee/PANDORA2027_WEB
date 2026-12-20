import { redirect } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";

export default async function DatabasePage({ params }: PageProps<"/[locale]/database">) {
  const locale = (await params).locale as Locale;
  redirect({ href: "/database/monsters", locale });
}
