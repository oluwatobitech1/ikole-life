// What the player is doing right now, written by the game loop every frame and read a few times a second by the HUD.
import type { VehicleType } from "@ikole/shared";

export type Live = {
  vehicleId: string | null;
  vehicleType: VehicleType | null;
  /** Metres per second, negative when reversing. */
  speed: number;
  /** 0 to 1. Running uses it up; walking and standing fill it again. */
  stamina: number;
  running: boolean;
  airborne: boolean;
  prompt: string | null;
  /** Which way the camera looks, in the same angle as a vehicle's heading. For the minimap. */
  view: number;
  /** Seconds the game has been running, for the HUD's own animations. */
  clock: number;
};
export const newLive = (): Live => ({ vehicleId: null, vehicleType: null, speed: 0, stamina: 1, running: false, airborne: false, prompt: null, view: Math.PI, clock: 0 });

/** Sounds the game loop asks for. Each is cheap to call every frame: the audio side decides what to start or stop. */
export type Fx = {
  footstep: () => void;
  engine: (level: number | null, type?: VehicleType) => void;
  horn: (on: boolean) => void;
  skid: (level: number) => void;
  impact: (strength: number) => void;
  door: () => void;
  jump: () => void;
};
export const NO_FX: Fx = { footstep() {}, engine() {}, horn() {}, skid() {}, impact() {}, door() {}, jump() {} };
