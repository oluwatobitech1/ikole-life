// Rooms you can walk into: homes, shops, canteens, halls, churches, schools and mosques.
//
// Every room is a small separate space far from the town (at INTERIOR_ORIGIN), so it needs no special collision
// code: the same step() is used with the room's own walls and furniture. Room layouts are written in local
// metres, centred on the room, with the door in the middle of the south (+z) wall.
// All buildings of a kind share one room: these are GENERIC placeholder interiors, not copies of real buildings.
import { KINDS, type Kind } from "./kinds";
import { LANDMARKS } from "./town";
import { PLACEMENTS, type Area, type Collider } from "./world";

export const INTERIOR_ORIGIN = { x: 3000, z: 0 } as const;
export type RoomId = "house" | "shop" | "hall" | "restaurant" | "church" | "school" | "mosque";
export type FurnitureKind =
  | "rug" | "sofa" | "armchair" | "coffeeTable" | "tv" | "diningTable" | "chair" | "bed" | "wardrobe" | "shelf" | "counter" | "bench" | "plant" | "speaker"
  | "pew" | "altar" | "desk" | "blackboard" | "mat" | "fridge" | "pot";
/** `w` is the width and `d` the depth of the piece before it is turned. `turn` is in quarter turns: front faces +z at 0, +x at 1, -z at 2, -x at 3. */
export type Furniture = { kind: FurnitureKind; x: number; z: number; turn: 0 | 1 | 2 | 3; w: number; d: number; solid: boolean };
export type Seat = { x: number; z: number; /** Direction the person faces when sitting. */ facing: number; /** Where they end up when they stand. */ stand: { x: number; z: number }; /** Sits on the floor, not on a seat. */ floor?: boolean };
export type Person = { x: number; z: number; facing: number; skin: string; outfit: string; hair: string; role: string };
export type Room = { id: RoomId; label: string; width: number; depth: number; wall: string; floor: string; furniture: Furniture[]; seats: Seat[]; people: Person[] };

const f = (kind: FurnitureKind, x: number, z: number, turn: 0 | 1 | 2 | 3, w: number, d: number, solid = true): Furniture => ({ kind, x, z, turn, w, d, solid });
const NORTH = Math.PI, SOUTH = 0, EAST = Math.PI / 2, WEST = -Math.PI / 2;

/** Rows of seats facing north, for pews, desks and mats. */
function rows(xs: number[], zs: number[], each: (x: number, z: number) => Seat[]): Seat[] { return xs.flatMap((x) => zs.flatMap((z) => each(x, z))); }

