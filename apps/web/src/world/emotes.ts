// Emotes and action poses for the jointed figure: each is a function of time that sets limb angles.
// Angles are radians. Arms: rotation.x negative swings forward and up; rotation.z swings out to the side
// (index 0 is the left arm, which swings out with negative z). Legs: rotation.x negative lifts forward.
import type { Rig } from "./figure";

export type EmoteId = "wave" | "dance" | "greet" | "laugh" | "celebrate" | "sit" | "point" | "thumbs";
export const EMOTES: { id: EmoteId; label: string; key: string; loop: boolean; length: number }[] = [
  { id: "wave", label: "Wave", key: "1", loop: false, length: 2.4 },
  { id: "greet", label: "Greet", key: "2", loop: false, length: 2.2 },
  { id: "thumbs", label: "Thumbs up", key: "3", loop: false, length: 1.8 },
  { id: "point", label: "Point", key: "4", loop: false, length: 2.0 },
  { id: "laugh", label: "Laugh", key: "5", loop: false, length: 2.4 },
  { id: "celebrate", label: "Celebrate", key: "6", loop: false, length: 2.6 },
  { id: "dance", label: "Dance", key: "7", loop: true, length: 4 },
  { id: "sit", label: "Sit down", key: "8", loop: true, length: 1 },
];

/** What each limb does, before it is written onto the figure. */
export type Pose = {
  legs: [number, number]; legsZ: [number, number]; shins: [number, number]; feet: [number, number];
  arms: [number, number]; armsZ: [number, number]; forearms: [number, number];
  lean: number; twist: number; sway: number; bodyY: number; headX: number; headY: number;
};
export const REST: Pose = { legs: [0, 0], legsZ: [0, 0], shins: [0, 0], feet: [0, 0], arms: [0, 0], armsZ: [0, 0], forearms: [0.12, 0.12], lean: 0, twist: 0, sway: 0, bodyY: 0, headX: 0, headY: 0 };

const ease = (t: number) => t * t * (3 - 2 * t);
/** 0 at the start, 1 once settled, back to 0 at the end: a pose rises in and falls away. */
const envelope = (t: number, length: number, loop: boolean) => (loop ? Math.min(1, t / 0.35) : Math.min(1, t / 0.3, (length - t) / 0.35));

export function emotePose(id: EmoteId, t: number, length: number, loop: boolean): Pose {
  const k = ease(Math.max(0, Math.min(1, envelope(t, length, loop))));
  const p: Pose = structuredClone(REST);
  const w = (v: number) => v * k;
  switch (id) {
    case "wave": {
      // Right arm up beside the head, hand waving from the elbow.
      p.arms[1] = w(-2.6); p.armsZ[1] = w(0.35); p.forearms[1] = w(0.6 + Math.sin(t * 9) * 0.5); p.headY = w(0.15); break;
    }
    case "greet": {
      // A respectful bow with the hands together in front.
      const bow = Math.sin(Math.min(1, t / 1.2) * Math.PI);
      p.lean = w(0.55 * bow); p.headX = w(0.25 * bow); p.arms = [w(-0.7), w(-0.7)]; p.armsZ = [w(0.25), w(-0.25)]; p.forearms = [w(1.2), w(1.2)]; break;
    }
    case "thumbs": { p.arms[1] = w(-1.3); p.forearms[1] = w(1.4); p.headY = w(-0.1); break; }
    case "point": { p.arms[1] = w(-1.5); p.armsZ[1] = w(-0.15); p.forearms[1] = w(0.05); p.twist = w(-0.2); p.headY = w(-0.15); break; }
    case "laugh": {
      // Head back, shoulders shaking, a hand on the stomach.
      const shake = Math.sin(t * 22) * 0.04;
      p.headX = w(-0.35); p.lean = w(-0.12 + shake); p.bodyY = w(shake * 0.5); p.arms[0] = w(-0.5); p.forearms[0] = w(1.6); p.armsZ[1] = w(0.2); break;
    }
    case "celebrate": {
      // Both arms up and a little hop.
      const hop = Math.max(0, Math.sin(t * 7)) * 0.12;
      p.arms = [w(-2.9), w(-2.9)]; p.armsZ = [w(-0.35), w(0.35)]; p.forearms = [w(0.2), w(0.2)]; p.bodyY = w(hop); p.headX = w(-0.2);
      p.shins = [w(hop * 2), w(hop * 2)]; break;
    }
    case "dance": {
      // A loose two-step: hips sway, knees bounce, arms pump.
      const beat = t * 4.2, b = Math.sin(beat), bounce = Math.abs(Math.sin(beat)) * 0.08;
      p.sway = w(b * 0.12); p.twist = w(Math.sin(beat * 0.5) * 0.3); p.bodyY = w(-bounce);
      p.legs = [w(-0.25 - b * 0.2), w(-0.25 + b * 0.2)]; p.shins = [w(0.5 + bounce * 3), w(0.5 + bounce * 3)];
      p.arms = [w(-0.9 + b * 0.5), w(-0.9 - b * 0.5)]; p.armsZ = [w(-0.3), w(0.3)]; p.forearms = [w(1.3), w(1.3)]; p.headY = w(Math.sin(beat * 0.5) * 0.2); break;
    }
    case "sit": {
      // Sitting on the ground, knees up, hands resting behind. (On a bench or chair, seatPose is used instead.)
      p.bodyY = w(-0.72); p.legs = [w(-1.35), w(-1.35)]; p.shins = [w(1.6), w(1.6)]; p.feet = [w(0.2), w(0.2)];
      p.arms = [w(0.5), w(0.5)]; p.armsZ = [w(-0.2), w(0.2)]; p.lean = w(-0.15); break;
    }
  }
  return p;
}

