"use client";
/* eslint-disable react-hooks/immutability -- the preview figure is turned every frame through a ref. */
// The character creator: a turning 3D preview, a name, and every choice of skin, hair, clothes, shoes and accessories.
import { useId, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import type { Group } from "three";
import { WARDROBE, type Look, type Option, type PlayerProfile } from "@ikole/shared";
import { applyPose, emotePose } from "./emotes";
import { Figure, newRig, type Rig } from "./figure";

const LABELS: Record<string, string> = {
  "#f1c9a5": "Tone 1", "#e0b48a": "Tone 2", "#c68642": "Tone 3", "#a86b3c": "Tone 4", "#8d5524": "Tone 5", "#6f4320": "Tone 6", "#563218": "Tone 7", "#3d2314": "Tone 8",
};

function Preview({ profile, spin }: { profile: PlayerProfile; spin: { current: number } }) {
  const group = useRef<Group>(null);
  const rig = useRef<Rig>(newRig());
  useFrame(({ clock }, dt) => {
    spin.current += dt * 0.5;
    if (group.current) group.current.rotation.y = spin.current;
    // A gentle wave now and then, so the face and hands show.
    const t = clock.elapsedTime % 8;
    applyPose(rig.current, emotePose("wave", Math.max(0, t - 5), 2.4, false));
  });
  return (
    <>
      <hemisphereLight args={["#fff6ea", "#6b5a48", 1.6]} />
      <directionalLight position={[2, 4, 3]} intensity={2.2} />
      <directionalLight position={[-3, 2, -2]} intensity={0.8} color="#bcd8ff" />
      <mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.9, 40]} /><meshStandardMaterial color="#2a3150" roughness={0.9} /></mesh>
      <group ref={group}><Figure avatar={profile.look} rig={rig} build={profile.build} /></group>
    </>
  );
}

