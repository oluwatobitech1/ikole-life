// Driving: how cars and bikes accelerate, turn and bump into things. Units are metres and seconds, like step() in world.ts.
import { BOUNDS, CELL, COLLIDERS, VEHICLE_SPAWNS, collidersNear, pushOut, type Collider } from "./world";

export type VehicleType = "car" | "bike";
export const VEHICLE_SPECS = {
  car: { label: "car", maxSpeed: 16, accel: 7, brake: 14, drag: 3, turn: 1.8, radius: 1.25, reach: 3.8 },
  bike: { label: "bike", maxSpeed: 9, accel: 5, brake: 10, drag: 2.5, turn: 2.4, radius: 0.5, reach: 2.8 },
} as const satisfies Record<VehicleType, { label: string; maxSpeed: number; accel: number; brake: number; drag: number; turn: number; radius: number; reach: number }>;

export type VehicleState = { id: string; type: VehicleType; colour: string; x: number; z: number; heading: number; speed: number };
export const newFleet = (): VehicleState[] => VEHICLE_SPAWNS.map((v) => ({ ...v, speed: 0 }));

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
/** A vehicle faces (sin heading, cos heading). Heading 0 faces south (+z); a larger heading turns to the left. */
export const forwardOf = (heading: number) => ({ x: Math.sin(heading), z: Math.cos(heading) });
export const leftOf = (heading: number) => ({ x: Math.cos(heading), z: -Math.sin(heading) });

function nearbyColliders(x: number, z: number, colliders: Collider[]): Collider[] {
  const out: Collider[] = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) out.push(...collidersNear(x + i * CELL, z + j * CELL, colliders));
  return out;
}

/**
 * One driving step. `throttle` is -1 (reverse or brake) to 1 (forward); `steer` is -1 (left) to 1 (right).
 * It turns only while moving, so a vehicle can't spin on the spot, and it loses speed when it hits something.
 */
export function driveStep(v: Pick<VehicleState, "type" | "x" | "z" | "heading" | "speed">, throttle: number, steer: number, dt: number, colliders: Collider[] = COLLIDERS) {
  const spec = VEHICLE_SPECS[v.type];
  const t = clamp(Number.isFinite(throttle) ? throttle : 0, -1, 1);
  const s = clamp(Number.isFinite(steer) ? steer : 0, -1, 1);
  const d = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
  let speed = v.speed;
  if (t > 0) speed += (speed < 0 ? spec.brake : spec.accel) * t * d;
  else if (t < 0) speed -= (speed > 0 ? spec.brake : spec.accel * 0.6) * -t * d;
  else { const drag = spec.drag * d; speed = Math.abs(speed) <= drag ? 0 : speed - Math.sign(speed) * drag; }
  speed = clamp(speed, -spec.maxSpeed * 0.35, spec.maxSpeed);

  const grip = Math.min(1, Math.abs(speed) / 3);
  const heading = v.heading - s * spec.turn * grip * d * (speed < 0 ? -1 : 1);
  const f = forwardOf(heading);
  const p = { x: v.x, z: v.z };
  const distance = speed * d;
  const parts = Math.max(1, Math.ceil(Math.abs(distance) / 0.4));
  let bumped = false;
  for (let k = 0; k < parts; k++) {
    p.x += (f.x * distance) / parts;
    p.z += (f.z * distance) / parts;
    const before = { x: p.x, z: p.z };
    for (const c of nearbyColliders(p.x, p.z, colliders)) pushOut(p, c, spec.radius);
    if (Math.hypot(p.x - before.x, p.z - before.z) > 1e-4) bumped = true;
    p.x = clamp(p.x, BOUNDS.minX + spec.radius + 1, BOUNDS.maxX - spec.radius - 1);
    p.z = clamp(p.z, BOUNDS.minZ + spec.radius + 1, BOUNDS.maxZ - spec.radius - 1);
  }
  return { x: p.x, z: p.z, heading, speed: bumped ? speed * 0.4 : speed, bumped };
}

/** The closest vehicle within reach of a person on foot, or null. */
export function nearestVehicle(fleet: VehicleState[], x: number, z: number): VehicleState | null {
  let best: VehicleState | null = null, bestD = Infinity;
  for (const v of fleet) {
    const d = Math.hypot(v.x - x, v.z - z);
    if (d <= VEHICLE_SPECS[v.type].reach && d < bestD) { best = v; bestD = d; }
  }
  return best;
}
