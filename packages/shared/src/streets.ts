// The street database: every road in the game world and every name from the street directory, with how much of it is known.
//
// HONESTY RULES (read before editing)
// - The directory (directory.ts) is the project owner's PRELIMINARY list: names grouped by neighbourhood, with no positions.
// - The game's main roads were traced from screenshots of an online map ("map-traced"): their shape and order are roughly
//   right, their scale is about one fifth of real life, and no real coordinates are stored.
// - The game's side streets are GENERATED, not surveyed. Directory names are put on them only so that the names can be
//   explored in the game: such a street is "provisional". Its position does NOT say where the real street is.
// - Names that could not be given a game street are "unplaced": they can be searched for, but there is nowhere to go.
// - Nothing is "verified" until someone has checked it on the ground or against an authoritative map. When that happens,
//   set `status: "verified"` and fill in `coordinates` (WGS84 latitude/longitude) for that record.
import { DIRECTORY, NEIGHBOURHOODS, streetKind, type StreetKind } from "./directory";
import { LANDMARKS, ROADS, type Road } from "./town";

import type { Pt } from "./roadnet";

export type Verification = "verified" | "map-traced" | "provisional" | "unplaced";

export type StreetRecord = {
  id: string;
  name: string;
  /** Neighbourhood names from the directory. A main road traced from the map has none. */
  neighbourhoods: string[];
  kind: StreetKind | "Main road";
  status: Verification;
  /** Real-world position, once verified. Always null until then: never guessed. */
  coordinates: { lat: number; lng: number } | null;
  /** The game road it is drawn as, or null when it has no place in the game yet. */
  roadIndex: number | null;
  /** Game-world polyline in metres (x east, z south), or null. */
  geometry: Pt[] | null;
  /** Ids of streets this one meets in the game world. */
  connected: string[];
  /** Named places within 40 m of it in the game world. */
  landmarks: string[];
  note: string;
};

export const STATUS_TEXT: Record<Verification, string> = {
  verified: "Verified",
  "map-traced": "Traced from a map, not surveyed",
  provisional: "Provisional position: not the real location",
  unplaced: "Not yet placed: position unknown",
};

/**
 * Placeholder centres for each neighbourhood in game metres. The directory gives no positions, so these are guesses that
 * only spread the names around the game town. Replace each with the real centre (converted to game metres) once known.
 */
export const NEIGHBOURHOOD_AREAS: { slug: string; name: string; x: number; z: number; status: "provisional" }[] = [
  { slug: "omodowa", name: "Omodowa", x: -90, z: 40, status: "provisional" },
  { slug: "usin", name: "Usin", x: -60, z: 330, status: "provisional" },
  { slug: "ilotin", name: "Ilotin", x: 220, z: -60, status: "provisional" },
  { slug: "oke-iru", name: "Oke Iru", x: -280, z: -60, status: "provisional" },
  { slug: "ikoyi-ikoro", name: "Ikoyi Ikoro", x: -250, z: 250, status: "provisional" },
  { slug: "idemo", name: "Idemo", x: 150, z: 170, status: "provisional" },
  { slug: "st-peters", name: "St. Peters", x: 350, z: 150, status: "provisional" },
];

/** Which placeholder neighbourhood a point of the game town falls in: the nearest centre. */
export function neighbourhoodAt(x: number, z: number) {
  let best = NEIGHBOURHOOD_AREAS[0], bd = Infinity;
  for (const n of NEIGHBOURHOOD_AREAS) { const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; best = n; } }
  return best;
}

