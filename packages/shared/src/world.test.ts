import { describe, expect, it } from "vitest";
import { BOUNDS, COLLIDERS, KINDS, LANDMARKS, PLACEMENTS, PLAYER_RADIUS, ROADS, ROUNDABOUTS, SPAWN, collidersNear, step, type Collider } from "./world";

/** How far a player at p is inside a collider (positive means overlapping). */
function overlap(p: { x: number; z: number }, c: Collider) {
  if ("radius" in c) return c.radius + PLAYER_RADIUS - Math.hypot(p.x - c.x, p.z - c.z);
  const dx = Math.max(Math.abs(p.x - c.x) - c.halfW, 0);
  const dz = Math.max(Math.abs(p.z - c.z) - c.halfD, 0);
  return PLAYER_RADIUS - Math.hypot(dx, dz);
}
const worst = (p: { x: number; z: number }) => Math.max(-Infinity, ...collidersNear(p.x, p.z).map((c) => overlap(p, c)));
function walk(from: { x: number; z: number }, dir: { x: number; z: number }, seconds: number, dt = 1 / 60, run = false) {
  let p = from;
  for (let t = 0; t < seconds; t += dt) p = step(p, dir, dt, run);
  return p;
}

describe("movement", () => {
  it("walks at walking speed", () => expect(walk(SPAWN, { x: 0, z: -1 }, 1, 0.25).z).toBeCloseTo(SPAWN.z - 3.6, 1));
  it("does not go faster on diagonals or oversized input", () => {
    const p = step(SPAWN, { x: 50, z: 50 }, 0.2);
    expect(Math.hypot(p.x - SPAWN.x, p.z - SPAWN.z)).toBeCloseTo(0.72, 2);
  });
  it("ignores nonsense input and caps long frames", () => {
    expect(step(SPAWN, { x: NaN, z: 0 }, 0.1)).toEqual(SPAWN);
    expect(step(SPAWN, { x: 0, z: -1 }, -1)).toEqual(SPAWN);
    expect(SPAWN.z - step(SPAWN, { x: 0, z: -1 }, 60).z).toBeLessThanOrEqual(0.91);
  });
});

describe("collision", () => {
  it("starts clear of everything", () => expect(worst(SPAWN)).toBeLessThan(-0.5));
  it("stops at the front of a hall", () => {
    // A hall with nothing else standing in the 12 m in front of it.
    const clearAhead = (h: { x: number; z: number }) => COLLIDERS.every((c) => {
      if (c.x === h.x && c.z === h.z) return true;
      const r = "radius" in c ? c.radius : Math.max(c.halfW, c.halfD);
      return Math.abs(c.x - h.x) > r + 0.6 || c.z - r > h.z + 12.5 || c.z + r < h.z + 3.2;
    });
    const hall = PLACEMENTS.find((p) => p.kind === "hall" && (p.turn ?? 0) === 0 && clearAhead(p))!;
    const p = walk({ x: hall.x, z: hall.z + 12 }, { x: 0, z: -1 }, 5);
    expect(p.z).toBeCloseTo(hall.z + 3 + PLAYER_RADIUS, 2);
  });
  it("cannot enter any solid thing from any direction, even running with slow frames", () => {
    for (const c of COLLIDERS) {
      for (let a = 0; a < 16; a++) {
        const angle = (a * Math.PI) / 8;
        const reach = "radius" in c ? c.radius : Math.hypot(c.halfW, c.halfD);
        let p = { x: c.x + Math.cos(angle) * (reach + 0.5), z: c.z + Math.sin(angle) * (reach + 0.5) };
        if (worst(p) > 0 || p.x < BOUNDS.minX + 1 || p.x > BOUNDS.maxX - 1 || p.z < BOUNDS.minZ + 1 || p.z > BOUNDS.maxZ - 1) continue;
        for (let i = 0; i < 12; i++) {
          p = step(p, { x: c.x - p.x, z: c.z - p.z }, 0.25, true);
          expect(overlap(p, c)).toBeLessThan(0.01);
        }
      }
    }
  }, 60_000);
  it("never leaves the area", () => {
    for (const dir of [{ x: 1, z: 0.3 }, { x: -1, z: -0.2 }, { x: 0.4, z: 1 }, { x: -0.3, z: -1 }]) {
      const p = walk(SPAWN, dir, 200, 0.1, true);
      expect(p.x).toBeGreaterThan(BOUNDS.minX);
      expect(p.x).toBeLessThan(BOUNDS.maxX);
      expect(p.z).toBeGreaterThan(BOUNDS.minZ);
      expect(p.z).toBeLessThan(BOUNDS.maxZ);
    }
  });
  it("leaves nearly all of the open ground reachable from the spawn point", () => {
    // One-metre grid over the whole town.
    const w = Math.ceil(BOUNDS.maxX - BOUNDS.minX), h = Math.ceil(BOUNDS.maxZ - BOUNDS.minZ);
    const free = (i: number, j: number) => i >= 1 && j >= 1 && i < w - 1 && j < h - 1 && worst({ x: BOUNDS.minX + i, z: BOUNDS.minZ + j }) <= 0;
    const seen = new Uint8Array(w * h);
    const queue = [Math.round(SPAWN.x - BOUNDS.minX) * h + Math.round(SPAWN.z - BOUNDS.minZ)];
    let reached = 0;
    while (queue.length) {
      const k = queue.pop()!;
      if (seen[k]) continue;
      const i = Math.floor(k / h), j = k % h;
      if (!free(i, j)) continue;
      seen[k] = 1;
      reached++;
      queue.push(k + h, k - h, k + 1, k - 1);
    }
    let open = 0;
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) if (free(i, j)) open++;
    expect(reached / open).toBeGreaterThan(0.99);
  }, 60_000);
  it("gives every solid kind a collider", () => {
    const solid = PLACEMENTS.filter((p) => KINDS[p.kind].footprint !== null);
    // Plus one planted island for each roundabout.
    expect(COLLIDERS).toHaveLength(solid.length + ROUNDABOUTS.length);
  });
});

describe("the town", () => {
  const roadGap = (x: number, z: number) => {
    let best = Infinity;
    for (const r of ROADS) for (let i = 0; i + 1 < r.points.length; i++) {
      const [a, b] = [r.points[i], r.points[i + 1]];
      const vx = b[0] - a[0], vz = b[1] - a[1], len2 = vx * vx + vz * vz;
      const t = len2 ? Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / len2)) : 0;
      best = Math.min(best, Math.hypot(x - a[0] - t * vx, z - a[1] - t * vz) - r.width / 2);
    }
    return best;
  };
  it("is hundreds of metres across, with hundreds of buildings", () => {
    expect(BOUNDS.maxX - BOUNDS.minX).toBeGreaterThan(800);
    expect(BOUNDS.maxZ - BOUNDS.minZ).toBeGreaterThan(800);
    expect(PLACEMENTS.filter((p) => ["house", "shop", "hall"].includes(p.kind)).length).toBeGreaterThan(300);
  });
  it("starts the player on the main road", () => expect(roadGap(SPAWN.x, SPAWN.z)).toBeLessThan(0));
  it("keeps every building off the roads", () => {
    for (const p of PLACEMENTS.filter((b) => ["house", "shop", "hall"].includes(b.kind))) expect(roadGap(p.x, p.z)).toBeGreaterThan(3);
  });
  it("has every place from the map, named", () => {
    const names = LANDMARKS.map((l) => l.name);
    for (const wanted of ["Stadium", "Medical Centre", "Local Government Secretariat", "FFC Eatery", "Odo Ara"]) expect(names).toContain(wanted);
  });
});
