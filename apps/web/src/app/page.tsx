"use client";
import { DEFAULT_AVATAR } from "@ikole/shared";
import { Entrance } from "@/world/entrance";

/** The front door is the game. No account is needed for now: everyone plays as a guest. */
export default function Home() {
  return <Entrance auto avatar={DEFAULT_AVATAR} name="Guest" />;
}
