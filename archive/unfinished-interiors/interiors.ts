// Rooms you can walk into, sit down in and dance in.
//
// Every room is a small separate space far from the town (at INTERIOR_ORIGIN), so it needs no special collision
// code: the same step() is used with the room's own walls and furniture. Room layouts are written in local
// metres, centred on the room, with the door in the middle of the south (+z) wall.
// All houses use the "house" room and so on: these are placeholder interiors, not copies of real buildings.
import { KINDS, type Kind } from "./kinds";
import { LANDMARKS } from "./town";
import { PLACEMENTS, type Area, type Collider } from "./world";

export const INTERIOR_ORIGIN = { x: 3000, z: 0 } as const;
export type RoomId = "house" | "shop" | "hall";
export type FurnitureKind = "rug" | "sofa" | "armchair" | "coffeeTable" | "tv" | "diningTable" | "chair" | "bed" | "wardrobe" | "shelf" | "counter" | "bench" | "plant" | "speaker";
/** `w` is the width and `d` the depth of the piece before it is turned: the long side of a wall shelf is `w`. `turn` is in quarter turns like buildings: the front faces +z at 0, +x at 1, -z at 2 and -x at 3. */
export type Furniture = { kind: FurnitureKind; x: number; z: number; turn: 0 | 1 | 2 | 3; w: number; d: number; solid: boolean };
export type Seat = { x: number; z: number; /** Direction the person faces when sitting. */ facing: number; /** Where they end up when they stand. */ stand: { x: number; z: number } };
export type Person = { x: number; z: number; facing: number; skin: string; outfit: string; hair: string };
export type Room = { id: RoomId; width: number; depth: number; wall: string; floor: string; furniture: Furniture[]; seats: Seat[]; people: Person[] };

const f = (kind: FurnitureKind, x: number, z: number, turn: 0 | 1 | 2 | 3, w: number, d: number, solid = true): Furniture => ({ kind, x, z, turn, w, d, solid });
const NORTH = Math.PI, SOUTH = 0, EAST = Math.PI / 2, WEST = -Math.PI / 2;

export const ROOMS: Record<RoomId, Room> = {
  house: {
    id: "house", width: 9, depth: 7, wall: "#e8dccb", floor: "#a9835a",
    furniture: [
      f("rug", 0, -0.3, 0, 3.2, 2.2, false),
      f("tv", 0, -3.15, 0, 2.0, 0.5),
      f("coffeeTable", 0, -1.0, 0, 1.2, 0.6),
      f("sofa", 0, 0.6, 2, 2.4, 0.95),
      f("armchair", -2.9, -0.7, 1, 0.9, 0.9),
      f("diningTable", 2.6, -1.6, 0, 1.4, 0.9),
      f("chair", 2.6, -0.7, 2, 0.5, 0.5),
      f("chair", 2.6, -2.5, 0, 0.5, 0.5),
      f("bed", -3.4, 2.2, 2, 1.6, 2.0),
      f("wardrobe", -3.6, -3.1, 0, 1.4, 0.6),
      f("plant", 3.9, 2.9, 0, 0.6, 0.6),
      f("speaker", 2.0, -3.2, 0, 0.5, 0.4),
    ],
    seats: [
      { x: -0.6, z: 0.6, facing: NORTH, stand: { x: -0.6, z: 1.8 } },
      { x: 0.6, z: 0.6, facing: NORTH, stand: { x: 0.6, z: 1.8 } },
      { x: -2.9, z: -0.7, facing: EAST, stand: { x: -2.0, z: -0.7 } },
      { x: 2.6, z: -0.7, facing: NORTH, stand: { x: 2.6, z: 0.3 } },
      { x: 2.6, z: -2.5, facing: SOUTH, stand: { x: 3.8, z: -2.5 } },
      { x: -3.4, z: 1.4, facing: NORTH, stand: { x: -3.4, z: 0.4 } },
    ],
    people: [],
  },
  shop: {
    id: "shop", width: 8, depth: 6, wall: "#f0e6d2", floor: "#cfc8b8",
    furniture: [
      f("counter", 0, -1.2, 0, 3.4, 0.8),
      f("shelf", -3.65, -0.4, 1, 2.4, 0.5),
      f("shelf", 3.65, -0.4, 3, 2.4, 0.5),
      f("shelf", -2.2, -2.7, 0, 1.6, 0.5),
      f("shelf", 2.2, -2.7, 0, 1.6, 0.5),
      f("bench", 2.7, 2.5, 2, 1.6, 0.5),
      f("plant", -3.5, 2.5, 0, 0.6, 0.6),
    ],
    seats: [
      { x: 2.3, z: 2.5, facing: NORTH, stand: { x: 2.3, z: 1.6 } },
      { x: 3.1, z: 2.5, facing: NORTH, stand: { x: 3.1, z: 1.6 } },
    ],
    people: [{ x: 0, z: -2.1, facing: SOUTH, skin: "#6f4320", outfit: "#a8432a", hair: "#17120f" }],
  },
  hall: {
    id: "hall", width: 12, depth: 9, wall: "#e9e6dd", floor: "#d9d4c8",
    furniture: [
      f("counter", 0, -2.8, 0, 4.0, 0.9),
      f("bench", -5.4, 0.5, 1, 2.4, 0.55),
      f("bench", 5.4, 0.5, 3, 2.4, 0.55),
      f("plant", -5.4, 3.8, 0, 0.6, 0.6), f("plant", 5.4, 3.8, 0, 0.6, 0.6),
      f("plant", -5.4, -3.9, 0, 0.6, 0.6), f("plant", 5.4, -3.9, 0, 0.6, 0.6),
    ],
    seats: [
      { x: -5.4, z: -0.1, facing: EAST, stand: { x: -4.3, z: -0.1 } },
      { x: -5.4, z: 1.1, facing: EAST, stand: { x: -4.3, z: 1.1 } },
      { x: 5.4, z: -0.1, facing: WEST, stand: { x: 4.3, z: -0.1 } },
      { x: 5.4, z: 1.1, facing: WEST, stand: { x: 4.3, z: 1.1 } },
    ],
    people: [{ x: 0, z: -3.7, facing: SOUTH, skin: "#8d5524", outfit: "#26347a", hair: "#17120f" }],
  },
};

