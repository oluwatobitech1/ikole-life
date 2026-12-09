// The town of Ikole as a game layout: roads, landmarks and every building, generated the same way for everyone.
//
// SOURCE: the road pattern and the positions of named places come from screenshots of an online map that the
// project owner supplied (December 2026). They are used as a layout guide only: roads and landmarks keep their
// real directions and order, at about one fifth of real size so that walking across town takes minutes, not an
// hour. No map imagery is copied. Houses, shops and every other building are INVENTED placeholders along the
// streets, not surveys of real buildings. Positions of the market, school, church, mosque and the named shops are
// guesses and must be replaced once verified. Nothing here implies endorsement by any named institution.
import { KINDS, type Kind, type Placement } from "./kinds";
import { NEIGHBOURHOODS } from "./neighbourhoods";
import type { Car } from "./vehicle";

/** Pixels of the source screenshots to metres: 1 px is 1.2 m here (about 5.4 m in real life). */
const SCALE = 1.2;
/** The "Ikole" label in the first screenshot is the origin. */
const ORIGIN: [number, number] = [304, 570];
const m = (x: number, y: number): [number, number] => [Math.round((x - ORIGIN[0]) * SCALE), Math.round((y - ORIGIN[1]) * SCALE)];
const line = (pts: [number, number][]): [number, number][] => pts.map(([x, y]) => m(x, y));

/** Playable rectangle. Beyond it the player is stopped and a line of trees marks the edge. */
export const BOUNDS = { minX: -420, maxX: 520, minZ: -420, maxZ: 580 } as const;

export type Road = { name: string; width: number; points: [number, number][] };

const MAIN_WIDTH = 9;
const STREET_WIDTH = 5;

/** The named roads, read from the map. Side streets are added below. */
const MAIN_ROADS: Road[] = [
  { name: "Main road", width: MAIN_WIDTH, points: line([[310, 1040], [262, 960], [268, 880], [278, 800], [280, 700], [278, 655], [290, 610], [304, 585], [335, 540], [380, 520], [440, 497], [500, 460], [591, 420], [650, 392], [717, 365]]) },
  { name: "West road", width: MAIN_WIDTH, points: line([[-30, 585], [0, 590], [150, 612], [215, 640], [278, 655]]) },
  { name: "North road", width: MAIN_WIDTH, points: line([[-30, 388], [0, 400], [60, 420], [120, 440], [215, 472], [290, 468], [340, 452], [380, 420], [420, 392], [500, 380], [591, 378], [650, 372], [717, 366]]) },
  { name: "Itapaji–Ikole Road", width: 7, points: line([[285, 230], [285, 260], [300, 300], [410, 360], [450, 385], [470, 440], [480, 480], [500, 460]]) },
  { name: "Stadium road", width: 6, points: line([[345, 535], [380, 560], [420, 580], [500, 610]]) },
  { name: "Campus road", width: 6, points: line([[49, 300], [60, 340], [85, 400], [110, 436]]) },
];

/** Deterministic pseudo-random numbers, so every player and the server get the same town. */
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

type Pt = [number, number];
const length = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Points every `gap` metres along a polyline, each with the unit direction of travel there. */
function along(points: Pt[], gap: number, start = 0): { x: number; z: number; dx: number; dz: number }[] {
  const out: { x: number; z: number; dx: number; dz: number }[] = [];
  let carry = start;
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i], b = points[i + 1], len = length(a, b);
    if (len === 0) continue;
    const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
    for (let d = carry; d < len; d += gap) out.push({ x: a[0] + dx * d, z: a[1] + dz * d, dx, dz });
    carry = (carry - len) % gap;
    if (carry < 0) carry += gap;
  }
  return out;
}

function distanceToSegment(px: number, pz: number, a: Pt, b: Pt): number {
  const vx = b[0] - a[0], vz = b[1] - a[1];
  const len2 = vx * vx + vz * vz;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a[0]) * vx + (pz - a[1]) * vz) / len2));
  return Math.hypot(px - (a[0] + t * vx), pz - (a[1] + t * vz));
}

const inside = (x: number, z: number, margin = 0) =>
  x > BOUNDS.minX + margin && x < BOUNDS.maxX - margin && z > BOUNDS.minZ + margin && z < BOUNDS.maxZ - margin;

