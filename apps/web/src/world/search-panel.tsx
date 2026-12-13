"use client";
// Street Discovery: search the street directory and the named places, then get guided there or jump straight there.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { DESTINATIONS, NEIGHBOURHOOD_AREAS, STATUS_TEXT, STREETS, searchStreets, streetById, type Landmark, type StreetRecord, type Verification } from "@ikole/shared";

const BADGE: Record<Verification, string> = {
  verified: "bg-leaf text-white", "map-traced": "bg-[#26347a] text-white", provisional: "bg-harvest text-ink", unplaced: "bg-white/15 text-white",
};
const SHORT: Record<Verification, string> = { verified: "Verified", "map-traced": "Map-traced", provisional: "Provisional", unplaced: "Not placed" };

export type Pick = { kind: "street"; street: StreetRecord } | { kind: "place"; place: Landmark };

export function SearchPanel({ initialTab = "streets", onGuide, onGo, onShow, onClose }: {
  initialTab?: "streets" | "places"; onGuide: (p: Pick) => void; onGo: (p: Pick) => void; onShow: (p: Pick) => void; onClose: () => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState(initialTab);
  const [query, setQuery] = useState("");
  const [hood, setHood] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { input.current?.focus(); }, [tab]);
  const streets = useMemo(() => searchStreets(query, hood || undefined), [query, hood]);
  const places = useMemo(() => {
    const q = query.toLowerCase().trim();
    return DESTINATIONS.filter((d) => !q || d.name.toLowerCase().includes(q));
  }, [query]);
  const counts = useMemo(() => {
    const c: Record<Verification, number> = { verified: 0, "map-traced": 0, provisional: 0, unplaced: 0 };
    for (const s of STREETS) if (!s.name.startsWith("Unnamed")) c[s.status]++;
    return c;
  }, []);
  const chip = (on: boolean) => `min-h-9 shrink-0 rounded-full px-3 text-sm font-semibold ${on ? "bg-harvest text-ink" : "bg-white/10 text-white hover:bg-white/20"}`;

  return (
    <div className="flex h-full max-h-[min(44rem,calc(100dvh-2rem))] w-full max-w-xl flex-col overflow-hidden rounded-panel border border-white/15 bg-[#0e1530]/95 text-white shadow-2xl backdrop-blur-md" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3">
        <h2 id={`${id}-title`} className="text-xl">Street Discovery</h2>
        <button type="button" onClick={onClose} className="min-h-11 rounded-control border border-white/30 px-4 font-semibold hover:bg-white/10">Close</button>
      </div>
      <div className="space-y-3 px-5 pt-4">
        <div role="tablist" aria-label="What to search" className="flex gap-2">
          {(["streets", "places"] as const).map((t) => (
            <button key={t} role="tab" type="button" aria-selected={tab === t} onClick={() => { setTab(t); setOpen(null); }} className={chip(tab === t)}>{t === "streets" ? "Streets" : "Places"}</button>
          ))}
        </div>
        <label htmlFor={`${id}-q`} className="sr-only">Search</label>
        <input
          id={`${id}-q`} ref={input} type="search" value={query} onChange={(e) => { setQuery(e.target.value); setOpen(null); }}
          placeholder={tab === "streets" ? "Street or neighbourhood, e.g. Ogundana or Idemo" : "Place, e.g. Stadium"}
          className="min-h-11 w-full rounded-control border border-white/25 bg-white/10 px-3 text-white placeholder:text-white/50"
          onKeyDown={(e) => e.stopPropagation()}
        />
        {tab === "streets" && (
          <div role="group" aria-label="Neighbourhood" className="flex gap-2 overflow-x-auto pb-1">
            <button type="button" aria-pressed={!hood} onClick={() => setHood("")} className={chip(!hood)}>All</button>
            {NEIGHBOURHOOD_AREAS.map((n) => <button key={n.slug} type="button" aria-pressed={hood === n.name} onClick={() => setHood(n.name)} className={chip(hood === n.name)}>{n.name}</button>)}
          </div>
        )}
        <p role="status" className="text-xs text-white/60">
          {tab === "streets"
            ? `${streets.length} found. The directory is preliminary: ${counts.provisional} names are on game streets at provisional positions, ${counts.unplaced} are not placed yet, none are verified.`
            : `${places.length} places. Names marked "placeholder" are invented positions.`}
        </p>
      </div>
      <ul className="mt-2 grow space-y-2 overflow-y-auto px-5 pb-5">
        {tab === "streets" && streets.slice(0, 120).map((s) => {
          const expanded = open === s.id;
          return (
            <li key={s.id} className="rounded-control border border-white/10 bg-white/5">
              <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : s.id)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-white/10">
                <span className="grow">
                  <span className="block font-semibold">{s.name}</span>
                  <span className="block text-xs text-white/60">{s.kind}{s.neighbourhoods.length ? ` · ${s.neighbourhoods.join(", ")}` : ""}</span>
                </span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${BADGE[s.status]}`}>{SHORT[s.status]}</span>
              </button>
              {expanded && (
                <div className="space-y-2 border-t border-white/10 px-3 py-3 text-sm">
                  <p className="text-white/80"><strong>{STATUS_TEXT[s.status]}.</strong> {s.note}</p>
                  {s.connected.length > 0 && <p className="text-white/70">Meets: {s.connected.map((c) => streetById(c)?.name).filter(Boolean).slice(0, 6).join(", ")}</p>}
                  {s.landmarks.length > 0 && <p className="text-white/70">Near: {s.landmarks.join(", ")}</p>}
                  {s.geometry ? (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button type="button" onClick={() => onGuide({ kind: "street", street: s })} className="min-h-11 rounded-control bg-harvest px-4 font-semibold text-ink hover:brightness-110">Guide me there</button>
                      <button type="button" onClick={() => onGo({ kind: "street", street: s })} className="min-h-11 rounded-control border border-white/40 px-4 font-semibold hover:bg-white/10">Go there now</button>
                      <button type="button" onClick={() => onShow({ kind: "street", street: s })} className="min-h-11 rounded-control border border-white/40 px-4 font-semibold hover:bg-white/10">Show on map</button>
                    </div>
                  ) : <p className="rounded-control bg-white/10 px-3 py-2 text-white/80">There is nowhere to go yet: this street&apos;s position has not been recorded. It will appear once it is verified.</p>}
                </div>
              )}
            </li>
          );
        })}
        {tab === "places" && places.map((p) => (
          <li key={p.name} className="flex flex-wrap items-center gap-2 rounded-control border border-white/10 bg-white/5 px-3 py-2">
            <span className="grow font-semibold">{p.name}</span>
            <button type="button" onClick={() => onGuide({ kind: "place", place: p })} className="min-h-11 rounded-control bg-harvest px-3 text-sm font-semibold text-ink">Guide me</button>
            <button type="button" onClick={() => onGo({ kind: "place", place: p })} className="min-h-11 rounded-control border border-white/40 px-3 text-sm font-semibold hover:bg-white/10">Go now</button>
          </li>
        ))}
        {tab === "streets" && streets.length === 0 && <li className="text-white/70">No match. Check the spelling, or choose All neighbourhoods.</li>}
      </ul>
    </div>
  );
}
