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
      </select>
    </div>
  );
}

export function Controls() {
  return (
    <dl className="space-y-1">
      <div><dt className="inline font-semibold">Computer: </dt><dd className="inline">W A S D or arrow keys to walk, Shift to run, drag the mouse (or press Q and E) to turn the camera, R to put it behind you, scroll to zoom, Esc for the menu. F gets into a car, goes through a door or sits down, and G dances. In a car: W and S go and brake, A and D steer.</dd></div>
      <div><dt className="inline font-semibold">Phone or tablet: </dt><dd className="inline">the round pad to walk (push to the edge to run), drag elsewhere to look around. Tap the big button that appears to get in a car, enter a building or sit; tap Dance to dance. In a car, push the pad up to go, down to brake and reverse, and sideways to steer.</dd></div>
    </dl>
  );
}
