"use client";
/* eslint-disable react-hooks/immutability -- remote players and vehicles are moved every frame through refs. */
// Multiplayer in the browser: the connection to the realtime server, other players in the scene, chat and the lobby.
// The server checks every move (see packages/realtime). This side only reports where the player is, applies the server's
// corrections, and draws everyone else. With no server address configured, it says so instead of pretending.
import { useCallback, useEffect, useId, useMemo, useRef, useState, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { CanvasTexture, SRGBColorSpace, type Group } from "three";
import { EMOTE_IDS, NET_VERSION, TICK_HZ, type NetPlayer, type NetVehicle, type PlayerProfile, type ServerMessage, type VehicleState } from "@ikole/shared";
import { pose, IDLE, damp, turnBetween, type Blend } from "./controls-settings";
import { applyPose, emotePose, EMOTES, mixPose, REST, type EmoteId } from "./emotes";
import { Figure, newRig, type Rig } from "./figure";
import type { Live } from "./live";
import type { Drive, Game, Position } from "./player";

export const REALTIME_URL = process.env.NEXT_PUBLIC_REALTIME_URL ?? "";
export type NetStatus = "not-configured" | "idle" | "connecting" | "connected" | "error";
export type Chat = { from: string; name: string; text: string; at: number; mine: boolean };
type Remote = NetPlayer & { tx: number; tz: number; tf: number };

/** The connection, and the shared state it keeps up to date. */
export function useMultiplayer({ profile, position, live, game, drive, fleet, rules, onNote }: {
  profile: PlayerProfile; position: RefObject<Position>; live: RefObject<Live>; game: RefObject<Game>; drive: RefObject<Drive>;
  fleet: RefObject<VehicleState[]>; rules: RefObject<{ canDrive: boolean; blocked?: Set<string> }>; onNote: (title: string, text?: string) => void;
}) {
  const [status, setStatus] = useState<NetStatus>(REALTIME_URL ? "idle" : "not-configured");
  const [session, setSession] = useState<string | null>(null);
  const [roster, setRoster] = useState<NetPlayer[]>([]);
  const [chat, setChat] = useState<Chat[]>([]);
  const ws = useRef<WebSocket | null>(null);
  const me = useRef<string | null>(null);
  const remotes = useRef(new Map<string, Remote>());
  const seq = useRef(0);
  const myVehicle = useRef<string | null>(null);

  const send = (m: object) => { if (ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify(m)); };
  const applyVehicles = (list: NetVehicle[]) => {
    const blocked = new Set<string>();
    for (const nv of list) {
      const v = fleet.current.find((f) => f.id === nv.id);
      if (!v) continue;
      if (nv.driver && nv.driver !== me.current) blocked.add(nv.id);
      // Vehicles someone else drives (or has left somewhere) follow the server; the one being driven here does not.
      if (nv.driver !== me.current && drive.current.id !== nv.id) { v.x = nv.x; v.z = nv.z; v.heading = nv.heading; v.speed = nv.speed; }
    }
    rules.current.blocked = blocked;
  };
  const applyPlayers = (list: NetPlayer[]) => {
    const seen = new Set<string>();
    for (const p of list) {
      if (p.id === me.current) continue;
      seen.add(p.id);
      const r = remotes.current.get(p.id);
      if (r) Object.assign(r, { ...p, x: r.x, z: r.z, facing: r.facing, tx: p.x, tz: p.z, tf: p.facing });
      else remotes.current.set(p.id, { ...p, tx: p.x, tz: p.z, tf: p.facing });
    }
    for (const id of [...remotes.current.keys()]) if (!seen.has(id)) remotes.current.delete(id);
  };

  const connect = useCallback((code?: string) => {
    if (!REALTIME_URL) return;
    ws.current?.close();
    setStatus("connecting");
    const sock = new WebSocket(REALTIME_URL);
    ws.current = sock;
    sock.onopen = () => sock.send(JSON.stringify({ t: "hello", v: NET_VERSION, name: profile.name, build: profile.build, look: profile.look, ...(code ? { session: code } : {}) }));
    sock.onerror = () => setStatus("error");
    sock.onclose = () => { if (ws.current === sock) { setStatus((s) => (s === "connected" ? "idle" : s === "connecting" ? "error" : s)); setSession(null); remotes.current.clear(); setRoster([]); if (rules.current) rules.current.blocked = new Set(); } };
    sock.onmessage = (e) => {
      let m: ServerMessage;
      try { m = JSON.parse(String(e.data)); } catch { return; }
      if (m.t === "welcome") { me.current = m.id; setSession(m.session); setStatus("connected"); applyPlayers(m.players); applyVehicles(m.vehicles); setRoster(m.players); onNote(`Joined session ${m.session}`, "Share the code with friends so they can join you."); }
      else if (m.t === "snapshot") { applyPlayers(m.players); applyVehicles(m.vehicles); setRoster((old) => (old.length === m.players.length && old.every((p, i) => p.id === m.players[i].id && p.name === m.players[i].name) ? old : m.players)); }
      else if (m.t === "joined") onNote(`${m.player.name} joined`);
      else if (m.t === "left") { const r = remotes.current.get(m.id); if (r) onNote(`${r.name} left`); remotes.current.delete(m.id); }
      else if (m.t === "chat") setChat((c) => [...c, { from: m.from, name: m.name, text: m.text, at: m.at, mine: m.from === me.current }].slice(-30));
      else if (m.t === "correct") {
        // The server did not accept a move: go back to where it last agreed.
        const p = position.current;
        p.x = m.x; p.z = m.z;
        const v = drive.current.id ? fleet.current.find((f) => f.id === drive.current.id) : null;
        if (v) { v.x = m.x; v.z = m.z; v.speed = 0; }
      } else if (m.t === "error") {
        if (m.code === "rejected" && drive.current.id && myVehicle.current !== drive.current.id) { drive.current = { id: null, transition: null }; }
        onNote("Server", m.text);
      } else if (m.t === "entered") myVehicle.current = m.vehicle;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- applyPlayers and applyVehicles only touch refs
  }, [profile, position, drive, fleet, rules, onNote]);
  const disconnect = useCallback(() => { const s = ws.current; ws.current = null; s?.close(); setStatus(REALTIME_URL ? "idle" : "not-configured"); setSession(null); remotes.current.clear(); setRoster([]); }, []);
  useEffect(() => () => { ws.current?.close(); }, []);

  // Report where the player is, 15 times a second; and getting in and out of vehicles.
  useEffect(() => {
    if (status !== "connected") return;
    const id = setInterval(() => {
      const p = position.current, L = live.current, g = game.current, d = drive.current;
      if (d.id !== myVehicle.current) {
        if (d.id && !d.transition) { send({ t: "enter", vehicle: d.id }); myVehicle.current = d.id; }
        else if (!d.id && myVehicle.current) { send({ t: "exit" }); myVehicle.current = null; }
      }
      const v = d.id ? fleet.current.find((f) => f.id === d.id) : null;
      send({
        t: "state", seq: ++seq.current, x: p.x, z: p.z, facing: p.facing, gait: L.gait,
        vehicle: v ? { id: v.id, heading: v.heading, speed: v.speed } : null, room: g.room,
        emote: L.emote && (EMOTE_IDS as readonly string[]).includes(L.emote) ? L.emote : null,
      });
    }, 1000 / TICK_HZ);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- refs are stable
  }, [status]);

  const say = useCallback((text: string) => send({ t: "chat", text }), []);
  const teleport = useCallback((x: number, z: number) => send({ t: "teleport", x, z }), []);
  return { status, session, roster, chat, remotes, me, connect, disconnect, say, teleport };
}

function nameTag(name: string, verified: boolean) {
  const c = document.createElement("canvas");
  const g = c.getContext("2d")!;
  g.font = "bold 34px sans-serif";
  const w = Math.ceil(g.measureText(name).width) + 40 + (verified ? 30 : 0);
  c.width = w; c.height = 60;
  g.font = "bold 34px sans-serif";
  g.fillStyle = "rgba(14,21,48,0.85)"; g.beginPath(); g.roundRect(0, 0, w, 60, 18); g.fill();
  g.fillStyle = "#ffffff"; g.textBaseline = "middle"; g.fillText(name, 20, 32);
  if (verified) { g.fillStyle = "#d99a2b"; g.fillText("✓", w - 36, 32); }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace;
  return { t, aspect: w / 60 };
}

/** Someone else in the session: moved smoothly between server updates, walking, emoting and labelled with their name. */
function RemotePlayer({ id, remotes, myRoom }: { id: string; remotes: RefObject<Map<string, Remote>>; myRoom: RefObject<Game> }) {
  const r0 = remotes.current.get(id)!;
  const outer = useRef<Group>(null);
  const rig = useRef<Rig>(newRig());
  const st = useRef({ stride: 0, blend: IDLE as Blend, last: REST, emoteT: 0, emote: null as string | null, clock: 0 });
  const tag = useMemo(() => nameTag(r0.name, r0.verified), [r0.name, r0.verified]);
  useEffect(() => () => tag.t.dispose(), [tag]);
  useFrame((_, delta) => {
    const r = remotes.current.get(id), o = outer.current;
    if (!r || !o) return;
    const dt = Math.min(delta, 0.1), s = st.current;
    s.clock += dt;
    const ox = r.x, oz = r.z;
    r.x = damp(r.x, r.tx, 10, dt); r.z = damp(r.z, r.tz, 10, dt);
    r.facing += turnBetween(r.facing, r.tf) * Math.min(1, dt * 10);
    const moved = Math.hypot(r.x - ox, r.z - oz);
    s.stride += moved * 3.2;
    s.blend = { move: damp(s.blend.move, moved / dt > 0.3 ? 1 : 0, 8, dt), run: damp(s.blend.run, r.gait === "run" || r.gait === "sprint" ? 1 : 0, 6, dt) };
    // Shown in town, or in the same kind of room as this player (rooms of one kind share a space).
    o.visible = !r.vehicle && (r.room ?? null) === (myRoom.current.room ?? null);
    o.position.set(r.x, 0, r.z);
    o.rotation.y = r.facing;
    let target;
    if (r.emote) {
      if (s.emote !== r.emote) { s.emote = r.emote; s.emoteT = 0; }
      s.emoteT += dt;
      const e = EMOTES.find((x) => x.id === r.emote)!;
      target = emotePose(e.id as EmoteId, e.loop ? s.emoteT : Math.min(s.emoteT, e.length * 0.6), e.length, e.loop);
    } else {
      s.emote = null;
      const a = pose(s.blend, s.stride, s.clock);
      target = { ...REST, legs: [a.leg, -a.leg] as [number, number], shins: [a.knee[0], a.knee[1]] as [number, number], arms: [a.arm, -a.arm] as [number, number], forearms: [a.elbow, a.elbow] as [number, number], lean: a.lean, twist: a.twist, bodyY: a.bob };
    }
    s.last = mixPose(s.last, target, Math.min(1, dt * 12));
    applyPose(rig.current, s.last);
  });
  return (
    <group ref={outer}>
      <Figure avatar={r0.look as never} rig={rig} build={r0.build} />
      <sprite position={[0, 2.25, 0]} scale={[0.4 * tag.aspect, 0.4, 1]}><spriteMaterial map={tag.t} transparent depthWrite={false} /></sprite>
    </group>
  );
}

export function RemotePlayers({ remotes, game, roster, me }: { remotes: RefObject<Map<string, Remote>>; game: RefObject<Game>; roster: NetPlayer[]; me: RefObject<string | null> }) {
  return <>{roster.filter((p) => p.id !== me.current && remotes.current.has(p.id)).map((p) => <RemotePlayer key={`${p.id}${p.name}`} id={p.id} remotes={remotes} myRoom={game} />)}</>;
}

/** Recent chat, and a box to type in (T opens it). */
export function ChatBox({ chat, open, onSend, onClose }: { chat: Chat[]; open: boolean; onSend: (t: string) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const recent = chat.filter((c) => open || now - c.at < 15_000).slice(-6);
  if (!open && !recent.length) return null;
  return (
    <div className="pointer-events-auto absolute bottom-[calc(19rem+env(safe-area-inset-bottom))] left-3 w-[min(22rem,calc(100vw-1.5rem))] space-y-1 sm:bottom-60">
      <ul className="space-y-1" aria-live="polite" aria-label="Chat">
        {recent.map((c, i) => <li key={`${c.at}${i}`} className="rounded-control bg-[#0e1530]/75 px-3 py-1 text-sm text-white backdrop-blur-md"><span className={`font-semibold ${c.mine ? "text-harvest" : "text-[#9ec9ff]"}`}>{c.name}:</span> {c.text}</li>)}
      </ul>
      {open && (
        <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) onSend(text.trim()); setText(""); onClose(); }} className="flex gap-1">
          <label htmlFor="chat-input" className="sr-only">Message</label>
          <input id="chat-input" autoFocus value={text} maxLength={200} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") onClose(); }}
            className="min-h-11 grow rounded-control border border-white/30 bg-[#0e1530]/90 px-3 text-white" placeholder="Say something (be kind)" />
          <button type="submit" className="min-h-11 rounded-control bg-harvest px-4 font-semibold text-ink">Send</button>
        </form>
      )}
    </div>
  );
}

