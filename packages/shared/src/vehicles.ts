// Driving: how each kind of vehicle accelerates, brakes, steers and bumps into things.
// Units are metres and seconds, like step() in world.ts. Pure maths with no 3D code, so a server can run the same step.
//
// Steering uses a "bicycle model": the heading turns at speed / wheelbase × tan(wheel angle), so every vehicle has a
// natural turning circle (a long bus turns wider than a motorcycle), and nothing can turn while standing still.
import { BOUNDS, CELL, COLLIDERS, VEHICLE_SPAWNS, collidersNear, pushOut, type Collider, type VehicleType } from "./world";

export type { VehicleType };

export type VehicleSpec = {
  label: string;
  /** Top speed forwards, metres per second. Reverse is limited to a third of it. */
  maxSpeed: number;
  accel: number; brake: number;
  /** Rolling resistance when no pedal is pressed, m/s². */
  drag: number;
  wheelbase: number;
  /** Largest front-wheel angle in radians, at walking pace. Less at speed, so steering stays stable. */
  maxSteer: number;
  halfLength: number; halfWidth: number;
  /** How close someone on foot must be to get in. */
  reach: number;
  wheelRadius: number;
  /** Where the driver's eyes are, for the first-person camera: height, and sideways offset to the left. */
  eye: { y: number; left: number; forward: number };
  /** How far back and up the chase camera sits. */
  chase: { distance: number; height: number };
  /** Kilograms. Heavier vehicles pull away and stop more slowly, and shrug off knocks that would dent a light one. */
  mass: number;
  /** Has a siren and light bar. */
  emergency?: boolean;
};

export const VEHICLE_SPECS: Record<VehicleType, VehicleSpec> = {
  saloon: { label: "saloon car", maxSpeed: 20, accel: 6.5, brake: 14, drag: 2.3, wheelbase: 2.7, maxSteer: 0.6, halfLength: 2.2, halfWidth: 0.92, reach: 3.6, wheelRadius: 0.34, eye: { y: 1.25, left: 0.38, forward: -0.15 }, chase: { distance: 7.5, height: 2.6 }, mass: 1300 },
  taxi: { label: "taxi", maxSpeed: 19, accel: 6.2, brake: 14, drag: 2.3, wheelbase: 2.7, maxSteer: 0.6, halfLength: 2.2, halfWidth: 0.92, reach: 3.6, wheelRadius: 0.34, eye: { y: 1.25, left: 0.38, forward: -0.15 }, chase: { distance: 7.5, height: 2.6 }, mass: 1300 },
  police: { label: "patrol car", maxSpeed: 23, accel: 7.6, brake: 15, drag: 2.3, wheelbase: 2.75, maxSteer: 0.6, halfLength: 2.3, halfWidth: 0.94, reach: 3.6, wheelRadius: 0.35, eye: { y: 1.25, left: 0.38, forward: -0.15 }, chase: { distance: 7.6, height: 2.7 }, mass: 1450, emergency: true },
  van: { label: "delivery van", maxSpeed: 17, accel: 4.8, brake: 11, drag: 2.2, wheelbase: 3.1, maxSteer: 0.58, halfLength: 2.55, halfWidth: 1.0, reach: 3.9, wheelRadius: 0.38, eye: { y: 1.75, left: 0.45, forward: 1.25 }, chase: { distance: 9, height: 3.2 }, mass: 2300 },
  ambulance: { label: "ambulance", maxSpeed: 20, accel: 5.4, brake: 12, drag: 2.2, wheelbase: 3.1, maxSteer: 0.58, halfLength: 2.6, halfWidth: 1.0, reach: 3.9, wheelRadius: 0.38, eye: { y: 1.75, left: 0.45, forward: 1.3 }, chase: { distance: 9.2, height: 3.3 }, mass: 2600, emergency: true },
  suv: { label: "SUV", maxSpeed: 19, accel: 6, brake: 13, drag: 2.3, wheelbase: 2.85, maxSteer: 0.56, halfLength: 2.4, halfWidth: 1.0, reach: 3.8, wheelRadius: 0.42, eye: { y: 1.6, left: 0.42, forward: -0.1 }, chase: { distance: 8.5, height: 3 }, mass: 2000 },
  bus: { label: "bus", maxSpeed: 15, accel: 3.6, brake: 9, drag: 2.1, wheelbase: 4.3, maxSteer: 0.62, halfLength: 3.7, halfWidth: 1.15, reach: 4.8, wheelRadius: 0.46, eye: { y: 2.05, left: 0.5, forward: 2.7 }, chase: { distance: 12, height: 4.2 }, mass: 4500 },
  truck: { label: "lorry", maxSpeed: 14, accel: 3.1, brake: 8.5, drag: 2.1, wheelbase: 4.5, maxSteer: 0.6, halfLength: 4.0, halfWidth: 1.2, reach: 5, wheelRadius: 0.5, eye: { y: 2.3, left: 0.5, forward: 2.9 }, chase: { distance: 13, height: 4.6 }, mass: 7500 },
  bike: { label: "motorcycle", maxSpeed: 20, accel: 7.5, brake: 12, drag: 2.5, wheelbase: 1.4, maxSteer: 0.7, halfLength: 1.0, halfWidth: 0.4, reach: 2.6, wheelRadius: 0.32, eye: { y: 1.55, left: 0, forward: -0.25 }, chase: { distance: 5.5, height: 2.2 }, mass: 180 },
};

