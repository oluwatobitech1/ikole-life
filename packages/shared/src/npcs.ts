// People who live in the town: they walk along the streets and stand about, the same way for everyone.
// A person's place depends only on the clock, so a server can later tell every player where they are.
import { DOORS } from "./interiors";
import { JUNCTIONS, NODES } from "./roadnet";
import { BUS_STOPS, ROADS } from "./town";

/** One stretch of a looping walk: from a to b over `dur` seconds (standing still when a equals b). */
export type Leg = { ax: number; az: number; bx: number; bz: number; dur: number; walk: boolean; hidden?: boolean; face?: number; pausable: boolean };
export type Idle = "talk" | "phone" | "look" | "wave" | "none";

export type Npc = {
  id: number;
  /** Walkers and standers follow a road; crossers, shoppers and people waiting for a bus follow a looping path. */
  kind: "walker" | "stander" | "crosser" | "visitor" | "waiting";
  path?: Leg[]; period?: number;
  idle: Idle;
  /** Which road they walk along, a position from 0 to 1 to start, and a speed in metres per second. */
  road: number; start: number; speed: number;
  /** Which side of the road, as a distance from its middle. A person with speed 0 just stands there. */
  lane: number;
  skin: string; hair: string; hairColor: string; outfit: string; outfitStyle: "tee" | "tunic"; accessory: "none" | "glasses" | "cap" | "scarf";
};

function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SKINS = ["#e0b48a", "#c68642", "#8d5524", "#6f4320", "#563218", "#3d2314"];
const HAIRS = ["short", "afro", "braids", "wrap", "bald"];
const HAIR_COLOURS = ["#17120f", "#4a2c1a", "#8a8a8a", "#17120f"];
const OUTFITS = ["#26347a", "#2f6b4f", "#a8432a", "#d99a2b", "#6b3f8c", "#222831", "#b8232f", "#4d7d9a", "#e6d9c4"];

// Each road's total length and a table of its corners, so a distance along it can be turned into a spot.
const tables = new Map<number, { cumulative: number[]; length: number; normals: [number, number][] }>();
function table(road: number) {
  let t = tables.get(road);
  if (!t) {
    const pts = ROADS[road].points;
    const cumulative = [0];
    for (let i = 1; i < pts.length; i++) cumulative.push(cumulative[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    // The sideways direction at every corner is the average of the two streets that meet there, so a person
    // keeping to one side swings round the bend instead of jumping.
    const segment = (i: number): [number, number] => {
      const len = Math.max(1e-6, Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]));
      return [-(pts[i + 1][1] - pts[i][1]) / len, (pts[i + 1][0] - pts[i][0]) / len];
    };
    const normals = pts.map((_, i): [number, number] => {
      const a = segment(Math.max(0, i - 1)), b = segment(Math.min(pts.length - 2, i));
      const x = a[0] + b[0], z = a[1] + b[1], len = Math.hypot(x, z) || 1;
      return [x / len, z / len];
    });
    t = { cumulative, length: cumulative[cumulative.length - 1], normals };
    tables.set(road, t);
  }
  return t;
}

export const NPC_COUNT = 64;
const STANDERS = 14;
const IDLES: Idle[] = ["talk", "phone", "look", "wave", "none"];

