"use client";
// The opening screen: the game's name, the five ways to play, and an honest word about the map.
import { useId, useState } from "react";
import { GAME_MODES, type GameMode } from "./env";

const ICONS: Record<GameMode, string> = {
  free: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm4 6-2.5 5.5L8 16l2.5-5.5L16 8Z",
  drive: "M5 16h14l-1.5-5h-11L5 16Zm0 0v3m14-3v3M7.5 13h.01M16.5 13h.01M7 11l1.5-4h7L17 11",
  discovery: "M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12Zm10 16-5.6-5.6",
  walk: "M13 4a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm-1 4-3 4 3 2-1 6m1-12 3 3 3 1m-6-1-2 9",
  navigate: "M12 2 20 21 12 16 4 21Z",
};

export function TitleScreen({ name, initial, onStart }: { name: string; initial: GameMode; onStart: (mode: GameMode) => void }) {
  const [mode, setMode] = useState<GameMode>(initial);
  const id = useId();
  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-end overflow-y-auto bg-gradient-to-t from-[#070b1a] via-[#070b1a]/80 to-[#070b1a]/10 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-white sm:p-8" role="dialog" aria-modal="true" aria-labelledby={`${id}-t`}>
      <div className="mx-auto w-full max-w-5xl">
        <p className="text-xs font-bold uppercase tracking-[0.35em] text-harvest">Open-world street explorer</p>
        <h1 id={`${id}-t`} className="mt-1 font-display text-5xl font-extrabold tracking-tight sm:text-7xl">IKOLE <span className="text-harvest">3D</span></h1>
        <p className="mt-1 font-display text-lg text-white/85 sm:text-2xl">Explore Ikole-Ekiti, on foot or at the wheel. Playing as {name}.</p>
        <fieldset className="mt-6">
          <legend className="sr-only">Choose how to play</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 sm:gap-3">
            {GAME_MODES.map((m) => (
              <label key={m.id} className={`group flex cursor-pointer flex-col gap-2 rounded-panel border p-3 transition ${mode === m.id ? "border-harvest bg-white/15 shadow-[0_0_0_1px_#d99a2b]" : "border-white/15 bg-white/5 hover:bg-white/10"}`}>
                <input type="radio" name={`${id}-m`} className="sr-only" checked={mode === m.id} onChange={() => setMode(m.id)} />
                <svg viewBox="0 0 24 24" className={`size-7 ${mode === m.id ? "text-harvest" : "text-white/80"}`} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[m.id]} /></svg>
                <span className="font-display text-base font-bold leading-tight">{m.label}</span>
                <span className="text-xs leading-snug text-white/70">{m.text}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="mt-5 flex flex-wrap items-center gap-4">
          <button type="button" onClick={() => onStart(mode)} autoFocus className="min-h-12 rounded-control bg-harvest px-8 font-display text-lg font-bold text-ink shadow-lg hover:brightness-110">Start</button>
          <p className="max-w-2xl text-xs leading-relaxed text-white/65">
            This is a game map, not a survey. Main roads were traced from an online map at about one fifth of real size. Buildings are placeholders.
            Street names come from a preliminary directory: most are placed at provisional positions, some are not placed yet, and none are verified.
          </p>
        </div>
      </div>
    </div>
  );
}