export const ROOMS: Record<RoomId, Room> = {
  house: {
    id: "house", label: "Home", width: 9, depth: 7, wall: "#e8dccb", floor: "#a9835a",
    furniture: [
      f("rug", 0, -0.3, 0, 3.2, 2.2, false), f("tv", 0, -3.15, 0, 2.0, 0.5), f("coffeeTable", 0, -1.0, 0, 1.2, 0.6), f("sofa", 0, 0.6, 2, 2.4, 0.95),
      f("armchair", -2.9, -0.7, 1, 0.9, 0.9), f("diningTable", 2.6, -1.6, 0, 1.4, 0.9), f("chair", 2.6, -0.7, 2, 0.5, 0.5), f("chair", 2.6, -2.5, 0, 0.5, 0.5),
      f("bed", -3.4, 2.2, 2, 1.6, 2.0), f("wardrobe", -3.6, -3.1, 0, 1.4, 0.6), f("plant", 3.9, 2.9, 0, 0.6, 0.6), f("speaker", 2.0, -3.2, 0, 0.5, 0.4),
      f("fridge", 3.9, -3.1, 0, 0.7, 0.6),
    ],
    seats: [
      { x: -0.6, z: 0.6, facing: NORTH, stand: { x: -0.6, z: 1.8 } }, { x: 0.6, z: 0.6, facing: NORTH, stand: { x: 0.6, z: 1.8 } },
      { x: -2.9, z: -0.7, facing: EAST, stand: { x: -2.0, z: -0.7 } }, { x: 2.6, z: -0.7, facing: NORTH, stand: { x: 2.6, z: 0.3 } },
      { x: 2.6, z: -2.5, facing: SOUTH, stand: { x: 3.8, z: -2.5 } }, { x: -3.4, z: 1.4, facing: NORTH, stand: { x: -3.4, z: 0.4 } },
    ],
    people: [],
  },
  shop: {
    id: "shop", label: "Shop", width: 8, depth: 6, wall: "#f0e6d2", floor: "#cfc8b8",
    furniture: [
      f("counter", 0, -1.2, 0, 3.4, 0.8), f("shelf", -3.65, -0.4, 1, 2.4, 0.5), f("shelf", 3.65, -0.4, 3, 2.4, 0.5),
      f("shelf", -2.2, -2.7, 0, 1.6, 0.5), f("shelf", 2.2, -2.7, 0, 1.6, 0.5), f("bench", 2.7, 2.5, 2, 1.6, 0.5), f("plant", -3.5, 2.5, 0, 0.6, 0.6),
      f("fridge", -3.5, 1.2, 1, 0.7, 0.6),
    ],
    seats: [{ x: 2.3, z: 2.5, facing: NORTH, stand: { x: 2.3, z: 1.6 } }, { x: 3.1, z: 2.5, facing: NORTH, stand: { x: 3.1, z: 1.6 } }],
    people: [{ x: 0, z: -2.1, facing: SOUTH, skin: "#6f4320", outfit: "#a8432a", hair: "#17120f", role: "Shopkeeper" }],
  },
  restaurant: {
    id: "restaurant", label: "Canteen", width: 10, depth: 8, wall: "#f4e3c6", floor: "#b9a184",
    furniture: [
      f("counter", -1.5, -3.0, 0, 4.0, 0.8), f("pot", 2.4, -3.3, 0, 0.7, 0.7), f("pot", 3.3, -3.3, 0, 0.7, 0.7), f("shelf", -4.65, -1.6, 1, 2.0, 0.5),
      f("diningTable", -2.6, 0.2, 0, 1.4, 0.9), f("chair", -2.6, 1.1, 2, 0.5, 0.5), f("chair", -2.6, -0.7, 0, 0.5, 0.5),
      f("diningTable", 2.2, 0.2, 0, 1.4, 0.9), f("chair", 2.2, 1.1, 2, 0.5, 0.5), f("chair", 2.2, -0.7, 0, 0.5, 0.5),
      f("diningTable", -2.6, 2.6, 0, 1.4, 0.9), f("chair", -2.6, 3.4, 2, 0.5, 0.5), f("diningTable", 2.2, 2.6, 0, 1.4, 0.9), f("chair", 2.2, 3.4, 2, 0.5, 0.5),
      f("plant", 4.4, 3.4, 0, 0.6, 0.6), f("fridge", 4.5, -1.5, 3, 0.7, 0.6),
    ],
    seats: [
      { x: -2.6, z: 1.1, facing: NORTH, stand: { x: -1.6, z: 1.3 } }, { x: -2.6, z: -0.7, facing: SOUTH, stand: { x: -1.6, z: -0.9 } },
      { x: 2.2, z: 1.1, facing: NORTH, stand: { x: 3.2, z: 1.3 } }, { x: 2.2, z: -0.7, facing: SOUTH, stand: { x: 3.2, z: -0.9 } },
      { x: -2.6, z: 3.4, facing: NORTH, stand: { x: -1.6, z: 3.4 } }, { x: 2.2, z: 3.4, facing: NORTH, stand: { x: 3.2, z: 3.4 } },
    ],
    people: [{ x: -1.5, z: -3.6, facing: SOUTH, skin: "#563218", outfit: "#d99a2b", hair: "#17120f", role: "Cook" }],
  },
  hall: {
    id: "hall", label: "Office hall", width: 12, depth: 9, wall: "#e9e6dd", floor: "#d9d4c8",
    furniture: [
      f("counter", 0, -2.8, 0, 4.0, 0.9), f("bench", -5.4, 0.5, 1, 2.4, 0.55), f("bench", 5.4, 0.5, 3, 2.4, 0.55),
      f("plant", -5.4, 3.8, 0, 0.6, 0.6), f("plant", 5.4, 3.8, 0, 0.6, 0.6), f("plant", -5.4, -3.9, 0, 0.6, 0.6), f("plant", 5.4, -3.9, 0, 0.6, 0.6),
    ],
    seats: [
      { x: -5.4, z: -0.1, facing: EAST, stand: { x: -4.3, z: -0.1 } }, { x: -5.4, z: 1.1, facing: EAST, stand: { x: -4.3, z: 1.1 } },
      { x: 5.4, z: -0.1, facing: WEST, stand: { x: 4.3, z: -0.1 } }, { x: 5.4, z: 1.1, facing: WEST, stand: { x: 4.3, z: 1.1 } },
    ],
    people: [{ x: 0, z: -3.7, facing: SOUTH, skin: "#8d5524", outfit: "#26347a", hair: "#17120f", role: "Receptionist" }],
  },
  church: {
    id: "church", label: "Church", width: 12, depth: 16, wall: "#f3efe6", floor: "#b08a62",
    furniture: [
      f("altar", 0, -6.6, 0, 3.0, 1.0), f("rug", 0, -1, 0, 1.6, 12, false), f("plant", -4.8, -7.2, 0, 0.6, 0.6), f("plant", 4.8, -7.2, 0, 0.6, 0.6),
      ...[-4, -2.4, -0.8, 0.8, 2.4, 4].flatMap((z) => [f("pew", -3.4, z, 2, 3.6, 0.6), f("pew", 3.4, z, 2, 3.6, 0.6)]),
    ],
    seats: rows([-4.4, -2.4, 2.4, 4.4], [-4, -2.4, -0.8, 0.8, 2.4, 4], (x, z) => [{ x, z: z - 0.05, facing: NORTH, stand: { x: x > 0 ? 1.0 : -1.0, z } }]),
    people: [{ x: 0, z: -7.4, facing: SOUTH, skin: "#3d2314", outfit: "#f2f2f2", hair: "#17120f", role: "Minister" }],
  },
  school: {
    id: "school", label: "Classroom", width: 12, depth: 9, wall: "#f4ecc8", floor: "#9c8c74",
    furniture: [
      f("blackboard", 0, -4.35, 0, 4.0, 0.15), f("desk", 3.6, -3.0, 2, 1.4, 0.7),
      ...[-3.6, -1.2, 1.2, 3.6].flatMap((x) => [-1.4, 0.4, 2.2].flatMap((z) => [f("desk", x, z, 0, 1.2, 0.55), f("chair", x, z + 0.65, 2, 0.45, 0.45)])),
      f("shelf", -5.65, 2.8, 1, 2.0, 0.5),
    ],
    seats: rows([-3.6, -1.2, 1.2, 3.6], [-1.4, 0.4, 2.2], (x, z) => [{ x, z: z + 0.65, facing: NORTH, stand: { x: x + 0.9, z: z + 0.65 } }]),
    people: [{ x: 3.6, z: -3.6, facing: SOUTH, skin: "#6f4320", outfit: "#2f6b4f", hair: "#8a8a8a", role: "Teacher" }],
  },
  mosque: {
    id: "mosque", label: "Mosque", width: 12, depth: 12, wall: "#f4f1e8", floor: "#c9bfa8",
    furniture: [
      f("shelf", 0, -5.65, 0, 2.2, 0.5), f("plant", -5.4, 5.4, 0, 0.6, 0.6), f("plant", 5.4, 5.4, 0, 0.6, 0.6),
      ...[-3.5, -1.5, 0.5, 2.5].map((z) => f("mat", 0, z, 0, 9, 1.4, false)),
    ],
    seats: rows([-3, -1, 1, 3], [-3.5, -1.5, 0.5, 2.5], (x, z) => [{ x, z, facing: NORTH, stand: { x, z: z + 0.9 }, floor: true }]),
    people: [{ x: 2.5, z: -4.6, facing: SOUTH, skin: "#563218", outfit: "#f4f1e8", hair: "#17120f", role: "Caretaker" }],
  },
};