export const NPCS: Npc[] = (() => {
  const rand = random(77);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)];
  const look = () => ({
    skin: pick(SKINS), hair: pick(HAIRS), hairColor: pick(HAIR_COLOURS), outfit: pick(OUTFITS), outfitStyle: (rand() < 0.25 ? "tunic" : "tee") as Npc["outfitStyle"],
    accessory: rand() < 0.65 ? "none" as const : pick(["glasses", "cap", "scarf"] as const),
  });
  const people: Npc[] = [];
  const add = (n: Omit<Npc, "id">) => people.push({ ...n, id: people.length });
  // Walkers favour the main roads and the longer streets; some walk with a friend beside them.
  const usable = ROADS.map((r, i) => ({ r, i })).filter(({ r }) => r.points.length > 1);
  for (let k = 0; k < NPC_COUNT; k++) {
    const { r, i } = usable[Math.floor(rand() * rand() * usable.length * 1.6) % usable.length];
    const standing = k >= NPC_COUNT - STANDERS;
    const side = rand() < 0.5 ? -1 : 1;
    const lane = side * (standing ? r.width / 2 + (r.width >= 6 ? 2.6 : 1.4) : r.width / 2 + (r.width >= 6 ? 1.1 : 0.7));
    const base = { road: i, start: rand(), speed: standing ? 0 : 1.0 + rand() * 0.7, lane };
    add({ ...base, kind: standing ? "stander" : "walker", idle: standing ? pick(IDLES) : "none", ...look() });
    // A friend: same pace and route, a step nearer the road (or, standing, chatting face to face).
    if (rand() < (standing ? 0.5 : 0.25)) add({ ...base, lane: standing ? lane : lane - side * 0.75, start: base.start + (standing ? 0.0015 : 0), kind: standing ? "stander" : "walker", idle: standing ? "talk" : "none", ...look() });
  }
  // People waiting to cross at the zebra crossings: they wait at the kerb, cross, wait, and cross back.
  JUNCTIONS.slice(0, 8).forEach((j) => {
    for (const l of NODES[j.node].links.slice(0, 2)) {
      const o = NODES[l.to], len = Math.hypot(o.x - j.x, o.z - j.z) || 1, dx = (o.x - j.x) / len, dz = (o.z - j.z) / len;
      const cx = j.x + dx * 8, cz = j.z + dz * 8, nx = -dz, nz = dx, half = l.width / 2 + 1.3;
      const A = { x: cx + nx * half, z: cz + nz * half }, B = { x: cx - nx * half, z: cz - nz * half };
      const cross = (2 * half) / 1.25, waitA = 4 + rand() * 8, waitB = 4 + rand() * 8;
      const path: Leg[] = [
        { ax: A.x, az: A.z, bx: A.x, bz: A.z, dur: waitA, walk: false, face: Math.atan2(B.x - A.x, B.z - A.z), pausable: true },
        { ax: A.x, az: A.z, bx: B.x, bz: B.z, dur: cross, walk: true, pausable: false },
        { ax: B.x, az: B.z, bx: B.x, bz: B.z, dur: waitB, walk: false, face: Math.atan2(A.x - B.x, A.z - B.z), pausable: true },
        { ax: B.x, az: B.z, bx: A.x, bz: A.z, dur: cross, walk: true, pausable: false },
      ];
      add({ road: 0, start: rand(), speed: 0, lane: 0, kind: "crosser", path, period: path.reduce((s, x) => s + x.dur, 0), idle: "look", ...look() });
    }
  });
  // Shoppers and worshippers: from the pavement to a door, inside for a while, and back out.
  const fronts = DOORS.filter((d) => (d.room === "shop" || d.room === "restaurant" || d.room === "church") && Math.hypot(d.x, d.z) < 230);
  for (let k = 0; k < 20 && fronts.length; k++) {
    const d = fronts[Math.floor((k * 7919) % fronts.length)];
    const P = { x: d.x + Math.sin(d.facing) * 2.6, z: d.z + Math.cos(d.facing) * 2.6 };
    const walk = 2.6 / 1.2;
    const path: Leg[] = [
      { ax: P.x, az: P.z, bx: P.x, bz: P.z, dur: 3 + rand() * 6, walk: false, face: d.facing + Math.PI, pausable: true },
      { ax: P.x, az: P.z, bx: d.x, bz: d.z, dur: walk, walk: true, pausable: false },
      { ax: d.x, az: d.z, bx: d.x, bz: d.z, dur: 10 + rand() * 25, walk: false, hidden: true, pausable: false },
      { ax: d.x, az: d.z, bx: P.x, bz: P.z, dur: walk, walk: true, pausable: false },
      { ax: P.x, az: P.z, bx: P.x, bz: P.z, dur: 4 + rand() * 8, walk: false, face: d.facing, pausable: true },
    ];
    add({ road: 0, start: rand(), speed: 0, lane: 0, kind: "visitor", path, period: path.reduce((s, x) => s + x.dur, 0), idle: pick(["phone", "look", "none"] as Idle[]), ...look() });
  }
  // Waiting for a bus under the shelter.
  for (const st of BUS_STOPS) {
    const x = st.x + Math.sin(st.facing) * 0.9, z = st.z + Math.cos(st.facing) * 0.9;
    const path: Leg[] = [{ ax: x, az: z, bx: x, bz: z, dur: 1e6, walk: false, face: st.facing, pausable: true }];
    add({ road: 0, start: 0, speed: 0, lane: 0, kind: "waiting", path, period: 1e6, idle: pick(["phone", "look", "none"] as Idle[]), ...look() });
  }
  return people;
})();

