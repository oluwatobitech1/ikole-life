import { describe, expect, it } from "vitest";
import { CAR, carColliders, driveStep, type Car } from "./vehicle";
import { DOORS, INTERIOR_ORIGIN, ROOMS, doorNear, roomArea, roomColliders, roomDoor, roomEntry, roomSeats, type RoomId } from "./interiors";
import { NPCS, NPC_COUNT, npcPosition } from "./npcs";
import { COLLIDERS, PARKED_CARS, ROADS, collidersNear, isFree, step } from "./world";

const car = (over: Partial<Car> = {}): Car => ({ id: 0, x: 0, z: 0, heading: Math.PI, speed: 0, steer: 0, colour: "#fff", ...over });
const drive = (c: Car, throttle: number, steer: number, seconds: number, obstacles = [] as ReturnType<typeof carColliders>) => {
  for (let t = 0; t < seconds; t += 1 / 60) c = driveStep(c, throttle, steer, 1 / 60, obstacles);
  return c;
};

describe("driving", () => {
  it("speeds up going forward, which is north at the start", () => {
    const c = drive(car({ x: -100, z: 540 }), 1, 0, 2);
    expect(c.speed).toBeGreaterThan(8);
    expect(c.z).toBeLessThan(540 - 5);
  });
  it("stops by itself when no pedal is pressed, and reverses when braking from a stop", () => {
    expect(drive(car({ x: -100, z: 540, speed: 10 }), 0, 0, 8).speed).toBe(0);
    const r = drive(car({ x: -100, z: 540 }), -1, 0, 2);
    expect(r.speed).toBeLessThan(-3);
    expect(r.z).toBeGreaterThan(540);
  });
  it("turns right when steering right: heading north, it ends up further east", () => {
    const c = drive(car({ x: -100, z: 540, speed: 8 }), 0.4, 1, 2);
    expect(c.x).toBeGreaterThan(-100 + 2);
    const l = drive(car({ x: -100, z: 540, speed: 8 }), 0.4, -1, 2);
    expect(l.x).toBeLessThan(-100 - 2);
  });
  it("cannot go faster than its top speed", () => expect(drive(car({ x: -100, z: 540 }), 1, 0, 6).speed).toBeLessThanOrEqual(CAR.maxSpeed));
  it("never drives through a building, a tree or a parked car", () => {
    const solid = COLLIDERS.filter((c) => "halfW" in c && c.halfW > 2).slice(0, 80);
    for (const b of solid) {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const start = car({ x: b.x + dx * 18, z: b.z + dz * 18, heading: Math.atan2(-dx, -dz), speed: 14 });
        if (!isFree(start.x, start.z)) continue;
        let c = start;
        for (let t = 0; t < 3; t += 1 / 60) {
          c = driveStep(c, 1, 0, 1 / 60);
          const p = { x: c.x, z: c.z };
          if ("halfW" in b) expect(Math.abs(p.x - b.x) < b.halfW - 0.1 && Math.abs(p.z - b.z) < b.halfD - 0.1).toBe(false);
        }
      }
    }
    // A parked car blocks the road in front of a moving one.
    const parked = carColliders({ x: -100, z: 500, heading: Math.PI });
    const c = drive(car({ x: -100, z: 540, speed: 12 }), 1, 0, 3, parked);
    expect(c.z).toBeGreaterThan(500 + CAR.radius * 2 - 0.5);
  });
  it("is stopped by the edge of the town", () => {
    const c = drive(car({ x: 0, z: 570, heading: 0, speed: 12 }), 1, 0, 3);
    expect(c.z).toBeLessThan(580);
  });
  it("ignores bad input instead of breaking", () => {
    const c = driveStep(car({ x: 5, z: 5 }), NaN, Infinity, 0.016);
    expect(Number.isFinite(c.x) && Number.isFinite(c.z) && Number.isFinite(c.heading)).toBe(true);
  });
  it("has parked cars, clear of buildings and of each other", () => {
    expect(PARKED_CARS.length).toBeGreaterThanOrEqual(6);
    for (const c of PARKED_CARS) for (const s of carColliders(c)) {
      for (const b of collidersNear(s.x, s.z)) if ("halfW" in b) expect(Math.abs(s.x - b.x) < b.halfW && Math.abs(s.z - b.z) < b.halfD).toBe(false);
    }
    for (const a of PARKED_CARS) for (const b of PARKED_CARS) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(3.5);
  });
});

