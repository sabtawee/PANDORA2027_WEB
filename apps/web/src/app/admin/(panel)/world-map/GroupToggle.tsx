"use client";

/** Ticks or unticks every map checkbox inside the same <fieldset>. */
export function GroupToggle({ on, off }: { on: string; off: string }) {
  const set = (value: boolean) => (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.closest("fieldset")?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((c) => (c.checked = value));
  };
  return (
    <span className="flex gap-2 text-xs">
      <button type="button" onClick={set(true)} className="rounded border border-line px-2 py-0.5 text-muted hover:text-text">
        {on}
      </button>
      <button type="button" onClick={set(false)} className="rounded border border-line px-2 py-0.5 text-muted hover:text-text">
        {off}
      </button>
    </span>
  );
}
