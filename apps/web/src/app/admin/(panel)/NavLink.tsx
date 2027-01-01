"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const covers = (href: string, path: string) => path === href || (href !== "/admin" && path.startsWith(`${href}/`));

/** Menu link that marks the page being viewed. `all` holds every menu path: the longest match wins (/admin/shop/cash over /admin/shop). */
export function NavLink({ href, all, children }: { href: string; all: string[]; children: React.ReactNode }) {
  const path = usePathname();
  const active = covers(href, path) && !all.some((h) => h.length > href.length && covers(h, path));
  const ref = useRef<HTMLAnchorElement>(null);

  // Long menu: bring the marked item into view, moving only the menu and never the page
  useEffect(() => {
    const link = ref.current;
    const menu = link?.closest("nav");
    if (!active || !link || !menu) return;
    const l = link.getBoundingClientRect();
    const m = menu.getBoundingClientRect();
    if (l.top < m.top || l.bottom > m.bottom) menu.scrollTop += l.top - m.top - (m.height - l.height) / 2;
    if (l.left < m.left || l.right > m.right) menu.scrollLeft += l.left - m.left - (m.width - l.width) / 2;
  }, [active]);

  return (
    <Link
      ref={ref}
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-md px-3 py-2 text-sm whitespace-nowrap md:py-1.5 ${
        active ? "bg-line font-medium text-gold-bright shadow-[inset_3px_0_0_var(--gold)]" : "text-muted hover:bg-line hover:text-text"
      }`}
    >
      {children}
    </Link>
  );
}
