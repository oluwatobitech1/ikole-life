import { describe, expect, it } from "vitest";
import { BENCH_SEATS, DOORS, ROOMS, doorNear, roomArea, roomColliders, roomEntry, roomDoor, roomSeats, type RoomId } from "./interiors";
import { COLLIDERS, PLACEMENTS, PLAYER_RADIUS, SPEEDS, climbable, groundAt, pushOut, step } from "./world";
import { addDamage, wear, NO_DAMAGE, driveStep } from "./vehicles";

const inside = (p: { x: number; z: number }, a: { minX: number; maxX: number; minZ: number; maxZ: number }) => p.x > a.minX && p.x < a.maxX && p.z > a.minZ && p.z < a.maxZ;
const clearOf = (p: { x: number; z: number }, list = COLLIDERS) => list.every((c) => { const q = { ...p }; pushOut(q, c, PLAYER_RADIUS); return Math.hypot(q.x - p.x, q.z - p.z) < 1e-6; });

describe("buildings you can enter", () => {
  it("gives every house, shop and public building a door, standing in the open", () => {
    expect(DOORS.length).toBeGreaterThan(800);
    const blocked = DOORS.filter((d) => !clearOf(d));
    // A few doors face a tree or tank in a back yard; nearly all are free to walk up to.
    expect(blocked.length / DOORS.length).toBeLessThan(0.05);
  });
  it("has a room for every kind of building, entered just inside and left by the door", () => {
    for (const id of Object.keys(ROOMS) as RoomId[]) {
      const a = roomArea(id), e = roomEntry(id), d = roomDoor(id);
      expect(inside(e, a)).toBe(true);
      expect(inside(d, a)).toBe(true);
      expect(clearOf(e, roomColliders(id))).toBe(true);
      // You can walk from the entry to the exit spot.
      let p = { x: e.x, z: e.z };
      for (let i = 0; i < 60; i++) p = step(p, { x: d.x - p.x, z: d.z - p.z }, 0.05, false, roomColliders(id), 0, a);
      expect(Math.hypot(p.x - d.x, p.z - d.z)).toBeLessThan(0.3);
    }
  });
  it("puts every seat inside its room", () => {
    for (const id of Object.keys(ROOMS) as RoomId[]) for (const s of roomSeats(id)) { expect(inside(s, roomArea(id))).toBe(true); expect(inside(s.stand, roomArea(id))).toBe(true); }
  });
  it("finds the door you are standing at, and none from far away", () => {
    const d = DOORS[0];
    expect(doorNear(d.x + 0.3, d.z)).toBe(d);
    expect(doorNear(d.x + 50, d.z + 50)).not.toBe(d);
  });
  it("lets you sit on the outdoor benches", () => {
    expect(BENCH_SEATS.length).toBeGreaterThanOrEqual(4);
  });
});

describe("moving about", () => {
  it("covers ground at the speed of each gait", () => {
    for (const gait of Object.keys(SPEEDS) as (keyof typeof SPEEDS)[]) {
      const p = step({ x: 0, z: 0 }, { x: 1, z: 0 }, 0.1, gait, []);
      expect(p.x).toBeCloseTo(SPEEDS[gait] * 0.1, 5);
    }
    expect(SPEEDS.slow).toBeLessThan(SPEEDS.walk);
    expect(SPEEDS.run).toBeLessThan(SPEEDS.sprint);
  });
  it("stands on a bench after jumping onto it, and walks over it once above it", () => {
    const bench = { x: 0, z: 0, halfW: 0.9, halfD: 0.3, h: 0.55 };
    expect(groundAt(0, 0, 0, [bench])).toBe(0);
    expect(groundAt(0, 0, 0.6, [bench])).toBe(0.55);
    // On the ground the bench stops you; above it, it doesn't.
    expect(step({ x: 0, z: -1 }, { x: 0, z: 1 }, 0.25, "walk", [bench], 0).z).toBeLessThan(-0.6);
    expect(step({ x: 0, z: -1 }, { x: 0, z: 1 }, 0.25, "walk", [bench], 0.6).z).toBeGreaterThan(-0.2);
  });
  it("climbs over a wall in front, landing clear on the far side", () => {
    const wall = { x: 0, z: 1, halfW: 3, halfD: 0.15, h: 1.8 };
    const over = climbable(0, 0.3, 0, 1, [wall]);
    expect(over).not.toBeNull();
    expect(over!.to.z).toBeGreaterThan(1.5);
    // A building is too tall to climb.
    expect(climbable(0, 0.3, 0, 1, [{ x: 0, z: 2, halfW: 3, halfD: 1 }])).toBeNull();
  });
  it("can climb some walls and fences in town", () => {
    const low = PLACEMENTS.filter((p) => p.kind === "wall" || p.kind === "fence");
    expect(low.length).toBeGreaterThan(50);
  });
});

describe("vehicle damage", () => {
  it("adds up knocks, never past wrecked", () => {
    let d = NO_DAMAGE;
    for (let i = 0; i < 50; i++) d = addDamage(d, "front", 12, 1300);
    expect(d.front).toBe(1);
    expect(wear(d)).toBeLessThanOrEqual(1);
    expect(wear(undefined)).toBe(0);
  });
  it("dents a light car more than a heavy lorry for the same knock", () => {
    expect(addDamage(NO_DAMAGE, "front", 8, 1300).front).toBeGreaterThan(addDamage(NO_DAMAGE, "front", 8, 7500).front);
  });
  it("reports which side was hit", () => {
    const wall = [{ x: 0, z: 6, halfW: 20, halfD: 1 }];
    let v = { type: "saloon" as const, x: 0, z: 0, heading: 0, speed: 0, steer: 0 };
    let side = null as string | null;
    for (let i = 0; i < 200 && !side; i++) { const r = driveStep(v, 1, 0, 1 / 60, wall); v = { ...v, ...r }; if (r.impact > 0) side = r.impactSide; }
    expect(side).toBe("front");
  });
});