// ---- Side streets: short streets leaving the main roads, alternating sides ----
function sideStreets(): Road[] {
  const out: Road[] = [];
  const rand = random(11);
  MAIN_ROADS.slice(0, 3).forEach((road, r) => {
    along(road.points, 46, 20).forEach((p, i) => {
      const side = (i + r) % 2 ? 1 : -1;
      const nx = -p.dz * side, nz = p.dx * side;
      const reach = 70 + rand() * 50;
      const bend = (rand() - 0.5) * 0.5;
      const mid: Pt = [p.x + nx * reach * 0.5 + -nz * bend * reach * 0.3, p.z + nz * reach * 0.5 + nx * bend * reach * 0.3];
      const end: Pt = [p.x + nx * reach, p.z + nz * reach];
      if (!inside(end[0], end[1], 14)) return;
      // Not through a landmark, the market or the stadium.
      if ([0.1, 0.3, 0.5, 0.7, 0.9, 1].some((t) => blocked(p.x + (end[0] - p.x) * t, p.z + (end[1] - p.z) * t, 8))) return;
      out.push({ name: "Street", width: STREET_WIDTH, points: [[p.x, p.z], mid, end] });
    });
  });
  return out;
}

export const ROADS: Road[] = [...MAIN_ROADS];

/** Where a player starts: on the main road close to the "Ikole" label, facing the way into town. */
export const SPAWN = { x: -8, z: 33 };

// ---- Named places ----
export type Landmark = {
  name: string; x: number; z: number;
  /** Height of the label above the ground. */ height: number;
  /** Shown from further away than ordinary shops. */ major?: boolean;
  /** "area" is a neighbourhood name, "street" a street-name tag. Anything else is a place. */ kind?: "area" | "street";
};
export type Patch = { x: number; z: number; w: number; d: number; colour: string };

const placements: Placement[] = [];
const landmarks: Landmark[] = [];
const patches: Patch[] = [];

const footprint = (p: Placement): [number, number] | null => {
  const f = KINDS[p.kind].footprint;
  if (!f) return null;
  if ("circle" in f) return [f.circle * 2, f.circle * 2];
  return (p.turn ?? 0) % 2 ? [f.box[1], f.box[0]] : [f.box[0], f.box[1]];
};

// A coarse grid of what is already placed, so that "is this spot free" is quick.
const CELL = 16;
const grid = new Map<string, Placement[]>();
const cellKey = (i: number, j: number) => `${i},${j}`;
function remember(p: Placement) {
  const key = cellKey(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
  grid.set(key, [...(grid.get(key) ?? []), p]);
}
function nearby(x: number, z: number): Placement[] {
  const i = Math.floor(x / CELL), j = Math.floor(z / CELL);
  const out: Placement[] = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) out.push(...(grid.get(cellKey(i + a, j + b)) ?? []));
  return out;
}

/** True if something solid is placed within `r` metres of (x, z), counting its own size. */
function blocked(x: number, z: number, r: number): boolean {
  return nearby(x, z).some((o) => {
    const size = footprint(o);
    return size !== null && Math.hypot(o.x - x, o.z - z) < r + Math.hypot(size[0], size[1]) / 2;
  });
}

/** Roads close to a point, by checking every road segment. Fast enough for a one-off generation. */
function roadClearance(x: number, z: number): number {
  let best = Infinity;
  for (const road of ROADS) {
    for (let i = 0; i + 1 < road.points.length; i++) {
      const d = distanceToSegment(x, z, road.points[i], road.points[i + 1]) - road.width / 2;
      if (d < best) best = d;
    }
  }
  return best;
}

/** Can this be put here: inside the town, off the roads, and with a walkable gap to what is already there. */
function fits(p: Placement, gap = 3): boolean {
  const size = footprint(p);
  if (!size) return true;
  if (!inside(p.x, p.z, 8)) return false;
  const reach = Math.hypot(size[0], size[1]) / 2;
  if (roadClearance(p.x, p.z) < reach + 1) return false;
  return nearby(p.x, p.z).every((o) => {
    const other = footprint(o);
    if (!other) return true;
    return Math.abs(p.x - o.x) >= (size[0] + other[0]) / 2 + gap || Math.abs(p.z - o.z) >= (size[1] + other[1]) / 2 + gap;
  });
}

