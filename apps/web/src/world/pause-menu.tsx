"use client";
// The pause menu: resume, game modes, time and weather, sound, controls, graphics and help.
import { useId, useState, type ReactNode } from "react";
import { SENSITIVITY, type ControlSettings } from "./controls-settings";
import { clockText, env, GAME_MODES, WEATHERS, type EnvSettings, type GameMode } from "./env";
import type { Quality, QualityChoice } from "./quality";

type Tab = "game" | "world" | "sound" | "controls" | "graphics" | "help";
const TABS: { id: Tab; label: string }[] = [
  { id: "game", label: "Game" }, { id: "world", label: "Time & weather" }, { id: "sound", label: "Sound" },
  { id: "controls", label: "Controls" }, { id: "graphics", label: "Graphics" }, { id: "help", label: "Keys" },
];
const btn = "min-h-11 rounded-control px-4 font-semibold";
const primary = `${btn} bg-harvest text-ink hover:brightness-110`;
const secondary = `${btn} border border-white/35 hover:bg-white/10`;

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 accent-[#d99a2b]" checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
}
function Slider({ label, value, min, max, step, onChange, text }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; text: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">{label}: <span className="font-normal text-white/75">{text}</span></label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} className="h-11 w-full accent-[#d99a2b]" />
    </div>
  );
}

