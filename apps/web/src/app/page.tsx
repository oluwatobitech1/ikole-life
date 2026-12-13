"use client";
import { useEffect, useState } from "react";
import { characterById, type Character } from "@ikole/shared";
import { CharacterPicker } from "@/components/character-picker";
import { Entrance } from "@/world/entrance";

const KEY = "ikole:character";
const remembered = (): string | null => { try { return localStorage.getItem(KEY); } catch { return null; } };
const remember = (id: string | null) => { try { if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY); } catch { /* not remembered */ } };

/** The front door is the game. A returning player lands straight in as their character; a new one picks first. */
export default function Home() {
  // undefined while we check this device, null when there is no saved choice.
  const [chosen, setChosen] = useState<Character | null | undefined>(undefined);
  // Read after mounting: browser storage doesn't exist while the page is rendered on the server.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- one read on arrival, not a render loop
  useEffect(() => { const id = remembered(); setChosen(id ? characterById(id) : null); }, []);
  if (chosen === undefined) return null;
  if (chosen === null) return <CharacterPicker onPlay={(c) => { remember(c.id); setChosen(c); }} />;
  return <Entrance auto avatar={chosen.look} build={chosen.build} name={chosen.name} onChangeCharacter={() => { remember(null); setChosen(null); }} />;
}
