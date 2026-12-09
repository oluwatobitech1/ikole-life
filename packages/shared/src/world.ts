// The playable world: what is placed, what is solid, and how a player moves through it.
// Units are metres. x is east, z is south, y is up. The multiplayer server can reuse step().
// The layout itself (roads, landmarks, buildings) is generated in town.ts.
import { KINDS, type Footprint, type Placement } from "./kinds";
import { NEIGHBOURHOODS } from "./neighbourhoods";
import { BOUNDS, ROADS, TOWN_PLACEMENTS } from "./town";

export * from "./kinds";
export { BOUNDS, LANDMARKS, PARKED_CARS, PATCHES, ROADS, SPAWN, type Landmark, type Patch, type Road } from "./town";
export { NEIGHBOURHOODS, type Neighbourhood } from "./neighbourhoods";

export const PLAYER_RADIUS = 0.35;
export const WALK_SPEED = 3.6;
export const RUN_SPEED = 6.2;

export const PLACEMENTS: Placement[] = TOWN_PLACEMENTS;

export type Collider = { x: number; z: number } & ({ halfW: number; halfD: number } | { radius: number });

export function collidersFor(placements: Placement[]): Collider[] {
  return placements.flatMap((p): Collider[] => {
    const f: Footprint = KINDS[p.kind].footprint;
    if (!f) return [];
    if ("circle" in f) return [{ x: p.x, z: p.z, radius: f.circle }];
    const [w, d] = (p.turn ?? 0) % 2 ? [f.box[1], f.box[0]] : f.box;
    return [{ x: p.x, z: p.z, halfW: w / 2, halfD: d / 2 }];
  });
}
export const COLLIDERS = collidersFor(PLACEMENTS);

export type Point = { x: number; z: number };
/** A rectangle the player may stay inside: the town, or the inside of one room. */
export type Area = { minX: number; maxX: number; minZ: number; maxZ: number };

/** Move a circle of `r` out of one collider, along the shortest way. */
export function pushOut(p: Point, c: Collider, r: number): void {
  const dx = p.x - c.x;
  const dz = p.z - c.z;
  if ("radius" in c) {
    const min = c.radius + r;
    const d = Math.hypot(dx, dz);
    if (d >= min) return;
    const [ux, uz] = d > 1e-6 ? [dx / d, dz / d] : [0, 1];
    p.x = c.x + ux * min;
    p.z = c.z + uz * min;
    return;
  }
  const nx = Math.max(-c.halfW, Math.min(c.halfW, dx));
  const nz = Math.max(-c.halfD, Math.min(c.halfD, dz));
  const ox = dx - nx;
  const oz = dz - nz;
  const d = Math.hypot(ox, oz);
  if (d >= r) return;
  if (d > 1e-6) {
    p.x = c.x + nx + (ox / d) * r;
    p.z = c.z + nz + (oz / d) * r;
  } else if (c.halfW - Math.abs(dx) < c.halfD - Math.abs(dz)) {
    p.x = c.x + (Math.sign(dx) || 1) * (c.halfW + r);
  } else {
    p.z = c.z + (Math.sign(dz) || 1) * (c.halfD + r);
  }
}

// A coarse grid over the colliders, so a step only looks at what is close instead of at the whole town.
const CELL = 16;
type Grid = Map<string, Collider[]>;
const grids = new WeakMap<Collider[], Grid>();
const cellKey = (i: number, j: number) => `${i},${j}`;
function gridFor(colliders: Collider[]): Grid {
  let grid = grids.get(colliders);
  if (grid) return grid;
  grid = new Map();
  for (const c of colliders) {
    const [hw, hd] = "radius" in c ? [c.radius, c.radius] : [c.halfW, c.halfD];
    const reach = PLAYER_RADIUS + 0.1;
    for (let i = Math.floor((c.x - hw - reach) / CELL); i <= Math.floor((c.x + hw + reach) / CELL); i++)
      for (let j = Math.floor((c.z - hd - reach) / CELL); j <= Math.floor((c.z + hd + reach) / CELL); j++) {
        const key = cellKey(i, j);
        const list = grid.get(key);
        if (list) list.push(c); else grid.set(key, [c]);
      }
  }
  grids.set(colliders, grid);
  return grid;
}
const NONE: Collider[] = [];