function segDistance(px: number, pz: number, a: Pt, b: Pt) {
  const vx = b[0] - a[0], vz = b[1] - a[1], len2 = vx * vx + vz * vz;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a[0]) * vx + (pz - a[1]) * vz) / len2));
  return { d: Math.hypot(px - (a[0] + t * vx), pz - (a[1] + t * vz)), x: a[0] + t * vx, z: a[1] + t * vz };
}
export function distanceToLine(px: number, pz: number, pts: Pt[]) {
  let best = { d: Infinity, x: pts[0][0], z: pts[0][1] };
  for (let i = 0; i + 1 < pts.length; i++) { const r = segDistance(px, pz, pts[i], pts[i + 1]); if (r.d < best.d) best = r; }
  return best;
}
const midpoint = (r: Road): Pt => r.points[Math.floor(r.points.length / 2)];
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Readable names for the main roads traced from the map. Only the Itapaji–Ikole Road is named on that map. */
const MAIN_NAMES: Record<string, string> = {
  "Main road, Odo Ara to the south": "Main Road (Odo Ara – south)",
  "West road": "West Road",
  "North road": "North Road",
  "Itapaji–Ikole Road": "Itapaji–Ikole Road",
  "Stadium road": "Stadium Road",
  "Campus road": "Campus Road",
};

export const STREETS: StreetRecord[] = (() => {
  const out: StreetRecord[] = [];
  const byRoad = new Map<number, StreetRecord>();
  // 1. Main roads, as traced from the map.
  ROADS.forEach((road, i) => {
    if (road.name === "Street") return;
    const name = MAIN_NAMES[road.name] ?? road.name;
    const rec: StreetRecord = {
      id: slugify(name), name, neighbourhoods: [], kind: "Main road", status: "map-traced", coordinates: null, roadIndex: i,
      geometry: road.points, connected: [], landmarks: [],
      note: name === "Itapaji–Ikole Road" ? "Named on the reference map. Shape and order traced; scale about 1:5." : "Descriptive name: this road's official name is not in the directory yet.",
    };
    out.push(rec); byRoad.set(i, rec);
  });
  // 2. Directory names onto generated side streets, nearest placeholder neighbourhood first.
  const queues = new Map(NEIGHBOURHOODS.map((n) => [n.name, [...n.streets]]));
  const used = new Set<string>();
  const take = (hood: string): string | null => {
    const q = queues.get(hood);
    while (q && q.length) { const s = q.shift()!; const k = s.toLowerCase(); if (!used.has(k)) { used.add(k); return s; } }
    return null;
  };
  let unnamed = 0;
  ROADS.forEach((road, i) => {
    if (road.name !== "Street") return;
    const [mx, mz] = midpoint(road);
    const order = [...NEIGHBOURHOOD_AREAS].sort((a, b) => Math.hypot(a.x - mx, a.z - mz) - Math.hypot(b.x - mx, b.z - mz));
    let name: string | null = null, hood: string | null = null;
    for (const n of order.slice(0, 3)) { name = take(n.name); if (name) { hood = n.name; break; } }
    const entry = name ? DIRECTORY.find((e) => e.name.toLowerCase() === name!.toLowerCase()) : undefined;
    const rec: StreetRecord = name
      ? { id: slugify(name), name, neighbourhoods: entry?.neighbourhoods.map((n) => n.name) ?? [hood!], kind: streetKind(name), status: "provisional", coordinates: null,
          roadIndex: i, geometry: road.points, connected: [], landmarks: [],
          note: "Name from the preliminary directory. Placed on a generated game street near its placeholder neighbourhood; the real street may be elsewhere." }
      : { id: `unnamed-street-${++unnamed}`, name: `Unnamed street ${unnamed}`, neighbourhoods: [neighbourhoodAt(mx, mz).name], kind: "Street", status: "provisional", coordinates: null,
          roadIndex: i, geometry: road.points, connected: [], landmarks: [], note: "Generated game street with no directory name yet." };
    out.push(rec); byRoad.set(i, rec);
  });
  // 3. Directory names with no game street: searchable, never given an invented place.
  for (const e of DIRECTORY) {
    if (used.has(e.name.toLowerCase())) continue;
    out.push({ id: slugify(e.name), name: e.name, neighbourhoods: e.neighbourhoods.map((n) => n.name), kind: e.kind, status: "unplaced", coordinates: null,
      roadIndex: null, geometry: null, connected: [], landmarks: [], note: "In the preliminary directory, but its position is not known, so it is not in the game world yet." });
  }
  // Connections and nearby landmarks, from the game geometry.
  const placed = out.filter((s) => s.geometry);
  for (const a of placed) {
    const ends = [a.geometry![0], a.geometry![a.geometry!.length - 1]];
    for (const b of placed) {
      if (a === b || a.connected.includes(b.id)) continue;
      if (ends.some(([x, z]) => distanceToLine(x, z, b.geometry!).d < 14)) { a.connected.push(b.id); b.connected.push(a.id); }
    }
    a.landmarks = LANDMARKS.filter((l) => distanceToLine(l.x, l.z, a.geometry!).d < 40).map((l) => l.name);
  }
  // Make ids unique (a few directory names repeat with different spellings).
  const seen = new Map<string, number>();
  for (const s of out) { const n = seen.get(s.id) ?? 0; seen.set(s.id, n + 1); if (n) s.id = `${s.id}-${n + 1}`; }
  return out;
})();