export type VehicleState = {
  id: string; type: VehicleType; colour: string; x: number; z: number; heading: number;
  /** Metres per second along the heading; negative when reversing. */
  speed: number;
  /** Front-wheel angle as a share of full lock, -1 (left) to 1 (right), eased so the wheel turns rather than jumps. */
  steer?: number;
  /** True while braking, for the brake lights. */
  braking?: boolean;
  /** Knocks taken on each side, 0 (as new) to 1 (badly damaged). */
  damage?: Damage;
  /** Siren and light bar on (emergency vehicles only). */
  siren?: boolean;
  /** Driver's door, 0 shut to 1 wide open. Only for drawing. */
  door?: number;
};
export type Damage = { front: number; rear: number; left: number; right: number };
export const NO_DAMAGE: Damage = { front: 0, rear: 0, left: 0, right: 0 };
/** One number for the whole vehicle: 0 as new, 1 wrecked. */
export const wear = (d: Damage | undefined) => (d ? Math.min(1, (d.front + d.rear + d.left + d.right) / 2.2) : 0);
/** Adds a knock of `impact` m/s on one side. A heavy vehicle takes less damage from the same knock. */
export function addDamage(d: Damage | undefined, side: keyof Damage, impact: number, mass: number): Damage {
  const next = { ...(d ?? NO_DAMAGE) };
  next[side] = Math.min(1, next[side] + (impact / 16) * Math.sqrt(1500 / mass));
  return next;
}
export const newFleet = (): VehicleState[] => VEHICLE_SPAWNS.map((v) => ({ ...v, speed: 0, steer: 0 }));

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
/** A vehicle faces (sin heading, cos heading). Heading 0 faces south (+z); a larger heading turns to the left. */
export const forwardOf = (heading: number) => ({ x: Math.sin(heading), z: Math.cos(heading) });
export const leftOf = (heading: number) => ({ x: Math.cos(heading), z: -Math.sin(heading) });

/** Offsets along the body for the circles that stand in for its shape. They overlap, so nothing slips between them. */
export function bodyOffsets(type: VehicleType): number[] {
  const s = VEHICLE_SPECS[type], reach = s.halfLength - s.halfWidth;
  if (reach <= 0) return [0];
  const n = Math.max(1, Math.ceil(reach / (s.halfWidth * 0.9)));
  return Array.from({ length: 2 * n + 1 }, (_, i) => -reach + (i * reach) / n);
}