/** The colliders that could touch a player standing at (x, z). */
export function collidersNear(x: number, z: number, colliders: Collider[] = COLLIDERS): Collider[] {
  return gridFor(colliders).get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL))) ?? NONE;
}

/** Every collider within about one grid cell of (x, z), for things bigger than a person, such as a car. */
export function collidersWithin(x: number, z: number, colliders: Collider[] = COLLIDERS): Collider[] {
  const grid = gridFor(colliders);
  const i = Math.floor(x / CELL), j = Math.floor(z / CELL);
  const found = new Set<Collider>();
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const c of grid.get(cellKey(i + a, j + b)) ?? NONE) found.add(c);
  return [...found];
}

/** Is a person standing at (x, z) clear of everything solid and inside the area? */
export function isFree(x: number, z: number, colliders: Collider[] = COLLIDERS, area: Area = BOUNDS, extra: Collider[] = []): boolean {
  if (x < area.minX + 0.5 || x > area.maxX - 0.5 || z < area.minZ + 0.5 || z > area.maxZ - 0.5) return false;
  return [...collidersNear(x, z, colliders), ...extra].every((c) => {
    const p = { x, z };
    pushOut(p, c, PLAYER_RADIUS);
    return Math.hypot(p.x - x, p.z - z) < 1e-6;
  });
}

/**
 * One movement step. `input` is a direction in world space; longer than 1 is clamped.
 * Long steps are split so that nothing can be jumped through.
 */
export function step(from: Point, input: Point, dt: number, run = false, colliders: Collider[] = COLLIDERS, area: Area = BOUNDS): Point {
  const p = { x: from.x, z: from.z };
  const length = Math.hypot(input.x, input.z);
  if (!Number.isFinite(length) || !Number.isFinite(dt) || length === 0 || dt <= 0) return p;
  const scale = Math.min(1, length) / length;
  const distance = (run ? RUN_SPEED : WALK_SPEED) * Math.min(dt, 0.25);
  const parts = Math.max(1, Math.ceil((distance * Math.min(1, length)) / 0.05));
  const edge = PLAYER_RADIUS + 0.1;
  for (let i = 0; i < parts; i++) {
    p.x += (input.x * scale * distance) / parts;
    p.z += (input.z * scale * distance) / parts;
    for (const c of collidersNear(p.x, p.z, colliders)) pushOut(p, c, PLAYER_RADIUS);
    p.x = Math.max(area.minX + edge, Math.min(area.maxX - edge, p.x));
    p.z = Math.max(area.minZ + edge, Math.min(area.maxZ - edge, p.z));
  }
  return p;
}

/** The neighbourhood a point is in (the one with the nearest centre) and the named street it is on, if any. */
export function whereAmI(x: number, z: number): { area: string; street: string | null } {
  const area = NEIGHBOURHOODS.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) <= Math.hypot(b.x - x, b.z - z) ? a : b)).name;
  let street: string | null = null;
  let best = Infinity;
  for (const road of ROADS) {
    for (let i = 0; i + 1 < road.points.length; i++) {
      const [a, b] = [road.points[i], road.points[i + 1]];
      const vx = b[0] - a[0], vz = b[1] - a[1], len2 = vx * vx + vz * vz;
      const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / len2));
      const gap = Math.hypot(x - a[0] - t * vx, z - a[1] - t * vz) - road.width / 2;
      if (gap < best && gap < 6) { best = gap; street = road.name === "Street" ? null : road.name; }
    }
  }
  return { area, street };
}
