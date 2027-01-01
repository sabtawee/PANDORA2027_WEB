"use client";

import { useRef, useState } from "react";

/** The script with a copy button. Keeps the tabs, the game needs them. */
export function CopyScript({ text }: { text: string }) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [state, setState] = useState<"" | "done" | "failed">("");

  async function copy() {
    let ok = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // no clipboard access on plain http
      area.current?.select();
      ok = document.execCommand("copy");
    }
    setState(ok ? "done" : "failed");
  }

  return (
    <div>
      <button type="button" onClick={copy} className="btn-gold px-5 py-2 text-sm">
        {state === "done" ? "คัดลอกแล้ว" : "คัดลอกสคริปต์"}
      </button>
      {state === "failed" && <span className="ml-3 text-sm text-ember">คัดลอกไม่ได้ ให้กด Ctrl+C ที่กล่องข้างล่าง</span>}
      <textarea ref={area} readOnly wrap="off" rows={10} value={text} aria-label="สคริปต์" className="mt-3 block w-full rounded-md border border-line bg-bg-sunken p-3 font-mono text-xs text-muted" />
    </div>
  );
}
