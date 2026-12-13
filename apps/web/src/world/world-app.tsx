"use client";
/* eslint-disable react-hooks/immutability -- the game's live state (position, input, vehicles) lives in refs written by event handlers and read by the 3D loop; re-rendering for it would be the bug. */
// Everything 3D is imported from here, and this file is downloaded only when someone enters the world.
// It joins the pieces: the 3D scene, the player and vehicles, traffic and people, the HUD, menus, search, map and sound.
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Canvas, useFrame } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import {
  LANDMARKS, ROADS, SPAWN, VEHICLE_SPAWNS, distanceToLine, findRoute, formatNaira, nearestPointOn, newFleet, newTraffic, streetAt, vehicleColliders,
  type Build, type Landmark, type Look, type Pt, type Route,
} from "@ikole/shared";
import { Button } from "@/components/ui";
import { Headlight } from "./atmosphere";
import { GameAudio, saveSound, soundWanted } from "./audio";
import { Coach } from "./coach";
import { loadControls, markTutorial, saveControls, tutorialSeen, type ControlSettings } from "./controls-settings";
import { env, loadEnv, saveEnv, type EnvSettings, type GameMode } from "./env";
import { Hud, HudButton, Icon, type Destination } from "./hud";
import { useInput } from "./input";
import { Joystick } from "./joystick";
import { loadKit, type Kit } from "./kit";
import { newLive, type Fx, type Live } from "./live";
import { TownMap, type MapMarks } from "./minimap";
import { PauseMenu } from "./pause-menu";
import { People, type Mover } from "./people";
import { Phone } from "./phone";
import { PhoneApps } from "./phone-apps";
import { Player, type Drive, type Position, type Rules } from "./player";
import { detectQuality, lower, saveChoice, SETTINGS, thisDevice, type Quality, type QualityChoice } from "./quality";
import { QualitySelect } from "./quality-select";
import { RouteLine, TrafficLights, TrafficSim } from "./roads-view";
import { Scenery } from "./scenery";
import { SearchPanel, type Pick } from "./search-panel";
import { TitleScreen } from "./title-screen";
import { TouchControls } from "./touch-controls";
import { VehicleLighting, Vehicles } from "./vehicle-models";
import { useWallet } from "./wallet-store";

type Load = { state: "loading"; progress: number | null } | { state: "ready"; kit: Kit } | { state: "error" };
type PanelId = "pause" | "search" | "map" | "phone" | null;

class SceneBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.error("World failed", error); this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

const MODE_KEY = "ikole:mode";
const savedMode = (): GameMode => { try { const m = localStorage.getItem(MODE_KEY); return m === "drive" || m === "discovery" || m === "walk" || m === "navigate" ? m : "free"; } catch { return "free"; } };
const saveMode = (m: GameMode) => { try { localStorage.setItem(MODE_KEY, m); } catch { /* this visit only */ } };
const SPAWNED = new Map(VEHICLE_SPAWNS.map((v) => [v.id, v]));

/** The nearest point on any road to (x, z), the road's direction there and its width. */
function roadSpot(x: number, z: number) {
  let best = { d: Infinity, x, z, dir: [0, 1] as [number, number], width: 6 };
  for (const r of ROADS) {
    const near = distanceToLine(x, z, r.points);
    if (near.d < best.d) {
      let dir: [number, number] = [0, 1], segBest = Infinity;
      for (let i = 0; i + 1 < r.points.length; i++) {
        const [a, b] = [r.points[i], r.points[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const t = distanceToLine(x, z, [a, b]).d;
        if (t < segBest) { segBest = t; dir = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]; }
      }
      best = { d: near.d, x: near.x, z: near.z, dir, width: r.width };
    }
  }
  return best;
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { const id = requestAnimationFrame(() => heading.current?.focus()); return () => cancelAnimationFrame(id); }, []);
  return (
    <div className="absolute inset-0 z-30 flex overflow-y-auto bg-[#070b1a]/80 p-4">
      <div role="dialog" aria-modal="true" aria-label={title} className="m-auto w-full max-w-sm space-y-4 rounded-panel bg-surface p-5 text-ink">
        <h2 ref={heading} tabIndex={-1}>{title}</h2>
        {children}
      </div>
    </div>
  );
}

