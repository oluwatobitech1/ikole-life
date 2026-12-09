"use client";
// Everything 3D is imported from here, and this file is downloaded only when someone enters the world.
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Canvas } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { SPAWN, whereAmI, type Avatar, type RoomId } from "@ikole/shared";
import { Button } from "@/components/ui";
import { Cars } from "./car";
import { Coach } from "./coach";
import { loadControls, markTutorial, saveControls, tutorialSeen, type ControlSettings } from "./controls-settings";
import { newCars, newGame, type Prompt } from "./game";
import { useInput } from "./input";
import { Interior } from "./interior";
import { People } from "./people";
import { ControlsMenu } from "./menu";
import { Joystick } from "./joystick";
import { loadKit, type Kit } from "./kit";
import { Player, type Position } from "./player";
import { detectQuality, lower, saveChoice, SETTINGS, thisDevice, type Quality, type QualityChoice } from "./quality";
import { QualitySelect } from "./quality-select";
import { Scenery } from "./scenery";

type Load = { state: "loading"; progress: number | null } | { state: "ready"; kit: Kit } | { state: "error" };

class SceneBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.error("World failed", error); this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

const HELPED = "ikole:world-help";
const seenHelp = () => { try { return localStorage.getItem(HELPED) === "1"; } catch { return false; } };