function add(p: Placement, gap = 3): boolean {
  if (!fits(p, gap)) return false;
  placements.push(p);
  remember(p);
  return true;
}

/** Four posts and a roof: the posts are the only solid part. */
const pavilion = (x: number, z: number) => {
  placements.push({ kind: "pavilion", x, z });
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const post: Placement = { kind: "post", x: x + dx * 2.7, z: z + dz * 2.7 };
    placements.push(post);
    remember(post);
  }
};
function place(kind: Kind, x: number, z: number, turn: Placement["turn"] = 0, tint?: string) {
  const p: Placement = { kind, x, z, turn, ...(tint ? { tint } : {}) };
  placements.push(p);
  remember(p);
}
function name(label: string, x: number, z: number, height = 6, major = false, kind?: Landmark["kind"]) {
  landmarks.push({ name: label, x, z, height, major, ...(kind ? { kind } : {}) });
}

// ---- Landmarks, from the map (positions relative to the "Ikole" label) ----
{
  // Local Government Secretariat: just north of the north road.
  const [x, z] = m(250, 452);
  place("hall", x, z, 0, "#f4ead0");
  place("hall", x + 16, z + 2, 0, "#f4ead0");
  name("Local Government Secretariat", x + 8, z, 8, true);
  place("lamp", x - 9, z + 8); place("lamp", x + 25, z + 8);
}
{
  // Federal Medical Centre, in the north-east where the two main roads meet.
  const [x, z] = m(680, 350);
  place("hall", x, z, 0, "#eef3f6");
  place("hall", x + 16, z, 0, "#eef3f6");
  place("hall", x + 8, z - 14, 2, "#eef3f6");
  name("Medical Centre", x + 8, z - 5, 8, true);
}
{
  // Stadium: a pitch with stands along two sides and lamps at the corners.
  const [x, z] = m(515, 605);
  patches.push({ x, z, w: 70, d: 44, colour: "#5f8f3f" });
  place("hall", x, z - 28, 0, "#c9c2b4"); place("hall", x, z + 28, 2, "#c9c2b4");
  for (const dx of [-38, 38]) for (const dz of [-24, 24]) place("lamp", x + dx, z + dz);
  name("Stadium", x, z, 7, true);
}
{
  // University campus: out in the north-west, reached by the campus road.
  const [x, z] = m(49, 285);
  patches.push({ x, z, w: 70, d: 50, colour: "#78a152" });
  place("hall", x - 14, z, 0, "#e9dcc0"); place("hall", x + 2, z, 0, "#e9dcc0"); place("hall", x + 18, z, 0, "#e9dcc0");
  name("University campus (placeholder)", x + 2, z, 8, true);
}
{
  // FFC Eatery, west of the town centre on the west road.
  const [x, z] = m(190, 548);
  place("shop", x, z, 0, "#ffd9a8");
  name("FFC Eatery", x, z, 5, true);
}
// Odo Ara has no building of its own on the map: it is an area in the north, so only a name is placed.
{
  const [x, z] = m(332, 343);
  name("Odo Ara", x, z, 10, true);
}
{
  // The town centre: a market square beside the main road, close to where players start.
  const [x, z] = m(345, 578);
  patches.push({ x, z, w: 48, d: 34, colour: "#c9a678" });
  pavilion(x - 12, z - 6); pavilion(x + 4, z - 6); pavilion(x + 20, z - 6);
  for (let i = 0; i < 8; i++) place("kiosk", x - 18 + i * 5, z + 8, 0, ["#ffffff", "#f7d9d9", "#d9ecf5", "#fff3b8"][i % 4]);
  place("bench", x - 8, z + 3); place("bench", x + 10, z + 3);
  name("Market (placeholder)", x + 2, z - 6, 6, true);
}
// Side streets come after the big landmarks, so that none of them runs through one.
ROADS.push(...sideStreets());