/** Runs a function every frame inside the 3D scene. */
function EachFrame({ run }: { run: (dt: number) => void }) { useFrame((_, dt) => run(dt)); return null; }

export default function WorldApp({ avatar, build, name, initialChoice, onLeave }: { avatar: Look; build?: Build; name: string; initialChoice: QualityChoice; onLeave: () => void }) {
  const [load, setLoad] = useState<Load>({ state: "loading", progress: 0 });
  const [attempt, setAttempt] = useState(0);
  const [crashed, setCrashed] = useState(false);
  const [started, setStarted] = useState(false);
  const [panel, setPanel] = useState<PanelId>(null);
  const [searchTab, setSearchTab] = useState<"streets" | "places">("streets");
  const [mode, setMode] = useState<GameMode>(savedMode);
  const [choice, setChoice] = useState<QualityChoice>(initialChoice);
  const [settings, setSettings] = useState<ControlSettings>(loadControls);
  const [envSettings, setEnvSettings] = useState<EnvSettings>(() => { const e = loadEnv(); env.settings = e; return e; });
  const [coach, setCoach] = useState(() => !tutorialSeen());
  const [fullscreen, setFullscreen] = useState(false);
  const [canFullscreen] = useState(() => typeof document !== "undefined" && !!document.fullscreenEnabled);
  const [auto, setAuto] = useState<Quality>(() => detectQuality(thisDevice()));
  const [touch] = useState(() => matchMedia("(any-pointer: coarse)").matches);
  const quality = choice === "auto" ? auto : choice;
  const [antialias] = useState(() => (choice === "auto" ? auto : choice) !== "low");
  const [overlay] = useState(() => Object.assign(document.createElement("div"), { id: "world-root" }));

  // ---- The game's live state, kept in refs so the 3D loop never waits on React ----
  const position = useRef<Position>({ ...SPAWN, facing: Math.PI });
  const fleet = useRef(newFleet());
  const [traffic] = useState(() => ({ current: newTraffic(quality === "low" ? 7 : quality === "high" ? 16 : 11) }));
  const drive = useRef<Drive>({ id: null, transition: null });
  const live = useRef<Live>(newLive());
  const crowd = useRef<{ x: number; z: number }[]>([]);
  const movers = useRef<Mover[]>([]);
  const rules = useRef<Rules>({ canDrive: mode !== "walk" });
  const marks = useRef<MapMarks>({ route: null, dest: null, highlight: null });
  const { wallet, apply } = useWallet();
  const [prompt, setPrompt] = useState<string | null>(null);
  const [driving, setDriving] = useState(false);

  // ---- Sound ----
  const [sound, setSound] = useState(soundWanted);
  const audio = useRef<GameAudio | null>(null);
  const fx = useRef<Fx>({
    footstep: () => audio.current?.footstep(), engine: (l, t) => audio.current?.engine(l, t), horn: (on) => audio.current?.horn(on),
    skid: (l) => audio.current?.skid(l), impact: (s) => audio.current?.impact(s), door: () => audio.current?.door(), jump: () => audio.current?.jump(),
  });
  useEffect(() => {
    const a = new GameAudio();
    a.setOn(soundWanted());
    a.setLevels(env.settings.music, env.settings.sfx);
    audio.current = a;
    // Browsers only allow sound after a click or key press.
    const begin = () => a.start();
    window.addEventListener("pointerdown", begin);
    window.addEventListener("keydown", begin);
    return () => { window.removeEventListener("pointerdown", begin); window.removeEventListener("keydown", begin); a.stop(); audio.current = null; };
  }, []);
  const changeSound = (on: boolean) => { setSound(on); saveSound(on); audio.current?.setOn(on); audio.current?.start(); };
  useEffect(() => {
    // The town's own sounds: rain, wind, birds or crickets, and the hum of nearby traffic.
    const id = setInterval(() => {
      const p = position.current;
      const near = traffic.current.filter((t) => Math.hypot(t.x - p.x, t.z - p.z) < 70).length;
      audio.current?.ambient({ rain: env.rain, night: env.night, traffic: Math.min(1, near / 5), wind: Math.min(1, Math.abs(live.current.speed) / 18 + env.rain * 0.4) });
    }, 250);
    return () => clearInterval(id);
  }, [traffic]);
  const changeEnv = (s: EnvSettings) => { setEnvSettings(s); env.settings = s; saveEnv(s); audio.current?.setLevels(s.music, s.sfx); };

  // ---- Panels, keys and quality ----
  const [note, setNote] = useState<string | null>(null);
  const [highlighted, setHighlighted] = useState(false);
  const ready = load.state === "ready" && !crashed;
  const toggle = useCallback((p: Exclude<PanelId, null>) => setPanel((now) => (now === p ? null : p)), []);
  const onEscape = useCallback(() => { if (ready && started) setPanel((now) => (now ? null : "pause")); }, [ready, started]);
  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen?.();
    else void document.documentElement.requestFullscreen?.().catch(() => setNote("This browser would not go full screen."));
  }, []);
  useEffect(() => { const f = () => setFullscreen(!!document.fullscreenElement); document.addEventListener("fullscreenchange", f); return () => document.removeEventListener("fullscreenchange", f); }, []);
  const onUiKey = useCallback((code: string) => {
    if (!ready || !started) return;
    if (code === "KeyM") toggle("map");
    else if (code === "KeyN") { setSearchTab("streets"); toggle("search"); }
    else if (code === "KeyP") setPanel((now) => (now === "pause" ? null : now ? now : "pause"));
    else if (code === "KeyL") toggleFullscreen();
  }, [ready, started, toggle, toggleFullscreen]);
  const paused = !ready || !started || panel !== null;
  const { input, look, resetTutorial } = useInput(paused, onEscape, settings, onUiKey);
  const lastStep = useRef(0);
  const opened = useRef(0);
  useEffect(() => { opened.current = performance.now(); }, [attempt]);
  const decline = useCallback(() => {
    const now = performance.now();
    if (now - opened.current < 4000 || now - lastStep.current < 6000) return;
    lastStep.current = now;
    setAuto(lower);
  }, []);
  const finishCoach = useCallback(() => { markTutorial(true); setCoach(false); }, []);

  // ---- Navigation ----
  const [dest, setDest] = useState<Destination | null>(null);
  const [route, setRoute] = useState<Pt[] | null>(null);
  useEffect(() => {
    if (!dest) { marks.current = { ...marks.current, route: null, dest: null }; return; }
    const tick = () => {
      const p = position.current;
      if (Math.hypot(p.x - dest.x, p.z - dest.z) < 14) { setNote(`You have arrived: ${dest.name}.`); setDest(null); return; }
      const r = findRoute(p, dest);
      if (!r) { setNote(`There is no road route to ${dest.name} in the game network.`); setDest(null); return; }
      setRoute(r.points);
      marks.current = { ...marks.current, route: r.points, dest: { x: dest.x, z: dest.z } };
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [dest]);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 6000); return () => clearTimeout(t); }, [note]);

  const target = (p: Pick): Destination | null => {
    const me = position.current;
    if (p.kind === "street") {
      const at = nearestPointOn(p.street, me.x, me.z);
      return at && { name: p.street.name, ...at, kind: "street" };
    }
    const spot = roadSpot(p.place.x, p.place.z);
    return { name: p.place.name, x: spot.x, z: spot.z, kind: "place" };
  };
  const guide = (p: Pick) => { const d = target(p); if (d) { setDest(d); setNote(null); setPanel(null); } };
  /** Moves the player (and the vehicle they are driving) straight to a place on the road network. */
  const teleport = (x: number, z: number) => {
    const spot = roadSpot(x, z), pos = position.current, d = drive.current;
    const heading = Math.atan2(spot.dir[0], spot.dir[1]);
    const v = d.id ? fleet.current.find((f) => f.id === d.id) : null;
    if (v) {
      // On the right-hand side of the road, facing along it.
      v.x = spot.x - spot.dir[1] * Math.min(1.8, spot.width / 4); v.z = spot.z + spot.dir[0] * Math.min(1.8, spot.width / 4);
      v.heading = heading; v.speed = 0; v.steer = 0;
      pos.x = v.x; pos.z = v.z; pos.facing = heading;
    } else {
      const side = spot.width / 2 + (spot.width >= 6 ? 1 : 0.6);
      pos.x = spot.x - spot.dir[1] * side; pos.z = spot.z + spot.dir[0] * side; pos.facing = heading;
    }
    input.current.yaw = heading + Math.PI;
    input.current.recentre = null;
  };
  const go = (p: Pick) => {
    const at = p.kind === "street" ? (() => { const g = p.street.geometry!; return { x: g[Math.floor(g.length / 2)][0], z: g[Math.floor(g.length / 2)][1] }; })() : p.place;
    teleport(at.x, at.z);
    setNote(`You are now at ${p.kind === "street" ? p.street.name : p.place.name}.`);
    setPanel(null);
  };
  const show = (p: Pick) => {
    marks.current = { ...marks.current, highlight: p.kind === "street" ? p.street.geometry : [[p.place.x - 6, p.place.z], [p.place.x + 6, p.place.z]] };
    setHighlighted(true);
    setPanel("map");
  };
  const pickOnMap = (x: number, z: number) => {
    const spot = roadSpot(x, z);
    if (spot.d > 40) { setNote("Pick a spot on or near a road."); return; }
    const street = streetAt(spot.x, spot.z);
    setDest({ name: street?.name ?? "Pinned spot", x: spot.x, z: spot.z, kind: "point" });
    setPanel(null);
  };

  // ---- Modes ----
  const getOut = () => { const v = drive.current.id ? fleet.current.find((f) => f.id === drive.current.id) : null; if (v) { v.speed = 0; v.braking = false; } drive.current = { id: null, transition: null }; };
  const applyMode = (m: GameMode, first: boolean) => {
    setMode(m); saveMode(m);
    rules.current.canDrive = m !== "walk";
    if (m === "walk") getOut();
    if (m === "drive" && !drive.current.id) {
      // Into the nearest vehicle, ready to go.
      const p = position.current;
      const v = [...fleet.current].filter((f) => f.type === "saloon" || f.type === "suv").sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      if (v) { drive.current = { id: v.id, transition: null }; p.x = v.x; p.z = v.z; p.facing = v.heading; input.current.yaw = v.heading + Math.PI; }
    }
    if (m === "discovery") { setSearchTab("streets"); setPanel("search"); }
    else if (m === "navigate") { setSearchTab("places"); setPanel("search"); }
    else setPanel(null);
    if (first) setStarted(true);
  };
  const respawn = () => {
    getOut();
    Object.assign(position.current, { ...SPAWN, facing: Math.PI });
    input.current.yaw = 0; input.current.recentre = null;
    setPanel(null);
    setNote("Back at the start.");
  };

  // A few times a second, copy what the HUD's buttons need from the game loop.
  useEffect(() => {
    const id = setInterval(() => {
      setPrompt((old) => (old === live.current.prompt ? old : live.current.prompt));
      setDriving(!!live.current.vehicleId);
    }, 150);
    return () => clearInterval(id);
  }, []);

  // What traffic must not drive into, and which vehicles people should wait for.
  const [others] = useState(() => () => {
    const out: { x: number; z: number; r?: number }[] = [];
    const p = position.current, d = drive.current;
    if (!d.id) out.push({ x: p.x, z: p.z, r: 0.45 });
    for (const v of fleet.current) {
      const s = SPAWNED.get(v.id);
      if (v.id === d.id || (s && Math.hypot(v.x - s.x, v.z - s.z) > 2)) for (const c of vehicleColliders(v)) out.push({ x: c.x, z: c.z, r: "radius" in c ? c.radius : 1 });
    }
    for (const c of crowd.current) out.push({ x: c.x, z: c.z, r: 0.35 });
    return out;
  });
  const [syncMovers] = useState(() => () => {
    const p = position.current, list: Mover[] = [];
    const v = drive.current.id ? fleet.current.find((f) => f.id === drive.current.id) : null;
    if (v) list.push(v);
    for (const t of traffic.current) if (Math.abs(t.x - p.x) < 90 && Math.abs(t.z - p.z) < 90) list.push(t);
    movers.current = list;
  });

  // Cover the page, and take the rest of it out of keyboard and screen reader reach.
  useEffect(() => {
    document.body.appendChild(overlay);
    const rest = [...document.body.children].filter((el): el is HTMLElement => el !== overlay && el instanceof HTMLElement && !el.inert);
    rest.forEach((el) => { el.inert = true; });
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { rest.forEach((el) => { el.inert = false; }); document.body.style.overflow = overflow; overlay.remove(); };
  }, [overlay]);

  useEffect(() => {
    const abort = new AbortController();
    loadKit((progress) => { if (!abort.signal.aborted) setLoad({ state: "loading", progress }); }, abort.signal).then(
      (kit) => { if (!abort.signal.aborted) setLoad({ state: "ready", kit }); },
      (e) => { if (!abort.signal.aborted) { console.error("World assets failed", e); setLoad({ state: "error" }); } },
    );
    return () => abort.abort();
  }, [attempt]);

  const retry = () => { setCrashed(false); setLoad({ state: "loading", progress: 0 }); setAttempt((a) => a + 1); };
  const leave = <Button variant="secondary" onClick={onLeave}>Leave the world</Button>;
  const playing = ready && started;
  const phoneDest: Landmark | null = dest ? { name: dest.name, x: dest.x, z: dest.z, height: 0 } : null;
  const phoneRoute: Route | null = dest && route ? { points: route, length: 0 } : null;

  return createPortal(
    <div className="fixed inset-0 z-50 h-dvh w-full overflow-hidden bg-[#070b1a] select-none">
      {ready && (
        <div className="absolute inset-0 touch-none" {...look}>
          <SceneBoundary key={attempt} onError={() => setCrashed(true)}>
            <Canvas
              shadows="percentage" dpr={[1, SETTINGS[quality].maxDpr]} gl={{ antialias, powerPreference: "high-performance" }}
              camera={{ fov: 52, near: 0.1, far: 650, position: [SPAWN.x, 4, SPAWN.z + 7] }}
              aria-label={`3D view of the town of Ikole-Ekiti. You are ${name}.`} role="img"
              onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", (e) => {
                if (!gl.domElement.isConnected) return;
                e.preventDefault();
                setCrashed(true);
              })}
            >
              {choice === "auto" && <PerformanceMonitor onDecline={decline} />}
              <Scenery kit={load.kit} quality={quality} position={position} />
              <VehicleLighting />
              <Vehicles fleet={fleet} />
              <Vehicles fleet={traffic} />
              {quality !== "low" && <Headlight fleet={fleet} driven={drive} />}
              <EachFrame run={syncMovers} />
              <TrafficSim traffic={traffic} others={others} />
              <TrafficLights />
              <People position={position} limit={quality === "low" ? 10 : quality === "high" ? 26 : 18} crowd={crowd} movers={movers} />
              <RouteLine points={dest ? route : null} />
              <Player avatar={avatar} build={build} input={input} position={position} fleet={fleet} traffic={traffic} crowd={crowd} drive={drive} live={live} rules={rules} fx={fx} />
            </Canvas>
          </SceneBoundary>
        </div>
      )}

      {playing && (
        <div className="pointer-events-none absolute inset-0">
          <Hud position={position} live={live} traffic={traffic} marks={marks} dest={dest} route={dest ? route : null} touch={touch} onStopNav={() => setDest(null)} onOpenMap={() => setPanel("map")} />
          <div className="absolute left-3 top-[calc(0.75rem+env(safe-area-inset-top))] flex gap-2 max-sm:hidden">
            <div className="pointer-events-auto rounded-panel bg-[#0e1530]/70 px-3 py-1.5 text-white backdrop-blur-md">
              <p className="font-display text-sm font-extrabold tracking-wide">IKOLE <span className="text-harvest">3D</span></p>
              <p className="text-[11px] text-white/70">{formatNaira(wallet.balance)}</p>
            </div>
          </div>
          <div className="absolute right-3 top-[calc(0.75rem+env(safe-area-inset-top))] flex max-w-[60vw] flex-wrap justify-end gap-1.5 max-sm:left-3 max-sm:max-w-none max-sm:justify-between">
            <HudButton label="Search streets" keyHint="N" onClick={() => { setSearchTab("streets"); setPanel("search"); }}>{Icon.search}</HudButton>
            <HudButton label="Town map" keyHint="M" onClick={() => setPanel("map")}>{Icon.map}</HudButton>
            <HudButton label={env.camera === "first" ? "Switch to third person" : "Switch to first person"} keyHint="C" onClick={() => input.current.keys.add("KeyC")}>{Icon.camera}</HudButton>
            <HudButton label={sound ? "Sound off" : "Sound on"} onClick={() => changeSound(!sound)} pressed={sound}>{sound ? Icon.soundOn : Icon.soundOff}</HudButton>
            {canFullscreen && <HudButton label={fullscreen ? "Leave full screen" : "Full screen"} keyHint="L" onClick={toggleFullscreen}>{fullscreen ? Icon.exitFull : Icon.full}</HudButton>}
            <HudButton label="Phone" onClick={() => setPanel("phone")}>{Icon.phone}</HudButton>
            <HudButton label="Pause and settings" keyHint="Esc" onClick={() => setPanel("pause")}>{Icon.pause}</HudButton>
          </div>
          {note && !panel && (
            <div className="absolute inset-x-0 top-[calc(7.5rem+env(safe-area-inset-top))] flex justify-center px-4">
              <p role="status" className="rounded-panel bg-[#0e1530]/85 px-4 py-2 text-sm font-semibold text-white shadow-lg backdrop-blur-md">{note}</p>
            </div>
          )}
          {prompt && !panel && (
            <div className={`absolute inset-x-0 flex justify-center px-4 ${touch ? "bottom-[calc(10.5rem+env(safe-area-inset-bottom))]" : "bottom-32"}`}>
              <button type="button" onClick={() => input.current.keys.add("KeyE")} className="pointer-events-auto min-h-12 rounded-full border-2 border-harvest bg-[#0e1530]/85 px-6 font-display font-bold text-white shadow-xl backdrop-blur-md hover:bg-[#26347a]">
                {touch ? prompt.replace(" (E)", "") : prompt}
              </button>
            </div>
          )}
          {touch && !panel && <TouchControls input={input} driving={driving} side={settings.padSide} />}
        </div>
      )}
      {touch && playing && !panel && <Joystick input={input} side={settings.padSide} />}
      {coach && playing && !panel && <Coach input={input} touch={touch} onFinish={finishCoach} />}

      {ready && !started && <TitleScreen name={name} initial={mode} onStart={(m) => applyMode(m, true)} />}

      {playing && panel === "pause" && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-[#070b1a]/60 p-4">
          <PauseMenu
            mode={mode} onMode={(m) => applyMode(m, false)} envSettings={envSettings} onEnv={changeEnv} sound={sound} onSound={changeSound}
            controls={settings} onControls={(s) => { setSettings(s); saveControls(s); }}
            choice={choice} auto={auto} onChoice={(v) => { setChoice(v); saveChoice(v); }}
            onResume={() => setPanel(null)} onRespawn={respawn} onSearch={() => { setSearchTab("streets"); setPanel("search"); }} onMap={() => setPanel("map")}
            onTutorial={() => { markTutorial(false); resetTutorial(); setCoach(true); setPanel(null); }} onLeave={onLeave}
          />
        </div>
      )}
      {playing && panel === "search" && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-[#070b1a]/55 p-4">
          <SearchPanel initialTab={searchTab} onGuide={guide} onGo={go} onShow={show} onClose={() => setPanel(null)} />
        </div>
      )}
      {playing && panel === "map" && (
        <div className="absolute inset-0 z-30 flex flex-col gap-3 bg-[#070b1a]/85 p-3 pt-[calc(0.75rem+env(safe-area-inset-top))] text-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl">Town map</h2>
              <p className="text-xs text-white/70">Game map at about 1:5 scale. Neighbourhood names are placeholder positions. Click a road to be guided there.</p>
            </div>
            <div className="flex gap-2">
              {highlighted && <button type="button" className="min-h-11 rounded-control border border-white/35 px-4 font-semibold" onClick={() => { marks.current = { ...marks.current, highlight: null }; setHighlighted(false); }}>Clear highlight</button>}
              <button type="button" autoFocus className="min-h-11 rounded-control bg-harvest px-5 font-semibold text-ink" onClick={() => setPanel(null)}>Close</button>
            </div>
          </div>
          <div className="min-h-0 grow"><TownMap position={position} live={live} marks={marks} onPick={pickOnMap} /></div>
        </div>
      )}
      {playing && panel === "phone" && (
        <Phone title="Phone" onClose={() => setPanel(null)}>
          <PhoneApps wallet={wallet} apply={apply} nav={{
            position, dest: phoneDest, route: phoneRoute,
            onGo: (d) => { const spot = roadSpot(d.x, d.z); setDest({ name: d.name, x: spot.x, z: spot.z, kind: "place" }); setPanel(null); },
            onStop: () => setDest(null),
          }} />
        </Phone>
      )}

      {load.state === "loading" && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-5 bg-[radial-gradient(ellipse_at_center,#1a255c_0%,#070b1a_70%)] p-6 text-center text-white">
          <p className="text-xs font-bold uppercase tracking-[0.35em] text-harvest">Loading the town</p>
          <h2 className="font-display text-5xl font-extrabold">IKOLE <span className="text-harvest">3D</span></h2>
          <div className="h-2 w-64 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Loading" aria-valuemin={0} aria-valuemax={100} aria-valuenow={load.progress === null ? undefined : Math.round(load.progress * 100)}>
            <div className="h-full rounded-full bg-harvest transition-[width]" style={{ width: `${Math.round((load.progress ?? 0.5) * 100)}%` }} />
          </div>
          <p role="status" className="text-sm text-white/70">{load.progress === null ? "Downloading…" : `${Math.round(load.progress * 100)}%`} · Laying out {ROADS.length} roads and {LANDMARKS.length} named places</p>
          <div className="pointer-events-auto">{leave}</div>
        </div>
      )}
      {load.state === "error" && (
        <Panel title="The town didn't load">
          <p role="alert">Check your connection, then try again.</p>
          <div className="flex flex-wrap gap-3"><Button onClick={retry}>Try again</Button>{leave}</div>
        </Panel>
      )}
      {crashed && (
        <Panel title="The 3D view stopped">
          <p role="alert">Your device may be short of graphics memory. Close other tabs and restart, or choose low quality.</p>
          <QualitySelect value={choice} onChange={(v) => { setChoice(v); saveChoice(v); }} />
          <div className="flex flex-wrap gap-3"><Button onClick={retry}>Restart</Button>{leave}</div>
        </Panel>
      )}
    </div>,
    overlay,
  );
}
