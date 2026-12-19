"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { usePathname } from "@/core/i18n/navigation";

/** Pages that are personal to the signed-in player: nothing worth sharing there. */
const PRIVATE_PREFIXES = ["/dashboard", "/profile", "/wallet", "/trades", "/game-accounts", "/login"];

/**
 * Floating "share this page" button for public pages. On phones it opens the
 * system share sheet; elsewhere a small menu with Facebook, LINE, X and copy.
 * Shares the clean page URL (no query string, so no tracking params leak).
 */
export function SharePageButton() {
  const t = useTranslations("sharePage");
  const pathname = usePathname();
  // remember which page the menu was opened on, so navigating away closes it
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (v: boolean) => setOpenOn(v ? pathname : null);
  const [copied, setCopied] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpenOn(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;

  const current = () => ({ url: window.location.origin + window.location.pathname, title: document.title });

  async function onClick() {
    const { url, title } = current();
    // touch devices: the native sheet already lists LINE, Messenger, etc.
    if ("share" in navigator && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ url, title });
      } catch {
        /* user cancelled */
      }
      return;
    }
    setOpen(!open);
  }

  function openShare(kind: "facebook" | "line" | "x") {
    const { url, title } = current();
    const u = encodeURIComponent(url);
    const msg = encodeURIComponent(title);
    const href = {
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${u}`,
      line: `https://social-plugins.line.me/lineit/share?url=${u}&text=${msg}`,
      x: `https://twitter.com/intent/tweet?url=${u}&text=${msg}`,
    }[kind];
    window.open(href, "_blank", "noopener,noreferrer,width=640,height=560");
    setOpen(false);
  }

  async function copy() {
    const { url } = current();
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
        setOpen(false);
      }, 1500);
    } catch {
      window.prompt(t("copyPrompt"), url);
    }
  }

  const items = [
    { key: "facebook", label: "Facebook", bg: "#1877F2", run: () => openShare("facebook") },
    { key: "line", label: "LINE", bg: "#06C755", run: () => openShare("line") },
    { key: "x", label: "X", bg: "#000000", run: () => openShare("x") },
  ] as const;

  return (
    <div ref={rootRef} className="fixed right-4 bottom-4 z-40 flex flex-col items-end gap-2 sm:right-6 sm:bottom-6">
      {open && (
        <div role="menu" aria-label={t("label")} className="panel flex w-48 flex-col gap-1.5 p-2">
          {items.map((s) => (
            <button
              key={s.key}
              type="button"
              role="menuitem"
              onClick={s.run}
              className="rounded-lg px-3 py-2 text-left text-sm font-medium text-white transition hover:opacity-90"
              style={{ background: s.bg }}
            >
              {s.label}
            </button>
          ))}
          <button type="button" role="menuitem" onClick={copy} className="btn-ghost justify-start rounded-lg px-3 py-2 text-sm">
            {copied ? t("copied") : t("copy")}
          </button>
        </div>
      )}
      <button
        type="button"
        onClick={onClick}
        aria-haspopup="menu"
        aria-expanded={open}
        className="btn-gold px-4 py-3 text-sm shadow-lg"
      >
        <svg aria-hidden viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
        </svg>
        <span>{t("label")}</span>
      </button>
    </div>
  );
}
