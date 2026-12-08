"use client";
import { useState, useSyncExternalStore, type ComponentType } from "react";
import type { Avatar } from "@ikole/shared";
import { Button, ButtonLink, StatusMessage } from "@/components/ui";
import { markTutorial } from "./controls-settings";
import { hasWebGL, saveChoice, savedChoice, type QualityChoice } from "./quality";
import { Controls, QualitySelect } from "./quality-select";

type World = ComponentType<{ avatar: Avatar; name: string; initialChoice: QualityChoice; onLeave: () => void }>;

let webgl: boolean | undefined;
const checkWebGL = () => (webgl ??= hasWebGL());

export function Entrance({ avatar, name }: { avatar: Avatar; name: string }) {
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

  if (!supported) {
    return (
      <div className="max-w-prose space-y-4">
        <StatusMessage status={{ kind: "error", message: "This browser or device can't show 3D graphics (WebGL 2 is unavailable)." }} />
        <p>Try an up-to-date Chrome, Edge, Firefox or Safari, and check that hardware acceleration is on. Your account and avatar still work.</p>
        <ButtonLink href="/dashboard" variant="secondary">Back to your dashboard</ButtonLink>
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
        <ButtonLink href="/dashboard" variant="secondary">Back</ButtonLink>
      </div>
      {world && <world.App avatar={avatar} name={name} initialChoice={choice} onLeave={leave} />}
    </div>
  );
}
