// Vehicles driven by the game: they follow routes along the roads, keep to the right, go round roundabouts, stop at red
// lights, queue behind each other, pull in at bus stops and now and then park at the kerb for a while.
// Police patrol cars and ambulances (optional) drive by the same rules; an ambulance sometimes runs with its siren on.
import { NETWORK_NODES, NODES, approachGroup, findNodeRoute, hasLight, lightState, type Pt } from "./roadnet";
import { BUS_STOPS, ROUNDABOUTS } from "./town";
import { VEHICLE_SPECS, type VehicleState, type VehicleType } from "./vehicles";

/** Cruising speed by vehicle, metres per second. CRUISE is the fastest of them. */
const CRUISE_BY: Record<VehicleType, number> = { saloon: 8, suv: 7.6, taxi: 8.2, van: 7, bus: 6.4, truck: 6, bike: 8.5, police: 8, ambulance: 8 };
/** The fastest any computer-driven vehicle goes: an ambulance on a call. */
export const CRUISE = 10.5;
const ACCEL = 3, BRAKE = 6, STOP_BEFORE = 6;
const laneOf = (type: VehicleType) => (type === "bus" || type === "truck" ? 1.95 : type === "bike" ? 2.3 : type === "van" || type === "ambulance" ? 1.85 : 1.75);
/** The mix of vehicles on the road: mostly cars and motorcycles, a few buses and lorries. */
const MIX: VehicleType[] = ["saloon", "bike", "taxi", "suv", "bus", "bike", "saloon", "van", "truck", "taxi", "bike", "suv", "saloon", "bus", "taxi", "van"];

export type Stop = { s: number; node: number; group: 0 | 1 };
export type TrafficCar = VehicleState & {
  pts: Pt[]; cum: number[]; stops: Stop[]; s: number; seed: number;
  /** Where along the route to pull in (a bus stop, or a parking spot), and how long to wait there. */
  pullIns?: { s: number; wait: number }[];
  /** 0 in the lane, 1 at the kerb. */
  shift?: number;
  /** Seconds left waiting at the kerb. */
  dwell?: number;
  /** Seconds left on an emergency call (siren on). */
  call?: number;
};
const KERB = 3.9, BUS_BAY = 3.4;
const ROUND_R = 8;

function rng(car: { seed: number }) {
  let a = (car.seed = (car.seed + 0x6d2b79f5) >>> 0);
  a = Math.imul(a ^ (a >>> 15), a | 1);
  a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
  return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
}

