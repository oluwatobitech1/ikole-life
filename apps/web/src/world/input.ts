"use client";
import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { DEFAULT_CONTROLS, type ControlSettings } from "./controls-settings";

export type Input = {
  keys: Set<string>; stick: { x: number; y: number }; yaw: number; pitch: number; distance: number;
  settings: ControlSettings;
  /** Set by "R": the yaw to ease towards, so the camera ends up behind the player. */
  recentre: number | null;
  /** What the person has tried, for the tutorial. */
  done: { walk: boolean; look: boolean; run: boolean };
  walked: number; looked: number;
};

const MOVE_KEYS = ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight", "AltLeft", "AltRight", "KeyQ", "KeyE", "KeyR", "KeyF", "Space", "KeyH", "KeyC", "KeyZ",
  "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8"];
/** Keys that do one thing per press: holding them down must not repeat it. */
const ONE_SHOT = ["KeyE", "KeyF", "KeyR", "KeyC", "Space", "KeyZ", "KeyQ", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8"];
/** Keys handled by the interface rather than the game loop: map, search, pause, fullscreen, emote wheel, inventory, journal. */
const UI_KEYS = ["KeyM", "KeyN", "KeyP", "KeyL", "KeyB", "KeyI", "KeyJ", "KeyT"];
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** What the player is pressing. Kept in a ref: it changes far more often than React should render. */
export function useInput(paused: boolean, onEscape: () => void, settings: ControlSettings = DEFAULT_CONTROLS, onUiKey?: (code: string) => void) {
  const input = useRef<Input>({
    keys: new Set(), stick: { x: 0, y: 0 }, yaw: 0, pitch: 0.38, distance: 7, settings, recentre: null,
    done: { walk: false, look: false, run: false }, walked: 0, looked: 0,
  });
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  useEffect(() => { input.current.settings = settings; }, [settings]);

  useEffect(() => {
    const state = input.current;
    const release = () => { state.keys.clear(); state.stick = { x: 0, y: 0 }; drag.current = null; };
    if (paused) release();
    const down = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        // Escape closes an open dropdown first, not the whole menu behind it.
        if ((e.target as HTMLElement | null)?.closest?.("select")) return;
        e.preventDefault();
        if (!e.repeat) onEscape();
        return;
      }
      // macOS swallows key-up events while Cmd is held, so a Cmd chord clears everything held.
      if (e.metaKey) { state.keys.clear(); return; }
      if (UI_KEYS.includes(e.code) && !e.repeat && !e.ctrlKey && !e.altKey && !(e.target as HTMLElement | null)?.closest?.("select, input, textarea")) {
        e.preventDefault(); onUiKey?.(e.code); return;
      }
      // Physical key positions, so other keyboard layouts work too.
      if (paused || !MOVE_KEYS.includes(e.code) || e.ctrlKey) return;
      if (e.code.startsWith("Alt")) e.preventDefault();
      // Leave Tab and typing alone, and don't fight a focused form control.
      if ((e.target as HTMLElement | null)?.closest?.("select, input, textarea, button")) return;
      e.preventDefault();
      if (e.repeat && ONE_SHOT.includes(e.code)) return;
      if (e.code === "KeyR") state.recentre = null;
      state.keys.add(e.code);
    };
    const up = (e: KeyboardEvent) => state.keys.delete(e.code);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", release);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
      document.removeEventListener("visibilitychange", release);
    };
  }, [paused, onEscape, onUiKey]);

  // Mouse look with the pointer locked (desktop): the mouse turns the camera without dragging, like most 3D games.
  useEffect(() => {
    const move = (e: MouseEvent) => {
      if (!document.pointerLockElement || paused) return;
      const s = input.current.settings;
      input.current.yaw -= e.movementX * 0.0032 * s.sensitivity;
      input.current.pitch = clamp(input.current.pitch + e.movementY * 0.0024 * s.sensitivity * (s.invertY ? -1 : 1), 0.05, 1.15);
      input.current.looked += Math.abs(e.movementX) + Math.abs(e.movementY);
      input.current.recentre = null;
    };
    document.addEventListener("mousemove", move);
    if (paused && document.pointerLockElement) document.exitPointerLock?.();
    return () => document.removeEventListener("mousemove", move);
  }, [paused]);

  const look = {
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (drag.current || e.button !== 0) return;
      if (e.pointerType === "mouse" && input.current.settings.mouseLock && !document.pointerLockElement) {
        // Some browsers refuse the lock (or return a promise that rejects): dragging still works then.
        try { const r = (e.currentTarget as HTMLElement).requestPointerLock?.() as unknown; if (r instanceof Promise) r.catch(() => {}); } catch { /* drag instead */ }
      }
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      input.current.recentre = null;
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* dragging still works without capture */ }
    },
    onPointerMove: (e: ReactPointerEvent) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId || document.pointerLockElement) return;
      const s = input.current.settings;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      input.current.yaw -= dx * 0.006 * s.sensitivity;
      input.current.pitch = clamp(input.current.pitch + dy * 0.004 * s.sensitivity * (s.invertY ? -1 : 1), 0.05, 1.15);
      input.current.looked += Math.abs(dx) + Math.abs(dy);
      d.x = e.clientX;
      d.y = e.clientY;
    },
    onPointerUp: (e: ReactPointerEvent) => { if (drag.current?.id === e.pointerId) drag.current = null; },
    onPointerCancel: (e: ReactPointerEvent) => { if (drag.current?.id === e.pointerId) drag.current = null; },
    onLostPointerCapture: (e: ReactPointerEvent) => { if (drag.current?.id === e.pointerId) drag.current = null; },
    onWheel: (e: { deltaY: number; deltaMode: number; ctrlKey: boolean }) => {
      if (e.ctrlKey) return; // browser pinch-zoom, not a camera request
      const pixels = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      input.current.distance = clamp(input.current.distance + pixels * 0.005, 3, 14);
    },
  };
  const resetTutorial = useCallback(() => {
    const s = input.current;
    s.done = { walk: false, look: false, run: false };
    s.walked = 0;
    s.looked = 0;
  }, []);
  return { input, look, resetTutorial };
}

/** Right and forward, each -1 to 1, and whether to run. */
export function movement({ keys, stick }: Input) {
  const held = (...codes: string[]) => (codes.some((c) => keys.has(c)) ? 1 : 0);
  const right = held("KeyD", "ArrowRight") - held("KeyA", "ArrowLeft") + stick.x;
  const forward = held("KeyW", "ArrowUp") - held("KeyS", "ArrowDown") - stick.y;
  const push = Math.hypot(stick.x, stick.y);
  // The pad sets the pace by how far it is pushed: a little is a stroll, the edge is a run.
  const slow = held("AltLeft", "AltRight") === 1 || (push > 0.05 && push < 0.5);
  return { right, forward, run: held("ShiftLeft", "ShiftRight") === 1 || push > 0.95, slow };
}
