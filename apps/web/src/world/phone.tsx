"use client";
import { useEffect, useRef, type ReactNode } from "react";

/** A phone-shaped panel for in-world screens such as the street directory. */
export function Phone({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { const id = requestAnimationFrame(() => heading.current?.focus()); return () => cancelAnimationFrame(id); }, []);
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/35 p-3" onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className="flex max-h-[min(46rem,92dvh)] w-full max-w-[23rem] flex-col rounded-[2.5rem] border-[10px] border-ink bg-paper text-ink shadow-2xl">
        <div aria-hidden className="mx-auto mt-2 h-6 w-28 rounded-full bg-ink" />
        <div className="flex items-center justify-between gap-2 px-5 pb-2 pt-3">
          <h2 ref={heading} tabIndex={-1} className="text-2xl">{title}</h2>
          <button type="button" onClick={onClose} className="min-h-11 rounded-full border border-line bg-surface px-4 font-semibold hover:bg-indigo-soft">Close</button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">{children}</div>
        <div aria-hidden className="mx-auto mb-2 h-1.5 w-32 rounded-full bg-ink" />
      </div>
    </div>
  );
}
