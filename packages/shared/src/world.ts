// The playable world: what is placed, what is solid, and how a player moves through it.
// Units are metres. x is east, z is south, y is up. The multiplayer server can reuse step().
// The layout itself (roads, landmarks, buildings) is generated in town.ts.
import { HEIGHTS, KINDS, type Footprint, type Placement } from "./kinds";
import { BOUNDS, ROUNDABOUTS, TOWN_PLACEMENTS } from "./town";

export * from "./kinds";
export { BOUNDS, BUS_STOPS, CAR_PARKS, LANDMARKS, PATCHES, ROADS, ROUNDABOUTS, SPAWN, VEHICLE_SPAWNS, type BusStop, type CarPark, type Landmark, type Patch, type Road, type Roundabout, type VehicleSpawn } from "./town";

export const PLAYER_RADIUS = 0.35;
export const WALK_SPEED = 3.6;
export const RUN_SPEED = 6.2;
/** Every gait, in metres per second. "walk" is the brisk default; "slow" is a stroll. */
export const SPEEDS = { slow: 1.7, walk: WALK_SPEED, run: RUN_SPEED, sprint: 8.4, crouch: 1.6 } as const;
export type Gait = keyof typeof SPEEDS;

export const PLACEMENTS: Placement[] = TOWN_PLACEMENTS;
/** A rectangle someone is kept inside: the town, or a room. */
export type Area = { minX: number; maxX: number; minZ: number; maxZ: number };

/** `h` is the height of a low solid thing (bench, fence, wall); without it a collider is taller than anyone can jump. */
export type Collider = { x: number; z: number; h?: number } & ({ halfW: number; halfD: number } | { radius: number });

export function collidersFor(placements: Placement[]): Collider[] {
  return placements.flatMap((p): Collider[] => {
    const f: Footprint = KINDS[p.kind].footprint;
    if (!f) return [];
    const h = HEIGHTS[p.kind];
    if ("circle" in f) return [{ x: p.x, z: p.z, radius: f.circle, ...(h ? { h } : {}) }];
    const [w, d] = (p.turn ?? 0) % 2 ? [f.box[1], f.box[0]] : f.box;
    return [{ x: p.x, z: p.z, halfW: w / 2, halfD: d / 2, ...(h ? { h } : {}) }];
  });
}
/** Everything solid: buildings and objects, plus the planted islands in the middle of roundabouts. */
export const COLLIDERS: Collider[] = [...collidersFor(PLACEMENTS), ...ROUNDABOUTS.map((r) => ({ x: r.x, z: r.z, radius: r.island }))];

type Point = { x: number; z: number };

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
export const CELL = 16;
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

/**
 * One movement step. `input` is a direction in world space; longer than 1 is clamped.
 * Long steps are split so that nothing can be jumped through.
 */
export function step(from: Point, input: Point, dt: number, run: boolean | Gait = false, colliders: Collider[] = COLLIDERS, feet = 0, area: Area = BOUNDS): Point {
  const p = { x: from.x, z: from.z };
  const length = Math.hypot(input.x, input.z);
  if (!Number.isFinite(length) || !Number.isFinite(dt) || length === 0 || dt <= 0) return p;
  const scale = Math.min(1, length) / length;
  const speed = typeof run === "string" ? SPEEDS[run] : run ? RUN_SPEED : WALK_SPEED;
  const distance = speed * Math.min(dt, 0.25);
  const parts = Math.max(1, Math.ceil((distance * Math.min(1, length)) / 0.05));
  const edge = PLAYER_RADIUS + 0.1;
  for (let i = 0; i < parts; i++) {
    p.x += (input.x * scale * distance) / parts;
    p.z += (input.z * scale * distance) / parts;
    // Low things the player is above (a bench they stand on, a fence they jump over) don't stop them.
    for (const c of collidersNear(p.x, p.z, colliders)) if (c.h === undefined || c.h > feet + 0.05) pushOut(p, c, PLAYER_RADIUS);
    p.x = Math.max(area.minX + edge, Math.min(area.maxX - edge, p.x));
    p.z = Math.max(area.minZ + edge, Math.min(area.maxZ - edge, p.z));
  }
  return p;
}

/** Can someone stand on top of this low thing? Benches yes; fences and walls are too narrow. */
const standable = (c: Collider) => c.h !== undefined && c.h < 0.7;
const under = (c: Collider, x: number, z: number) => ("radius" in c ? Math.hypot(x - c.x, z - c.z) < c.radius : Math.abs(x - c.x) < c.halfW && Math.abs(z - c.z) < c.halfD);

/** Height of the ground under someone whose feet are at `feet`: the top of a bench they are on, or 0. */
export function groundAt(x: number, z: number, feet: number, colliders: Collider[] = COLLIDERS): number {
  let g = 0;
  for (const c of collidersNear(x, z, colliders)) if (standable(c) && under(c, x, z) && c.h! <= feet + 0.3) g = Math.max(g, c.h!);
  return g;
}

/**
 * A fence or wall right in front of someone, low enough to climb over (up to 2 m), and where they would land on the
 * far side. Null when there is nothing to climb or the far side is blocked.
 */
export function climbable(x: number, z: number, dirX: number, dirZ: number, colliders: Collider[] = COLLIDERS): { h: number; to: Point } | null {
  const len = Math.hypot(dirX, dirZ) || 1, dx = dirX / len, dz = dirZ / len;
  for (const reach of [0.5, 0.8, 1.1]) {
    const px = x + dx * reach, pz = z + dz * reach;
    for (const c of collidersNear(px, pz, colliders)) {
      if (c.h === undefined || c.h < 0.7 || c.h > 2 || !under(c, px, pz)) continue;
      // Over the top and down on the other side, clear of anything else.
      for (const beyond of [0.9, 1.3, 1.7]) {
        const to = { x: px + dx * beyond, z: pz + dz * beyond };
        if (collidersNear(to.x, to.z, colliders).every((o) => { const q = { ...to }; pushOut(q, o, PLAYER_RADIUS); return q.x === to.x && q.z === to.z; })) return { h: c.h, to };
      }
    }
  }
  return null;
}