// Street names from the directory: each street takes a name from its nearest neighbourhood, nearest the centre first.
// The matching of names to streets is a placeholder (the directory gives no positions). Streets left over stay unnamed.
{
  const nearest = (x: number, z: number) => NEIGHBOURHOODS.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) <= Math.hypot(b.x - x, b.z - z) ? a : b));
  for (const n of NEIGHBOURHOODS) {
    const mine = ROADS.filter((r) => r.name === "Street" && nearest(r.points[0][0], r.points[0][1]) === n)
      .sort((a, b) => Math.hypot(a.points[0][0] - n.x, a.points[0][1] - n.z) - Math.hypot(b.points[0][0] - n.x, b.points[0][1] - n.z));
    mine.forEach((road, i) => { if (n.streets[i]) road.name = n.streets[i]; });
  }
  for (const n of NEIGHBOURHOODS) name(n.name, n.x, n.z, 20, true, "area");
  // A tag near each end of every named street.
  for (const road of ROADS) {
    if (road.name === "Street" || road.width >= 6) continue;
    const pts = road.points;
    for (const [a, b] of [[pts[0], pts[1]], [pts[pts.length - 1], pts[pts.length - 2]]] as [Pt, Pt][]) {
      const len = length(a, b), dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
      const at = a === pts[0] ? 9 : 6;
      name(road.name, a[0] + dx * at - dz * (road.width / 2 + 1.5), a[1] + dz * at + dx * (road.width / 2 + 1.5), 4.2, false, "street");
    }
  }
}

// Everyday places along the main roads near the centre. Names are generic and positions are guesses.
{
  const nameds: [string, number, number, string][] = [
    ["Provision store", 296, 622, "#ffffff"], ["Salon & parlour", 255, 648, "#f4d4e8"], ["Pharmacy", 252, 618, "#d4f0e0"],
    ["Phone & gadgets", 322, 555, "#d9ecf5"], ["Bakery", 300, 500, "#ffe6b8"], ["Tailor", 332, 496, "#e6dcf7"], ["Barber", 360, 515, "#fff3b8"],
  ];
  for (const [label, px, py, tint] of nameds) {
    const [x, z] = m(px, py);
    if (add({ kind: "shop", x, z, turn: 0, tint }, 2)) name(label, x, z, 5);
  }
}
{
  // School, church and mosque: placed on side streets as halls. Positions are guesses.
  const spots: [string, number, number, string][] = [
    ["Primary school (placeholder)", 215, 500, "#f2e2a8"], ["Church (placeholder)", 380, 610, "#f0f0f0"], ["Mosque (placeholder)", 230, 740, "#e7f2ea"],
  ];
  for (const [label, px, py, tint] of spots) {
    const [x, z] = m(px, py);
    if (add({ kind: "hall", x, z, turn: 0, tint }, 3)) name(label, x, z, 8, true);
  }
}