/** Solid circles for a vehicle, so that people and other vehicles cannot pass through it. */
export function vehicleColliders(v: Pick<VehicleState, "type" | "x" | "z" | "heading">): Collider[] {
  const f = forwardOf(v.heading), r = VEHICLE_SPECS[v.type].halfWidth;
  return bodyOffsets(v.type).map((o) => ({ x: v.x + f.x * o, z: v.z + f.z * o, radius: r }));
}

function nearbyColliders(x: number, z: number, colliders: Collider[]): Collider[] {
  const out: Collider[] = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const c of collidersNear(x + i * CELL, z + j * CELL, colliders)) if (!out.includes(c)) out.push(c);
  return out;
}

export type DriveResult = {
  x: number; z: number; heading: number; speed: number; steer: number;
  /** How hard it hit something this step, in metres per second of speed lost. 0 when nothing was hit. */
  impact: number; bumped: boolean;
  /** Change of speed (m/s²) and rate of turn (rad/s), for suspension and lean. */
  accel: number; yawRate: number; braking: boolean;
  /** Which side took the knock, when there was one. */
  impactSide: keyof Damage | null;
};

/**
 * One driving step. `throttle` is -1 to 1: forward pedal when positive; brake then reverse when negative.
 * `steer` is -1 (left) to 1 (right). `handbrake` brings it to a firm stop. `obstacles` are extra solid shapes such as other
 * vehicles and people; `colliders` are the buildings, trees and posts.
 */
export function driveStep(
  v: Pick<VehicleState, "type" | "x" | "z" | "heading" | "speed" | "steer">,
  throttle: number, steer: number, dt: number,
  colliders: Collider[] = COLLIDERS, obstacles: Collider[] = [], handbrake = false,
): DriveResult {
  const spec = VEHICLE_SPECS[v.type];
  const t = clamp(Number.isFinite(throttle) ? throttle : 0, -1, 1);
  const s = clamp(Number.isFinite(steer) ? steer : 0, -1, 1);
  const d = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
  const before = v.speed;
  let speed = v.speed;
  let braking = false;
  if (t > 0) {
    if (speed < -0.3) { speed += spec.brake * t * d; braking = true; } else speed += spec.accel * t * d * (1 - Math.max(0, speed) / (spec.maxSpeed * 1.15));
  } else if (t < 0) {
    if (speed > 0.3) { speed -= spec.brake * -t * d; braking = true; } else speed -= spec.accel * 0.55 * -t * d;
  }
  if (handbrake) { const h = spec.brake * 1.2 * d; speed = Math.abs(speed) <= h ? 0 : speed - Math.sign(speed) * h; braking = true; }
  const drag = (t === 0 ? spec.drag : spec.drag * 0.25) * d + Math.abs(speed) * 0.004 * d;
  speed = Math.abs(speed) <= drag ? 0 : speed - Math.sign(speed) * drag;
  speed = clamp(speed, -spec.maxSpeed / 3, spec.maxSpeed);

  // The wheel eases towards where it is turned, and back to the middle when let go.
  const prevSteer = v.steer ?? 0;
  const steerNow = prevSteer + (s - prevSteer) * Math.min(1, d * (s === 0 ? 7 : 5));
  // Full lock at walking pace, much less at speed, so the vehicle stays steady on the open road.
  const angle = steerNow * spec.maxSteer / (1 + (Math.abs(speed) / 7) ** 1.5);
  const yawRate = (speed / spec.wheelbase) * Math.tan(angle);
  const heading = v.heading - yawRate * d;

  const f = forwardOf(heading);
  const p = { x: v.x, z: v.z };
  const distance = speed * d;
  const parts = Math.max(1, Math.ceil(Math.abs(distance) / 0.35));
  const offsets = bodyOffsets(v.type);
  const statics = nearbyColliders(p.x, p.z, colliders);
  let pushed = 0, pushX = 0, pushZ = 0;
  for (let k = 0; k < parts; k++) {
    p.x += (f.x * distance) / parts;
    p.z += (f.z * distance) / parts;
    for (const o of offsets) {
      const c = { x: p.x + f.x * o, z: p.z + f.z * o };
      const was = { x: c.x, z: c.z };
      for (const w of statics) pushOut(c, w, spec.halfWidth);
      for (const w of obstacles) pushOut(c, w, spec.halfWidth);
      const dx = c.x - was.x, dz = c.z - was.z;
      if (dx || dz) { p.x += dx; p.z += dz; pushed += Math.hypot(dx, dz); pushX += dx; pushZ += dz; }
    }
    const edge = spec.halfLength + 1;
    p.x = clamp(p.x, BOUNDS.minX + edge, BOUNDS.maxX - edge);
    p.z = clamp(p.z, BOUNDS.minZ + edge, BOUNDS.maxZ - edge);
  }
  const bumped = pushed > 1e-3;
  let impact = 0;
  if (bumped) {
    // A glancing touch scrubs a little speed; a head-on hit takes most of it.
    const keep = pushed > 0.06 ? 0.3 : 0.85;
    impact = Math.abs(speed) * (1 - keep);
    speed *= keep;
  }
  // The side that was hit faces against the push.
  let impactSide: keyof Damage | null = null;
  if (bumped) {
    const l = leftOf(heading), along = -(pushX * f.x + pushZ * f.z), across = -(pushX * l.x + pushZ * l.z);
    impactSide = Math.abs(along) >= Math.abs(across) ? (along > 0 ? "front" : "rear") : across > 0 ? "left" : "right";
  }
  return { x: p.x, z: p.z, heading, speed, steer: steerNow, impact, bumped, accel: d > 0 ? (speed - before) / d : 0, yawRate, braking, impactSide };
}

