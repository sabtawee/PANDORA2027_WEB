import { Link } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { getLegalDoc } from "./content";

export function LegalPage({ kind, locale }: { kind: "privacy" | "terms"; locale: Locale }) {
  const doc = getLegalDoc(kind, locale);
  const other = kind === "privacy" ? getLegalDoc("terms", locale) : getLegalDoc("privacy", locale);

  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
      <h1 className="font-display text-3xl text-gilded sm:text-4xl">{doc.title}</h1>
      <p className="mt-2 text-sm text-faint">{doc.updated}</p>
      <p className="mt-6 leading-relaxed text-muted">{doc.intro}</p>

      <div className="mt-10 space-y-8">
        {doc.sections.map((s) => (
          <section key={s.heading}>
            <h2 className="text-lg font-semibold text-gold-bright">{s.heading}</h2>
            {s.body?.map((p) => (
              <p key={p} className="mt-3 leading-relaxed text-muted">
                {p}
              </p>
            ))}
            {s.list && (
              <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-muted marker:text-gold/60">
                {s.list.map((li) => (
                  <li key={li}>{li}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      <p className="mt-12 border-t border-line/70 pt-6 text-sm">
        <Link href={kind === "privacy" ? "/terms" : "/privacy"} className="text-gold hover:text-gold-bright">
          {other.title} →
        </Link>
      </p>
    </article>
  );
}
