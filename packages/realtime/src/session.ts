// One multiplayer session: who is in it, where they are, and the shared vehicles. No networking here, so it can be tested.
//
// The server is the authority. Every reported move is checked before it is accepted and shown to anyone else:
//   - speed: no further than the fastest gait (or the vehicle's top speed) allows in the time since the last report;
//   - walls: on foot in town, not inside a building, tree or post (low things like benches can be stood on);
//   - the edge of the town, and the walls of a room when indoors;
//   - doors: going into or out of a building only at one of its doors;
//   - vehicles: only the one the server handed over, and only one driver per vehicle.
// A rejected move leaves the player where the server last accepted them, and the client is told to go back there.
import {
  BOUNDS, COLLIDERS, DOORS, ROADS, ROOMS, SPEEDS, VEHICLE_SPECS, cleanChat, cleanName, distanceToLine, doorNear, newFleet, pushOut, roomArea, sanitiseProfile,
  type ClientMessage, type NetPlayer, type NetVehicle, type RoomId, type ServerMessage, MAX_PLAYERS_PER_SESSION, DEFAULT_CHARACTER,
} from "@ikole/shared";

type Player = NetPlayer & { last: number; seq: number; chats: number[]; teleported: number };
export type Out = { to: string | "all" | "others"; from?: string; msg: ServerMessage };

const SLACK = 1.2; // metres allowed on top of the speed limit, for jumps, climbs and timing jitter
const inBounds = (x: number, z: number) => x > BOUNDS.minX && x < BOUNDS.maxX && z > BOUNDS.minZ && z < BOUNDS.maxZ;
const inArea = (x: number, z: number, a: { minX: number; maxX: number; minZ: number; maxZ: number }) => x >= a.minX - 0.2 && x <= a.maxX + 0.2 && z >= a.minZ - 0.2 && z <= a.maxZ + 0.2;
/** How deep a standing person at (x, z) would be inside something solid. Low things that can be stood on don't count. */
function inside(x: number, z: number): number {
  let worst = 0;
  for (const c of COLLIDERS) {
    if (c.h !== undefined) continue;
    if (Math.abs(c.x - x) > 12 || Math.abs(c.z - z) > 12) continue;
    const q = { x, z };
    pushOut(q, c, 0.2);
    worst = Math.max(worst, Math.hypot(q.x - x, q.z - z));
  }
  return worst;
}
const ROOM_IDS = new Set(Object.keys(ROOMS));

export class Session {
  readonly players = new Map<string, Player>();
  readonly vehicles: NetVehicle[] = newFleet().map((v) => ({ id: v.id, type: v.type, x: v.x, z: v.z, heading: v.heading, speed: 0, driver: null }));
  constructor(readonly code: string) {}

  get full() { return this.players.size >= MAX_PLAYERS_PER_SESSION; }
  view(p: Player): NetPlayer {
    const { id, name, build, look, x, z, facing, gait, vehicle, room, emote, verified } = p;
    return { id, name, build, look, x, z, facing, gait, vehicle, room, emote, verified };
  }

  join(id: string, hello: Extract<ClientMessage, { t: "hello" }>, now: number, verified = false): Out[] {
    const profile = sanitiseProfile({ name: hello.name, build: hello.build, look: hello.look }, 99, { name: "Explorer", build: "male", look: DEFAULT_CHARACTER.look });
    const p: Player = {
      id, name: cleanName(profile.name), build: profile.build, look: profile.look as NetPlayer["look"],
      x: -8 + (this.players.size % 4) * 1.5, z: 33, facing: Math.PI, gait: "still", vehicle: null, room: null, emote: null, verified,
      last: now, seq: 0, chats: [], teleported: 0,
    };
    this.players.set(id, p);
    return [
      { to: id, msg: { t: "welcome", v: 1, id, session: this.code, players: [...this.players.values()].map((x) => this.view(x)), vehicles: this.vehicles } },
      { to: "others", from: id, msg: { t: "joined", player: this.view(p) } },
    ];
  }

  leave(id: string): Out[] {
    const p = this.players.get(id);
    if (!p) return [];
    for (const v of this.vehicles) if (v.driver === id) { v.driver = null; v.speed = 0; }
    this.players.delete(id);
    return [{ to: "others", from: id, msg: { t: "left", id } }];
  }

