"use client";
import { Gate } from "@/components/gate";
import { Entrance } from "@/world/entrance";

/** The front door is the game: signed-in players land straight in the town. Everyone else is sent to sign in first. */
export default function Home() {
  return (
    <Gate need="ready">
      {({ profile }) => profile && <Entrance auto avatar={profile.avatar} name={profile.displayName} />}
    </Gate>
  );
}
