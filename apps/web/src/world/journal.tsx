"use client";
// The journal: profile and statistics, achievements, inventory, saved places and challenges.
import { useId, useState } from "react";
import {
  ACHIEVEMENTS, FOODS, NEIGHBOURHOOD_AREAS, STREETS, TOKENS, WARDROBE, formatNaira, unlocksFor,
  type ActiveChallenge, type PlayerProfile, type Progress, type SavedPlace, type Wallet,
} from "@ikole/shared";

type Tab = "profile" | "achievements" | "inventory" | "places" | "challenges";
const TABS: { id: Tab; label: string }[] = [
  { id: "profile", label: "Profile" }, { id: "achievements", label: "Achievements" }, { id: "inventory", label: "Inventory" },
  { id: "places", label: "Saved places" }, { id: "challenges", label: "Challenges" },
];
const btn = "min-h-11 rounded-control px-4 font-semibold";

export function Journal({ initialTab = "profile", profile, progress, wallet, active, onEditCharacter, onSavePlace, onGoPlace, onRemovePlace, onStartChallenge, onAbandon, onClose }: {
  initialTab?: Tab; profile: PlayerProfile; progress: Progress; wallet: Wallet; active: ActiveChallenge | null;
  onEditCharacter: () => void; onSavePlace: (name: string) => void; onGoPlace: (p: SavedPlace) => void; onRemovePlace: (p: SavedPlace) => void;
  onStartChallenge: () => void; onAbandon: () => void; onClose: () => void;
}) {
  const id = useId();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [placeName, setPlaceName] = useState("");
  const named = STREETS.filter((s) => !s.name.startsWith("Unnamed"));
  const unlocked = unlocksFor(progress.tokens.length);
  const earned = wallet.history.filter((t) => t.kind === "reward").reduce((s, t) => s + t.amount, 0);
  const stat = (label: string, value: string) => <div className="rounded-control bg-white/5 px-3 py-2"><p className="text-xs text-white/60">{label}</p><p className="font-display text-lg font-bold">{value}</p></div>;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} className="flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-panel border border-white/15 bg-[#0e1530]/95 text-white shadow-2xl backdrop-blur-md">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
        <h2 id={`${id}-t`} className="text-xl">Journal</h2>
        <button type="button" onClick={onClose} autoFocus className={`${btn} bg-harvest text-ink`}>Close</button>
      </div>
      <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-white/10 p-2">
        {TABS.map((t) => <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`min-h-10 shrink-0 rounded-control px-3 text-sm font-semibold ${tab === t.id ? "bg-white/15 text-harvest" : "hover:bg-white/10"}`}>{t.label}</button>)}
      </div>
      <div role="tabpanel" className="min-h-0 grow space-y-4 overflow-y-auto p-5">
        {tab === "profile" && <>
          <div className="flex items-center justify-between gap-3">
            <div><p className="font-display text-2xl font-bold">{profile.name}</p><p className="text-sm text-white/60">Explorer of Ikole-Ekiti · {formatNaira(wallet.balance)} game money</p></div>
            <button type="button" onClick={onEditCharacter} className={`${btn} border border-white/35 hover:bg-white/10`}>Edit character</button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {stat("Streets discovered", `${progress.streets.length} / ${named.filter((s) => s.geometry).length}`)}
            {stat("Neighbourhoods", `${progress.hoods.length} / ${NEIGHBOURHOOD_AREAS.length}`)}
            {stat("Places visited", `${progress.places.length}`)}
            {stat("Town tokens", `${progress.tokens.length} / ${TOKENS.length}`)}
            {stat("Walked", `${(progress.walked / 1000).toFixed(2)} km`)}
            {stat("Driven", `${(progress.driven / 1000).toFixed(2)} km`)}
            {stat("Buildings entered", `${progress.rooms.length}`)}
            {stat("Achievements", `${progress.achievements.length} / ${ACHIEVEMENTS.length}`)}
            {stat("Rewards earned", formatNaira(earned))}
          </div>
          <p className="text-xs text-white/55">Progress is saved in this browser only. Distances are in the game town, which is about one fifth of real size.</p>
        </>}
        {tab === "achievements" && <ul className="space-y-2">
          {ACHIEVEMENTS.map((a) => {
            const done = progress.achievements.includes(a.id);
            return (
              <li key={a.id} className={`flex items-center gap-3 rounded-control px-3 py-2 ${done ? "bg-leaf/30" : "bg-white/5"}`}>
                <span aria-hidden="true" className={`grid size-9 shrink-0 place-items-center rounded-full ${done ? "bg-harvest text-ink" : "bg-white/10 text-white/40"}`}>{done ? "★" : "☆"}</span>
                <span className="grow"><span className="block font-semibold">{a.label}</span><span className="block text-sm text-white/65">{a.text}</span></span>
                <span className="text-sm text-white/70">{done ? "Done" : formatNaira(a.reward)}</span>
              </li>
            );
          })}
        </ul>}
        {tab === "inventory" && <>
          <section>
            <h3 className="mb-2">Clothing</h3>
            <ul className="flex flex-wrap gap-1.5">
              {[...WARDROBE.outfitStyle, ...WARDROBE.hair, ...WARDROBE.accessory, ...WARDROBE.pattern].filter((o) => o.unlock).map((o) => {
                const has = (o.unlock ?? 0) <= unlocked;
                return <li key={o.id} className={`rounded-control px-3 py-1.5 text-sm ${has ? "bg-harvest/90 font-semibold text-ink" : "bg-white/5 text-white/45"}`}>{o.label}{has ? "" : ` · ${(o.unlock ?? 0) * 5} tokens`}</li>;
              })}
            </ul>
            <p className="mt-2 text-xs text-white/55">Plus all the standard clothes in the character creator.</p>
          </section>
          <section>
            <h3 className="mb-2">Bag</h3>
            {Object.keys(wallet.bag).length === 0 ? <p className="text-sm text-white/65">Empty. Buy food from the Kitchen app on your phone.</p>
              : <ul className="space-y-1">{Object.entries(wallet.bag).map(([fid, n]) => <li key={fid} className="flex justify-between rounded-control bg-white/5 px-3 py-1.5 text-sm"><span>{FOODS.find((f) => f.id === fid)?.name ?? fid}</span><span>×{n}</span></li>)}</ul>}
          </section>
          <section>
            <h3 className="mb-2">Town tokens</h3>
            <p className="text-sm text-white/75">{progress.tokens.length} of {TOKENS.length} collected. They glow gold beside the roads; the next unlock is at {(unlocked + 1) * 5}.</p>
          </section>
        </>}
        {tab === "places" && <>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); onSavePlace(placeName.trim() || `Place ${progress.saved.length + 1}`); setPlaceName(""); }}>
            <label htmlFor={`${id}-p`} className="sr-only">Name for this place</label>
            <input id={`${id}-p`} value={placeName} onChange={(e) => setPlaceName(e.target.value)} onKeyDown={(e) => e.stopPropagation()} maxLength={40} placeholder="Name this spot, e.g. Uncle's house"
              className="min-h-11 grow rounded-control border border-white/25 bg-white/10 px-3 text-white placeholder:text-white/45" />
            <button type="submit" className={`${btn} bg-harvest text-ink`} disabled={progress.saved.length >= 20}>Save where I am</button>
          </form>
          {progress.saved.length === 0 ? <p className="text-sm text-white/65">No saved places yet.</p> : (
            <ul className="space-y-2">{progress.saved.map((p, i) => (
              <li key={`${p.name}${i}`} className="flex items-center gap-2 rounded-control bg-white/5 px-3 py-2">
                <span className="grow font-semibold">{p.name}</span>
                <button type="button" onClick={() => onGoPlace(p)} className={`${btn} border border-white/35 text-sm`}>Go there</button>
                <button type="button" onClick={() => onRemovePlace(p)} className={`${btn} text-sm text-white/70 hover:bg-white/10`} aria-label={`Remove ${p.name}`}>Remove</button>
              </li>
            ))}</ul>
          )}
        </>}
        {tab === "challenges" && <>
          {active ? (
            <div className="rounded-control border border-harvest/60 bg-white/5 p-4">
              <p className="font-display text-lg font-bold">{active.label}</p>
              <p className="text-sm text-white/75">{active.text}</p>
              <p className="mt-1 text-sm">Reward {formatNaira(active.reward)}</p>
              <button type="button" onClick={onAbandon} className={`${btn} mt-3 border border-white/35`}>Give up</button>
            </div>
          ) : (
            <div className="rounded-control bg-white/5 p-4">
              <p className="text-sm text-white/75">Timed tasks around town: find a street, explore a neighbourhood, race to a landmark, or hunt for tokens. Rewards are game money.</p>
              <button type="button" onClick={onStartChallenge} className={`${btn} mt-3 bg-harvest text-ink`}>Start a challenge</button>
            </div>
          )}
          <p className="text-sm text-white/65">Completed: {progress.challenges.length}</p>
        </>}
      </div>
    </div>
  );
}
