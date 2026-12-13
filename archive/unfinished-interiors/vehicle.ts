// Driving: a simple car that accelerates, brakes, reverses and steers, and cannot go through buildings or trees.
// Pure maths with no 3D code, so the multiplayer server can run the same step.
// Heading follows the same rule as a walking player: forward is (sin heading, cos heading), so north is PI.
import { BOUNDS, COLLIDERS, collidersWithin, pushOut, type Area, type Collider } from "./world";

export type Car = {
  id: number; x: number; z: number; heading: number;
  /** Metres per second: negative when reversing. */
  speed: number;
  /** Front wheel angle, -1 (left) to 1 (right), eased. Only for drawing. */
  steer: number;
  colour: string;
};

export const CAR = {
  halfLength: 2.2, halfWidth: 0.95, wheelbase: 2.7,
  maxSpeed: 17, maxReverse: 5,
  /** Circles that stand in for the car's shape when it hits something. */
  radius: 1.0, offsets: [-1.15, 0, 1.15],
} as const;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** Circles for a car that stands still, so people and other cars cannot walk or drive through it. */
export function carColliders(car: Pick<Car, "x" | "z" | "heading">): Collider[] {
  const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
  return [-1.15, 1.15].map((o) => ({ x: car.x + fx * o, z: car.z + fz * o, radius: CAR.radius }));
}

/**
 * Drives a car for `dt` seconds. `throttle` is -1 (brake, then reverse) to 1 (accelerate); `steer` is -1 (left) to 1 (right).
 * `obstacles` are extra solid circles, such as parked cars.
 */
export function driveStep(car: Car, throttle: number, steer: number, dt: number, obstacles: Collider[] = [], colliders: Collider[] = COLLIDERS, area: Area = BOUNDS): Car {
  if (!Number.isFinite(dt) || dt <= 0) return car;
  const t = Math.min(dt, 0.1);
  const th = clamp(Number.isFinite(throttle) ? throttle : 0, -1, 1);
  const st = clamp(Number.isFinite(steer) ? steer : 0, -1, 1);

  let speed = car.speed;
  if (th > 0) speed += th * (speed >= 0 ? 7 : 16) * t;
  else if (th < 0) speed += th * (speed > 0 ? 16 : 5) * t;
  // Rolling resistance: strong when no pedal is pressed, so the car coasts to a stop rather than sliding for ever.
  const drag = (th === 0 ? 3.2 : 0.5) * t;
  speed = Math.abs(speed) <= drag ? 0 : speed - Math.sign(speed) * drag;
  speed = clamp(speed, -CAR.maxReverse, CAR.maxSpeed);

  // Less steering at speed, so the car stays easy to control. Positive steer is a right turn, which lowers the heading.
  const angle = (st * 0.62) / (1 + Math.abs(speed) / 8);
  const heading = car.heading - (speed / CAR.wheelbase) * Math.tan(angle) * t;
  let x = car.x + Math.sin(heading) * speed * t;
  let z = car.z + Math.cos(heading) * speed * t;

  // Push the car out of anything its three circles overlap; hitting something takes away speed.
  let pushed = 0;
  const fx = Math.sin(heading), fz = Math.cos(heading);
  for (const offset of CAR.offsets) {
    const p = { x: x + fx * offset, z: z + fz * offset };
    const before = { x: p.x, z: p.z };
    for (const c of [...collidersWithin(p.x, p.z, colliders), ...obstacles]) pushOut(p, c, CAR.radius);
    x += p.x - before.x;
    z += p.z - before.z;
    pushed += Math.hypot(p.x - before.x, p.z - before.z);
  }
  if (pushed > 0.005) speed *= pushed > 0.08 ? 0.4 : 0.85;
  const edge = CAR.radius + 1.2;
  x = clamp(x, area.minX + edge, area.maxX - edge);
  z = clamp(z, area.minZ + edge, area.maxZ - edge);

  // The drawn wheel angle follows the input a little behind it.
  const drawn = car.steer + (st - car.steer) * Math.min(1, t * 9);
  return { ...car, x, z, heading, speed, steer: drawn };
}
