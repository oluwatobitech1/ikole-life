import { describe, expect, it } from "vitest";
import { BOUNDS, VEHICLE_SPAWNS } from "./world";
import { VEHICLE_SPECS, driveStep, nearestVehicle, newFleet } from "./vehicles";

describe("vehicles", () => {
  it("waits on the road near the start, as cars and bikes", () => {
    expect(VEHICLE_SPAWNS.length).toBeGreaterThanOrEqual(2);
    expect(new Set(VEHICLE_SPAWNS.map((v) => v.type))).toEqual(new Set(["car", "bike"]));
  });
  it("speeds up, never past its top speed, and rolls to a stop", () => {
    let v = { type: "car" as const, x: 0, z: 0, heading: 0, speed: 0 };
    for (let i = 0; i < 600; i++) { const n = driveStep(v, 1, 0, 1 / 60, []); v = { ...v, ...n }; }
    expect(v.speed).toBeCloseTo(VEHICLE_SPECS.car.maxSpeed, 5);
    for (let i = 0; i < 600; i++) { const n = driveStep(v, 0, 0, 1 / 60, []); v = { ...v, ...n }; }
    expect(v.speed).toBe(0);
  });
  it("cannot turn on the spot", () => {
    const n = driveStep({ type: "car", x: 0, z: 0, heading: 0, speed: 0 }, 0, 1, 1 / 60, []);
    expect(n.heading).toBe(0);
  });
  it("turns right when steering right and heading south", () => {
    const n = driveStep({ type: "car", x: 0, z: 0, heading: 0, speed: 8 }, 1, 1, 1 / 60, []);
    expect(n.heading).toBeLessThan(0);
  });
  it("stops at a wall and at the edge of the world", () => {
    const wall = [{ x: 0, z: 10, halfW: 20, halfD: 1 }];
    let v = { type: "car" as const, x: 0, z: 0, heading: 0, speed: 0 };
    for (let i = 0; i < 600; i++) { const n = driveStep(v, 1, 0, 1 / 60, wall); v = { ...v, ...n }; }
    expect(v.z).toBeLessThan(10 - 1 - VEHICLE_SPECS.car.radius + 0.01);
    let w = { type: "bike" as const, x: BOUNDS.maxX - 5, z: 0, heading: Math.PI / 2, speed: 9 };
    for (let i = 0; i < 300; i++) { const n = driveStep(w, 1, 0, 1 / 60, []); w = { ...w, ...n }; }
    expect(w.x).toBeLessThanOrEqual(BOUNDS.maxX);
  });
  it("finds only vehicles within reach", () => {
    const fleet = newFleet();
    const v = fleet[0];
    expect(nearestVehicle(fleet, v.x, v.z)?.id).toBe(v.id);
    expect(nearestVehicle(fleet, v.x + 500, v.z)).toBeNull();
  });
});