// ---- Houses and shops along every road, then trees, lamps and edges ----
const walls = ["#ffffff", "#f4e4d0", "#d9ecf5", "#f7d9d9", "#e3f2d3", "#fff3b8", "#ddd0ee"];
{
  const rand = random(7);
  ROADS.forEach((road) => {
    const isMain = road.width >= 6;
    const gap = isMain ? 13 : 12;
    along(road.points, gap, 6).forEach((pt, i) => {
      // Two rows on each side: the second sits behind the first, with a back yard between.
      for (const [side, row] of [[1, 0], [-1, 0], [1, 1], [-1, 1]]) {
        if (rand() < (row ? 0.5 : isMain ? 0.12 : 0.2)) continue; // an empty plot now and then
        const nx = -pt.dz * side, nz = pt.dx * side;
        const offset = road.width / 2 + 5 + rand() * 2.5 + row * 11;
        const x = pt.x + nx * offset, z = pt.z + nz * offset;
        // Face the road along whichever axis is closest.
        const fx = -nx, fz = -nz;
        const turn: Placement["turn"] = Math.abs(fz) >= Math.abs(fx) ? (fz > 0 ? 0 : 2) : fx > 0 ? 1 : 3;
        const nearCentre = Math.hypot(x, z) < 160;
        const kind: Kind = isMain && nearCentre && i % 4 === 0 ? "shop" : "house";
        add({ kind, x, z, turn, tint: walls[Math.floor(rand() * walls.length)] });
      }
    });
  });
}
{
  // Trees and shrubs between buildings, in a fixed scatter.
  const rand = random(23);
  let tries = 0;
  for (let n = 0; n < 420 && tries < 6000; tries++) {
    const x = BOUNDS.minX + 10 + rand() * (BOUNDS.maxX - BOUNDS.minX - 20);
    const z = BOUNDS.minZ + 10 + rand() * (BOUNDS.maxZ - BOUNDS.minZ - 20);
    const built = nearby(x, z).length > 0;
    if (!built && rand() > 0.12) continue; // mostly where people live
    if (roadClearance(x, z) < 2) continue;
    if (add({ kind: rand() < 0.65 ? "tree" : "shrub", x, z }, 2.5)) n++;
  }
  // Street lamps along the main roads near the centre.
  MAIN_ROADS.slice(0, 3).forEach((road) => {
    along(road.points, 38, 10).forEach((pt, i) => {
      if (Math.hypot(pt.x, pt.z) > 260) return;
      const side = i % 2 ? 1 : -1;
      add({ kind: "lamp", x: pt.x - pt.dz * side * (road.width / 2 + 1), z: pt.z + pt.dx * side * (road.width / 2 + 1) }, 1);
    });
  });
  // A welcome sign beside the starting road.
  placements.push({ kind: "sign", x: SPAWN.x + 7.5, z: SPAWN.z - 2 });
  // The edge of the playable area: a line of trees where roads do not cross it.
  for (let c = BOUNDS.minX; c <= BOUNDS.maxX; c += 11) {
    add({ kind: "tree", x: c, z: BOUNDS.minZ + 1.2 }, 1.5);
    add({ kind: "tree", x: c, z: BOUNDS.maxZ - 1.2 }, 1.5);
  }
  for (let c = BOUNDS.minZ; c <= BOUNDS.maxZ; c += 11) {
    add({ kind: "tree", x: BOUNDS.minX + 1.2, z: c }, 1.5);
    add({ kind: "tree", x: BOUNDS.maxX - 1.2, z: c }, 1.5);
  }
  // Grass tufts: decoration only, dropped on low quality.
  const grass = random(5);
  for (let i = 0; i < 700; i++) {
    const x = BOUNDS.minX + grass() * (BOUNDS.maxX - BOUNDS.minX), z = BOUNDS.minZ + grass() * (BOUNDS.maxZ - BOUNDS.minZ);
    if (nearby(x, z).length === 0 && roadClearance(x, z) > 1) placements.push({ kind: "grass", x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, detail: true });
  }
}

export const TOWN_PLACEMENTS: Placement[] = placements;
export const LANDMARKS: Landmark[] = landmarks;
export const PATCHES: Patch[] = patches;

// ---- Parked cars: at the edge of the main roads, one close to where players start ----
export const PARKED_CARS: Car[] = [];
{
  const colours = ["#b8232f", "#e8e8ea", "#1f3f7a", "#2a2d31", "#c8a24a", "#2f6b4f", "#7a7f85"];
  const rand = random(41);
  const lane = MAIN_WIDTH / 2 - 1.9;
  const park = (x: number, z: number, heading: number) => {
    if (!inside(x, z, 12) || blocked(x, z, 2.4)) return;
    PARKED_CARS.push({ id: PARKED_CARS.length, x, z, heading, speed: 0, steer: 0, colour: colours[PARKED_CARS.length % colours.length] });
  };
  // The first car waits a short walk from the starting point, so players find it straight away.
  const near = along(MAIN_ROADS[0].points, 3).filter((p) => Math.abs(Math.hypot(p.x - SPAWN.x, p.z - SPAWN.z) - 15) < 2)[0];
  if (near) park(near.x - near.dz * lane, near.z + near.dx * lane, Math.atan2(near.dx, near.dz));
  MAIN_ROADS.slice(0, 3).forEach((road, r) => {
    along(road.points, 58, 24 + r * 9).forEach((p, i) => {
      if (Math.hypot(p.x, p.z) > 340) return;
      const side = (i + r) % 2 ? 1 : -1;
      park(p.x - p.dz * side * lane, p.z + p.dx * side * lane, Math.atan2(p.dx, p.dz) + (rand() < 0.5 ? 0 : Math.PI));
    });
  });
}
