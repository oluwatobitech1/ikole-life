// The town of Ikole as a game layout: roads, landmarks and every building, generated the same way for everyone.
//
// SOURCE: the road pattern and the positions of named places come from screenshots of an online map that the
// project owner supplied (December 2026). They are used as a layout guide only: roads and landmarks keep their
// real directions and order, at about one fifth of real size so that walking across town takes minutes, not an
// hour. No map imagery is copied. Houses, shops and every other building are INVENTED placeholders along the
// streets, not surveys of real buildings. Positions of the market, school, church, mosque and the named shops are
// guesses and must be replaced once verified. Nothing here implies endorsement by any named institution.
import { KINDS, type Kind, type Placement, type VehicleType } from "./kinds";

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
  { name: "Main road, Odo Ara to the south", width: MAIN_WIDTH, points: line([[310, 1040], [262, 960], [268, 880], [278, 800], [280, 700], [278, 655], [290, 610], [304, 585], [335, 540], [380, 520], [440, 497], [500, 460], [591, 420], [650, 392], [717, 365]]) },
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
export type Landmark = { name: string; x: number; z: number; /** Height of the label above the ground. */ height: number; /** Shown from further away than ordinary shops. */ major?: boolean };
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
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) out.push(...(grid.get(cellKey(i + a, j + b)) ?? []));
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

/** Distance from a point to the nearest road edge, counting the pavement beside main roads as part of the road. */
function edgeClearance(x: number, z: number): number {
  let best = Infinity;
  for (const road of ROADS) {
    const edge = road.width / 2 + (road.width >= 6 ? 2.1 : 0);
    for (let i = 0; i + 1 < road.points.length; i++) {
      const d = distanceToSegment(x, z, road.points[i], road.points[i + 1]) - edge;
      if (d < best) best = d;
    }
  }
  return best;
}

/** Areas kept free of buildings: car parks, the roundabout. */
const reserved: { x: number; z: number; w: number; d: number }[] = [];
const inReserved = (x: number, z: number, hw: number, hd: number) => reserved.some((r) => Math.abs(r.x - x) < r.w / 2 + hw && Math.abs(r.z - z) < r.d / 2 + hd);

