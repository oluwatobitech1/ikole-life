// People who live in the town: they walk along the streets and stand about, the same way for everyone.
// A person's place depends only on the clock, so a server can later tell every player where they are.
import { ROADS } from "./town";

export type Npc = {
  id: number;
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

export const NPCS: Npc[] = (() => {
  const rand = random(77);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)];
  const people: Npc[] = [];
  // Walkers favour the main roads and the longer streets.
  const usable = ROADS.map((r, i) => ({ r, i })).filter(({ r }) => r.points.length > 1);
  for (let id = 0; id < NPC_COUNT; id++) {
    const { r, i } = usable[Math.floor(rand() * rand() * usable.length * 1.6) % usable.length];
    const standing = id >= NPC_COUNT - STANDERS;
    people.push({
      id, road: i, start: rand(), speed: standing ? 0 : 1.0 + rand() * 0.7,
      // Walkers keep to the pavement beside main roads and to the verge of side streets; standers stand back from the road.
      lane: (rand() < 0.5 ? -1 : 1) * (standing ? r.width / 2 + (r.width >= 6 ? 2.6 : 1.4) : r.width / 2 + (r.width >= 6 ? 1.1 : 0.7)),
      skin: pick(SKINS), hair: pick(HAIRS), hairColor: pick(HAIR_COLOURS), outfit: pick(OUTFITS), outfitStyle: rand() < 0.25 ? "tunic" : "tee",
      accessory: rand() < 0.65 ? "none" : pick(["glasses", "cap", "scarf"] as const),
    });
  }
  return people;
})();

/** Where a person is at `seconds` on the clock, which way they face, and whether they are walking. */
export function npcPosition(n: Npc, seconds: number): { x: number; z: number; facing: number; walking: boolean } {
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
  return { x, z, facing: n.speed === 0 ? n.id * 2.1 : facing, walking: n.speed > 0 };
}
