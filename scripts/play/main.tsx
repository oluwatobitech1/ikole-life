// The real world page (apps/web/src/world), run on its own with no login and no network, for the standalone preview file.
import { createRoot } from "react-dom/client";
import { DEFAULT_AVATAR } from "@ikole/shared";
import WorldApp from "../../apps/web/src/world/world-app";

declare const KIT_BASE64: string;
const bytes = Uint8Array.from(atob(KIT_BASE64), (c) => c.charCodeAt(0));
// The world downloads its 3D models by address. Here they are already inside this file, so answer from memory.
const realFetch = window.fetch.bind(window);
window.fetch = (input, init) =>
  typeof input === "string" && input.endsWith("starter-kit.glb")
    ? Promise.resolve(new Response(bytes, { headers: { "content-type": "model/gltf-binary", "content-length": String(bytes.length) } }))
    : realFetch(input, init);

createRoot(document.getElementById("root")!).render(
  <WorldApp avatar={DEFAULT_AVATAR} name="Visitor" initialChoice="auto" onLeave={() => { location.reload(); }} />,
);