/** Can this be put here: inside the town, clear of roads and pavements, and with a walkable gap to what is already there. */
function fits(p: Placement, gap = 3): boolean {
  const size = footprint(p);
  if (!size) return true;
  if (!inside(p.x, p.z, 8)) return false;
  const [hw, hd] = [size[0] / 2, size[1] / 2];
  if (inReserved(p.x, p.z, hw, hd)) return false;
  // Small things (lamps, trees, benches, tanks) may stand on a pavement, just not in the road.
  const small = Math.max(size[0], size[1]) < 2.5;
  if (small && roadClearance(p.x, p.z) < Math.hypot(size[0], size[1]) / 2 + 0.2) return false;
  if (small) return nearby(p.x, p.z).every((o) => {
    const other = footprint(o);
    if (!other) return true;
    return Math.abs(p.x - o.x) >= (size[0] + other[0]) / 2 + gap || Math.abs(p.z - o.z) >= (size[1] + other[1]) / 2 + gap;
  });
  // The outline itself must stay off roads and pavements: corners, edge midpoints and points along long sides.
  const steps = Math.max(2, Math.ceil(Math.max(size[0], size[1]) / 4));
  for (let a = 0; a <= steps; a++) for (const [sx, sz] of [[-1 + (2 * a) / steps, -1], [-1 + (2 * a) / steps, 1], [-1, -1 + (2 * a) / steps], [1, -1 + (2 * a) / steps]]) {
    if (edgeClearance(p.x + sx * hw, p.z + sz * hd) < 1) return false;
  }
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

/** Tries a spot and, if it is taken, spots around it in a widening spiral. Returns the placement used, or null. */
function addNear(p: Placement, gap = 3, reach = 60): Placement | null {
  for (let r = 0; r <= reach; r += 4) {
    const n = r === 0 ? 1 : Math.ceil((2 * Math.PI * r) / 6);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      for (const turn of [p.turn ?? 0, ((p.turn ?? 0) + 1) % 4, ((p.turn ?? 0) + 3) % 4] as Placement["turn"][]) {
        const q = { ...p, x: Math.round(p.x + Math.cos(a) * r), z: Math.round(p.z + Math.sin(a) * r), turn };
        if (add(q, gap)) return q;
      }
    }
  }
  return null;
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
function name(label: string, x: number, z: number, height = 6, major = false) {
  landmarks.push({ name: label, x, z, height, major });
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
  place("restaurant", x, z, 0, "#fff1dc");
  name("FFC Eatery", x, z, 6, true);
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
// ---- A roundabout where the Itapaji–Ikole Road meets the main road (a design choice for the game, not a surveyed feature) ----
export type Roundabout = { x: number; z: number; island: number; outer: number };
export const ROUNDABOUTS: Roundabout[] = (() => {
  const [x, z] = m(500, 460);
  reserved.push({ x, z, w: 32, d: 32 });
  // A palm in the middle of the planted island.
  placements.push({ kind: "palm", x: x + 0.5, z: z - 0.5 });
  return [{ x, z, island: 5.5, outer: 13 }];
})();

// ---- Car parks beside busy places, with marked bays ----
export type CarPark = { x: number; z: number; w: number; d: number; name: string; bays: { x: number; z: number; heading: number }[] };
export const CAR_PARKS: CarPark[] = [];
{
  const wanted: [string, number, number][] = [["Market car park", 372, 600], ["Secretariat car park", 236, 432], ["Medical Centre car park", 650, 330]];
  for (const [label, px, py] of wanted) {
    const [cx, cz] = m(px, py);
    // The first nearby spot that is clear of roads and of the places already laid out.
    let spot: CarPark | null = null;
    for (let r = 0; r <= 40 && !spot; r += 4) for (let k = 0; k < 12 && !spot; k++) {
      const x = cx + Math.cos(k * 0.52) * r, z = cz + Math.sin(k * 0.52) * r, w = 26, d = 14;
      const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0], [0, -1], [0, 1]].map(([a, b]) => edgeClearance(x + (a * w) / 2, z + (b * d) / 2));
      if (corners.some((c) => c < 0.5) || inReserved(x, z, w / 2, d / 2) || blocked(x, z, 13)) continue;
      // Bays along the back, 3 m apart; cars are reversed in, facing out into the car park (+z), so they can drive straight off.
      const bays = Array.from({ length: 7 }, (_, i) => ({ x: x - 9 + i * 3, z: z - 2.5, heading: 0 }));
      spot = { x, z, w, d, name: label, bays };
    }
    if (!spot) continue;
    CAR_PARKS.push(spot);
    reserved.push({ x: spot.x, z: spot.z, w: spot.w, d: spot.d });
    patches.push({ x: spot.x, z: spot.z, w: spot.w, d: spot.d, colour: "#6d6f71" });
  }
}

// Side streets come after the big landmarks, so that none of them runs through one.
ROADS.push(...sideStreets());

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
  // School, church and mosque, each in its own kind of building. Positions are guesses near where the map suggests.
  const spots: [string, Kind, number, number, string][] = [
    ["Primary school (placeholder)", "school", 215, 500, "#ffffff"], ["Church (placeholder)", "church", 380, 610, "#ffffff"],
    ["Mosque (placeholder)", "mosque", 230, 740, "#ffffff"], ["Secondary school (placeholder)", "school", 120, 700, "#f6f0ff"],
    ["Church (placeholder)", "church", 150, 470, "#fff6ea"],
  ];
  for (const [label, kind, px, py, tint] of spots) {
    const [x, z] = m(px, py);
    const at = addNear({ kind, x, z, turn: 0, tint }, 3, 70);
    if (at) name(label, at.x, at.z, kind === "church" ? 17 : kind === "mosque" ? 16 : 8, true);
  }
  // A few canteens near the centre, beside the market and on the way in.
  for (const [label, px, py] of [["Mama Put canteen (placeholder)", 318, 600], ["Suya spot (placeholder)", 280, 520]] as [string, number, number][]) {
    const [x, z] = m(px, py);
    const at = addNear({ kind: "restaurant", x, z, turn: 0, tint: "#fff7ec" }, 2, 40);
    if (at) name(label, at.x, at.z, 5.5);
  }
}

