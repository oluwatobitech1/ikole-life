"use client";
// The minimap (turns with the camera) and the full town map (north up). Both draw from one picture of the town made once.
import { useEffect, useRef, type RefObject } from "react";
import { BOUNDS, LANDMARKS, NEIGHBOURHOOD_AREAS, PATCHES, PLACEMENTS, ROADS, TOKENS, type Pt, type TrafficCar } from "@ikole/shared";
import { env } from "./env";
import type { Live } from "./live";
import type { Position } from "./player";

const W = BOUNDS.maxX - BOUNDS.minX, H = BOUNDS.maxZ - BOUNDS.minZ;
const PX = 1; // pixels per metre in the town picture

let townImage: HTMLCanvasElement | null = null;
/** The whole town drawn once: grass, pitches, roads, buildings. */
function town(): HTMLCanvasElement {
  if (townImage) return townImage;
  const c = document.createElement("canvas");
  c.width = W * PX; c.height = H * PX;
  const g = c.getContext("2d")!;
  g.scale(PX, PX);
  g.translate(-BOUNDS.minX, -BOUNDS.minZ);
  g.fillStyle = "#6f8f4a"; g.fillRect(BOUNDS.minX, BOUNDS.minZ, W, H);
  for (const p of PATCHES) { g.fillStyle = p.colour; g.fillRect(p.x - p.w / 2, p.z - p.d / 2, p.w, p.d); }
  g.lineCap = "round"; g.lineJoin = "round";
  const stroke = (minW: number, maxW: number, colour: string, extra: number) => {
    for (const r of ROADS) {
      if (r.width < minW || r.width >= maxW) continue;
      g.strokeStyle = colour; g.lineWidth = r.width + extra;
      g.beginPath(); r.points.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke();
    }
  };
  stroke(0, 6, "#c98d5e", 2);
  stroke(6, 99, "#cfc8b8", 6);
  stroke(6, 99, "#5b6066", 1);
  for (const p of PLACEMENTS) {
    if (p.kind !== "house" && p.kind !== "shop" && p.kind !== "hall" && p.kind !== "kiosk") continue;
    const [w, d] = p.kind === "hall" ? [12, 6] : p.kind === "shop" ? [7, 5] : p.kind === "kiosk" ? [3, 2.5] : [6, 5];
    const [sw, sd] = (p.turn ?? 0) % 2 ? [d, w] : [w, d];
    g.fillStyle = p.kind === "hall" ? "#e9e1cf" : p.kind === "shop" ? "#e7c08c" : "#b9a58c";
    g.fillRect(p.x - sw / 2, p.z - sd / 2, sw, sd);
  }
  townImage = c;
  return c;
}

export type MapMarks = { route: Pt[] | null; dest: { x: number; z: number } | null; highlight: Pt[] | null };

function drawMarks(g: CanvasRenderingContext2D, marks: MapMarks, scale: number) {
  if (marks.highlight) {
    g.strokeStyle = "rgba(255,183,3,0.55)"; g.lineWidth = 9 / scale; g.lineCap = "round";
    g.beginPath(); marks.highlight.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke();
  }
  if (marks.route && marks.route.length > 1) {
    g.strokeStyle = "#ffb703"; g.lineWidth = 4 / scale; g.lineJoin = "round"; g.lineCap = "round";
    g.setLineDash([10 / scale, 6 / scale]);
    g.beginPath(); marks.route.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke();
    g.setLineDash([]);
  }
  if (marks.dest) {
    g.fillStyle = "#e63946"; g.strokeStyle = "#fff"; g.lineWidth = 2 / scale;
    g.beginPath(); g.arc(marks.dest.x, marks.dest.z, 6 / scale, 0, Math.PI * 2); g.fill(); g.stroke();
  }
}
function arrow(g: CanvasRenderingContext2D, x: number, z: number, heading: number, size: number, colour = "#ffffff") {
  g.save();
  g.translate(x, z);
  // A heading points along (sin h, cos h): rotate the arrow, which is drawn pointing down the screen (+z), to match.
  g.rotate(-heading);
  g.fillStyle = colour; g.strokeStyle = "#1a255c"; g.lineWidth = size * 0.18;
  g.beginPath(); g.moveTo(0, size); g.lineTo(size * 0.7, -size * 0.6); g.lineTo(0, -size * 0.2); g.lineTo(-size * 0.7, -size * 0.6); g.closePath();
  g.fill(); g.stroke();
  g.restore();
}

