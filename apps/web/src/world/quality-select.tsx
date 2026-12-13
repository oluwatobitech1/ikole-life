"use client";
import { useId } from "react";
import type { QualityChoice } from "./quality";

export function QualitySelect({ value, onChange }: { value: QualityChoice; onChange: (v: QualityChoice) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">Graphics quality</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as QualityChoice)} className="min-h-11 w-full rounded-control border border-muted/50 bg-surface px-3 text-ink">
        <option value="auto">Automatic</option>
        <option value="low">Low (older phones, saves battery)</option>
        <option value="medium">Medium</option>
        <option value="high">High</option>
        <option value="ultra">Ultra (strong computers)</option>
      </select>
    </div>
  );
}

export function Controls() {
  return (
    <dl className="space-y-1">
      <div><dt className="inline font-semibold">Computer: </dt><dd className="inline">W A S D or arrow keys to walk or drive, Shift to run, Space to jump (handbrake when driving), E to get in or out of a vehicle, H for the horn, C to switch camera, mouse to look, M for the map, N to search streets, Esc to pause.</dd></div>
      <div><dt className="inline font-semibold">Phone or tablet: </dt><dd className="inline">the round pad to walk or steer, drag elsewhere to look around, and the on-screen buttons to run, jump, accelerate, brake and sound the horn.</dd></div>
    </dl>
  );
}