export function PauseMenu(props: {
  mode: GameMode; onMode: (m: GameMode) => void;
  envSettings: EnvSettings; onEnv: (s: EnvSettings) => void;
  sound: boolean; onSound: (on: boolean) => void;
  controls: ControlSettings; onControls: (s: ControlSettings) => void;
  choice: QualityChoice; auto: Quality; onChoice: (c: QualityChoice) => void;
  onResume: () => void; onRespawn: () => void; onSearch: () => void; onMap: () => void; onTutorial: () => void; onLeave: () => void;
  onCharacter: () => void; onJournal: () => void;
  extra?: ReactNode;
}) {
  const [tab, setTab] = useState<Tab>("game");
  const [camera, setCamera] = useState(env.camera);
  const id = useId();
  const e = props.envSettings, c = props.controls;
  const setEnv = (patch: Partial<EnvSettings>) => props.onEnv({ ...e, ...patch });
  const setControls = (patch: Partial<ControlSettings>) => props.onControls({ ...c, ...patch });
  return (
    <div role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} className="flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-panel border border-white/15 bg-[#0e1530]/95 text-white shadow-2xl backdrop-blur-md">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
        <h2 id={`${id}-t`} className="text-2xl">Paused</h2>
        <button type="button" onClick={props.onResume} className={primary} autoFocus>Resume</button>
      </div>
      <div className="flex min-h-0 grow flex-col sm:flex-row">
        <div role="tablist" aria-orientation="vertical" className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/10 p-2 sm:w-44 sm:flex-col sm:border-b-0 sm:border-r">
          {TABS.map((t) => (
            <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
              className={`min-h-11 shrink-0 rounded-control px-3 text-left text-sm font-semibold ${tab === t.id ? "bg-white/15 text-harvest" : "hover:bg-white/10"}`}>{t.label}</button>
          ))}
        </div>
        <div role="tabpanel" className="min-h-0 grow space-y-4 overflow-y-auto p-5">
          {tab === "game" && (
            <>
              <fieldset className="space-y-2">
                <legend className="mb-1 font-semibold">Game mode</legend>
                {GAME_MODES.map((m) => (
                  <label key={m.id} className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-control border px-3 py-2 ${props.mode === m.id ? "border-harvest bg-white/10" : "border-white/15 hover:bg-white/5"}`}>
                    <input type="radio" name={`${id}-mode`} className="mt-1 size-4 accent-[#d99a2b]" checked={props.mode === m.id} onChange={() => props.onMode(m.id)} />
                    <span><span className="block font-semibold">{m.label}</span><span className="block text-sm text-white/70">{m.text}</span></span>
                  </label>
                ))}
              </fieldset>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={secondary} onClick={props.onCharacter}>Character</button>
                <button type="button" className={secondary} onClick={props.onJournal}>Journal</button>
                <button type="button" className={secondary} onClick={props.onSearch}>Search streets</button>
                <button type="button" className={secondary} onClick={props.onMap}>Town map</button>
                <button type="button" className={secondary} onClick={props.onRespawn}>Return to start</button>
                <button type="button" className={secondary} onClick={props.onTutorial}>Show tutorial</button>
                <button type="button" className={secondary} onClick={props.onLeave}>Leave the world</button>
              </div>
              {props.extra}
            </>
          )}
          {tab === "world" && (
            <>
              <Toggle label="Let the day run (sunrise, sunset and night)" checked={e.fixedHour === null} onChange={(run) => setEnv({ fixedHour: run ? null : Math.round(env.hour * 4) / 4 })} />
              {e.fixedHour === null
                ? <Slider label="Speed of the day" value={e.daySpeed} min={0.5} max={20} step={0.5} onChange={(v) => setEnv({ daySpeed: v })} text={`a full day in ${Math.round(24 / e.daySpeed)} minutes`} />
                : <Slider label="Time of day" value={e.fixedHour} min={0} max={23.75} step={0.25} onChange={(v) => setEnv({ fixedHour: v })} text={clockText(e.fixedHour)} />}
              <fieldset>
                <legend className="mb-1 font-semibold">Weather</legend>
                <div className="flex flex-wrap gap-2">
                  {WEATHERS.map((w) => <button key={w.id} type="button" aria-pressed={e.weather === w.id} onClick={() => setEnv({ weather: w.id })} className={e.weather === w.id ? primary : secondary}>{w.label}</button>)}
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-1 font-semibold">Traffic</legend>
                <div className="flex flex-wrap gap-2">
                  {(["off", "light", "normal", "busy"] as const).map((t) => <button key={t} type="button" aria-pressed={e.traffic === t} onClick={() => setEnv({ traffic: t })} className={e.traffic === t ? primary : secondary}>{t[0].toUpperCase() + t.slice(1)}</button>)}
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-1 font-semibold">People on the streets</legend>
                <div className="flex flex-wrap gap-2">
                  {(["few", "normal", "many"] as const).map((t) => <button key={t} type="button" aria-pressed={e.people === t} onClick={() => setEnv({ people: t })} className={e.people === t ? primary : secondary}>{t[0].toUpperCase() + t.slice(1)}</button>)}
                </div>
              </fieldset>
              <Toggle label="Police patrols and ambulances in traffic (they follow the rules; ambulances sometimes run with sirens)" checked={e.emergency} onChange={(v) => setEnv({ emergency: v })} />
              <p className="text-sm text-white/65">Ikole is close to the equator, so the sun rises about 06:30 and sets about 18:45 all year. Street lamps and headlights come on after dark.</p>
            </>
          )}
          {tab === "sound" && (
            <>
              <Toggle label="Sound on" checked={props.sound} onChange={props.onSound} />
              <Slider label="Music" value={e.music} min={0} max={1} step={0.05} onChange={(v) => setEnv({ music: v })} text={`${Math.round(e.music * 100)}%`} />
              <Slider label="Effects (engines, horn, footsteps, rain, town)" value={e.sfx} min={0} max={1} step={0.05} onChange={(v) => setEnv({ sfx: v })} text={`${Math.round(e.sfx * 100)}%`} />
              <p className="text-sm text-white/65">All sounds are made by the game itself; no recordings are used.</p>
            </>
          )}
          {tab === "controls" && (
            <>
              <fieldset>
                <legend className="mb-1 font-semibold">Camera</legend>
                <div className="flex flex-wrap gap-2">
                  {(["third", "first"] as const).map((m) => <button key={m} type="button" aria-pressed={camera === m} onClick={() => { env.camera = m; setCamera(m); }} className={camera === m ? primary : secondary}>{m === "third" ? "Third person" : "First person"}</button>)}
                </div>
              </fieldset>
              <Slider label="Camera turn speed" value={c.sensitivity} min={SENSITIVITY.min} max={SENSITIVITY.max} step={SENSITIVITY.step} onChange={(v) => setControls({ sensitivity: v })} text={`${c.sensitivity.toFixed(1)}×`} />
              <Toggle label="Mouse look: click the view to steer the camera with the mouse (Esc frees the pointer)" checked={c.mouseLock} onChange={(v) => setControls({ mouseLock: v })} />
              <Toggle label="Steady camera (smooth following)" checked={c.steadyCamera} onChange={(v) => setControls({ steadyCamera: v })} />
              <Toggle label="Invert up and down looking" checked={c.invertY} onChange={(v) => setControls({ invertY: v })} />
              <Toggle label="Touch pad on the right (left-handed)" checked={c.padSide === "right"} onChange={(v) => setControls({ padSide: v ? "right" : "left" })} />
            </>
          )}
          {tab === "graphics" && (
            <>
              <fieldset>
                <legend className="mb-1 font-semibold">Graphics quality</legend>
                <div className="flex flex-wrap gap-2">
                  {(["auto", "low", "medium", "high", "ultra"] as const).map((q) => <button key={q} type="button" aria-pressed={props.choice === q} onClick={() => props.onChoice(q)} className={props.choice === q ? primary : secondary}>{q === "auto" ? "Automatic" : q[0].toUpperCase() + q.slice(1)}</button>)}
                </div>
              </fieldset>
              {props.choice === "auto" && <p className="text-sm text-white/70">Currently {props.auto}. It steps down by itself if the frame rate drops.</p>}
              <Toggle label="Show frames per second (to measure how well your device runs it)" checked={e.showFps} onChange={(v) => setEnv({ showFps: v })} />
              <Toggle label="Minimap turns with the camera" checked={e.rotateMap} onChange={(v) => setEnv({ rotateMap: v })} />
              <p className="text-sm text-white/65">Low: no shadows, sky or clouds, fewer people and cars; best for older phones. High: sharper shadows, more lamps lit at night. Ultra (strong computers): ambient occlusion, glow and reflections as well.</p>
            </>
          )}
          {tab === "help" && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              {[
                ["W A S D / arrows", "Walk, or drive: W accelerate, S brake and reverse, A D steer"], ["Space", "Jump, or climb over a fence or wall in front; handbrake when driving"],
                ["E or F", "Get in or out of a vehicle, go into a building, sit down"], ["H", "Horn"], ["Q", "Siren (patrol car or ambulance)"], ["C", "Next camera: third person, shoulder, first person; in a vehicle chase, driver's view, cinematic"],
                ["Alt", "Walk slowly"], ["Shift (hold)", "Run, then sprint"], ["Z", "Crouch"], ["1 to 8 or B", "Emotes"], ["J / I", "Journal / inventory"], ["T", "Chat (in a multiplayer session)"], ["Mouse", "Look around (click the view first); wheel zooms"],
                ["R", "Put the camera behind you"], ["M", "Town map"], ["N", "Search streets"], ["Esc or P", "Pause"],
                ["Touch", "Left pad walks or steers; buttons on the right for jump, run, gas, brake, horn"],
              ].map(([k, v]) => <div key={k} className="contents"><dt className="font-semibold text-harvest">{k}</dt><dd>{v}</dd></div>)}
            </dl>
          )}
        </div>
      </div>
    </div>
  );
}
