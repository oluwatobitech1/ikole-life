// The multiplayer protocol, shared by the browser and the realtime server so both check every message the same way.
//
// The server is the authority: a client reports where it is, the server checks the move is possible (speed, walls,
// the edge of town, doors, vehicles it was given) and either accepts it and tells everyone else, or rejects it and
// sends the client back to the last place it accepted. Nothing a client sends is passed on without being checked.
import { z } from "zod";
import { EMOTE_IDS } from "./emote-ids";

export const NET_VERSION = 1;
export const TICK_HZ = 15;
export const MAX_PLAYERS_PER_SESSION = 16;
export const CHAT_MAX = 200;

const finite = z.number().finite();
const look = z.object({
  skin: z.string().regex(/^#[0-9a-f]{6}$/i), hairColor: z.string().regex(/^#[0-9a-f]{6}$/i), outfit: z.string().regex(/^#[0-9a-f]{6}$/i),
  hair: z.string().max(12), outfitStyle: z.string().max(12), accessory: z.string().max(12),
  pattern: z.string().max(12).optional(), trousers: z.string().regex(/^#[0-9a-f]{6}$/i).optional(), shoes: z.string().max(12).optional(), shoeColour: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
});
export const sessionCode = z.string().regex(/^[A-Z0-9]{4,8}$/);

export const ClientMessage = z.discriminatedUnion("t", [
  z.object({ t: z.literal("hello"), v: z.literal(NET_VERSION), name: z.string().min(1).max(20), build: z.enum(["male", "female"]), look, session: sessionCode.optional(), token: z.string().max(4096).optional() }),
  z.object({
    t: z.literal("state"), seq: z.number().int().nonnegative(),
    x: finite, z: finite, facing: finite, gait: z.enum(["still", "slow", "walk", "run", "sprint", "crouch"]),
    vehicle: z.object({ id: z.string().max(40), heading: finite, speed: finite }).nullable(),
    room: z.string().max(20).nullable(), emote: z.enum(EMOTE_IDS).nullable(),
  }),
  z.object({ t: z.literal("enter"), vehicle: z.string().max(40) }),
  z.object({ t: z.literal("exit") }),
  z.object({ t: z.literal("teleport"), x: finite, z: finite }),
  z.object({ t: z.literal("chat"), text: z.string().min(1).max(CHAT_MAX) }),
  z.object({ t: z.literal("ping"), at: finite }),
]);
export type ClientMessage = z.infer<typeof ClientMessage>;

export type NetPlayer = {
  id: string; name: string; build: "male" | "female"; look: z.infer<typeof look>;
  x: number; z: number; facing: number; gait: string; vehicle: string | null; room: string | null; emote: string | null; verified: boolean;
};
export type NetVehicle = { id: string; type: string; x: number; z: number; heading: number; speed: number; driver: string | null };
export type ServerMessage =
  | { t: "welcome"; v: number; id: string; session: string; players: NetPlayer[]; vehicles: NetVehicle[] }
  | { t: "snapshot"; tick: number; players: NetPlayer[]; vehicles: NetVehicle[]; ack: number }
  | { t: "joined"; player: NetPlayer } | { t: "left"; id: string }
  | { t: "correct"; x: number; z: number; reason: string }
  | { t: "entered"; vehicle: string } | { t: "exited"; x: number; z: number }
  | { t: "chat"; from: string; name: string; text: string; at: number }
  | { t: "error"; code: "full" | "bad-message" | "rate-limit" | "version" | "rejected"; text: string }
  | { t: "pong"; at: number };

/** Characters that are invisible or reorder text (control, zero-width and direction marks), removed from chat. */
const HIDDEN = new RegExp("[\\u0000-\\u001f\\u007f\\u200b-\\u200f\\u2028-\\u202e]", "g");
/** Cleans chat text: no hidden characters, collapsed spaces, a length limit. */
export const cleanChat = (text: string) => text.replace(HIDDEN, "").replace(/\s+/g, " ").trim().slice(0, CHAT_MAX);
export const cleanName = (name: string) => name.replace(/[^\p{L}\p{N} '.-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 20) || "Explorer";
