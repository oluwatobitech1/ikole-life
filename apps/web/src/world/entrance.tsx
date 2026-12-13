"use client";
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from "react";
import type { Build, Look } from "@ikole/shared";
import { Button, ButtonLink, StatusMessage } from "@/components/ui";
import { markTutorial } from "./controls-settings";
import { hasWebGL, saveChoice, savedChoice, type QualityChoice } from "./quality";
import { Controls, QualitySelect } from "./quality-select";

type World = ComponentType<{ avatar: Look; build?: Build; name: string; initialChoice: QualityChoice; onLeave: () => void }>;

let webgl: boolean | undefined;
const checkWebGL = () => (webgl ??= hasWebGL());

export function Entrance({ avatar, build, name, auto, onChangeCharacter }: { avatar: Look; build?: Build; name: string; auto?: boolean; onChangeCharacter?: () => void }) {
  const supported = useSyncExternalStore(() => () => {}, checkWebGL, () => true);
  const [world, setWorld] = useState<{ App: World } | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");
  const [choice, setChoice] = useState<QualityChoice>(savedChoice);

  async function enter() {
    if (new URLSearchParams(location.search).has("tutorial")) markTutorial(false);
    setState("loading");
    try {
      const app = (await import("./world-app")).default;
      setWorld({ App: app });
      setState("idle");
    } catch (e) {
      console.error("World code failed to load", e);
      setState("failed");
    }
  }

  function leave() {
    setWorld(null);
    // Give keyboard focus back to where the person was.
    requestAnimationFrame(() => document.getElementById("enter-world")?.focus());
  }

  // On the home page the world opens by itself, so players land straight in the game.
  const started = useRef(false);
  useEffect(() => {
    if (auto && supported && !started.current) { started.current = true; void enter(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once on arrival
  }, [auto, supported]);

  if (auto && supported) {
    return (
      <div className="mx-auto max-w-md space-y-4 px-4 py-20 text-center">
        <h1>Ikole 3D</h1>
        {state === "loading" && <p role="status" className="text-muted">Loading Ikole-Ekiti…</p>}
        <StatusMessage status={state === "failed" ? { kind: "error", message: "The world didn't download. Check your connection, then try again." } : null} />
        {!world && state !== "loading" && (
          <div className="flex flex-wrap justify-center gap-3">
            <Button id="enter-world" onClick={() => { started.current = true; void enter(); }}>{state === "failed" ? "Try again" : "Play"}</Button>
            {onChangeCharacter && <Button variant="secondary" onClick={onChangeCharacter}>Change character</Button>}
          </div>
        )}
        {world && <world.App avatar={avatar} build={build} name={name} initialChoice={choice} onLeave={leave} />}
      </div>
    );
  }

  if (!supported) {
    return (
      <div className="max-w-prose space-y-4">
        <StatusMessage status={{ kind: "error", message: "This browser or device can't show 3D graphics (WebGL 2 is unavailable)." }} />
        <p>Try an up-to-date Chrome, Edge, Firefox or Safari, and check that hardware acceleration is on. Your account and avatar still work.</p>
        <ButtonLink href="/" variant="secondary">Back</ButtonLink>
      </div>
    );
  }
  return (
    <div className="max-w-prose space-y-6">
      <Controls />
      <QualitySelect value={choice} onChange={(v) => { setChoice(v); saveChoice(v); }} />
      <p className="text-muted">The first visit downloads the 3D engine, so use Wi-Fi if data is tight.</p>
      <StatusMessage status={state === "failed" ? { kind: "error", message: "The world didn't download. Check your connection, then reload the page." } : null} />
      <div className="flex flex-wrap gap-3">
        {state === "failed"
          ? <Button onClick={() => location.reload()}>Reload page</Button>
          : <Button id="enter-world" onClick={enter} loading={state === "loading"}>Enter the world</Button>}
        <ButtonLink href="/" variant="secondary">Back</ButtonLink>
      </div>
      {world && <world.App avatar={avatar} build={build} name={name} initialChoice={choice} onLeave={leave} />}
    </div>
  );
}