export const streetById = (id: string) => STREETS.find((s) => s.id === id) ?? null;
export const streetForRoad = (roadIndex: number) => STREETS.find((s) => s.roadIndex === roadIndex) ?? null;

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Streets and neighbourhoods matching what someone typed. Placed streets come first. */
export function searchStreets(query: string, neighbourhood?: string): StreetRecord[] {
  const q = norm(query);
  const rank: Record<Verification, number> = { verified: 0, "map-traced": 1, provisional: 2, unplaced: 3 };
  return STREETS.filter((s) => !s.name.startsWith("Unnamed street") || q.startsWith("unnamed"))
    .filter((s) => !neighbourhood || s.neighbourhoods.includes(neighbourhood))
    .filter((s) => !q || norm(s.name).includes(q) || s.neighbourhoods.some((n) => norm(n).includes(q)))
    .sort((a, b) => rank[a.status] - rank[b.status] || a.name.localeCompare(b.name));
}

// ---- Which street is someone on? A coarse grid of road segments keeps this quick enough to run several times a second. ----
const GRID = 40;
const segGrid = new Map<string, { road: number; a: Pt; b: Pt }[]>();
ROADS.forEach((road, r) => {
  for (let i = 0; i + 1 < road.points.length; i++) {
    const a = road.points[i], b = road.points[i + 1];
    const pad = road.width / 2 + 12;
    for (let gx = Math.floor((Math.min(a[0], b[0]) - pad) / GRID); gx <= Math.floor((Math.max(a[0], b[0]) + pad) / GRID); gx++)
      for (let gz = Math.floor((Math.min(a[1], b[1]) - pad) / GRID); gz <= Math.floor((Math.max(a[1], b[1]) + pad) / GRID); gz++) {
        const k = `${gx},${gz}`;
        const list = segGrid.get(k);
        if (list) list.push({ road: r, a, b }); else segGrid.set(k, [{ road: r, a, b }]);
      }
  }
});

/** The street a point is on or beside (within 10 m of its edge), or null when off the roads. */
export function streetAt(x: number, z: number): StreetRecord | null {
  const list = segGrid.get(`${Math.floor(x / GRID)},${Math.floor(z / GRID)}`);
  if (!list) return null;
  let best: number | null = null, bd = Infinity;
  for (const s of list) {
    const d = segDistance(x, z, s.a, s.b).d - ROADS[s.road].width / 2;
    // Main roads win ties at junctions, so the banner does not flicker to a side street while crossing.
    const score = d - (ROADS[s.road].width >= 6 ? 1.5 : 0);
    if (d < 10 && score < bd) { bd = score; best = s.road; }
  }
  return best === null ? null : streetForRoad(best);
}

/** The point of a street nearest to (x, z): where navigation to that street ends. */
export function nearestPointOn(street: StreetRecord, x: number, z: number): { x: number; z: number } | null {
  if (!street.geometry) return null;
  const r = distanceToLine(x, z, street.geometry);
  return { x: r.x, z: r.z };
}