/** Round minimap in a corner. The view turns with the camera, so "up" is always where you are looking. */
export function Minimap({ position, live, traffic, marks, size, onOpen, zoom = 150, tokens }: {
  position: RefObject<Position>; live: RefObject<Live>; traffic: RefObject<TrafficCar[]>; marks: RefObject<MapMarks>; size: number; onOpen: () => void;
  zoom?: number; tokens?: RefObject<Set<string>>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current!;
    const dpr = Math.min(2, devicePixelRatio || 1);
    c.width = size * dpr; c.height = size * dpr;
    const g = c.getContext("2d")!;
    const img = town();
    let raf = 0, last = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - last < 50) return; // 20 frames a second is plenty for a map
      last = now;
      const p = position.current, L = live.current;
      const metres = zoom; // across the map
      const scale = (size * dpr) / metres;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      g.save();
      g.beginPath(); g.arc(c.width / 2, c.height / 2, c.width / 2, 0, Math.PI * 2); g.clip();
      g.fillStyle = "#4d6a34"; g.fillRect(0, 0, c.width, c.height);
      g.translate(c.width / 2, c.height / 2);
      const turn = env.settings.rotateMap ? L.view - Math.PI : 0;
      g.rotate(turn);
      g.scale(scale, scale);
      g.translate(-p.x, -p.z);
      g.drawImage(img, BOUNDS.minX, BOUNDS.minZ, W, H);
      g.fillStyle = "#2d6cdf";
      for (const t of traffic.current) if (Math.abs(t.x - p.x) < 100 && Math.abs(t.z - p.z) < 100) { g.beginPath(); g.arc(t.x, t.z, 1.6, 0, Math.PI * 2); g.fill(); }
      drawMarks(g, marks.current, scale);
      // Tokens not yet collected, within reach: about 4 pixels across whatever the zoom.
      if (tokens) { g.fillStyle = "#ffcf3a"; g.strokeStyle = "#7a5200"; g.lineWidth = dpr / scale; for (const t of TOKENS) if (!tokens.current.has(t.id) && Math.abs(t.x - p.x) < zoom && Math.abs(t.z - p.z) < zoom) { g.beginPath(); g.arc(t.x, t.z, (4 * dpr) / scale, 0, Math.PI * 2); g.fill(); g.stroke(); } }
      for (const l of LANDMARKS) if (l.major && Math.abs(l.x - p.x) < 120 && Math.abs(l.z - p.z) < 120) { g.fillStyle = "#26347a"; g.beginPath(); g.arc(l.x, l.z, 2.5, 0, Math.PI * 2); g.fill(); }
      arrow(g, p.x, p.z, p.facing, 4.2, L.vehicleId ? "#ffb703" : "#ffffff");
      g.restore();
      // North marker on the rim.
      const n = turn; // screen angle of world north (-z)
      const nx = c.width / 2 + Math.sin(-n + Math.PI) * (c.width / 2 - 11 * dpr), ny = c.height / 2 + Math.cos(-n + Math.PI) * (c.height / 2 - 11 * dpr);
      g.fillStyle = "#e63946"; g.beginPath(); g.arc(nx, ny, 8 * dpr, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#fff"; g.font = `bold ${10 * dpr}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("N", nx, ny + 0.5 * dpr);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [position, live, traffic, marks, size, zoom, tokens]);
  return (
    <button type="button" onClick={onOpen} aria-label="Open the town map (M)" className="pointer-events-auto block rounded-full border-2 border-white/80 shadow-xl" style={{ width: size, height: size }}>
      <canvas ref={canvas} style={{ width: size, height: size, borderRadius: "50%", display: "block" }} />
    </button>
  );
}

/** The full town map, north up. Clicking a road sets it as the destination. */
export function TownMap({ position, live, marks, onPick }: { position: RefObject<Position>; live: RefObject<Live>; marks: RefObject<MapMarks>; onPick: (x: number, z: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef({ scale: 1, ox: 0, oz: 0 });
  useEffect(() => {
    const c = canvas.current!;
    const g = c.getContext("2d")!;
    const img = town();
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const dpr = Math.min(2, devicePixelRatio || 1);
      const box = c.getBoundingClientRect();
      if (c.width !== Math.round(box.width * dpr)) { c.width = Math.round(box.width * dpr); c.height = Math.round(box.height * dpr); }
      const scale = Math.min(c.width / W, c.height / H) * 0.96;
      view.current = { scale: scale / dpr, ox: (c.width - W * scale) / 2 / dpr, oz: (c.height - H * scale) / 2 / dpr };
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = "#33462a"; g.fillRect(0, 0, c.width, c.height);
      g.translate((c.width - W * scale) / 2, (c.height - H * scale) / 2);
      g.scale(scale, scale);
      g.translate(-BOUNDS.minX, -BOUNDS.minZ);
      g.drawImage(img, BOUNDS.minX, BOUNDS.minZ, W, H);
      drawMarks(g, marks.current, scale);
      g.textAlign = "center"; g.textBaseline = "middle";
      for (const n of NEIGHBOURHOOD_AREAS) {
        g.font = `italic bold ${15 / scale}px sans-serif`; g.fillStyle = "rgba(255,255,255,0.85)"; g.strokeStyle = "rgba(0,0,0,0.55)"; g.lineWidth = 3 / scale;
        g.strokeText(n.name, n.x, n.z); g.fillText(n.name, n.x, n.z);
      }
      g.font = `bold ${11 / scale}px sans-serif`;
      for (const l of LANDMARKS) if (l.major) {
        g.fillStyle = "#26347a"; g.beginPath(); g.arc(l.x, l.z, 4 / scale, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#fff"; g.strokeStyle = "rgba(0,0,0,0.6)"; g.lineWidth = 2.5 / scale;
        g.strokeText(l.name, l.x, l.z - 10 / scale); g.fillText(l.name, l.x, l.z - 10 / scale);
      }
      const p = position.current;
      arrow(g, p.x, p.z, p.facing, 9 / scale, live.current.vehicleId ? "#ffb703" : "#ffffff");
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [position, live, marks]);
  return (
    <canvas
      ref={canvas} className="h-full w-full cursor-crosshair rounded-panel" role="img"
      aria-label="Map of the game town of Ikole. Neighbourhood names show placeholder positions. Click a road to set a destination."
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect(), v = view.current;
        onPick((e.clientX - box.left - v.ox) / v.scale + BOUNDS.minX, (e.clientY - box.top - v.oz) / v.scale + BOUNDS.minZ);
      }}
    />
  );
}