/** The lobby: start a session or join one by its code, see who is in, or learn how to set up a server. */
export function Lobby({ status, session, roster, me, onCreate, onJoin, onLeave, onClose }: {
  status: NetStatus; session: string | null; roster: NetPlayer[]; me: string | null;
  onCreate: () => void; onJoin: (code: string) => void; onLeave: () => void; onClose: () => void;
}) {
  const id = useId();
  const [code, setCode] = useState("");
  const [open, setOpen] = useState<{ code: string; players: number; full: boolean }[] | null>(null);
  useEffect(() => {
    if (!REALTIME_URL) return;
    const http = REALTIME_URL.replace(/^ws/, "http").replace(/\/$/, "");
    fetch(`${http}/sessions`).then((r) => r.json()).then(setOpen, () => setOpen([]));
  }, [session]);
  const btn = "min-h-11 rounded-control px-4 font-semibold";
  return (
    <div role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} className="w-full max-w-lg space-y-4 rounded-panel border border-white/15 bg-[#0e1530]/95 p-5 text-white shadow-2xl backdrop-blur-md">
      <div className="flex items-center justify-between"><h2 id={`${id}-t`} className="text-xl">Multiplayer</h2><button type="button" onClick={onClose} autoFocus className={`${btn} bg-harvest text-ink`}>Close</button></div>
      {status === "not-configured" ? (
        <div className="space-y-2 text-sm text-white/80">
          <p><strong>Multiplayer needs its server, and none is set up for this site yet.</strong> Nothing is faked: other players appear only when the server is running.</p>
          <p>To turn it on: run the server in <code className="rounded bg-white/10 px-1">packages/realtime</code> on a host that keeps WebSocket connections open (for example Render, Railway or Fly.io; Vercel can&apos;t), then set <code className="rounded bg-white/10 px-1">NEXT_PUBLIC_REALTIME_URL</code> to its address (wss://…) in Vercel and redeploy. The README explains each step.</p>
        </div>
      ) : session ? (
        <>
          <p className="text-sm text-white/80">Session code <span className="ml-1 rounded bg-white/15 px-2 py-0.5 font-mono text-lg font-bold tracking-widest text-harvest">{session}</span> · share it so friends can join.</p>
          <ul className="space-y-1">{roster.map((p) => <li key={p.id} className="flex justify-between rounded-control bg-white/5 px-3 py-1.5 text-sm"><span>{p.name}{p.id === me ? " (you)" : ""}{p.verified ? " ✓" : ""}</span><span className="text-white/55">{p.vehicle ? "driving" : p.room ? "indoors" : "in town"}</span></li>)}</ul>
          <p className="text-xs text-white/55">Press T to chat, B for emotes. Moves are checked by the server, so you may be put back if something didn&apos;t add up.</p>
          <button type="button" onClick={onLeave} className={`${btn} border border-white/35`}>Leave session</button>
        </>
      ) : (
        <>
          <p className="text-sm text-white/75">{status === "connecting" ? "Connecting…" : status === "error" ? "Couldn't reach the server. Check your connection and try again." : "Start a new session, or join friends with their code."}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onCreate} disabled={status === "connecting"} className={`${btn} bg-harvest text-ink`}>Start a session</button>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (/^[A-Z0-9]{4,8}$/.test(code)) onJoin(code); }}>
              <label htmlFor={`${id}-c`} className="sr-only">Session code</label>
              <input id={`${id}-c`} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8))} onKeyDown={(e) => e.stopPropagation()} placeholder="CODE"
                className="min-h-11 w-28 rounded-control border border-white/30 bg-white/10 px-3 font-mono uppercase tracking-widest text-white" />
              <button type="submit" disabled={status === "connecting" || code.length < 4} className={`${btn} border border-white/35`}>Join</button>
            </form>
          </div>
          {open && open.length > 0 && <div><p className="mb-1 text-sm font-semibold">Open sessions</p><ul className="space-y-1">{open.map((s) => <li key={s.code} className="flex items-center justify-between rounded-control bg-white/5 px-3 py-1.5 text-sm"><span className="font-mono">{s.code}</span><span className="text-white/60">{s.players} playing</span><button type="button" disabled={s.full} onClick={() => onJoin(s.code)} className="min-h-9 rounded-control border border-white/35 px-3 text-xs font-semibold">{s.full ? "Full" : "Join"}</button></li>)}</ul></div>}
        </>
      )}
    </div>
  );
}
