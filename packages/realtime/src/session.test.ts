import { describe, expect, it } from "vitest";
import { COLLIDERS, DOORS, DEFAULT_CHARACTER, roomEntry, type ClientMessage, type RoomId } from "@ikole/shared";
import { Session } from "./session";

const hello = (name = "Ada"): Extract<ClientMessage, { t: "hello" }> => ({ t: "hello", v: 1, name, build: "female", look: DEFAULT_CHARACTER.look });
const state = (seq: number, x: number, z: number, extra: Partial<Extract<ClientMessage, { t: "state" }>> = {}): ClientMessage =>
  ({ t: "state", seq, x, z, facing: 0, gait: "walk", vehicle: null, room: null, emote: null, ...extra });
const corrected = (outs: { msg: { t: string } }[]) => outs.some((o) => o.msg.t === "correct");

describe("multiplayer session rules", () => {
  it("welcomes a player and tells the others", () => {
    const s = new Session("ABCD");
    s.join("a", hello("Ada"), 0);
    const outs = s.join("b", hello("Bayo"), 0);
    expect(outs[0].msg.t).toBe("welcome");
    expect(outs[1]).toMatchObject({ to: "others", msg: { t: "joined" } });
    expect(s.players.size).toBe(2);
  });
  it("accepts a normal walk and shares it", () => {
    const s = new Session("ABCD"); s.join("a", hello(), 0);
    const p = s.players.get("a")!;
    expect(corrected(s.handle("a", state(1, p.x, p.z - 3.5), 1000))).toBe(false);
    expect(s.players.get("a")!.z).toBeCloseTo(29.5);
  });
  it("rejects moving faster than anyone can run, and sends the player back", () => {
    const s = new Session("ABCD"); s.join("a", hello(), 0);
    const outs = s.handle("a", state(1, -8, -60), 1000);
    expect(corrected(outs)).toBe(true);
    expect(s.players.get("a")!.z).toBe(33);
  });
  it("rejects standing inside a building", () => {
    const s = new Session("ABCD"); s.join("a", hello(), 0);
    const house = COLLIDERS.find((c) => "halfW" in c && c.halfW > 2.5 && Math.hypot(c.x + 8, c.z - 33) < 40)!;
    const p = s.players.get("a")!; p.x = house.x; p.z = house.z + 20;
    expect(corrected(s.handle("a", state(1, house.x, house.z), 10_000))).toBe(true);
  });
  it("only lets someone into a building at its door", () => {
    const s = new Session("ABCD"); s.join("a", hello(), 0);
    const e = roomEntry("shop" as RoomId);
    expect(corrected(s.handle("a", state(1, e.x, e.z, { room: "shop" }), 1000))).toBe(true);
    const door = DOORS.find((d) => d.room === "shop")!;
    const p = s.players.get("a")!; p.x = door.x; p.z = door.z;
    expect(corrected(s.handle("a", state(2, e.x, e.z, { room: "shop" }), 2000))).toBe(false);
    expect(s.players.get("a")!.room).toBe("shop");
  });
  it("hands a vehicle to one driver at a time, only within reach, and limits its speed", () => {
    const s = new Session("ABCD"); s.join("a", hello(), 0); s.join("b", hello("B"), 0);
    const v = s.vehicles[0];
    expect(s.handle("a", { t: "enter", vehicle: v.id }, 100)[0].msg.t).toBe("error"); // too far
    const a = s.players.get("a")!, b = s.players.get("b")!;
    a.x = v.x + 1; a.z = v.z; b.x = v.x - 1; b.z = v.z;
    expect(s.handle("a", { t: "enter", vehicle: v.id }, 200)[0].msg.t).toBe("entered");
    expect(s.handle("b", { t: "enter", vehicle: v.id }, 200)[0].msg).toMatchObject({ t: "error" });
    expect(corrected(s.handle("a", state(1, v.x, v.z - 2, { vehicle: { id: v.id, heading: 0, speed: 80 } }), 1200))).toBe(true);
    expect(corrected(s.handle("a", state(2, v.x, v.z - 8, { vehicle: { id: v.id, heading: Math.PI, speed: 12 } }), 2200))).toBe(false);
    expect(s.vehicles[0].z).toBeCloseTo(v.z);
    expect(corrected(s.handle("b", state(1, b.x, b.z, { vehicle: { id: v.id, heading: 0, speed: 1 } }), 1000))).toBe(true);
  });
  it("limits and cleans chat", () => {
    const s = new Session("ABCD"); s.join("a", hello(), 0);
    const first = s.handle("a", { t: "chat", text: "  hello\u0007   Ikole  " }, 0);
    expect(first[0].msg).toMatchObject({ t: "chat", text: "hello Ikole" });
    for (let i = 1; i < 5; i++) s.handle("a", { t: "chat", text: `m${i}` }, i);
    expect(s.handle("a", { t: "chat", text: "too many" }, 10)[0].msg).toMatchObject({ t: "error", code: "rate-limit" });
  });
  it("allows jumps only to beside a road, and not too often", () => {
    const s = new Session("ABCD"); s.join("a", hello(), 0);
    expect(corrected(s.handle("a", { t: "teleport", x: -300, z: 500 }, 20_000))).toBe(true);
    expect(corrected(s.handle("a", { t: "teleport", x: -8, z: 60 }, 30_000))).toBe(false);
    expect(s.handle("a", { t: "teleport", x: -8, z: 70 }, 31_000).some((o) => o.msg.t === "error")).toBe(true);
  });
});
