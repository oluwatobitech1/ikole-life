import { describe, expect, it } from "vitest";
import { CRUISE, newTraffic, stepTraffic, type TrafficCar } from "./traffic";
import { lightState } from "./roadnet";
import { BUS_STOPS, ROUNDABOUTS } from "./town";

describe("traffic", () => {
  it("keeps every car moving sensibly for ten minutes", () => {
    const cars = newTraffic(12);
    const start = cars.map((c) => [c.x, c.z]);
    let moved = 0;
    for (let t = 0; t < 6000; t++) {
      stepTraffic(cars, 0.1, t * 0.1);
      for (const c of cars) {
        expect(Number.isFinite(c.x) && Number.isFinite(c.z) && Number.isFinite(c.heading)).toBe(true);
        expect(c.speed).toBeGreaterThanOrEqual(0);
        expect(c.speed).toBeLessThanOrEqual(CRUISE + 1e-9);
      }
    }
    cars.forEach((c, i) => { moved += Math.hypot(c.x - start[i][0], c.z - start[i][1]); });
    expect(moved).toBeGreaterThan(100);
  });
  it("stops at a red light and goes again on green", () => {
    const car: TrafficCar = { id: "t", type: "saloon", colour: "#fff", x: 0, z: 0, heading: Math.PI / 2, speed: CRUISE, pts: [[0, 0], [300, 0]], cum: [0, 300], stops: [{ s: 100, node: 5, group: 0 }], s: 40, seed: 1 };
    // Node 5, group 0 turns red at t = 17 and stays red for 14 seconds.
    expect(lightState(5, 0, 17.5)).toBe("red");
    let now = 17;
    for (let i = 0; i < 130; i++, now += 0.1) stepTraffic([car], 0.1, now);
    expect(car.s).toBeLessThan(100);
    expect(car.speed).toBeLessThan(0.5);
    for (let i = 0; i < 150; i++, now += 0.1) stepTraffic([car], 0.1, now);
    expect(car.s).toBeGreaterThan(100);
  });
  it("queues behind a car in front instead of driving through it", () => {
    const lead: TrafficCar = { id: "a", type: "saloon", colour: "#fff", x: 30, z: 1.7, heading: Math.PI / 2, speed: 0, pts: [[0, 0], [300, 0]], cum: [0, 300], stops: [], s: 30, seed: 1 };
    const back: TrafficCar = { ...lead, id: "b", x: 0, s: 0, speed: CRUISE, stops: [] };
    // The lead car is parked on the road, so freeze its target by giving it nowhere to go: it is far ahead and slow.
    for (let i = 0; i < 100; i++) { lead.speed = 0; stepTraffic([lead, back], 0.1, 0); lead.s = 30; }
    expect(back.s).toBeLessThan(30);
  });
});

describe("traffic and people", () => {
  it("stops for someone standing in the lane", () => {
    const car: TrafficCar = { id: "c", type: "saloon", colour: "#fff", x: 0, z: 0, heading: Math.PI / 2, speed: CRUISE, pts: [[0, 0], [300, 0]], cum: [0, 300], stops: [], s: 0, seed: 1 };
    // Lanes are on the right of travel: heading east, that is z = +1.75.
    const person = { x: 40, z: 1.75 };
    for (let i = 0; i < 200; i++) stepTraffic([car], 0.1, 0, [person]);
    expect(car.x).toBeLessThan(person.x - 2);
    expect(car.speed).toBeLessThan(0.3);
  });
  it("comes in several kinds", () => {
    expect(new Set(newTraffic(12).map((c) => c.type)).size).toBeGreaterThanOrEqual(4);
  });
});

describe("traffic around town", () => {
  it("goes round the roundabout island, never across it", () => {
    const r = ROUNDABOUTS[0];
    const cars = newTraffic(16);
    let near = 0;
    for (let t = 0; t < 9000; t++) {
      stepTraffic(cars, 0.1, t * 0.1);
      for (const c of cars) {
        const d = Math.hypot(c.x - r.x, c.z - r.z);
        if (d < 14) near++;
        expect(d).toBeGreaterThan(r.island + 0.9);
      }
    }
    expect(near).toBeGreaterThan(0);
  });
  it("pulls buses in at bus stops and lets them go again", () => {
    expect(BUS_STOPS.length).toBeGreaterThan(3);
    const cars = newTraffic(16).filter((c) => c.type === "bus");
    let waited = false, moved = false;
    for (let t = 0; t < 12000 && !(waited && moved); t++) {
      stepTraffic(cars, 0.1, t * 0.1);
      for (const c of cars) { if ((c.dwell ?? 0) > 0 && (c.shift ?? 0) > 0.9) waited = true; if (waited && c.speed > 3) moved = true; }
    }
    expect(waited).toBe(true);
    expect(moved).toBe(true);
  });
  it("includes patrol cars and ambulances only when asked, and runs sirens on calls", () => {
    expect(newTraffic(16, false).some((c) => c.type === "police" || c.type === "ambulance")).toBe(false);
    const cars = newTraffic(16, true);
    expect(cars.some((c) => c.type === "police")).toBe(true);
    expect(cars.some((c) => c.type === "ambulance")).toBe(true);
    let siren = false;
    for (let t = 0; t < 30000 && !siren; t++) { stepTraffic(cars, 0.1, t * 0.1); siren = cars.some((c) => c.siren); }
    expect(siren).toBe(true);
  });
});
