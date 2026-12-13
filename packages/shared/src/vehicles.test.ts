import { describe, expect, it } from "vitest";
import { BOUNDS, VEHICLE_SPAWNS } from "./world";
import { VEHICLE_SPECS, driveStep, exitPoint, nearestVehicle, newFleet, vehicleColliders, type VehicleType } from "./vehicles";
import { COLLIDERS, pushOut } from "./world";

describe("vehicles", () => {
  it("waits on the road near the start, in every kind", () => {
    expect(VEHICLE_SPAWNS.length).toBeGreaterThanOrEqual(8);
    expect([...new Set(VEHICLE_SPAWNS.map((v) => v.type))]).toEqual(expect.arrayContaining(["saloon", "suv", "taxi", "van", "bus", "truck", "bike"]));
  });
  it("speeds up, never past its top speed, and rolls to a stop", () => {
    let v = { type: "saloon" as const, x: 0, z: 0, heading: 0, speed: 0 };
    for (let i = 0; i < 600; i++) { const n = driveStep(v, 1, 0, 1 / 60, []); v = { ...v, ...n }; }
    expect(v.speed).toBeGreaterThan(VEHICLE_SPECS.saloon.maxSpeed * 0.8);
    expect(v.speed).toBeLessThanOrEqual(VEHICLE_SPECS.saloon.maxSpeed);
    for (let i = 0; i < 600; i++) { const n = driveStep(v, 0, 0, 1 / 60, []); v = { ...v, ...n }; }
    expect(v.speed).toBe(0);
  });
  it("cannot turn on the spot", () => {
    const n = driveStep({ type: "saloon", x: 0, z: 0, heading: 0, speed: 0 }, 0, 1, 1 / 60, []);
    expect(n.heading).toBe(0);
  });
  it("turns right when steering right and heading south", () => {
    let v = { type: "saloon" as const, x: 0, z: 0, heading: 0, speed: 8, steer: 0 };
    for (let i = 0; i < 20; i++) v = { ...v, ...driveStep(v, 1, 1, 1 / 60, []) };
    const n = v;
    expect(n.heading).toBeLessThan(0);
  });
  it("stops at a wall and at the edge of the world", () => {
    const wall = [{ x: 0, z: 10, halfW: 20, halfD: 1 }];
    let v = { type: "saloon" as const, x: 0, z: 0, heading: 0, speed: 0 };
    for (let i = 0; i < 600; i++) { const n = driveStep(v, 1, 0, 1 / 60, wall); v = { ...v, ...n }; }
    expect(v.z + VEHICLE_SPECS.saloon.halfLength).toBeLessThan(10 - 1 + 0.05);
    let w = { type: "bike" as const, x: BOUNDS.maxX - 5, z: 0, heading: Math.PI / 2, speed: 9, steer: 0 };
    for (let i = 0; i < 300; i++) { const n = driveStep(w, 1, 0, 1 / 60, []); w = { ...w, ...n }; }
    expect(w.x).toBeLessThanOrEqual(BOUNDS.maxX);
  });
  it("finds only vehicles within reach", () => {
    const fleet = newFleet();
    const v = fleet[0];
    expect(nearestVehicle(fleet, v.x, v.z)?.id).toBe(v.id);
    expect(nearestVehicle(fleet, v.x + 500, v.z)).toBeNull();
  });
  it("turns wider the longer the vehicle", () => {
    const radius = (type: VehicleType) => {
      let v = { type, x: 0, z: 0, heading: 0, speed: 5, steer: 0 };
      for (let i = 0; i < 120; i++) v = { ...v, ...driveStep(v, 0.3, 1, 1 / 60, []) };
      // Speed over turn rate is the radius of the circle being driven.
      return Math.abs(v.speed / driveStep(v, 0.3, 1, 1 / 60, []).yawRate);
    };
    expect(radius("bus")).toBeGreaterThan(radius("saloon"));
    expect(radius("saloon")).toBeGreaterThan(radius("bike"));
  });
  it("cannot be driven through another vehicle", () => {
    const parked = vehicleColliders({ type: "bus", x: 0, z: 15, heading: Math.PI / 2 });
    let v = { type: "saloon" as const, x: 0, z: 0, heading: 0, speed: 0, steer: 0 };
    for (let i = 0; i < 400; i++) v = { ...v, ...driveStep(v, 1, 0, 1 / 60, [], parked) };
    expect(v.z).toBeLessThan(15 - 1.15 - 2);
  });
  it("lets the driver out beside the vehicle, never inside a wall", () => {
    for (const v of newFleet()) {
      const p = exitPoint(v);
      for (const c of COLLIDERS) { const q = { ...p }; pushOut(q, c, 0.3); expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeLessThan(0.5); }
    }
  });
});