/** Sitting on a seat: thighs level, shins down, hands on the knees. `k` blends it in. */
export function seatPose(k: number, steering = false): Pose {
  const p: Pose = structuredClone(REST);
  p.bodyY = -0.42 * k; p.legs = [-1.5 * k, -1.5 * k]; p.shins = [1.5 * k, 1.5 * k];
  if (steering) { p.arms = [-1.05 * k, -1.05 * k]; p.forearms = [0.5 * k, 0.5 * k]; p.armsZ = [0.1 * k, -0.1 * k]; }
  else { p.arms = [-0.55 * k, -0.55 * k]; p.forearms = [0.6 * k, 0.6 * k]; }
  return p;
}

/** Crouching: knees deep, hips low, back leaning forward. Blends with walking via the stride phase. */
export function crouchPose(k: number, phase: number, move: number): Pose {
  const p: Pose = structuredClone(REST);
  const swing = Math.sin(phase) * 0.35 * move;
  p.bodyY = -0.42 * k; p.lean = 0.35 * k;
  p.legs = [-0.9 * k + swing, -0.9 * k - swing]; p.shins = [1.6 * k, 1.6 * k]; p.feet = [-0.5 * k, -0.5 * k];
  p.arms = [-0.35 * k - swing, -0.35 * k + swing]; p.forearms = [0.8 * k, 0.8 * k];
  return p;
}

/** Landing from a jump: a quick knee bend that springs back. `t` runs 0 to 1. */
export function landingPose(t: number, strength: number): Pose {
  const p: Pose = structuredClone(REST);
  const k = Math.sin(Math.min(1, t) * Math.PI) * strength;
  p.bodyY = -0.18 * k; p.legs = [-0.45 * k, -0.45 * k]; p.shins = [0.9 * k, 0.9 * k]; p.lean = 0.15 * k; p.arms = [-0.3 * k, -0.3 * k];
  return p;
}

/** Climbing over a wall or fence: hands up and over, legs swing across. `t` runs 0 to 1. */
export function climbPose(t: number): Pose {
  const p: Pose = structuredClone(REST);
  const reach = Math.sin(Math.min(1, t * 1.6) * Math.PI / 2), swing = Math.sin(t * Math.PI);
  p.arms = [-2.4 * reach + 1.6 * Math.max(0, t - 0.5), -2.4 * reach + 1.6 * Math.max(0, t - 0.5)];
  p.forearms = [0.4, 0.4]; p.legs = [-1.2 * swing, -0.6 * swing]; p.shins = [1.4 * swing, 1.1 * swing]; p.lean = 0.5 * swing;
  return p;
}

/** Writes a pose onto the figure's joints. */
export function applyPose(r: Rig, p: Pose) {
  r.legs.forEach((leg, n) => { if (leg) { leg.rotation.x = p.legs[n]; leg.rotation.z = p.legsZ[n]; } });
  r.shins.forEach((shin, n) => { if (shin) shin.rotation.x = p.shins[n]; });
  r.feet.forEach((foot, n) => { if (foot) foot.rotation.x = p.feet[n]; });
  r.arms.forEach((arm, n) => { if (arm) { arm.rotation.x = p.arms[n]; arm.rotation.z = p.armsZ[n]; } });
  r.forearms.forEach((fa, n) => { if (fa) fa.rotation.x = -p.forearms[n]; });
  if (r.torso) { r.torso.rotation.y = -p.twist; r.torso.rotation.z = p.twist * 0.2; }
  if (r.head) { r.head.rotation.x = p.headX; r.head.rotation.y = p.headY; r.head.rotation.z = 0; }
  if (r.body) { r.body.rotation.order = "YXZ"; r.body.rotation.x = p.lean; r.body.rotation.z = p.sway; r.body.position.y = p.bodyY; r.body.scale.y = 1; }
}

/** Mixes two poses: 0 is all `a`, 1 is all `b`. */
export function mixPose(a: Pose, b: Pose, k: number): Pose {
  const m = (x: number, y: number) => x + (y - x) * k;
  const m2 = (x: [number, number], y: [number, number]): [number, number] => [m(x[0], y[0]), m(x[1], y[1])];
  return {
    legs: m2(a.legs, b.legs), legsZ: m2(a.legsZ, b.legsZ), shins: m2(a.shins, b.shins), feet: m2(a.feet, b.feet),
    arms: m2(a.arms, b.arms), armsZ: m2(a.armsZ, b.armsZ), forearms: m2(a.forearms, b.forearms),
    lean: m(a.lean, b.lean), twist: m(a.twist, b.twist), sway: m(a.sway, b.sway), bodyY: m(a.bodyY, b.bodyY), headX: m(a.headX, b.headX), headY: m(a.headY, b.headY),
  };
}