/** The closest vehicle within reach of a person on foot, or null. Measured to the body, so a long bus can be entered at its door. */
export function nearestVehicle(fleet: VehicleState[], x: number, z: number): VehicleState | null {
  let best: VehicleState | null = null, bestD = Infinity;
  for (const v of fleet) {
    const spec = VEHICLE_SPECS[v.type];
    const f = forwardOf(v.heading);
    const along = clamp((x - v.x) * f.x + (z - v.z) * f.z, -spec.halfLength, spec.halfLength);
    const d = Math.hypot(v.x + f.x * along - x, v.z + f.z * along - z) - spec.halfWidth;
    if (d <= spec.reach - spec.halfWidth && d < bestD) { best = v; bestD = d; }
  }
  return best;
}

/** Where someone gets out: beside the driver's door (left side), or the other side if that is blocked. */
export function exitPoint(v: VehicleState, colliders: Collider[] = COLLIDERS): { x: number; z: number } {
  const spec = VEHICLE_SPECS[v.type], l = leftOf(v.heading), f = forwardOf(v.heading);
  const along = v.type === "bus" || v.type === "truck" ? spec.halfLength - 1.4 : 0;
  for (const side of [1, -1]) {
    const gap = spec.halfWidth + 0.8;
    const p = { x: v.x + f.x * along + l.x * gap * side, z: v.z + f.z * along + l.z * gap * side };
    const clear = nearbyColliders(p.x, p.z, colliders).every((c) => {
      const q = { ...p }; pushOut(q, c, 0.4); return q.x === p.x && q.z === p.z;
    });
    if (clear) return p;
  }
  return { x: v.x + l.x * (spec.halfWidth + 0.8), z: v.z + l.z * (spec.halfWidth + 0.8) };
}

/** Speed in km/h for the speedometer. The world is about 1:5 scale, but speeds are shown as real. */
export const kmh = (metresPerSecond: number) => Math.round(Math.abs(metresPerSecond) * 3.6);
