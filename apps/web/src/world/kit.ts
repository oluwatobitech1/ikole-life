// Downloads the model kit with progress, so a slow or broken connection is visible and retryable.
import { Mesh, type BufferGeometry, type Material, type Matrix4 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { KINDS, type Kind } from "@ikole/shared";

export const KIT_URL = "/models/starter-kit.glb";
const STALL_MS = 20_000;

export type Model = { geometry: BufferGeometry; material: Material; matrix: Matrix4 };
export type Kit = Partial<Record<Kind, Model>>;

/** `progress` is 0 to 1, or null when the server does not say how big the file is. */
async function download(url: string, progress: (p: number | null) => void, signal: AbortSignal): Promise<ArrayBuffer> {
  const abort = new AbortController();
  const stop = () => abort.abort();
  signal.addEventListener("abort", stop);
  let timer = setTimeout(stop, STALL_MS);
  try {
    const res = await fetch(url, { signal: abort.signal });
    if (!res.ok || !res.body) throw new Error(`download ${res.status}`);
    // Compressed responses report the compressed length, which would overshoot.
    const total = res.headers.get("content-encoding") ? 0 : Number(res.headers.get("content-length"));
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let got = 0;
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      clearTimeout(timer);
      timer = setTimeout(stop, STALL_MS);
      chunks.push(value);
      got += value.length;
      progress(total ? Math.min(1, got / total) : null);
    }
    return await new Blob(chunks).arrayBuffer();
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}

export async function loadKit(progress: (p: number | null) => void, signal: AbortSignal): Promise<Kit> {
  const data = await download(KIT_URL, progress, signal);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data, "");
  gltf.scene.updateMatrixWorld(true);
  const kit: Kit = {};
  for (const kind of Object.keys(KINDS) as Kind[]) {
    if (kind === "post") continue; // drawn as part of the pavilion
    const node = gltf.scene.getObjectByName(kind);
    const mesh = node instanceof Mesh ? node : node?.children.find((c): c is Mesh => c instanceof Mesh);
    if (!mesh || Array.isArray(mesh.material)) throw new Error(`model missing: ${kind}`);
    kit[kind] = { geometry: mesh.geometry, material: mesh.material, matrix: mesh.matrixWorld.clone() };
  }
  return kit;
}
