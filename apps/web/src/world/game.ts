// What the player is doing besides walking. Lives in a ref: it changes every frame, and React must not re-render for it.
import { PARKED_CARS, type Car, type RoomId } from "@ikole/shared";

export type Mode = "walk" | "drive" | "sit";
export type Game = {
  mode: Mode;
  /** Which room the player is in, or null in the town. */
  room: RoomId | null;
  carId: number | null;
  dancing: boolean;
  seat: { x: number; z: number; facing: number; stand: { x: number; z: number } } | null;
  /** Where the door is that the player came in by, so going out puts them back there. */
  outside: { x: number; z: number; facing: number } | null;
  /** Seconds before another door or car action is allowed, so one tap is never two. */
  cooldown: number;
};
export const newGame = (): Game => ({ mode: "walk", room: null, carId: null, dancing: false, seat: null, outside: null, cooldown: 0 });
export const newCars = (): Car[] => PARKED_CARS.map((c) => ({ ...c }));

/** What the action button would do right now. */
export type Prompt = { kind: "car" | "enter" | "exit" | "sit" | "stand" | "leave-car" | "slow"; text: string } | null;
