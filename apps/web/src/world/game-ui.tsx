"use client";
// Small pieces of the game's interface: the emote wheel, notifications, the objective tracker, and the tokens in the world.
import { useEffect, useRef, useState, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { type Group } from "three";
import { TOKENS, formatNaira, type ActiveChallenge } from "@ikole/shared";
import { EMOTES } from "./emotes";
import type { Position } from "./player";

/** Eight emotes in a ring. Picking one presses its number key, so keyboard and touch work the same way. */
export function EmoteWheel({ onPick, onClose }: { onPick: (key: string) => void; onClose: () => void }) {
  return (
    <div className="absolute inset-0 z-30 grid place-items-center bg-[#070b1a]/40" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Emotes" className="relative size-80 rounded-full border border-white/15 bg-[#0e1530]/85 backdrop-blur-md" onClick={(e) => e.stopPropagation()}>
        {EMOTES.map((e, i) => {
          const a = (i / EMOTES.length) * Math.PI * 2 - Math.PI / 2;
          return (
            <button key={e.id} type="button" onClick={() => onPick(`Digit${e.key}`)} autoFocus={i === 0}
              className="absolute grid size-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-center text-sm font-semibold text-white hover:bg-harvest hover:text-ink"
              style={{ left: `${50 + Math.cos(a) * 36}%`, top: `${50 + Math.sin(a) * 36}%` }}>
              <span>{e.label}<span className="block text-[10px] opacity-60">key {e.key}</span></span>
            </button>
          );
        })}
        <button type="button" onClick={onClose} className="absolute left-1/2 top-1/2 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/30 text-sm font-semibold text-white">Close</button>
      </div>
    </div>
  );
}

export type Toast = { id: number; title: string; text?: string; tone: "info" | "reward" | "warn" };
/** Notifications that slide in and leave by themselves. */
export function Toasts({ toasts, onDone }: { toasts: Toast[]; onDone: (id: number) => void }) {
  useEffect(() => {
    if (!toasts.length) return;
    const t = setTimeout(() => onDone(toasts[0].id), 4500);
    return () => clearTimeout(t);
  }, [toasts, onDone]);
  return (
    <div className="pointer-events-none absolute right-3 top-[calc(4rem+env(safe-area-inset-top))] z-20 flex w-72 flex-col gap-2 max-sm:inset-x-3 max-sm:top-auto max-sm:bottom-[calc(10.5rem+env(safe-area-inset-bottom))] max-sm:w-auto max-sm:flex-col-reverse max-sm:[&>*:nth-child(n+3)]:hidden" role="status" aria-live="polite">
      {toasts.slice(0, 3).map((t) => (
        <div key={t.id} className={`rounded-panel border px-4 py-2.5 text-white shadow-xl backdrop-blur-md ${t.tone === "reward" ? "border-harvest/70 bg-[#3b2c0c]/85" : t.tone === "warn" ? "border-[#e63946]/60 bg-[#3a1015]/85" : "border-white/15 bg-[#0e1530]/85"}`}>
          <p className="font-semibold">{t.title}</p>
          {t.text && <p className="text-sm text-white/75">{t.text}</p>}
        </div>
      ))}
    </div>
  );
}

/** The current challenge and its countdown. */
export function Objective({ active }: { active: ActiveChallenge | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!active) return; const id = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(id); }, [active]);
  if (!active) return null;
  const left = Math.max(0, active.seconds - (now - active.started) / 1000);
  const mm = Math.floor(left / 60), ss = Math.floor(left % 60);
  return (
    <div className="pointer-events-none absolute left-3 top-[calc(4rem+env(safe-area-inset-top))] w-64 rounded-panel border border-harvest/60 bg-[#0e1530]/80 px-4 py-2.5 text-white shadow-lg backdrop-blur-md max-sm:hidden" role="status">
      <p className="text-xs font-bold uppercase tracking-widest text-harvest">Challenge · {mm}:{String(ss).padStart(2, "0")}</p>
      <p className="font-semibold">{active.label}</p>
      <p className="text-xs text-white/70">{active.text}</p>
      <p className="mt-1 text-xs text-white/70">Reward {formatNaira(active.reward)}</p>
    </div>
  );
}

/** Gold tokens beside the roads, spinning and bobbing. Only those near the player and not yet collected are drawn. */
export function Tokens({ position, collected }: { position: RefObject<Position>; collected: RefObject<Set<string>> }) {
  const refs = useRef<(Group | null)[]>([]);
  useFrame(({ clock }) => {
    const { x, z } = position.current, t = clock.elapsedTime;
    TOKENS.forEach((tk, i) => {
      const g = refs.current[i];
      if (!g) return;
      g.visible = !collected.current.has(tk.id) && Math.abs(tk.x - x) < 120 && Math.abs(tk.z - z) < 120;
      if (!g.visible) return;
      g.rotation.y = t * 2 + i;
      g.position.y = 1.1 + Math.sin(t * 2 + i) * 0.15;
    });
  });
  return (
    <>
      {TOKENS.map((tk, i) => (
        <group key={tk.id} ref={(g) => { refs.current[i] = g; }} position={[tk.x, 1.1, tk.z]} visible={false}>
          <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.32, 0.32, 0.06, 24]} /><meshStandardMaterial color="#e0a92a" emissive="#b07a10" emissiveIntensity={0.6} metalness={0.7} roughness={0.25} /></mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.24, 0.025, 8, 24]} /><meshStandardMaterial color="#fff2c0" emissive="#d9a520" emissiveIntensity={0.8} /></mesh>
        </group>
      ))}
    </>
  );
}