  handle(id: string, m: ClientMessage, now: number): Out[] {
    const p = this.players.get(id);
    if (!p) return [];
    const back = (reason: string): Out[] => [{ to: id, msg: { t: "correct", x: p.x, z: p.z, reason } }];
    switch (m.t) {
      case "state": {
        if (m.seq <= p.seq) return [];
        const dt = Math.min(1.5, Math.max(1 / 30, (now - p.last) / 1000));
        p.seq = m.seq;
        // Into or out of a building: only at a door.
        if (m.room !== p.room) {
          if (m.room !== null) {
            if (!ROOM_IDS.has(m.room) || !doorNear(p.x, p.z, 4) || !inArea(m.x, m.z, roomArea(m.room as RoomId))) return back("No door here.");
          } else if (!doorNear(m.x, m.z, 4) || !inBounds(m.x, m.z)) return back("You can only leave by a door.");
          Object.assign(p, { x: m.x, z: m.z, facing: m.facing, room: m.room, gait: m.gait, emote: m.emote, last: now });
          return [];
        }
        if (m.room !== null) {
          if (!inArea(m.x, m.z, roomArea(m.room as RoomId))) return back("Outside the room.");
        } else if (!inBounds(m.x, m.z)) return back("Outside the town.");
        // Speed: on foot no faster than a sprint; driving no faster than the vehicle can go.
        const v = p.vehicle ? this.vehicles.find((x) => x.id === p.vehicle) : null;
        if (m.vehicle && (!v || m.vehicle.id !== v.id)) return back("That is not your vehicle.");
        const limit = v ? VEHICLE_SPECS[v.type as keyof typeof VEHICLE_SPECS].maxSpeed * 1.15 : SPEEDS.sprint * 1.15;
        const moved = Math.hypot(m.x - p.x, m.z - p.z);
        if (moved > limit * dt + SLACK) return back("Moved too fast.");
        if (!v && m.room === null && inside(m.x, m.z) > 0.25) return back("Something solid is in the way.");
        if (v && m.vehicle) {
          if (Math.abs(m.vehicle.speed) > limit + 0.5) return back("Too fast for that vehicle.");
          Object.assign(v, { x: m.x, z: m.z, heading: m.vehicle.heading, speed: m.vehicle.speed });
        }
        Object.assign(p, { x: m.x, z: m.z, facing: m.facing, gait: m.gait, emote: m.emote, last: now });
        return [];
      }
      case "enter": {
        const v = this.vehicles.find((x) => x.id === m.vehicle);
        if (!v || p.vehicle || p.room) return [{ to: id, msg: { t: "error", code: "rejected", text: "You can't get into that." } }];
        if (v.driver) return [{ to: id, msg: { t: "error", code: "rejected", text: "Someone is already driving it." } }];
        const reach = VEHICLE_SPECS[v.type as keyof typeof VEHICLE_SPECS].reach + VEHICLE_SPECS[v.type as keyof typeof VEHICLE_SPECS].halfLength + 1.5;
        if (Math.hypot(v.x - p.x, v.z - p.z) > reach) return [{ to: id, msg: { t: "error", code: "rejected", text: "Too far from the vehicle." } }];
        v.driver = id; p.vehicle = v.id;
        return [{ to: id, msg: { t: "entered", vehicle: v.id } }];
      }
      case "exit": {
        const v = this.vehicles.find((x) => x.id === p.vehicle);
        if (v) { v.driver = null; v.speed = 0; }
        p.vehicle = null;
        return [{ to: id, msg: { t: "exited", x: p.x, z: p.z } }];
      }
      case "teleport": {
        // Jumps (search results, saved places, back to start) only to a spot beside a road, and not too often.
        if (now - p.teleported < 8000) return [{ to: id, msg: { t: "error", code: "rate-limit", text: "Wait a few seconds before jumping again." } }, ...back("Too soon to jump.")];
        const nearRoad = ROADS.some((r) => distanceToLine(m.x, m.z, r.points).d < r.width / 2 + 3.5);
        if (!nearRoad || !inBounds(m.x, m.z) || p.vehicle || p.room) return back("You can only jump to a spot beside a road, on foot.");
        p.teleported = now;
        Object.assign(p, { x: m.x, z: m.z, last: now });
        return [];
      }
      case "chat": {
        p.chats = p.chats.filter((t) => now - t < 10_000);
        if (p.chats.length >= 5) return [{ to: id, msg: { t: "error", code: "rate-limit", text: "Slow down: at most 5 messages in 10 seconds." } }];
        const text = cleanChat(m.text);
        if (!text) return [];
        p.chats.push(now);
        return [{ to: "all", msg: { t: "chat", from: id, name: p.name, text, at: now } }];
      }
      case "ping": return [{ to: id, msg: { t: "pong", at: m.at } }];
      case "hello": return [];
    }
  }

  snapshot(tick: number, forId: string): ServerMessage {
    return { t: "snapshot", tick, players: [...this.players.values()].map((x) => this.view(x)), vehicles: this.vehicles, ack: this.players.get(forId)?.seq ?? 0 };
  }
}

export const doorsForTests = DOORS;