/** Swaps a roundabout's centre point on a route for an anticlockwise arc around its island (traffic keeps right). */
function roundabouts(pts: Pt[], ids: number[]): { pts: Pt[]; ids: number[] } {
  const outPts: Pt[] = [], outIds: number[] = [];
  pts.forEach((p, i) => {
    const r = ROUNDABOUTS.find((o) => Math.hypot(o.x - p[0], o.z - p[1]) < 4);
    if (!r) { outPts.push(p); outIds.push(ids[i]); return; }
    // A route that starts or ends at the roundabout starts or ends on the ring, on the side it leaves or arrives by.
    if (i === 0 || i === pts.length - 1) {
      const o = pts[i === 0 ? 1 : i - 1] ?? p, t = Math.atan2(-(o[1] - r.z), o[0] - r.x);
      outPts.push([r.x + Math.cos(t) * ROUND_R, r.z - Math.sin(t) * ROUND_R]); outIds.push(-1);
      return;
    }
    const a = pts[i - 1], b = pts[i + 1];
    const tIn = Math.atan2(-(a[1] - r.z), a[0] - r.x), tOut = Math.atan2(-(b[1] - r.z), b[0] - r.x);
    let span = (((tOut - tIn) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    if (span < 0.6) span += 2 * Math.PI;
    const steps = Math.max(3, Math.ceil(span / 0.35));
    for (let k = 0; k <= steps; k++) {
      const t = tIn + (span * k) / steps;
      outPts.push([r.x + Math.cos(t) * ROUND_R, r.z - Math.sin(t) * ROUND_R]);
      outIds.push(-1);
    }
  });
  return { pts: outPts, ids: outIds };
}

function plan(car: TrafficCar, fromNode: number) {
  for (let tries = 0; tries < 20; tries++) {
    const to = NETWORK_NODES[Math.floor(rng(car) * NETWORK_NODES.length)];
    const from = NODES[fromNode];
    if (to.id === fromNode || Math.hypot(to.x - from.x, to.z - from.z) < 150) continue;
    const route = findNodeRoute(fromNode, to.id);
    if (!route || route.length < 2) continue;
    const { pts, ids } = roundabouts(route.map((i): Pt => [NODES[i].x, NODES[i].z]), route);
    car.pts = pts;
    car.cum = car.pts.map(() => 0);
    for (let i = 1; i < car.pts.length; i++) car.cum[i] = car.cum[i - 1] + Math.hypot(car.pts[i][0] - car.pts[i - 1][0], car.pts[i][1] - car.pts[i - 1][1]);
    car.stops = [];
    for (let i = 1; i < ids.length - 1; i++) if (ids[i] >= 0 && hasLight(ids[i])) car.stops.push({ s: car.cum[i], node: ids[i], group: approachGroup(car.pts[i][0] - car.pts[i - 1][0], car.pts[i][1] - car.pts[i - 1][1]) });
    car.pullIns = [];
    if (car.type === "bus") {
      // Every bus stop on the right-hand side of this route.
      for (const st of BUS_STOPS) for (let i = 0; i + 1 < car.pts.length; i++) {
        const [a, b] = [car.pts[i], car.pts[i + 1]], len = car.cum[i + 1] - car.cum[i];
        if (len < 1) continue;
        const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, rx = st.x - a[0], rz = st.z - a[1];
        const along = rx * dx + rz * dz, right = rx * -dz + rz * dx;
        if (along > 8 && along < len - 4 && right > 3 && right < 8) car.pullIns.push({ s: car.cum[i] + along, wait: 7 });
      }
    } else if (car.type !== "bike" && !VEHICLE_SPECS[car.type].emergency && rng(car) < 0.3) {
      // Park at the kerb for a while, partway along a long, straight stretch.
      const long = car.cum.findIndex((c, i) => i > 0 && c - car.cum[i - 1] > 60);
      if (long > 0) car.pullIns.push({ s: car.cum[long - 1] + (car.cum[long] - car.cum[long - 1]) * 0.5, wait: 15 + rng(car) * 25 });
    }
    car.pullIns.sort((a, b) => a.s - b.s);
    car.s = 0;
    return;
  }
  // Nowhere to go from here: wait and try again next time.
  car.pts = [[NODES[fromNode].x, NODES[fromNode].z], [NODES[fromNode].x + 1, NODES[fromNode].z]];
  car.cum = [0, 1]; car.stops = []; car.pullIns = []; car.s = 0;
}

/** Where a car is on its route, which way it faces, and the right-hand lane offset. */
function place(car: TrafficCar) {
  let i = 1;
  while (i < car.cum.length - 1 && car.cum[i] < car.s) i++;
  const a = car.pts[i - 1], b = car.pts[i], len = Math.max(1e-6, car.cum[i] - car.cum[i - 1]);
  const t = Math.max(0, Math.min(1, (car.s - car.cum[i - 1]) / len));
  const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
  const kerb = car.type === "bus" ? BUS_BAY : KERB;
  const lane = laneOf(car.type) + (kerb - laneOf(car.type)) * (car.shift ?? 0);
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

export function newTraffic(count: number, emergency = true): TrafficCar[] {
  const colours = ["#c0392b", "#2d6cdf", "#e0a800", "#2f6b4f", "#6b3f8c", "#222831", "#d9531e", "#1f8a9e", "#e8e6e0", "#7a7f87"];
  const cars: TrafficCar[] = [];
  for (let i = 0; i < count; i++) {
    // Optional services: a patrol car in every eight vehicles and an ambulance in every eleven.
    const type: VehicleType = emergency && i % 8 === 5 ? "police" : emergency && i % 11 === 9 ? "ambulance" : MIX[i % MIX.length];
    const car: TrafficCar = { id: `npc-${i + 1}`, type, colour: colours[i % colours.length], x: 0, z: 0, heading: 0, speed: 0, pts: [], cum: [], stops: [], s: 0, seed: 1013 * (i + 1) };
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
      if (o === car || (o.shift ?? 0) > 0.7) continue; // pulled in at the kerb: not in the lane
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
    // Pulling in to the kerb: slow to a stop at the spot, wait, then pull out again.
    const pull = car.pullIns?.[0];
    if (pull) {
      const ahead = pull.s - car.s;
      if (ahead < 25) car.shift = Math.min(1, (car.shift ?? 0) + step * 0.5);
      if (ahead > -0.5 && ahead < 40) target = Math.min(target, Math.sqrt(2 * BRAKE * 0.5 * Math.max(0, ahead)));
      if (ahead <= 0.6 && car.speed < 0.4) {
        car.dwell = car.dwell === undefined ? pull.wait : car.dwell - step;
        target = 0;
        if (car.dwell <= 0) { car.pullIns!.shift(); car.dwell = undefined; }
      }
    } else if ((car.shift ?? 0) > 0) car.shift = Math.max(0, (car.shift ?? 0) - step * 0.4);
    // Emergency calls: an ambulance (or now and then a patrol car) runs with lights and siren, a little faster.
    if (VEHICLE_SPECS[car.type].emergency) {
      if ((car.call ?? 0) > 0) car.call! -= step;
      else if (rng(car) < step / (car.type === "ambulance" ? 70 : 400)) car.call = 30 + rng(car) * 30;
      car.siren = (car.call ?? 0) > 0;
      if (car.siren) target = target === CRUISE_BY[car.type] ? 10.5 : target;
    }
    const before = car.speed;
    car.speed += Math.max(-BRAKE * 1.6 * step, Math.min(ACCEL * step, target - car.speed));
    car.speed = Math.max(0, Math.min(car.siren ? 10.5 : CRUISE_BY[car.type], car.speed));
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
