// Name plates drawn on a canvas. Only three.js is imported, so the standalone preview can use them too.
import { CanvasTexture, SRGBColorSpace } from "three";
import type { Landmark } from "@ikole/shared";

export type LabelStyle = { fill: string; font: number; height: number; fog: boolean };
export const STYLES: Record<"place" | "major" | "area" | "street", LabelStyle> = {
  place: { fill: "rgba(34,40,49,0.88)", font: 34, height: 1.5, fog: true },
  major: { fill: "#26347a", font: 40, height: 2.2, fog: false },
  area: { fill: "#8a3b1f", font: 52, height: 4.4, fog: false },
  street: { fill: "#1f6b45", font: 30, height: 1.5, fog: true },
};
export const styleOf = (l: Landmark) => STYLES[l.kind ?? (l.major ? "major" : "place")];

/** Writes a name on a rounded plate. Returns the texture and its shape, so the label can be sized to its text. */
export function labelTexture(text: string, style: LabelStyle) {
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d")!;
  const font = `bold ${style.font}px sans-serif`;
  g.font = font;
  const width = Math.ceil(g.measureText(text).width) + 44;
  canvas.width = width;
  canvas.height = 84;
  g.font = font;
  g.fillStyle = style.fill;
  g.beginPath();
  g.roundRect(0, 0, width, 84, 22);
  g.fill();
  g.fillStyle = "#ffffff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, width / 2, 44);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return { texture, aspect: width / 84 };
}