// ---- Houses and shops along every road, then trees, lamps and edges ----
const walls = ["#ffffff", "#f4e4d0", "#d9ecf5", "#f7d9d9", "#e3f2d3", "#fff3b8", "#ddd0ee", "#f2d7b8", "#e6e6e6"];
/** Depth of each kind facing the road, so its front lines up a little back from the road or pavement. */
const depthOf = (kind: Kind) => { const f = KINDS[kind].footprint; return f && "box" in f ? f.box[1] : 2; };
{
  const rand = random(7);
  ROADS.forEach((road) => {
    const isMain = road.width >= 6;
    const gap = isMain ? 14 : 13;
    along(road.points, gap, 6).forEach((pt, i) => {
      // Two rows on each side: the second sits behind the first, with a back yard between.
      for (const [side, row] of [[1, 0], [-1, 0], [1, 1], [-1, 1]]) {
        if (rand() < (row ? 0.5 : isMain ? 0.12 : 0.2)) continue; // an empty plot now and then
        const nx = -pt.dz * side, nz = pt.dx * side;
        const x0 = pt.x, z0 = pt.z;
        const nearCentre = Math.hypot(x0, z0) < 170;
        // Shops and shop rows line the main roads near the centre; homes are a mix of bungalows, plain houses and storey buildings.
        const roll = rand();
        const kind: Kind = row === 0 && isMain && nearCentre
          ? (i % 3 === 0 ? "shopRow" : i % 3 === 1 ? "shop" : roll < 0.5 ? "storey" : "bungalow")
          : roll < 0.38 ? "bungalow" : roll < 0.7 ? "house" : roll < (nearCentre ? 0.92 : 0.85) ? "storey" : "house";
        const pavement = isMain ? 2.1 : 0;
        const offset = road.width / 2 + pavement + 1.6 + depthOf(kind) / 2 + rand() * 1.5 + row * 12;
        const x = x0 + nx * offset, z = z0 + nz * offset;
        // Face the road along whichever axis is closest.
        const fx = -nx, fz = -nz;
        const turn: Placement["turn"] = Math.abs(fz) >= Math.abs(fx) ? (fz > 0 ? 0 : 2) : fx > 0 ? 1 : 3;
        const tint = kind === "shopRow" ? "#ffffff" : walls[Math.floor(rand() * walls.length)];
        const placed = add({ kind, x, z, turn, tint }) ? kind : kind !== "house" && add({ kind: "house", x, z, turn, tint }) ? "house" : null;
        // Compounds: block walls beside some storey buildings, wooden fences beside some bungalows. Low enough to climb.
        if ((placed === "storey" && rand() < 0.45) || (placed === "bungalow" && rand() < 0.3)) {
          const f = KINDS[placed].footprint as { box: [number, number] };
          const sideTurn = ((turn ?? 0) + 1) % 4 as Placement["turn"];
          const along = f.box[0] / 2 + 1.4;
          // The building's own left and right, turned with it.
          const a = ((turn ?? 0) * Math.PI) / 2, rx = Math.cos(a), rz = -Math.sin(a);
          for (const sgn of [-1, 1]) add({ kind: placed === "storey" ? "wall" : "fence", x: x + rx * along * sgn, z: z + rz * along * sgn, turn: sideTurn }, 0.2);
        }
        // Some homes have a water tank on a stand in the back yard.
        if (placed && placed !== "shop" && placed !== "shopRow" && rand() < 0.3) {
          const back = depthOf(kind) / 2 + 1.8;
          add({ kind: "tank", x: x + nx * back, z: z + nz * back }, 1);
        }
      }
    });
  });
}
// ---- Bus stops on the pavements of the main roads near the centre ----
export type BusStop = { x: number; z: number; road: number; facing: number };
export const BUS_STOPS: BusStop[] = [];
MAIN_ROADS.slice(0, 3).forEach((road, r) => {
  along(road.points, 115, 40).forEach((pt, i) => {
    if (Math.hypot(pt.x, pt.z) > 330) return;
    // On the right-hand side of travel, at the back of the pavement, facing the road.
    const side = i % 2 ? 1 : -1;
    const nx = -pt.dz * side, nz = pt.dx * side, out = road.width / 2 + 1.7;
    const x = pt.x + nx * out, z = pt.z + nz * out;
    const turn: Placement["turn"] = Math.abs(nz) >= Math.abs(nx) ? (-nz > 0 ? 0 : 2) : -nx > 0 ? 1 : 3;
    const p: Placement = { kind: "busStop", x, z, turn };
    if (blocked(x, z, 2.5) || ROUNDABOUTS.some((r) => Math.hypot(r.x - x, r.z - z) < r.outer + 8)) return;
    placements.push(p); remember(p);
    BUS_STOPS.push({ x, z, road: r, facing: Math.atan2(-nx, -nz) });
  });
});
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
    const k = rand();
    if (add({ kind: k < 0.42 ? "tree" : k < 0.72 ? "palm" : "shrub", x, z }, 2.5)) n++;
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
    if (!blocked(x, z, 2) && roadClearance(x, z) > 1) placements.push({ kind: "grass", x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, detail: true });
  }
}