function Swatches({ label, value, options, onPick }: { label: string; value: string; options: string[]; onPick: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold text-white/80">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((c) => (
          <button key={c} type="button" aria-label={LABELS[c] ?? c} aria-pressed={value === c} onClick={() => onPick(c)}
            className={`size-9 rounded-full border-2 ${value === c ? "border-harvest ring-2 ring-harvest/50" : "border-white/30"}`} style={{ background: c }} />
        ))}
      </div>
    </fieldset>
  );
}
function Choices<T extends string>({ label, value, options, unlocked, onPick }: { label: string; value: T | undefined; options: Option<T>[]; unlocked: number; onPick: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold text-white/80">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => {
          const locked = (o.unlock ?? 0) > unlocked;
          return (
            <button key={o.id} type="button" disabled={locked} aria-pressed={value === o.id} onClick={() => onPick(o.id)}
              title={locked ? `Unlocks after ${(o.unlock ?? 0) * 5} town tokens` : undefined}
              className={`min-h-10 rounded-control px-3 text-sm font-semibold ${value === o.id ? "bg-harvest text-ink" : locked ? "bg-white/5 text-white/35" : "bg-white/10 hover:bg-white/20"}`}>
              {o.label}{locked ? ` 🔒${(o.unlock ?? 0) * 5}` : ""}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function CharacterCreator({ initial, unlocked, onSave, onCancel, extra }: { initial: PlayerProfile; unlocked: number; onSave: (p: PlayerProfile) => void; onCancel: () => void; extra?: ReactNode }) {
  const id = useId();
  const [p, setP] = useState<PlayerProfile>(initial);
  const spin = useRef(0.4);
  const drag = useRef<number | null>(null);
  const set = (look: Partial<Look>) => setP((old) => ({ ...old, look: { ...old.look, ...look } }));
  const [tab, setTab] = useState<"body" | "hair" | "clothes" | "extras">("body");
  return (
    <div role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} className="flex max-h-[calc(100dvh-2rem)] w-full max-w-4xl flex-col overflow-hidden rounded-panel border border-white/15 bg-[#0e1530]/95 text-white shadow-2xl backdrop-blur-md md:flex-row">
      <div className="relative h-64 shrink-0 bg-[radial-gradient(ellipse_at_center,#26347a_0%,#0e1530_75%)] md:h-auto md:w-[42%]"
        onPointerDown={(e) => { drag.current = e.clientX; }} onPointerMove={(e) => { if (drag.current !== null) { spin.current += (e.clientX - drag.current) * 0.01; drag.current = e.clientX; } }}
        onPointerUp={() => { drag.current = null; }} onPointerLeave={() => { drag.current = null; }}>
        <Canvas camera={{ fov: 30, position: [0, 1.15, 4.2] }} dpr={[1, 2]} onCreated={({ camera }) => camera.lookAt(0, 0.95, 0)} aria-label="Turning preview of your character" role="img">
          <Preview profile={p} spin={spin} />
        </Canvas>
        <p className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-xs text-white/60">Drag to turn</p>
      </div>
      <div className="flex min-h-0 grow flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3">
          <h2 id={`${id}-t`} className="text-xl">Your character</h2>
          <div className="flex gap-2">
            <button type="button" onClick={onCancel} className="min-h-11 rounded-control border border-white/30 px-4 font-semibold hover:bg-white/10">Cancel</button>
            <button type="button" onClick={() => onSave(p)} className="min-h-11 rounded-control bg-harvest px-5 font-semibold text-ink hover:brightness-110">Save</button>
          </div>
        </div>
        <div className="space-y-4 overflow-y-auto p-5">
          <div className="flex flex-wrap items-end gap-3">
            <div className="grow">
              <label htmlFor={`${id}-n`} className="mb-1 block text-sm font-semibold text-white/80">Name</label>
              <input id={`${id}-n`} value={p.name} maxLength={20} onChange={(e) => setP({ ...p, name: e.target.value })} onKeyDown={(e) => e.stopPropagation()}
                className="min-h-11 w-full rounded-control border border-white/25 bg-white/10 px-3 text-white" />
            </div>
            <div role="group" aria-label="Body" className="flex gap-1.5">
              {(["male", "female"] as const).map((b) => <button key={b} type="button" aria-pressed={p.build === b} onClick={() => setP({ ...p, build: b })} className={`min-h-11 rounded-control px-4 font-semibold ${p.build === b ? "bg-harvest text-ink" : "bg-white/10"}`}>{b === "male" ? "Man" : "Woman"}</button>)}
            </div>
          </div>
          <div role="tablist" className="flex gap-1.5">
            {(["body", "hair", "clothes", "extras"] as const).map((t) => <button key={t} role="tab" type="button" aria-selected={tab === t} onClick={() => setTab(t)} className={`min-h-10 rounded-full px-4 text-sm font-semibold capitalize ${tab === t ? "bg-white text-ink" : "bg-white/10"}`}>{t}</button>)}
          </div>
          {tab === "body" && <Swatches label="Skin tone" value={p.look.skin} options={WARDROBE.skin} onPick={(v) => set({ skin: v })} />}
          {tab === "hair" && <>
            <Choices label="Hairstyle" value={p.look.hair} options={WARDROBE.hair} unlocked={unlocked} onPick={(v) => set({ hair: v })} />
            <Swatches label="Hair colour" value={p.look.hairColor} options={WARDROBE.hairColor} onPick={(v) => set({ hairColor: v })} />
          </>}
          {tab === "clothes" && <>
            <Choices label="Top" value={p.look.outfitStyle} options={WARDROBE.outfitStyle} unlocked={unlocked} onPick={(v) => set({ outfitStyle: v })} />
            <Swatches label="Colour" value={p.look.outfit} options={WARDROBE.colours} onPick={(v) => set({ outfit: v })} />
            <Choices label="Pattern" value={p.look.pattern ?? "plain"} options={WARDROBE.pattern} unlocked={unlocked} onPick={(v) => set({ pattern: v })} />
            <Swatches label="Trousers" value={p.look.trousers ?? "#2b3347"} options={WARDROBE.trousers} onPick={(v) => set({ trousers: v })} />
            <Choices label="Shoes" value={p.look.shoes ?? "sneakers"} options={WARDROBE.shoes} unlocked={unlocked} onPick={(v) => set({ shoes: v })} />
            <Swatches label="Shoe colour" value={p.look.shoeColour ?? "#ebe8e1"} options={WARDROBE.shoeColour} onPick={(v) => set({ shoeColour: v })} />
          </>}
          {tab === "extras" && <Choices label="Accessory" value={p.look.accessory} options={WARDROBE.accessory} unlocked={unlocked} onPick={(v) => set({ accessory: v })} />}
          <p className="text-xs text-white/55">Locked pieces unlock as you collect town tokens around Ikole (one piece for every 5). All clothing is original and unbranded.</p>
          {extra}
        </div>
      </div>
    </div>
  );
}