function Panel({ title, children }: { title: string; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Next frame: the overlay is attached to the page only after this effect runs.
  useEffect(() => { const id = requestAnimationFrame(() => heading.current?.focus()); return () => cancelAnimationFrame(id); }, []);
  return (
    <div className="absolute inset-0 z-10 flex overflow-y-auto bg-black/45 p-4">
      {/* m-auto centres short panels and still lets tall ones scroll from the top on small screens. */}
      <div role="dialog" aria-modal="true" aria-label={title} className="m-auto w-full max-w-sm space-y-4 rounded-panel bg-surface p-5 text-ink">
        <h2 ref={heading} tabIndex={-1}>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export default function WorldApp({ avatar, name, initialChoice, onLeave }: { avatar: Avatar; name: string; initialChoice: QualityChoice; onLeave: () => void }) {
  const [load, setLoad] = useState<Load>({ state: "loading", progress: 0 });
  const [attempt, setAttempt] = useState(0);
  const [crashed, setCrashed] = useState(false);
  const [menu, setMenu] = useState(() => !seenHelp());
  const [choice, setChoice] = useState<QualityChoice>(initialChoice);
  const [settings, setSettings] = useState<ControlSettings>(loadControls);
  const [coach, setCoach] = useState(() => !tutorialSeen());
  const [auto, setAuto] = useState<Quality>(() => detectQuality(thisDevice()));
  const [touch] = useState(() => matchMedia("(any-pointer: coarse)").matches);
  const [antialias] = useState(() => (choice === "auto" ? auto : choice) !== "low");
  const [overlay] = useState(() => Object.assign(document.createElement("div"), { id: "world-root" }));
  const position = useRef<Position>({ ...SPAWN, facing: Math.PI });
  const quality = choice === "auto" ? auto : choice;
  const game = useRef(newGame());
  const cars = useRef(newCars());
  const [room, setRoom] = useState<{ id: RoomId; name: string } | null>(null);
  const [prompt, setPrompt] = useState<Prompt>(null);
  const onRoom = useCallback((id: RoomId | null, name: string) => setRoom(id ? { id, name } : null), []);
  const [status, setStatus] = useState("");
  // The neighbourhood and street the player is on, shown at the top. Checked twice a second.
  const [where, setWhere] = useState(() => whereAmI(SPAWN.x, SPAWN.z));
  useEffect(() => {
    const id = setInterval(() => {
      const next = whereAmI(position.current.x, position.current.z);
      setWhere((old) => (old.area === next.area && old.street === next.street ? old : next));
      // A line about what the person is doing: speed while driving, how to stop dancing.
      const g = game.current;
      const driven = g.carId === null ? null : cars.current.find((c) => c.id === g.carId);
      const line = g.mode === "drive" && driven ? `Driving · ${Math.round(Math.abs(driven.speed) * 3.6)} km/h` : g.dancing ? "Dancing · move or press G to stop" : g.mode === "sit" ? "Sitting · move or press F to stand" : "";
      setStatus((old) => (old === line ? old : line));
    }, 500);
    return () => clearInterval(id);
  }, []);

  const closeMenu = useCallback(() => {
    try { localStorage.setItem(HELPED, "1"); } catch { /* shown again next time */ }
    setMenu(false);
  }, []);
  const ready = load.state === "ready" && !crashed;
  // Escape and the Menu button do nothing while loading or after a failure: those panels have their own buttons.
  const toggleMenu = useCallback(() => { if (ready) setMenu((m) => !m); }, [ready]);
  const lastStep = useRef(0);
  const opened = useRef(0);
  useEffect(() => { opened.current = performance.now(); }, [attempt]);
  // Ignore the first seconds (shader compilation) and allow one step down every few seconds.
  const decline = useCallback(() => {
    const now = performance.now();
    if (now - opened.current < 4000 || now - lastStep.current < 6000) return;
    lastStep.current = now;
    setAuto(lower);
  }, []);
  const { input, look, resetTutorial } = useInput(menu || load.state !== "ready" || crashed, toggleMenu, settings);
  const finishCoach = useCallback(() => { markTutorial(true); setCoach(false); }, []);
  const replay = () => { markTutorial(false); resetTutorial(); setCoach(true); setMenu(false); };
  const changeSettings = (s: ControlSettings) => { setSettings(s); saveControls(s); };
  const firstVisit = !seenHelp();

  // Cover the page, and take the rest of it out of keyboard and screen reader reach.
  useEffect(() => {
    document.body.appendChild(overlay);
    const others = [...document.body.children].filter((el): el is HTMLElement => el !== overlay && el instanceof HTMLElement && !el.inert);
    others.forEach((el) => { el.inert = true; });
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      others.forEach((el) => { el.inert = false; });
      document.body.style.overflow = overflow;
      overlay.remove();
    };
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

  return createPortal(
    <div className="fixed inset-0 z-50 h-dvh w-full overflow-hidden bg-indigo-soft select-none">
      {load.state === "ready" && !crashed && (
        <div className="absolute inset-0 touch-none" {...look}>
          <SceneBoundary key={attempt} onError={() => setCrashed(true)}>
            <Canvas
              shadows="percentage" dpr={[1, SETTINGS[quality].maxDpr]} gl={{ antialias, powerPreference: "high-performance" }}
              camera={{ fov: 52, near: 0.1, far: 600, position: [SPAWN.x, 4, SPAWN.z + 7] }}
              aria-label={`3D view of the town of Ikole. You are ${name}.`} role="img"
              onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", (e) => {
                // A canvas already removed by Restart loses its context a moment later: ignore that.
                if (!gl.domElement.isConnected) return;
                e.preventDefault();
                setCrashed(true);
              })}
            >
              {choice === "auto" && <PerformanceMonitor onDecline={decline} />}
              {/* In a room the town is hidden, so nothing outside is drawn. */}
              <group visible={!room}>
                <Scenery kit={load.kit} quality={quality} position={position} />
                <Cars cars={cars} position={position} />
                {!room && <People position={position} crowd={SETTINGS[quality].crowd} />}
              </group>
              {room && <Interior room={room.id} />}
              <Player avatar={avatar} input={input} position={position} game={game} cars={cars} onRoom={onRoom} onPrompt={setPrompt} />
            </Canvas>
          </SceneBoundary>
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <div className="pointer-events-auto rounded-control bg-surface"><Button variant="secondary" onClick={onLeave}>Leave</Button></div>
        <p className="order-last basis-full rounded-control bg-surface/90 px-3 py-1 text-center text-sm text-ink min-[480px]:order-none min-[480px]:basis-auto"><strong>{room ? `Inside ${room.name}` : `${where.area}${where.street ? ` · ${where.street}` : ""}`}</strong>{status && <><br />{status}</>}<br />Prototype town: map layout, placeholder art<br />Townspeople are computer-controlled: other players can&apos;t see you yet</p>
        <div className="pointer-events-auto"><Button onClick={toggleMenu} aria-expanded={menu}>Menu</Button></div>
      </div>
      {ready && !menu && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[calc(10.5rem+env(safe-area-inset-bottom))] flex justify-center min-[900px]:bottom-24">
          {prompt && (
            <button
              type="button" data-testid="action-button"
              onClick={() => { input.current.pressed.add("KeyF"); }}
              className="pointer-events-auto min-h-12 rounded-full bg-indigo px-6 py-3 text-base font-semibold text-white shadow-lg ring-2 ring-white/80 active:scale-95"
            >{touch ? "" : "F · "}{prompt.text}</button>
          )}
        </div>
      )}
      {touch && ready && !menu && (
        <button
          type="button" data-testid="dance-button" onClick={() => { input.current.pressed.add("KeyG"); }}
          className={`absolute bottom-[calc(1.5rem+env(safe-area-inset-bottom))] ${settings.padSide === "right" ? "left-6" : "right-6"} size-16 rounded-full bg-black/40 text-sm font-semibold text-white ring-2 ring-white/70 active:scale-95`}
        >Dance</button>
      )}
      {touch && ready && !menu && <Joystick input={input} side={settings.padSide} />}
      {coach && ready && !menu && <Coach input={input} touch={touch} onFinish={finishCoach} />}

      {load.state === "loading" && (
        <Panel title="Loading the area">
          <progress className="w-full accent-indigo" aria-label="Loading" max={1} value={load.progress ?? undefined} />
          <p role="status">{load.progress === null ? "Downloading…" : `${Math.round(load.progress * 100)}%`}</p>
          {leave}
        </Panel>
      )}
      {load.state === "error" && (
        <Panel title="The area didn't load">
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
      {menu && ready && (
        <Panel title={firstVisit ? "How to get around" : "Controls and settings"}>
          <ControlsMenu
            settings={settings} onSettings={changeSettings} choice={choice} auto={auto}
            onChoice={(v) => { setChoice(v); saveChoice(v); }} onReplay={replay}
            onClose={closeMenu} closeLabel={firstVisit ? "Start walking" : "Back to the world"} leave={leave}
          />
        </Panel>
      )}
    </div>,
    overlay,
  );
}
