"use client";
// The player's saved character and exploration progress, kept in this browser, plus the notifications they produce.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  newChallenge, newProgress, reward, sanitiseProfile, sanitiseProgress, tickProgress, unlocksFor,
  type ActiveChallenge, type Build, type Look, type PlayerProfile, type Progress, type Result, type Wallet,
} from "@ikole/shared";
import type { Toast } from "./game-ui";

const PROGRESS = "ikole:progress", PROFILE = "ikole:player";
const read = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; } };
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* this visit only */ } };

export function useProfile(fallback: { name: string; look: Look; build?: Build }, tokens: number) {
  const base: PlayerProfile = { name: fallback.name, look: fallback.look, build: fallback.build ?? "male" };
  const [profile, setProfile] = useState<PlayerProfile>(() => sanitiseProfile(read(PROFILE), unlocksFor(tokens), base));
  const save = useCallback((p: PlayerProfile) => { setProfile(p); write(PROFILE, p); }, []);
  return { profile, save };
}

/**
 * Exploration progress. `tick` is called a few times a second with where the player is; it saves now and then,
 * pays rewards into the wallet and returns notifications to show.
 */
export function useProgress(apply: (change: (w: Wallet) => Result) => Result, onChime: () => void) {
  const [progress, setProgress] = useState<Progress>(() => sanitiseProgress(read(PROGRESS)));
  const current = useRef(progress);
  const [active, setActive] = useState<ActiveChallenge | null>(null);
  const activeRef = useRef(active);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const lastSave = useRef(0);
  const toast = useCallback((t: Omit<Toast, "id">) => setToasts((list) => [...list, { ...t, id: nextId.current++ }].slice(-6)), []);
  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  const update = useCallback((p: Progress) => { current.current = p; setProgress(p); write(PROGRESS, p); }, []);

  const tick = useCallback((at: Parameters<typeof tickProgress>[1]) => {
    const now = Date.now();
    const { progress: next, events, active: still } = tickProgress(current.current, at, activeRef.current, now);
    current.current = next;
    if (still !== activeRef.current) { activeRef.current = still; setActive(still); }
    for (const e of events) {
      if (e.kind === "street") toast({ title: `New street: ${e.street.name}`, text: `${e.street.neighbourhoods.join(", ") || "Ikole-Ekiti"} · ${e.street.status === "provisional" ? "provisional position" : "traced from a map"}`, tone: "info" });
      else if (e.kind === "hood") toast({ title: `Neighbourhood: ${e.name}`, text: "Placeholder area in the game town.", tone: "info" });
      else if (e.kind === "place") toast({ title: `Visited ${e.name}`, tone: "info" });
      else if (e.kind === "token") {
        onChime();
        const unlock = e.count % 5 === 0;
        apply((w) => reward(w, 200, "Town token", now));
        toast({ title: `Town token ${e.count} collected`, text: unlock ? "New clothing unlocked: see the character creator." : "+₦200", tone: "reward" });
      } else if (e.kind === "achievement") {
        onChime();
        apply((w) => reward(w, e.achievement.reward, `Achievement: ${e.achievement.label}`, now));
        toast({ title: `Achievement: ${e.achievement.label}`, text: `${e.achievement.text} +₦${e.achievement.reward.toLocaleString("en-NG")}`, tone: "reward" });
      } else if (e.kind === "challenge") {
        onChime();
        apply((w) => reward(w, e.challenge.reward, `Challenge: ${e.challenge.label}`, now));
        toast({ title: `Challenge complete: ${e.challenge.label}`, text: `+₦${e.challenge.reward.toLocaleString("en-NG")}`, tone: "reward" });
      } else if (e.kind === "challenge-failed") toast({ title: `Out of time: ${e.challenge.label}`, text: "Try another from the journal.", tone: "warn" });
    }
    if (events.length || now - lastSave.current > 5000) { lastSave.current = now; setProgress(next); write(PROGRESS, next); }
  }, [apply, onChime, toast]);

  const startChallenge = useCallback((at: { x: number; z: number }) => {
    const c = newChallenge(current.current, at, Date.now());
    activeRef.current = c; setActive(c);
    toast({ title: `Challenge: ${c.label}`, text: c.text, tone: "info" });
    return c;
  }, [toast]);
  const abandon = useCallback(() => { activeRef.current = null; setActive(null); }, []);
  const record = useCallback((change: (p: Progress) => Progress) => update(change(current.current)), [update]);
  useEffect(() => () => { write(PROGRESS, current.current); }, []);
  return { progress, active, toasts, toast, dismiss, tick, startChallenge, abandon, record, reset: () => update(newProgress()) };
}
