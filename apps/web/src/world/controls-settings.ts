// Per-device control preferences and the small bits of maths behind smooth camera and animation.
// No 3D imports, so it is cheap to test and to load.
export type ControlSettings = { sensitivity: number; invertY: boolean; steadyCamera: boolean; padSide: "left" | "right" };
export const DEFAULT_CONTROLS: ControlSettings = { sensitivity: 1, invertY: false, steadyCamera: true, padSide: "left" };
export const SENSITIVITY = { min: 0.4, max: 2, step: 0.1 } as const;

const KEY = "ikole:controls";
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** Accepts anything (the stored text may be old or edited) and returns safe settings. */
export function parseControls(raw: unknown): ControlSettings {
  const o = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const n = typeof o.sensitivity === "number" && Number.isFinite(o.sensitivity) ? o.sensitivity : DEFAULT_CONTROLS.sensitivity;
  return {
    sensitivity: Math.round(clamp(n, SENSITIVITY.min, SENSITIVITY.max) * 10) / 10,
    invertY: o.invertY === true,
    steadyCamera: o.steadyCamera !== false,
    padSide: o.padSide === "right" ? "right" : "left",
  };
}
export function loadControls(): ControlSettings {
  try { return parseControls(JSON.parse(localStorage.getItem(KEY) ?? "null")); } catch { return DEFAULT_CONTROLS; }
}
export function saveControls(s: ControlSettings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* applies for this visit only */ }
}

const TUTORIAL = "ikole:tutorial";
export const tutorialSeen = (): boolean => { try { return localStorage.getItem(TUTORIAL) === "1"; } catch { return false; } };
export const markTutorial = (seen: boolean): void => {
  try { if (seen) localStorage.setItem(TUTORIAL, "1"); else localStorage.removeItem(TUTORIAL); } catch { /* shown again next visit */ }
};

/** Frame-rate independent easing: close to `target` by the same fraction per second at any frame rate. */
export const damp = (current: number, target: number, rate: number, dt: number) => current + (target - current) * (1 - Math.exp(-rate * dt));
/** Shortest signed turn from a to b, in radians. */
export const turnBetween = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// ---- Animation blending: idle, walk and run share one set of weights ----
export type Blend = { move: number; run: number };
export const IDLE: Blend = { move: 0, run: 0 };

/** Ease the weights towards what the player is doing. `speed` is metres per second. */
export function updateBlend(b: Blend, speed: number, walkSpeed: number, dt: number): Blend {
  return {
    move: damp(b.move, speed > 0.25 ? 1 : 0, 10, dt),
    run: damp(b.run, speed > walkSpeed + 0.8 ? 1 : 0, 6, dt),
  };
}

/** Limb and body angles (radians) and offsets for a blend, stride phase and time in seconds.
 *  `knee` is [left, right] and bends only while that leg swings forward, so the heel lifts like a real step.
 *  `elbow` is the same for both forearms: a relaxed bend when still, deeper when running. */
export function pose(b: Blend, phase: number, time: number) {
  const swing = Math.sin(phase);
  const lift = Math.cos(phase);
  const amplitude = 0.45 * b.move + 0.3 * b.run;
  const kneeMax = 0.75 * b.move + 0.55 * b.run;
  return {
    leg: swing * amplitude,
    arm: -swing * (0.55 * b.move + 0.3 * b.run),
    knee: [Math.max(0, -lift) * kneeMax, Math.max(0, lift) * kneeMax] as [number, number],
    elbow: 0.12 + 0.25 * b.move + 0.7 * b.run,
    bob: Math.abs(swing) * (0.03 * b.move + 0.02 * b.run),
    lean: 0.12 * b.run,
    breathe: Math.sin(time * 2) * 0.012 * (1 - b.move),
  };
}

/** What the limbs do for the extra actions. Angles in radians; `legs`, `shins`, `arms` are [left, right]. */
export type Emote = {
  legs: [number, number]; shins: [number, number]; arms: [number, number]; spread: number; elbow: number;
  bodyY: number; lean: number; twist: number; sway: number;
};

/** Sitting on a seat about 45 cm high: thighs forward, shins down, hands resting in the lap. */
export const SITTING: Emote = { legs: [-1.5, -1.5], shins: [1.5, 1.5], arms: [-0.55, -0.55], spread: 0.08, elbow: 1.0, bodyY: -0.28, lean: 0.04, twist: 0, sway: 0 };

/** A dance: arms up and swinging, knees bending to the beat, hips swaying, body turning a little. `t` is in seconds. */
export function dancePose(t: number): Emote {
  const beat = t * 7;
  const s = Math.sin(beat), half = Math.sin(beat * 0.5);
  return {
    legs: [0.28 * s, -0.28 * s],
    shins: [Math.max(0, s) * 0.8, Math.max(0, -s) * 0.8],
    arms: [-2.3 + 0.55 * s, -2.3 - 0.55 * s],
    spread: 0.35 + 0.15 * Math.sin(beat * 2),
    elbow: 0.45 + 0.4 * (0.5 + 0.5 * Math.sin(beat * 2)),
    bodyY: -0.04 - Math.abs(s) * 0.07,
    lean: 0.05 * Math.sin(beat * 2),
    twist: 0.35 * half,
    sway: 0.12 * half,
  };
}
