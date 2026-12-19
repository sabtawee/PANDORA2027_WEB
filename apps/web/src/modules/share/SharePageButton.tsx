"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { usePathname } from "@/core/i18n/navigation";

/** Pages that are personal to the signed-in player: nothing worth sharing there. */
const PRIVATE_PREFIXES = ["/dashboard", "/profile", "/wallet", "/trades", "/game-accounts", "/login"];

type View = "menu" | "facebook";

/**
 * Floating "share this page" button for public pages. On phones it opens the
 * system share sheet; elsewhere a small menu with Facebook, LINE, X and copy.
 * Shares the clean page URL (no query string, so no tracking params leak),
 * with a ready-made invite message.
 *
 * Facebook ignores any text a site passes to its share dialog (its policy
 * forbids pre-filling posts), so for Facebook the message is copied to the
 * clipboard first and the user pastes it into the post.
 */
export function SharePageButton() {
  const t = useTranslations("sharePage");
  const pathname = usePathname();
  // remember which page the menu was opened on, so navigating away closes it
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const [view, setView] = useState<View>("menu");
  const [fbCopied, setFbCopied] = useState(true);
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

  const pageUrl = () => window.location.origin + window.location.pathname;
  /** The invite text, with the link inside it or (url = "") without. */
  const message = (url: string) => t("message", { url }).replace(/ +\n/g, "\n").trim();

  function close() {
    setOpenOn(null);
  }

  async function onClick() {
    const url = pageUrl();
    // touch devices: the native sheet already lists LINE, Messenger, etc.
    if ("share" in navigator && window.matchMedia("(pointer: coarse)").matches) {
      // the Facebook app drops shared text, so keep it on the clipboard to paste
      navigator.clipboard?.writeText(message(url)).catch(() => {});
      try {
        await navigator.share({ url, text: message("") });
      } catch {
        /* user cancelled */
      }
      return;
    }
    if (open) return close();
    setView("menu");
    setOpenOn(pathname);
  }

  async function startFacebook() {
    let ok = true;
    try {
      await navigator.clipboard.writeText(message(pageUrl()));
    } catch {
      ok = false;
    }
    setFbCopied(ok);
    setView("facebook");
  }

  function openWindow(href: string) {
    window.open(href, "_blank", "noopener,noreferrer,width=640,height=600");
    close();
  }

  function openFacebook() {
    openWindow(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(pageUrl())}`);
  }

  function openLine() {
    const u = encodeURIComponent(pageUrl());
    openWindow(`https://social-plugins.line.me/lineit/share?url=${u}&text=${encodeURIComponent(message(""))}`);
  }

  function openX() {
    openWindow(`https://twitter.com/intent/tweet?text=${encodeURIComponent(message(pageUrl()))}`);
  }

  async function copy() {
    const text = message(pageUrl());
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
        close();
      }, 1500);
    } catch {
      window.prompt(t("copyPrompt"), text);
    }
  }

  const items = [
    { key: "facebook", label: "Facebook", bg: "#1877F2", run: startFacebook },
    { key: "line", label: "LINE", bg: "#06C755", run: openLine },
    { key: "x", label: "X", bg: "#000000", run: openX },
  ] as const;

  return (
    <div ref={rootRef} className="fixed right-4 bottom-4 z-40 flex flex-col items-end gap-2 sm:right-6 sm:bottom-6">
      {open && view === "menu" && (
        <div role="menu" aria-label={t("label")} className="panel flex w-52 flex-col gap-1.5 p-2">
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
      {open && view === "facebook" && (
        <div role="dialog" aria-label="Facebook" className="panel flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-3 p-4">
          <p className="text-sm font-medium text-gold-bright">{fbCopied ? `✓ ${t("fbCopied")}` : t("fbCopyFailed")}</p>
          <textarea
            readOnly
            rows={7}
            value={message(pageUrl())}
            onFocus={(e) => e.currentTarget.select()}
            className="w-full resize-none rounded-lg border border-line bg-bg-sunken p-2 text-xs leading-relaxed text-muted"
          />
          <p className="text-xs text-muted">{t("fbHint")}</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setView("menu")} className="btn-ghost px-4 py-2 text-sm">
              {t("back")}
            </button>
            <button
              type="button"
              onClick={openFacebook}
              className="flex-1 rounded-full px-4 py-2 text-sm font-medium text-white transition hover:opacity-90"
              style={{ background: "#1877F2" }}
            >
              {t("fbOpen")}
            </button>
          </div>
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
