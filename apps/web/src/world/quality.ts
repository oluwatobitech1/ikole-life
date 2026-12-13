// Graphics levels. No 3D imports: the entry page uses this before the world is downloaded.
export type Quality = "low" | "medium" | "high" | "ultra";
export type QualityChoice = Quality | "auto";

export const SETTINGS: Record<Quality, { maxDpr: number; shadowMap: number; detail: boolean; sky: boolean; post: boolean }> = {
  low: { maxDpr: 1, shadowMap: 0, detail: false, sky: false, post: false },
  medium: { maxDpr: 1.5, shadowMap: 1024, detail: true, sky: true, post: false },
  high: { maxDpr: 2, shadowMap: 2048, detail: true, sky: true, post: false },
  /** Strong computers only, never picked automatically: ambient occlusion, glow and anti-aliasing passes as well. */
  ultra: { maxDpr: 2, shadowMap: 4096, detail: true, sky: true, post: true },
};

export type Device = { touch: boolean; memoryGb?: number; cores?: number; saveData?: boolean };

export function detectQuality({ touch, memoryGb, cores, saveData }: Device): Quality {
  if (saveData || (memoryGb ?? 8) <= 2 || (cores ?? 8) <= 2) return "low";
  if (touch) return (memoryGb ?? 4) <= 3 || (cores ?? 8) <= 4 ? "low" : "medium";
  return (memoryGb ?? 8) >= 8 && (cores ?? 8) >= 8 ? "high" : "medium";
}

export const lower = (q: Quality): Quality => (q === "ultra" ? "high" : q === "high" ? "medium" : "low");

export function thisDevice(): Device {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return { touch: matchMedia("(pointer: coarse)").matches, memoryGb: n.deviceMemory, cores: n.hardwareConcurrency, saveData: n.connection?.saveData };
}

const KEY = "ikole:quality";
export function savedChoice(): QualityChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === "low" || v === "medium" || v === "high" || v === "ultra" ? v : "auto";
  } catch { return "auto"; }
}
export function saveChoice(choice: QualityChoice): void {
  try { localStorage.setItem(KEY, choice); } catch { /* the choice lasts for this visit only */ }
}

export function hasWebGL(): boolean {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return gl !== null;
  } catch { return false; }
}
