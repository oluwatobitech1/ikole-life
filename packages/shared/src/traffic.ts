// Cars driven by the game: they follow routes along the roads, stop at red lights and queue behind each other.
import { NETWORK_NODES, NODES, approachGroup, findNodeRoute, hasLight, lightState, type Pt } from "./roadnet";
import { VEHICLE_SPECS, type VehicleState, type VehicleType } from "./vehicles";

/** Cruising speed by vehicle, metres per second. CRUISE is the fastest of them. */
const CRUISE_BY: Record<VehicleType, number> = { saloon: 8, suv: 7.6, bus: 6.4, truck: 6, bike: 8.5 };
export const CRUISE = Math.max(...Object.values(CRUISE_BY));
const ACCEL = 3, BRAKE = 6, STOP_BEFORE = 6;
const laneOf = (type: VehicleType) => (type === "bus" || type === "truck" ? 1.95 : type === "bike" ? 2.3 : 1.75);
/** The mix of vehicles on the road: mostly cars and motorcycles, a few buses and lorries. */
const MIX: VehicleType[] = ["saloon", "bike", "suv", "saloon", "bus", "bike", "saloon", "truck", "suv", "bike", "saloon", "bus"];

export type Stop = { s: number; node: number; group: 0 | 1 };
export type TrafficCar = VehicleState & { pts: Pt[]; cum: number[]; stops: Stop[]; s: number; seed: number };

function rng(car: { seed: number }) {
  let a = (car.seed = (car.seed + 0x6d2b79f5) >>> 0);
  a = Math.imul(a ^ (a >>> 15), a | 1);
  a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
  return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
}

function plan(car: TrafficCar, fromNode: number) {
  for (let tries = 0; tries < 20; tries++) {
    const to = NETWORK_NODES[Math.floor(rng(car) * NETWORK_NODES.length)];
    const from = NODES[fromNode];
    if (to.id === fromNode || Math.hypot(to.x - from.x, to.z - from.z) < 150) continue;
    const ids = findNodeRoute(fromNode, to.id);
    if (!ids || ids.length < 2) continue;
    car.pts = ids.map((i): Pt => [NODES[i].x, NODES[i].z]);
    car.cum = car.pts.map(() => 0);
    for (let i = 1; i < car.pts.length; i++) car.cum[i] = car.cum[i - 1] + Math.hypot(car.pts[i][0] - car.pts[i - 1][0], car.pts[i][1] - car.pts[i - 1][1]);
    car.stops = [];
    for (let i = 1; i < ids.length - 1; i++) if (hasLight(ids[i])) car.stops.push({ s: car.cum[i], node: ids[i], group: approachGroup(car.pts[i][0] - car.pts[i - 1][0], car.pts[i][1] - car.pts[i - 1][1]) });
    car.s = 0;
    return;
  }
  // Nowhere to go from here: wait and try again next time.
  car.pts = [[NODES[fromNode].x, NODES[fromNode].z], [NODES[fromNode].x + 1, NODES[fromNode].z]];
  car.cum = [0, 1]; car.stops = []; car.s = 0;
}

/** Where a car is on its route, which way it faces, and the right-hand lane offset. */
function place(car: TrafficCar) {
  let i = 1;
  while (i < car.cum.length - 1 && car.cum[i] < car.s) i++;
  const a = car.pts[i - 1], b = car.pts[i], len = Math.max(1e-6, car.cum[i] - car.cum[i - 1]);
  const t = Math.max(0, Math.min(1, (car.s - car.cum[i - 1]) / len));
  const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
  const lane = laneOf(car.type);
  car.x = a[0] + (b[0] - a[0]) * t - dz * lane;
  car.z = a[1] + (b[1] - a[1]) * t + dx * lane;
  const aim = Math.atan2(dx, dz);
  let gap = aim - car.heading;
  gap = Math.atan2(Math.sin(gap), Math.cos(gap));
  car.heading += gap * 0.25;
  // The front wheels turn with the bend, for drawing.
  car.steer = Math.max(-1, Math.min(1, -gap * 3));
  return { dx, dz };
}

