import { collidersNear, type Collider } from "@ikole/shared";

// Only buildings are big enough to be worth keeping the camera out of.

const isWall = (c: Collider): c is Collider & { halfW: number; halfD: number } => "halfW" in c && Math.min(c.halfW, c.halfD) > 1;

/** The furthest the camera can be along (dx, dz) from the player without being inside a building. */
export function clearDistance(x: number, z: number, dx: number, dz: number, wanted: number, walls?: Collider[]): number {
  // The town has hundreds of buildings, so unless a list is given only those near the camera's path are checked.
  let candidates = walls as (Collider & { halfW: number; halfD: number })[] | undefined;
  if (!candidates) {
    const found = new Set<Collider>();
    for (let d = 0; d <= wanted + 4; d += 4) for (const c of collidersNear(x + dx * Math.min(d, wanted), z + dz * Math.min(d, wanted))) found.add(c);
    candidates = [...found].filter(isWall);
  }
  for (let d = 0.1; d <= wanted; d += 0.1) {
    const px = x + dx * d;
    const pz = z + dz * d;
    if (candidates.some((w) => Math.abs(px - w.x) < w.halfW + 0.3 && Math.abs(pz - w.z) < w.halfD + 0.3)) return Math.max(0.15, d - 0.1);
  }
  return wanted;
}

/** Turn stick or key input (right, forward) into a world direction for a camera at `yaw`. */
export function toWorld(right: number, forward: number, yaw: number) {
  return { x: right * Math.cos(yaw) - forward * Math.sin(yaw), z: -right * Math.sin(yaw) - forward * Math.cos(yaw) };
}