// ---- Vehicles waiting beside the main road near the start, free to get into ----
export type VehicleSpawn = { id: string; type: VehicleType; x: number; z: number; heading: number; colour: string };
export const VEHICLE_SPAWNS: VehicleSpawn[] = (() => {
  const colours = ["#c0392b", "#2d6cdf", "#e0a800", "#2f6b4f", "#6b3f8c", "#222831", "#d9531e", "#1f8a9e", "#e8e6e0", "#7a7f87"];
  // A mix of everyday vehicles, closest first: a saloon and a motorcycle right by the start.
  const types: VehicleType[] = ["saloon", "bike", "suv", "taxi", "bus", "saloon", "bike", "van", "truck", "suv", "saloon", "bike"];
  const out: VehicleSpawn[] = [];
  const pts = along(MAIN_ROADS[0].points, 13, 0)
    .filter((p) => { const d = Math.hypot(p.x - SPAWN.x, p.z - SPAWN.z); return d > 10 && d < 190; })
    .sort((a, b) => Math.hypot(a.x - SPAWN.x, a.z - SPAWN.z) - Math.hypot(b.x - SPAWN.x, b.z - SPAWN.z));
  for (const p of pts) {
    if (out.length >= types.length) break;
    const type = types[out.length];
    // Parked at the kerb, half up on the pavement as is common, so passing traffic in its lane never touches it.
    const side = out.length % 2 ? 1 : -1;
    const kerb = type === "bus" || type === "truck" ? 4.3 : type === "bike" ? 4.0 : 3.95;
    const x = Math.round((p.x + -p.dz * side * kerb) * 10) / 10, z = Math.round((p.z + p.dx * side * kerb) * 10) / 10;
    const room = type === "bus" || type === "truck" ? 5 : 3;
    if (blocked(x, z, room) || blocked(x + p.dx * room, z + p.dz * room, 1.5) || blocked(x - p.dx * room, z - p.dz * room, 1.5)) continue;
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 10)) continue;
    // Never parked out in the lanes of another road (near a junction, say): at most a little over the kerb line.
    if (roadClearance(x, z) < -0.6) continue;
    out.push({ id: `${type}-${out.length + 1}`, type, x, z, heading: Math.atan2(p.dx, p.dz), colour: colours[out.length % colours.length] });
  }
  // A few more in the car parks, reversed into the bays.
  const parkTypes: VehicleType[] = ["taxi", "saloon", "van", "suv", "taxi", "saloon"];
  CAR_PARKS.forEach((lot, l) => lot.bays.forEach((bay, b) => {
    if ((b + l) % 2 && b !== 0) return;
    // A police car at the Secretariat and an ambulance at the Medical Centre (pretend services, no real force or hospital is shown).
    const type: VehicleType = b === 0 && lot.name.startsWith("Secretariat") ? "police" : b === 0 && lot.name.startsWith("Medical") ? "ambulance" : parkTypes[(b + l * 2) % parkTypes.length];
    out.push({ id: `${type}-${out.length + 1}`, type, x: bay.x, z: bay.z, heading: bay.heading, colour: colours[(out.length * 3) % colours.length] });
  }));
  return out;
})();

export const TOWN_PLACEMENTS: Placement[] = placements;
export const LANDMARKS: Landmark[] = landmarks;
export const PATCHES: Patch[] = patches;