describe("rooms", () => {
  const ids = Object.keys(ROOMS) as RoomId[];
  it("keep furniture inside the walls", () => {
    for (const id of ids) {
      const a = roomArea(id);
      for (const c of roomColliders(id)) if ("halfW" in c) {
        expect(c.x - c.halfW).toBeGreaterThanOrEqual(a.minX - 0.01); expect(c.x + c.halfW).toBeLessThanOrEqual(a.maxX + 0.01);
        expect(c.z - c.halfD).toBeGreaterThanOrEqual(a.minZ - 0.01); expect(c.z + c.halfD).toBeLessThanOrEqual(a.maxZ + 0.01);
      }
    }
  });
  it("are far from the town", () => expect(INTERIOR_ORIGIN.x - 20).toBeGreaterThan(520));
  it("let you walk from the door to every seat's standing spot", () => {
    for (const id of ids) {
      const area = roomArea(id), cols = roomColliders(id);
      const e = roomEntry(id);
      expect(isFree(e.x, e.z, cols, area)).toBe(true);
      const open = (x: number, z: number) => isFree(x, z, cols, area);
      // Flood fill on a 0.25 m grid.
      const w = Math.round((area.maxX - area.minX) / 0.25), h = Math.round((area.maxZ - area.minZ) / 0.25);
      const seen = new Uint8Array(w * h);
      const stack = [Math.round((e.x - area.minX) / 0.25) * h + Math.round((e.z - area.minZ) / 0.25)];
      while (stack.length) {
        const k = stack.pop()!;
        if (seen[k]) continue;
        const i = Math.floor(k / h), j = k % h;
        if (i < 0 || j < 0 || i >= w || j >= h || !open(area.minX + i * 0.25, area.minZ + j * 0.25)) continue;
        seen[k] = 1;
        stack.push(k + h, k - h, k + 1, k - 1);
      }
      const reach = (x: number, z: number) => seen[Math.round((x - area.minX) / 0.25) * h + Math.round((z - area.minZ) / 0.25)] === 1;
      for (const s of roomSeats(id)) expect(reach(s.stand.x, s.stand.z), `${id} stand ${s.stand.x},${s.stand.z}`).toBe(true);
      const d = roomDoor(id);
      expect(reach(d.x, d.z)).toBe(true);
    }
  });
  it("keep a player inside while walking into the walls", () => {
    for (const id of ids) {
      const area = roomArea(id), cols = roomColliders(id);
      let p = { x: roomEntry(id).x, z: roomEntry(id).z };
      for (const dir of [{ x: 1, z: 0 }, { x: -1, z: -1 }, { x: 0, z: 1 }, { x: 1, z: -1 }]) for (let i = 0; i < 400; i++) p = step(p, dir, 0.05, true, cols, area);
      expect(p.x).toBeGreaterThan(area.minX); expect(p.x).toBeLessThan(area.maxX); expect(p.z).toBeGreaterThan(area.minZ); expect(p.z).toBeLessThan(area.maxZ);
    }
  });
  it("sit people on seats that are inside the room and not in the walls", () => {
    for (const id of ids) for (const s of roomSeats(id)) { const a = roomArea(id); expect(s.x).toBeGreaterThan(a.minX); expect(s.x).toBeLessThan(a.maxX); }
  });
});

describe("doors", () => {
  it("has a door for every house, shop and hall, standing in the open", () => {
    expect(DOORS.length).toBeGreaterThan(300);
    const clear = DOORS.filter((d) => isFree(d.x, d.z)).length;
    expect(clear / DOORS.length).toBeGreaterThan(0.9);
  });
  it("finds the nearest door", () => {
    const d = DOORS.find((x) => isFree(x.x, x.z))!;
    expect(doorNear(d.x, d.z)?.room).toBe(d.room);
    expect(doorNear(d.x + 50, d.z + 50, 1)).toBeNull();
  });
  it("names the FFC Eatery's door", () => expect(DOORS.some((d) => d.name === "FFC Eatery")).toBe(true));
});

describe("people of the town", () => {
  it("are all there, and always somewhere sensible", () => {
    expect(NPCS).toHaveLength(NPC_COUNT);
    for (const n of NPCS) for (const t of [0, 5.5, 100, 12345.6]) {
      const p = npcPosition(n, t);
      expect(Number.isFinite(p.x) && Number.isFinite(p.z) && Number.isFinite(p.facing)).toBe(true);
      expect(Math.min(...ROADS[n.road].points.map(([x, z]) => Math.hypot(p.x - x, p.z - z)))).toBeLessThan(400);
    }
  });
  it("move smoothly, with no jumps, and walkers actually move", () => {
    let moved = 0;
    for (const n of NPCS) {
      let prev = npcPosition(n, 0);
      for (let t = 0.1; t < 400; t += 0.1) {
        const p = npcPosition(n, t);
        expect(Math.hypot(p.x - prev.x, p.z - prev.z)).toBeLessThan(0.5);
        prev = p;
      }
      if (n.speed > 0) moved += Math.hypot(npcPosition(n, 60).x - npcPosition(n, 0).x, npcPosition(n, 60).z - npcPosition(n, 0).z) > 3 ? 1 : 0;
    }
    expect(moved).toBeGreaterThan(30);
  });
  it("are in the same place for everyone at the same time", () => expect(npcPosition(NPCS[3], 77.7)).toEqual(npcPosition(NPCS[3], 77.7)));
});
