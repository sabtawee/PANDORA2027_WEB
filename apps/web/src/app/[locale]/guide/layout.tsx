import { ItemTip } from "@/modules/guide/ItemTip";

export default async function GuideLayout({ children, params }: LayoutProps<"/[locale]/guide">) {
  const { locale } = await params;
  return (
    <>
      {children}
      <ItemTip thai={locale === "th"} />
    </>
  );
}
