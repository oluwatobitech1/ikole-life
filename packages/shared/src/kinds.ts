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
} as const satisfies Record<string, { footprint: Footprint }>;
export type Kind = keyof typeof KINDS;

/**
 * `turn` is in quarter turns, so boxes stay aligned with the axes. The door is on the +z side at turn 0,
 * the +x side at 1, -z at 2 and -x at 3. `tint` multiplies the model's colours, for variety between houses.
 */
export type Placement = { kind: Kind; x: number; z: number; turn?: 0 | 1 | 2 | 3; detail?: boolean; tint?: string };

/** Kinds of vehicle in town. Original, generic designs: no real makes, models or logos. */
export type VehicleType = "saloon" | "suv" | "bus" | "truck" | "bike";
