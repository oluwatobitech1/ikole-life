// The realtime server: WebSocket connections, sessions by code, limits, and a snapshot to every player 15 times a second.
// Run with `pnpm --filter @ikole/realtime start`. Settings come from the environment:
//   PORT              port to listen on (default 8787)
//   ALLOWED_ORIGINS   comma-separated web origins allowed to connect (for example https://ikole-3d.vercel.app); empty allows any
//   FIREBASE_PROJECT_ID (+ GOOGLE_APPLICATION_CREDENTIALS)  verify signed-in players' Firebase ID tokens; without them everyone is a guest
import { createServer, type IncomingMessage } from "node:http";
import { randomBytes } from "node:crypto";
import { WebSocketServer, type WebSocket } from "ws";
import { ClientMessage, NET_VERSION, TICK_HZ, sessionCode, type ServerMessage } from "@ikole/shared";
import { Session, type Out } from "./session";

const PORT = Number(process.env.PORT ?? 8787);
const ORIGINS = (process.env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const MAX_PER_IP = 5, MAX_MESSAGES_PER_SECOND = 40;

const sessions = new Map<string, Session>();
type Conn = { ws: WebSocket; id: string; ip: string; session: Session | null; alive: boolean; budget: number };
const conns = new Map<string, Conn>();
const newCode = () => { let c: string; do c = randomBytes(4).toString("hex").slice(0, 6).toUpperCase(); while (sessions.has(c)); return c; };
const send = (c: Conn, m: ServerMessage) => { if (c.ws.readyState === c.ws.OPEN) c.ws.send(JSON.stringify(m)); };

function deliver(session: Session, outs: Out[]) {
  for (const o of outs) for (const c of conns.values()) {
    if (c.session !== session) continue;
    if (o.to === "all" || (o.to === "others" && c.id !== o.from) || o.to === c.id) send(c, o.msg);
  }
}

/** Optional: check a Firebase sign-in token so other players can see that someone is a signed-in account, not a guest. */
async function verify(token: string | undefined): Promise<boolean> {
  if (!token || !process.env.FIREBASE_PROJECT_ID) return false;
  try {
    const { getApps, initializeApp } = await import("firebase-admin/app");
    const { getAuth } = await import("firebase-admin/auth");
    const app = getApps()[0] ?? initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID });
    await getAuth(app).verifyIdToken(token);
    return true;
  } catch { return false; }
}

const http = createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", ORIGINS.length ? ORIGINS[0] : "*");
  if (req.url === "/health") { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ ok: true, players: conns.size, version: NET_VERSION })); return; }
  // A lobby: open sessions and how many are in each. Session codes are shared with friends to play together.
  if (req.url === "/sessions") { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify([...sessions.values()].map((s) => ({ code: s.code, players: s.players.size, full: s.full })))); return; }
  res.writeHead(404); res.end();
});

const wss = new WebSocketServer({ server: http, maxPayload: 8 * 1024 });
wss.on("connection", (ws: WebSocket, req: IncomingMessage) => {
  const origin = req.headers.origin ?? "";
  if (ORIGINS.length && !ORIGINS.includes(origin)) { ws.close(1008, "origin not allowed"); return; }
  const ip = (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0].trim() ?? req.socket.remoteAddress ?? "?";
  if ([...conns.values()].filter((c) => c.ip === ip).length >= MAX_PER_IP) { ws.close(1008, "too many connections"); return; }
  const c: Conn = { ws, id: randomBytes(6).toString("hex"), ip, session: null, alive: true, budget: MAX_MESSAGES_PER_SECOND };
  conns.set(c.id, c);
  ws.on("pong", () => { c.alive = true; });
  ws.on("message", async (data) => {
    if (--c.budget < 0) { send(c, { t: "error", code: "rate-limit", text: "Too many messages." }); return; }
    let parsed: ClientMessage;
    try { parsed = ClientMessage.parse(JSON.parse(String(data))); } catch { send(c, { t: "error", code: "bad-message", text: "That message was not understood." }); return; }
    const now = Date.now();
    if (parsed.t === "hello") {
      if (c.session) return;
      const code = parsed.session && sessionCode.safeParse(parsed.session).success ? parsed.session : newCode();
      const s = sessions.get(code) ?? new Session(code);
      if (s.full) { send(c, { t: "error", code: "full", text: "That session is full." }); return; }
      sessions.set(code, s);
      c.session = s;
      deliver(s, s.join(c.id, parsed, now, await verify(parsed.token)));
      return;
    }
    if (!c.session) { send(c, { t: "error", code: "bad-message", text: "Say hello first." }); return; }
    deliver(c.session, c.session.handle(c.id, parsed, now));
  });
  ws.on("close", () => {
    conns.delete(c.id);
    const s = c.session;
    if (!s) return;
    deliver(s, s.leave(c.id));
    if (s.players.size === 0) sessions.delete(s.code);
  });
});

// Snapshots, message budgets and dead-connection checks.
let tick = 0;
setInterval(() => {
  tick++;
  for (const c of conns.values()) { c.budget = Math.min(MAX_MESSAGES_PER_SECOND, c.budget + MAX_MESSAGES_PER_SECOND / TICK_HZ); if (c.session) send(c, c.session.snapshot(tick, c.id)); }
}, 1000 / TICK_HZ);
setInterval(() => { for (const c of conns.values()) { if (!c.alive) { c.ws.terminate(); continue; } c.alive = false; c.ws.ping(); } }, 20_000);

http.listen(PORT, () => console.log(`Ikole 3D realtime server on :${PORT}${ORIGINS.length ? ` (origins: ${ORIGINS.join(", ")})` : ""}`));
