"use client";
// Everything 3D is imported from here, and this file is downloaded only when someone enters the world.
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Canvas } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { SPAWN, whereAmI, type Avatar } from "@ikole/shared";
import { Button } from "@/components/ui";
import { Coach } from "./coach";
import { loadControls, markTutorial, saveControls, tutorialSeen, type ControlSettings } from "./controls-settings";
import { useInput } from "./input";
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
  // The neighbourhood and street the player is on, shown at the top. Checked twice a second.
  const [where, setWhere] = useState(() => whereAmI(SPAWN.x, SPAWN.z));
  useEffect(() => {
    const id = setInterval(() => {
      const next = whereAmI(position.current.x, position.current.z);
      setWhere((old) => (old.area === next.area && old.street === next.street ? old : next));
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
              <Scenery kit={load.kit} quality={quality} position={position} />
              <Player avatar={avatar} input={input} position={position} />
            </Canvas>
          </SceneBoundary>
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <div className="pointer-events-auto rounded-control bg-surface"><Button variant="secondary" onClick={onLeave}>Leave</Button></div>
        <p className="order-last basis-full rounded-control bg-surface/90 px-3 py-1 text-center text-sm text-ink min-[480px]:order-none min-[480px]:basis-auto"><strong>{where.area}{where.street ? ` · ${where.street}` : ""}</strong><br />Prototype town: map layout, placeholder art<br />Single player: others can&apos;t see you yet</p>
        <div className="pointer-events-auto"><Button onClick={toggleMenu} aria-expanded={menu}>Menu</Button></div>
      </div>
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
