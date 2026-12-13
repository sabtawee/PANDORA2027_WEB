import Image from "next/image";
import { getTranslations } from "next-intl/server";

/**
 * Home page "choose your path": the six 1st classes, each with its 2nd class
 * in the same column below. Art lives in public/classes (built by
 * scripts/classes/build.mjs from the official artwork, © Gravity).
 */
const PATHS = [
  { first: "swordman", second: "knight", tint: "#e0644c" },
  { first: "mage", second: "wizard", tint: "#8f6bff" },
  { first: "merchant", second: "blacksmith", tint: "#d98b3a" },
  { first: "acolyte", second: "priest", tint: "#f1cf7a" },
  { first: "thief", second: "assassin", tint: "#4fb3c9" },
  { first: "archer", second: "hunter", tint: "#5fbf7a" },
] as const;

type ClassKey = (typeof PATHS)[number]["first" | "second"];

function ClassCard({ k, tint, delay }: { k: ClassKey; tint: string; delay: number }) {
  return (
    <li data-reveal style={{ "--reveal-delay": `${delay}ms` } as React.CSSProperties}>
      <div className="panel lift group relative flex h-full flex-col items-center overflow-hidden px-3 pt-4 pb-5 text-center">
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-1 opacity-70 transition-opacity group-hover:opacity-100"
          style={{ background: tint }}
        />
        <div
          aria-hidden
          className="absolute inset-x-0 top-6 mx-auto h-40 w-40 rounded-full opacity-25 blur-2xl transition-opacity group-hover:opacity-45"
          style={{ background: tint }}
        />
        <div className="relative h-44 w-full transition-transform duration-500 group-hover:-translate-y-1 group-hover:scale-105">
          <ClassArt k={k} />
        </div>
        <ClassText k={k} tint={tint} />
      </div>
    </li>
  );
}

function ClassArt({ k }: { k: ClassKey }) {
  return (
    <Image
      src={`/classes/${k}.png`}
      alt=""
      fill
      sizes="(min-width: 1024px) 180px, (min-width: 640px) 30vw, 45vw"
      className="object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.5)]"
    />
  );
}

async function ClassText({ k, tint }: { k: ClassKey; tint: string }) {
  const t = await getTranslations("classes");
  return (
    <>
      <p className="relative mt-3 font-display text-lg" style={{ color: tint }}>
        {t(`${k}.name`)}
      </p>
      <p className="relative mt-1 text-xs leading-relaxed text-muted">{t(`${k}.desc`)}</p>
    </>
  );
}

export async function ClassShowcase() {
  const t = await getTranslations("classes");
  const tiers = [
    { label: t("first"), key: "first" as const },
    { label: t("second"), key: "second" as const },
  ];
  return (
    <section className="mx-auto mt-20 max-w-6xl px-4">
      <h2 data-reveal className="text-center font-display text-3xl text-gilded">
        {t("title")}
      </h2>
      <p data-reveal style={{ "--reveal-delay": "100ms" } as React.CSSProperties} className="mx-auto mt-3 max-w-2xl text-center text-muted">
        {t("subtitle")}
      </p>
      {tiers.map((tier, row) => (
        <div key={tier.key} className={row === 0 ? "mt-10" : "mt-8"}>
          <p data-reveal className="mb-3 flex items-center gap-3 font-display text-sm text-muted">
            <span className="h-px flex-1 bg-current opacity-30" />
            {tier.label}
            <span className="h-px flex-1 bg-current opacity-30" />
          </p>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {PATHS.map((p, i) => (
              <ClassCard key={p[tier.key]} k={p[tier.key]} tint={p.tint} delay={i * 90} />
            ))}
          </ul>
        </div>
      ))}
      <p className="mt-4 text-center text-xs text-faint">{t("artCredit")}</p>
    </section>
  );
}
