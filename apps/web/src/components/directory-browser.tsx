"use client";
import { useId, useMemo, useState } from "react";
import { DIRECTORY_STATUS, NEIGHBOURHOODS, searchDirectory } from "@ikole/shared";

export function DirectoryBrowser() {
  const id = useId();
  const [query, setQuery] = useState("");
  const [slug, setSlug] = useState("");
  const results = useMemo(() => searchDirectory(query, slug || undefined), [query, slug]);
  const chip = (active: boolean) =>
    `min-h-11 rounded-control border px-4 font-medium ${active ? "border-indigo bg-indigo text-white" : "border-line bg-surface hover:bg-indigo-soft"}`;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">Search streets and roads</label>
      <input id={id} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="For example: Ogundana"
        className="min-h-11 w-full max-w-md rounded-control border border-muted/50 bg-surface px-3" />
      <div role="group" aria-label="Filter by neighbourhood" className="mt-4 flex flex-wrap gap-2">
        <button type="button" aria-pressed={slug === ""} onClick={() => setSlug("")} className={chip(slug === "")}>All</button>
        {NEIGHBOURHOODS.map((n) => (
          <button key={n.slug} type="button" aria-pressed={slug === n.slug} onClick={() => setSlug(n.slug)} className={chip(slug === n.slug)}>{n.name}</button>
        ))}
      </div>
      <p role="status" className="mt-4 text-sm text-muted">{results.length} {results.length === 1 ? "name" : "names"} shown</p>
      {results.length === 0 ? (
        <p className="mt-4">No match. Check the spelling, or clear the filter.</p>
      ) : (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {results.map((e) => (
            <li key={e.name} className="rounded-panel border border-line bg-surface p-4">
              <p className="font-display text-lg font-bold">{e.name}</p>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                <span className="rounded-control bg-indigo-soft px-2 py-0.5 font-semibold text-indigo">{e.kind}</span>
                {e.neighbourhoods.map((n) => <span key={n.slug} className="rounded-control bg-leaf/10 px-2 py-0.5 font-semibold text-leaf">{n.name}</span>)}
                <span className="rounded-control bg-harvest/20 px-2 py-0.5 font-semibold text-ink">{DIRECTORY_STATUS}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
