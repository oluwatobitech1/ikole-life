"use client";
import { useState } from "react";
import { CHARACTERS, DEFAULT_CHARACTER, type Build, type Character } from "@ikole/shared";
import { Button } from "@/components/ui";

const FILTERS: { value: Build | "all"; label: string }[] = [{ value: "all", label: "Everyone" }, { value: "male", label: "Male" }, { value: "female", label: "Female" }];

export function CharacterPicker({ onPlay }: { onPlay: (c: Character) => void }) {
  const [filter, setFilter] = useState<Build | "all">("all");
  const [picked, setPicked] = useState<Character>(DEFAULT_CHARACTER);
  const shown = CHARACTERS.filter((c) => filter === "all" || c.build === filter);
  const chip = (active: boolean) => `min-h-11 rounded-control border px-4 font-medium ${active ? "border-indigo bg-indigo text-white" : "border-line bg-surface hover:bg-indigo-soft"}`;
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-center">Choose your character</h1>
      <div role="group" aria-label="Show characters" className="mt-6 flex flex-wrap justify-center gap-2">
        {FILTERS.map((f) => <button key={f.value} type="button" aria-pressed={filter === f.value} onClick={() => setFilter(f.value)} className={chip(filter === f.value)}>{f.label}</button>)}
      </div>
      <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {shown.map((c) => {
          const on = c.id === picked.id;
          return (
            <li key={c.id}>
              <button type="button" aria-pressed={on} onClick={() => setPicked(c)}
                className={`w-full rounded-panel border-2 bg-surface p-2 text-center ${on ? "border-indigo shadow-lg" : "border-line hover:border-muted"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- small fixed portraits */}
                <img src={c.portrait} alt="" width={240} height={240} className="aspect-square w-full rounded-control object-cover" />
                <span className="mt-2 block font-display text-lg font-bold">{c.name}</span>
                <span className="block text-sm text-muted">{c.build === "male" ? "Male" : "Female"}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-8 flex justify-center">
        <Button onClick={() => onPlay(picked)}>Play as {picked.name}</Button>
      </div>
    </div>
  );
}