const at = (x: number, z: number) => ({ x: INTERIOR_ORIGIN.x + x, z: INTERIOR_ORIGIN.z + z });

/** Where in the world the room's floor lies. */
export function roomArea(id: RoomId): Area {
  const r = ROOMS[id];
  return { minX: INTERIOR_ORIGIN.x - r.width / 2, maxX: INTERIOR_ORIGIN.x + r.width / 2, minZ: INTERIOR_ORIGIN.z - r.depth / 2, maxZ: INTERIOR_ORIGIN.z + r.depth / 2 };
}

const colliderCache = new Map<RoomId, Collider[]>();
/** The solid furniture and the people standing in a room, in world coordinates. The same array is returned each time. */
export function roomColliders(id: RoomId): Collider[] {
  let list = colliderCache.get(id);
  if (!list) {
    list = [
      ...ROOMS[id].furniture.filter((x) => x.solid).map((x): Collider => {
        const [w, d] = x.turn % 2 ? [x.d, x.w] : [x.w, x.d];
        return { ...at(x.x, x.z), halfW: w / 2, halfD: d / 2 };
      }),
      ...ROOMS[id].people.map((p): Collider => ({ ...at(p.x, p.z), radius: 0.35 })),
    ];
    colliderCache.set(id, list);
  }
  return list;
}

