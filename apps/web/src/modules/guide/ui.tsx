import type { ReactNode } from "react";
import Image from "next/image";
import { Link } from "@/core/i18n/navigation";
import { guideItem } from "./data";

export function GuideHero({ back, icon, title, subtitle, children }: { back: string; icon: string; title: string; subtitle: string; children?: ReactNode }) {
  return (
    <header>
      <Link href="/guide" className="text-sm text-muted hover:text-text">
        ← {back}
      </Link>
      <div className="mt-6 flex items-center gap-4">
        <Image src={icon} alt="" width={43} height={43} unoptimized className="h-16 w-16 shrink-0 [image-rendering:pixelated]" />
        <h1 className="font-display text-3xl text-gilded sm:text-4xl">{title}</h1>
      </div>
      <p className="mt-4 max-w-2xl leading-relaxed text-muted">{subtitle}</p>
      {children}
    </header>
  );
}

export function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="mt-14">
      <h2 className="font-display text-2xl text-gilded">{title}</h2>
      {note && <p className="mt-2 text-sm text-muted">{note}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function Steps({ steps }: { steps: { title: string; body: string }[] }) {
  return (
    <ol className="grid gap-4 sm:grid-cols-2">
      {steps.map((s, i) => (
        <li key={s.title} className="panel flex gap-4 p-5">
          <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-gold/50 font-display text-gold-bright">
            {i + 1}
          </span>
          <div>
            <h3 className="font-medium">{s.title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted">{s.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function Points({ list }: { list: string[] }) {
  return (
    <ul className="list-disc space-y-2 pl-5 leading-relaxed text-muted marker:text-gold/60">
      {list.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  );
}

export function FaqList({ list }: { list: { q: string; a: string }[] }) {
  return (
    <div className="panel divide-y divide-line/60">
      {list.map((f) => (
        <details key={f.q} className="group p-4">
          <summary className="cursor-pointer font-medium marker:text-gold hover:text-gold-bright">{f.q}</summary>
          <p className="mt-2 pl-4 text-sm leading-relaxed text-muted">{f.a}</p>
        </details>
      ))}
    </div>
  );
}

export function ItemPicture({ id, size = 48 }: { id: number; size?: number }) {
  const item = guideItem(id);
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden rounded-lg bg-white" style={{ width: size, height: size }}>
      {item.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/guide/items/${item.image}`} alt="" loading="lazy" width={size} height={size} className="object-contain" style={{ width: size, height: size }} />
      )}
    </span>
  );
}