export type NpcPlace = { x: number; z: number; facing: number; walking: boolean; visible: boolean; pausable: boolean };

/** Where a person is at `seconds` on the clock, which way they face, whether they are walking, and whether they are in view. */
export function npcPosition(n: Npc, seconds: number): NpcPlace {
  if (n.path && n.period) {
    let t = ((seconds + n.start * n.period) % n.period + n.period) % n.period;
    for (const leg of n.path) {
      if (t > leg.dur) { t -= leg.dur; continue; }
      const k = leg.dur > 0 ? t / leg.dur : 0;
      const x = leg.ax + (leg.bx - leg.ax) * k, z = leg.az + (leg.bz - leg.az) * k;
      const facing = leg.face ?? Math.atan2(leg.bx - leg.ax, leg.bz - leg.az);
      return { x, z, facing, walking: leg.walk, visible: !leg.hidden, pausable: leg.pausable };
    }
    const last = n.path[n.path.length - 1];
    return { x: last.bx, z: last.bz, facing: last.face ?? 0, walking: false, visible: !last.hidden, pausable: true };
  }
  const road = ROADS[n.road];
  const { cumulative, length, normals } = table(n.road);
  // Walk to the end, turn round and walk back: distance goes 0 to 2L and the second half is the way back.
  const travelled = n.speed === 0 ? n.start * length : (n.start * 2 * length + n.speed * seconds) % (2 * length);
  const back = travelled > length;
  const s = back ? 2 * length - travelled : travelled;
  let i = 1;
  while (i < cumulative.length - 1 && cumulative[i] < s) i++;
  const a = road.points[i - 1], b = road.points[i];
  const seg = Math.max(1e-6, cumulative[i] - cumulative[i - 1]);
  const t = Math.max(0, Math.min(1, (s - cumulative[i - 1]) / seg));
  const dx = (b[0] - a[0]) / seg, dz = (b[1] - a[1]) / seg;
  const dir = back ? -1 : 1;
  // The lane is on the person's right-hand side, so people walking opposite ways pass each other. Near either end
  // of the road they drift across to the middle and out to the other side, so turning round never makes them jump.
  const side = n.speed === 0 ? n.lane : n.lane * dir * Math.min(1, Math.min(s, length - s) / 4);
  const nx = normals[i - 1][0] + (normals[i][0] - normals[i - 1][0]) * t;
  const nz = normals[i - 1][1] + (normals[i][1] - normals[i - 1][1]) * t;
  const nlen = Math.hypot(nx, nz) || 1;
  const x = a[0] + (b[0] - a[0]) * t + (nx / nlen) * side;
  const z = a[1] + (b[1] - a[1]) * t + (nz / nlen) * side;
  const facing = Math.atan2(dx * dir, dz * dir);
  // Standers face the road (or their friend, a little to one side).
  const standFacing = Math.atan2(-(nx / nlen) * Math.sign(side || 1), -(nz / nlen) * Math.sign(side || 1)) + ((n.id % 3) - 1) * 0.6;
  return { x, z, facing: n.speed === 0 ? standFacing : facing, walking: n.speed > 0, visible: true, pausable: true };
}
