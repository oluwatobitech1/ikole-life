// What can be placed in the world, and how big its solid part is on the ground.
// Units are metres. x is east, z is south, y is up.

export type Footprint = { box: [width: number, depth: number] } | { circle: number } | null;

/** Size of each model's solid part on the ground. scripts/build-assets.ts builds to these. */
export const KINDS = {
  hall: { footprint: { box: [12, 6] } },
  house: { footprint: { box: [6, 5] } },
  /** A shop with an awning over the front door. Used for shops, salons, eateries. */
  shop: { footprint: { box: [7, 5] } },
  kiosk: { footprint: { box: [3, 2.5] } },
  /** An open shelter: only its four posts are solid. */
  pavilion: { footprint: null },
  post: { footprint: { circle: 0.18 } },
  tree: { footprint: { circle: 0.45 } },
  shrub: { footprint: { circle: 0.55 } },
  grass: { footprint: null },
  bench: { footprint: { box: [1.8, 0.6] } },
  lamp: { footprint: { circle: 0.15 } },
  fence: { footprint: { box: [4, 0.2] } },
  sign: { footprint: { box: [2.2, 0.2] } },
  /** A bungalow with a front veranda on pillars: the commonest house in town. */
  bungalow: { footprint: { box: [8, 6] } },
  /** A two-storey house with a balcony. */
  storey: { footprint: { box: [8, 7] } },
  /** A row of three lock-up shops under one signboard. */
  shopRow: { footprint: { box: [13, 5] } },
  church: { footprint: { box: [10, 16] } },
  school: { footprint: { box: [20, 7] } },
  mosque: { footprint: { box: [12, 12] } },
  /** A canteen with a canopy over the front. */
  restaurant: { footprint: { box: [9, 7] } },
  /** A bus stop: the back panel is solid; you can stand under the roof. */
  busStop: { footprint: { box: [4, 0.3] } },
  palm: { footprint: { circle: 0.3 } },
  /** A plastic water tank on a steel stand, common behind houses. */
  tank: { footprint: { box: [1.8, 1.8] } },
  /** A block compound wall, 6 m long. */
  wall: { footprint: { box: [6, 0.3] } },
} as const satisfies Record<string, { footprint: Footprint }>;
export type Kind = keyof typeof KINDS;

/**
 * `turn` is in quarter turns, so boxes stay aligned with the axes. The door is on the +z side at turn 0,
 * the +x side at 1, -z at 2 and -x at 3. `tint` multiplies the model's colours, for variety between houses.
 */
export type Placement = { kind: Kind; x: number; z: number; turn?: 0 | 1 | 2 | 3; detail?: boolean; tint?: string };

/** Height of the solid part of low things, in metres: they can be jumped onto (benches) or over (fences, walls up to 1 m). */
export const HEIGHTS: Partial<Record<Kind, number>> = { bench: 0.55, fence: 0.95, wall: 1.8 };

/** A side of a building: 0 front (+z), 1 right (+x), 2 back (-z), 3 left (-x), before the building is turned. */
export type Side = 0 | 1 | 2 | 3;
/** Windows that can light up at night, in the model's own space: [x, y, z, width, height, side]. */
export const WINDOWS: Partial<Record<Kind, [number, number, number, number, number, Side][]>> = {
  house: [[-1.8, 1.75, 2.45, 1, 0.9, 0], [1.8, 1.75, 2.45, 1, 0.9, 0], [2.95, 1.75, 0, 1, 0.9, 1], [-2.95, 1.75, 0, 1, 0.9, 3]],
  bungalow: [[-2.4, 1.6, 1.32, 1.1, 1, 0], [2.4, 1.6, 1.32, 1.1, 1, 0], [3.95, 1.6, -0.8, 1.1, 1, 1], [-3.95, 1.6, -0.8, 1.1, 1, 3], [0, 1.6, -2.95, 1.1, 1, 2]],
  storey: [[-2.2, 1.5, 3.45, 1.1, 1, 0], [2.2, 1.5, 3.45, 1.1, 1, 0], [-2.2, 4.3, 2.45, 1.1, 1, 0], [2.2, 4.3, 2.45, 1.1, 1, 0], [3.95, 1.5, 0, 1.1, 1, 1], [3.95, 4.3, 0, 1.1, 1, 1], [-3.95, 4.3, 0, 1.1, 1, 3]],
  shop: [[-2.4, 1.75, 2.45, 1, 0.9, 0], [2.4, 1.75, 2.45, 1, 0.9, 0]],
  hall: [[-4.2, 1.75, 2.95, 1, 0.9, 0], [-2.4, 1.75, 2.95, 1, 0.9, 0], [2.4, 1.75, 2.95, 1, 0.9, 0], [4.2, 1.75, 2.95, 1, 0.9, 0]],
  church: [[4.95, 3, -1, 0.8, 2.2, 1], [4.95, 3, -4.5, 0.8, 2.2, 1], [-4.95, 3, -1, 0.8, 2.2, 3], [-4.95, 3, -4.5, 0.8, 2.2, 3]],
  school: [[-7.5, 1.7, 1.45, 1.4, 1.1, 0], [-4.5, 1.7, 1.45, 1.4, 1.1, 0], [-1.5, 1.7, 1.45, 1.4, 1.1, 0], [1.5, 1.7, 1.45, 1.4, 1.1, 0], [4.5, 1.7, 1.45, 1.4, 1.1, 0], [7.5, 1.7, 1.45, 1.4, 1.1, 0]],
  mosque: [[-3, 2.3, 5.95, 1, 1.6, 0], [3, 2.3, 5.95, 1, 1.6, 0], [5.95, 2.3, 0, 1, 1.6, 1], [-5.95, 2.3, 0, 1, 1.6, 3]],
  restaurant: [[-2.8, 1.6, 1.95, 2.2, 1.3, 0], [2.8, 1.6, 1.95, 2.2, 1.3, 0]],
};

/** Kinds of vehicle in town. Original, generic designs: no real makes, models, logos or official liveries. */
export type VehicleType = "saloon" | "suv" | "taxi" | "van" | "bus" | "truck" | "bike" | "police" | "ambulance";