/** Seats of a room in world coordinates. */
export function roomSeats(id: RoomId): Seat[] {
  return ROOMS[id].seats.map((s) => ({ ...s, ...at(s.x, s.z), stand: at(s.stand.x, s.stand.z) }));
}
/** Where you appear when you walk in: just inside the door, looking into the room. */
export function roomEntry(id: RoomId) {
  return { ...at(0, ROOMS[id].depth / 2 - 1.3), facing: NORTH };
}
/** Walk up to within about a metre of this spot to go back out. */
export function roomDoor(id: RoomId) {
  return at(0, ROOMS[id].depth / 2 - 0.5);
}

// ---- Doors in the town ----
export type Door = { x: number; z: number; /** Direction a person faces when walking out of the door. */ facing: number; room: RoomId; name: string; kind: Kind };

const ROOM_OF: Partial<Record<Kind, RoomId>> = {
  house: "house", bungalow: "house", storey: "house", shop: "shop", shopRow: "shop", kiosk: "shop", hall: "hall",
  restaurant: "restaurant", church: "church", school: "school", mosque: "mosque",
};
const KIND_NAME: Partial<Record<Kind, string>> = {
  house: "House", bungalow: "Bungalow", storey: "Storey building", shop: "Shop", shopRow: "Lock-up shops", kiosk: "Kiosk", hall: "Office building",
  restaurant: "Canteen", church: "Church", school: "School", mosque: "Mosque",
};

/** One door for every building you can go into, just outside its front. */
export const DOORS: Door[] = PLACEMENTS.flatMap((p): Door[] => {
  const room = ROOM_OF[p.kind];
  const footprint = KINDS[p.kind].footprint;
  if (!room || !footprint || !("box" in footprint)) return [];
  const facing = ((p.turn ?? 0) * Math.PI) / 2;
  const reach = footprint.box[1] / 2 + 0.8;
  // A named place (such as the FFC Eatery) lends its name to the building beside its label.
  const label = LANDMARKS.find((l) => Math.hypot(l.x - p.x, l.z - p.z) < 9);
  return [{ x: p.x + Math.sin(facing) * reach, z: p.z + Math.cos(facing) * reach, facing, room, kind: p.kind, name: label ? label.name : KIND_NAME[p.kind] ?? "Building" }];
});

/** The nearest door within `within` metres, if any. Uses a coarse grid, so it is quick enough to run every frame. */
const DOOR_GRID = new Map<string, Door[]>();
for (const d of DOORS) { const k = `${Math.floor(d.x / 10)},${Math.floor(d.z / 10)}`; (DOOR_GRID.get(k) ?? DOOR_GRID.set(k, []).get(k)!).push(d); }
export function doorNear(x: number, z: number, within = 1.6): Door | null {
  let best: Door | null = null, gap = within;
  const i = Math.floor(x / 10), j = Math.floor(z / 10);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const d of DOOR_GRID.get(`${i + a},${j + b}`) ?? []) {
    const g = Math.hypot(d.x - x, d.z - z);
    if (g < gap) { gap = g; best = d; }
  }
  return best;
}
/** The nearest seat within reach, in a room or (benches) outside. */
export function seatNear(seats: Seat[], x: number, z: number, within = 1.2): Seat | null {
  let best: Seat | null = null, gap = within;
  for (const s of seats) { const g = Math.hypot(s.x - x, s.z - z); if (g < gap) { gap = g; best = s; } }
  return best;
}

/** Outdoor benches as seats: sit facing away from the backrest (which is on the -z side before turning). */
export const BENCH_SEATS: Seat[] = PLACEMENTS.filter((p) => p.kind === "bench" || p.kind === "busStop").flatMap((p) => {
  const a = ((p.turn ?? 0) * Math.PI) / 2, fx = Math.sin(a), fz = Math.cos(a), rx = Math.cos(a), rz = -Math.sin(a);
  const depth = p.kind === "busStop" ? 0.35 : 0.05;
  return [-0.5, 0.5].map((o): Seat => ({
    x: p.x + rx * o + fx * depth, z: p.z + rz * o + fz * depth, facing: a,
    stand: { x: p.x + rx * o + fx * (depth + 0.9), z: p.z + rz * o + fz * (depth + 0.9) },
  }));
});
