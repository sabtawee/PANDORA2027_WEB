"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ColoredLine } from "@/modules/items/ItemBrowser";

type Info = { name: string; slots: number; image: string | null; desc: string[]; th?: string[] };
type Shown = { id: string; info: Info; box: DOMRect };

const GAP = 8;
// Its own file, fetched the first time an item is pointed at
const load = () => import("./item-info.json").then((m) => m.default as Record<string, Info>);
const target = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLElement>("[data-item]") : null);

/** Details of the item under the mouse, the keyboard focus or the finger: any element of the guides with data-item="<id>". */
export function ItemTip({ thai }: { thai: boolean }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const tip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const doc = document;
    let current: HTMLElement | null = null;
    let closed: HTMLElement | null = null; // closed with Escape, stays closed until the mouse leaves it
    let touch = false;
    const hide = () => {
      current?.removeAttribute("aria-describedby");
      current = null;
      setShown(null);
    };
    const show = async (el: HTMLElement) => {
      if (el === current) return;
      hide();
      current = el;
      const id = el.dataset.item!;
      const info = (await load().catch(() => null))?.[id];
      if (current !== el || !info) return;
      el.setAttribute("aria-describedby", "item-tip");
      setShown({ id, info, box: el.getBoundingClientRect() });
    };
    // "move", not "over": after scrolling, the item under a resting mouse opens with the next small move
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const el = target(e);
      if (el !== closed) closed = null;
      if (el && !closed) show(el);
      else if (!el && current) hide();
    };
    const down = (e: PointerEvent) => {
      touch = e.pointerType === "touch";
    };
    const focus = (e: FocusEvent) => {
      const el = target(e);
      if (el?.matches(":focus-visible")) show(el);
    };
    // A finger cannot point: the first tap shows the details, a second one closes them or follows the link
    const click = (e: MouseEvent) => {
      if (!touch) return;
      const el = target(e);
      if (el && el !== current) {
        e.preventDefault();
        e.stopPropagation();
        show(el);
      } else hide();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      closed = current;
      hide();
    };
    // Tab scrolls the next item into view: follow it. Otherwise scrolling closes the details
    const scroll = () => {
      const el = current;
      if (el?.matches(":focus-visible")) setShown((s) => s && { ...s, box: el.getBoundingClientRect() });
      else if (el) hide();
    };
    doc.addEventListener("pointermove", move);
    doc.addEventListener("pointerdown", down);
    doc.addEventListener("click", click, true);
    doc.addEventListener("focusin", focus);
    doc.addEventListener("focusout", hide);
    doc.addEventListener("keydown", key);
    doc.documentElement.addEventListener("pointerleave", hide);
    window.addEventListener("scroll", scroll, { capture: true, passive: true });
    window.addEventListener("resize", hide);
    return () => {
      doc.removeEventListener("pointermove", move);
      doc.removeEventListener("pointerdown", down);
      doc.removeEventListener("click", click, true);
      doc.removeEventListener("focusin", focus);
      doc.removeEventListener("focusout", hide);
      doc.removeEventListener("keydown", key);
      doc.documentElement.removeEventListener("pointerleave", hide);
      window.removeEventListener("scroll", scroll, { capture: true });
      window.removeEventListener("resize", hide);
    };
  }, []);

  // Under the item, else above it, else beside it, always inside the window
  useLayoutEffect(() => {
    const el = tip.current;
    if (!el || !shown) return;
    const { box } = shown;
    if (el.scrollHeight > el.clientHeight) el.style.width = "36rem";
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const width = document.documentElement.clientWidth;
    const height = window.innerHeight;
    let left = box.left;
    let top = box.bottom + GAP;
    if (top + h > height - GAP) {
      if (box.top - GAP - h >= GAP) top = box.top - GAP - h;
      else if (box.right + GAP + w <= width - GAP) left = box.right + GAP;
      else if (box.left - GAP - w >= GAP) left = box.left - GAP - w;
    }
    el.style.left = `${Math.max(GAP, Math.min(left, width - w - GAP))}px`;
    el.style.top = `${Math.max(GAP, Math.min(top, height - h - GAP))}px`;
    el.style.visibility = "visible";
  }, [shown]);

  if (!shown) return null;
  const { id, info } = shown;
  return (
    <div
      key={id}
      ref={tip}
      id="item-tip"
      role="tooltip"
      style={{ visibility: "hidden" }}
      className="pointer-events-none fixed left-0 top-0 z-[100] max-h-[calc(100dvh-1rem)] w-80 max-w-[calc(100vw-1rem)] overflow-hidden rounded-xl border border-gold/50 bg-bg-raised text-left shadow-2xl shadow-black/60"
    >
      <div className="flex items-center gap-3 border-b border-line p-3">
        {info.image && (
          <span className="grid h-16 w-14 shrink-0 place-items-center overflow-hidden rounded-md bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/guide/${info.image}`} alt="" className="max-h-full max-w-full object-contain" />
          </span>
        )}
        <div className="min-w-0">
          <p className="font-medium leading-snug text-gold-bright">
            {info.name}
            {info.slots > 0 && ` [${info.slots}]`}
          </p>
          <p className="mt-0.5 text-xs text-muted">ID {id}</p>
        </div>
      </div>
      <div className="p-3 text-xs leading-relaxed text-text">
        {((thai && info.th) || info.desc).map((l, i) => (/^_+$/.test(l.trim()) ? <hr key={i} className="my-1.5 border-line" /> : <p key={i}><ColoredLine line={l} /></p>))}
      </div>
    </div>
  );
}