const at = (x: number, z: number) => ({ x: INTERIOR_ORIGIN.x + x, z: INTERIOR_ORIGIN.z + z });

/** Where in the world the room's floor lies. */
export function roomArea(id: RoomId): Area {
  const r = ROOMS[id];
  return { minX: INTERIOR_ORIGIN.x - r.width / 2, maxX: INTERIOR_ORIGIN.x + r.width / 2, minZ: INTERIOR_ORIGIN.z - r.depth / 2, maxZ: INTERIOR_ORIGIN.z + r.depth / 2 };
}

const colliderCache = new Map<RoomId, Collider[]>();
/** The solid furniture of a room, in world coordinates. The same array is returned each time. */
export function roomColliders(id: RoomId): Collider[] {
  let list = colliderCache.get(id);
  if (!list) {
    list = ROOMS[id].furniture.filter((x) => x.solid).map((x): Collider => {
      const [w, d] = x.turn % 2 ? [x.d, x.w] : [x.w, x.d];
      return { ...at(x.x, x.z), halfW: w / 2, halfD: d / 2 };
    });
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
  return { ...at(0, ROOMS[id].depth / 2 - 1.9), facing: NORTH };
}
/** Walk up to within about a metre of this spot to go back out. */
export function roomDoor(id: RoomId) {
  return at(0, ROOMS[id].depth / 2 - 0.5);
}

// ---- Doors in the town ----
export type Door = { x: number; z: number; /** Direction a person faces when walking out of the door. */ facing: number; room: RoomId; name: string };

const ROOM_OF: Partial<Record<Kind, RoomId>> = { house: "house", shop: "shop", hall: "hall" };
const DEFAULT_NAME: Record<RoomId, string> = { house: "house", shop: "shop", hall: "building" };

/** One door for every house, shop and hall, on the front (+z) side of the building. */
export const DOORS: Door[] = PLACEMENTS.flatMap((p): Door[] => {
  const room = ROOM_OF[p.kind];
  const footprint = KINDS[p.kind].footprint;
  if (!room || !footprint || !("box" in footprint)) return [];
  const facing = ((p.turn ?? 0) * Math.PI) / 2;
  const reach = footprint.box[1] / 2 + 0.9;
  // A named place (such as the FFC Eatery) lends its name to the building next to its label.
  const label = LANDMARKS.find((l) => !l.kind && Math.hypot(l.x - p.x, l.z - p.z) < 9);
  return [{ x: p.x + Math.sin(facing) * reach, z: p.z + Math.cos(facing) * reach, facing, room, name: label ? label.name.replace(/ \(placeholder\)$/, "") : DEFAULT_NAME[room] }];
});

/** The nearest door within `within` metres, if any. */
export function doorNear(x: number, z: number, within = 1.8): Door | null {
  let best: Door | null = null;
  let gap = within;
  for (const d of DOORS) {
    const g = Math.hypot(d.x - x, d.z - z);
    if (g < gap) { gap = g; best = d; }
  }
  return best;
}
