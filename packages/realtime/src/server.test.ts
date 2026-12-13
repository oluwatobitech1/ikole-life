// Starts the real server and connects two players to it.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import WebSocket from "ws";
import { DEFAULT_CHARACTER } from "@ikole/shared";

const PORT = 8799;
let server: ChildProcess;
beforeAll(async () => {
  // Node itself (not npx), so that stopping it really stops the server.
  server = spawn(process.execPath, ["--import", "tsx", "src/server.ts"], { env: { ...process.env, PORT: String(PORT) }, stdio: "pipe" });
  await new Promise<void>((ok, fail) => {
    const t = setTimeout(() => fail(new Error("server did not start")), 20_000);
    server.stdout!.on("data", (d) => { if (String(d).includes("realtime server")) { clearTimeout(t); ok(); } });
  });
}, 30_000);
afterAll(() => { server?.kill(); });

type Msg = { t: string; [k: string]: unknown };
function client() {
  const ws = new WebSocket(`ws://localhost:${PORT}`);
  const got: Msg[] = [];
  ws.on("message", (d) => got.push(JSON.parse(String(d))));
  const wait = (pred: (m: Msg) => boolean, ms = 4000) => new Promise<Msg>((ok, fail) => {
    const start = Date.now();
    const look = () => { const m = got.find(pred); if (m) ok(m); else if (Date.now() - start > ms) fail(new Error("timed out")); else setTimeout(look, 20); };
    look();
  });
  return { ws, got, wait, open: new Promise((ok) => ws.on("open", ok)), send: (m: object) => ws.send(JSON.stringify(m)) };
}

describe("realtime server", () => {
  it("lets two players share a session and see each other move and talk", async () => {
    const a = client(), b = client();
    await Promise.all([a.open, b.open]);
    a.send({ t: "hello", v: 1, name: "Ada", build: "female", look: DEFAULT_CHARACTER.look });
    const welcome = await a.wait((m) => m.t === "welcome");
    b.send({ t: "hello", v: 1, name: "Bayo", build: "male", look: DEFAULT_CHARACTER.look, session: welcome.session });
    await b.wait((m) => m.t === "welcome");
    await a.wait((m) => m.t === "joined");
    // A real client reports 15 times a second; a 2.5 m step needs about half a second at a walk.
    await new Promise((r) => setTimeout(r, 600));
    a.send({ t: "state", seq: 1, x: -8, z: 30.5, facing: 0, gait: "walk", vehicle: null, room: null, emote: "wave" });
    const seen = await b.wait((m) => m.t === "snapshot" && (m.players as { name: string; z: number; emote: string }[]).some((p) => p.name === "Ada" && Math.abs(p.z - 30.5) < 0.01 && p.emote === "wave"));
    expect(seen).toBeTruthy();
    a.send({ t: "chat", text: "Ẹ káàárọ̀ from Ikole!" });
    const chat = await b.wait((m) => m.t === "chat");
    expect(chat).toMatchObject({ name: "Ada", text: "Ẹ káàárọ̀ from Ikole!" });
    a.ws.close();
    await b.wait((m) => m.t === "left");
    b.ws.close();
  }, 20_000);
  it("answers nonsense with an error and keeps going", async () => {
    const c = client();
    await c.open;
    c.ws.send("not json");
    expect(await c.wait((m) => m.t === "error")).toMatchObject({ code: "bad-message" });
    c.send({ t: "hello", v: 1, name: "C", build: "male", look: DEFAULT_CHARACTER.look });
    expect(await c.wait((m) => m.t === "welcome")).toBeTruthy();
    c.ws.close();
  }, 10_000);
  it("reports health and the open sessions", async () => {
    const health = (await (await fetch(`http://localhost:${PORT}/health`)).json()) as { ok: boolean };
    expect(health.ok).toBe(true);
    expect(Array.isArray(await (await fetch(`http://localhost:${PORT}/sessions`)).json())).toBe(true);
  });
});