export function newTraffic(count: number): TrafficCar[] {
  const colours = ["#c0392b", "#2d6cdf", "#e0a800", "#2f6b4f", "#6b3f8c", "#222831", "#d9531e", "#1f8a9e", "#e8e6e0", "#7a7f87"];
  const cars: TrafficCar[] = [];
  for (let i = 0; i < count; i++) {
    const car: TrafficCar = { id: `npc-${i + 1}`, type: MIX[i % MIX.length], colour: colours[i % colours.length], x: 0, z: 0, heading: 0, speed: 0, pts: [], cum: [], stops: [], s: 0, seed: 1013 * (i + 1) };
    const start = NETWORK_NODES[Math.floor(rng(car) * NETWORK_NODES.length)];
    plan(car, start.id);
    car.s = rng(car) * Math.min(40, car.cum[car.cum.length - 1] * 0.5);
    const d = place(car);
    car.heading = Math.atan2(d.dx, d.dz);
    cars.push(car);
  }
  return cars;
}

/**
 * Moves every car on by `dt` seconds. `now` is the shared clock in seconds, so everyone sees the same lights.
 * `others` are things on the road that are not traffic (the player, the player's vehicle, people crossing): cars slow and
 * stop for them rather than driving through.
 */
export function stepTraffic(cars: TrafficCar[], dt: number, now: number, others: { x: number; z: number; r?: number }[] = []) {
  const step = Math.max(0, Math.min(dt, 0.1));
  for (const car of cars) {
    const { dx, dz } = place(car);
    const mine = VEHICLE_SPECS[car.type];
    let target = CRUISE_BY[car.type];
    // The next light ahead: slow to stop at the line unless it is green.
    const stop = car.stops.find((st) => st.s - car.s > -1.5);
    if (stop) {
      const line = stop.s - car.s - STOP_BEFORE - mine.halfLength + 2.2;
      if (line > -2 && line < 70 && lightState(stop.node, stop.group, now) !== "green") target = Math.min(target, Math.sqrt(2 * BRAKE * Math.max(0, line)) * 0.9);
    }
    // A vehicle ahead in the same direction: keep a gap that allows for both lengths.
    for (const o of cars) {
      if (o === car) continue;
      const ox = o.x - car.x, oz = o.z - car.z;
      const f = ox * dx + oz * dz, l = Math.abs(ox * dz - oz * dx);
      const same = Math.sin(o.heading) * dx + Math.cos(o.heading) * dz > 0.5;
      const gap = mine.halfLength + VEHICLE_SPECS[o.type].halfLength + 2.5;
      if (same && f > 0 && f < gap + 12 && l < 2.6) target = Math.min(target, f < gap ? 0 : (f - gap) * 1.1);
    }
    // Anything else in the lane ahead: the player, a parked or driven vehicle, a person.
    for (const o of others) {
      const ox = o.x - car.x, oz = o.z - car.z;
      const f = ox * dx + oz * dz, l = Math.abs(ox * dz - oz * dx);
      const gap = mine.halfLength + (o.r ?? 0.5) + 1.5;
      if (f > 0 && f < gap + 14 && l < mine.halfWidth + (o.r ?? 0.5) + 0.6) target = Math.min(target, f < gap ? 0 : (f - gap) * 0.9);
    }
    const before = car.speed;
    car.speed += Math.max(-BRAKE * 1.6 * step, Math.min(ACCEL * step, target - car.speed));
    car.speed = Math.max(0, Math.min(CRUISE_BY[car.type], car.speed));
    car.braking = car.speed < before - 1e-3 || (car.speed < 0.2 && target < 0.2);
    car.s += car.speed * step;
    const total = car.cum[car.cum.length - 1];
    if (car.s >= total) {
      const last = car.pts[car.pts.length - 1];
      const node = NETWORK_NODES.reduce((b, n) => (Math.hypot(n.x - last[0], n.z - last[1]) < Math.hypot(b.x - last[0], b.z - last[1]) ? n : b));
      plan(car, node.id);
    }
  }
}
