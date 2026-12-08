"use client";
import { useId } from "react";
import { Button } from "@/components/ui";
import { SENSITIVITY, type ControlSettings } from "./controls-settings";
import type { Quality, QualityChoice } from "./quality";
import { Controls, QualitySelect } from "./quality-select";

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" className="size-5 accent-indigo" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function ControlsMenu(props: {
  settings: ControlSettings; onSettings: (s: ControlSettings) => void;
  choice: QualityChoice; auto: Quality; onChoice: (c: QualityChoice) => void;
  onReplay: () => void; onClose: () => void; closeLabel: string; leave: React.ReactNode;
}) {
  const { settings, onSettings, choice, auto, onChoice } = props;
  const id = useId();
  const set = (patch: Partial<ControlSettings>) => onSettings({ ...settings, ...patch });
  return (
    <>
      <Controls />
      <div>
        <label htmlFor={id} className="mb-1 block font-semibold">Camera turn speed: {settings.sensitivity.toFixed(1)}×</label>
        <input id={id} type="range" className="h-11 w-full accent-indigo" min={SENSITIVITY.min} max={SENSITIVITY.max} step={SENSITIVITY.step}
          value={settings.sensitivity} aria-valuetext={`${settings.sensitivity.toFixed(1)} times`} onChange={(e) => set({ sensitivity: Number(e.target.value) })} />
      </div>
      <Check label="Steady camera (smooth following)" checked={settings.steadyCamera} onChange={(v) => set({ steadyCamera: v })} />
      <Check label="Invert up and down looking" checked={settings.invertY} onChange={(v) => set({ invertY: v })} />
      <Check label="Walking pad on the right (left-handed)" checked={settings.padSide === "right"} onChange={(v) => set({ padSide: v ? "right" : "left" })} />
      <QualitySelect value={choice} onChange={onChoice} />
      {choice === "auto" && <p className="text-sm text-muted">Currently {auto}. It steps down if the frame rate drops.</p>}
      <Button variant="secondary" onClick={props.onReplay}>Show the tutorial again</Button>
      <div className="flex flex-wrap gap-3"><Button onClick={props.onClose}>{props.closeLabel}</Button>{props.leave}</div>
    </>
  );
}
