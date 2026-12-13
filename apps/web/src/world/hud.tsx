"use client";
// The heads-up display: street name, speed, stamina, time and weather, navigation, minimap and buttons.
// It reads the game's refs a few times a second rather than every frame, so React does little work.
import { useEffect, useState, type ReactNode, type RefObject } from "react";
import { ROOMS, STATUS_TEXT, VEHICLE_SPECS, kmh, progressAlong, streetAt, type Pt, type RoomId, type StreetRecord, type TrafficCar } from "@ikole/shared";
import { CAMERA_LABEL, clockText, env, WEATHERS } from "./env";
import type { Live } from "./live";
import { Minimap, type MapMarks } from "./minimap";
import type { Position } from "./player";

export type Destination = { name: string; x: number; z: number; kind: "street" | "place" | "point"; note?: string };

const glass = "bg-[#0e1530]/70 text-white backdrop-blur-md border border-white/15 shadow-lg";

/** A small square icon button with a visible label for screen readers and a tooltip for the key. */
export function HudButton({ label, keyHint, onClick, pressed, children }: { label: string; keyHint?: string; onClick: () => void; pressed?: boolean; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={keyHint ? `${label} (${keyHint})` : label} title={keyHint ? `${label} (${keyHint})` : label} aria-pressed={pressed}
      className={`pointer-events-auto grid size-11 place-items-center rounded-control ${glass} hover:bg-[#26347a]/90 ${pressed ? "ring-2 ring-harvest" : ""}`}>
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
    </button>
  );
}
export const Icon = {
  map: <><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z" /><path d="M9 4v14M15 6v14" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  camera: <><path d="M3 8h4l2-3h6l2 3h4v11H3Z" /><circle cx="12" cy="13" r="3.5" /></>,
  soundOn: <><path d="M4 9h4l5-4v14l-5-4H4Z" /><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" /></>,
  soundOff: <><path d="M4 9h4l5-4v14l-5-4H4Z" /><path d="m17 9 5 6M22 9l-5 6" /></>,
  full: <><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></>,
  exitFull: <><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /></>,
  pause: <><path d="M8 5v14M16 5v14" /></>,
  phone: <><rect x="7" y="3" width="10" height="18" rx="2" /><path d="M11 18h2" /></>,
  home: <><path d="m3 11 9-7 9 7" /><path d="M5 10v10h14V10" /></>,
  journal: <><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4Z" /><path d="M5 17a3 3 0 0 1 3-3h11" /></>,
  people: <><circle cx="9" cy="8" r="3" /><path d="M3 20c0-3 3-5 6-5s6 2 6 5M16 5a3 3 0 0 1 0 6M18 15c2 .5 3 2.5 3 5" /></>,
  emote: <><circle cx="12" cy="12" r="9" /><path d="M8.5 14.5a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01" /></>,
};

/** Gauge for the vehicle being driven, or stamina on foot. */
function Gauge({ live, compact }: { live: Live; compact: boolean }) {
  if (live.vehicleType) {
    const spec = VEHICLE_SPECS[live.vehicleType];
    const v = kmh(live.speed), max = kmh(spec.maxSpeed);
    const frac = Math.min(1, Math.abs(live.speed) / spec.maxSpeed);
    const gear = live.speed < -0.3 ? "R" : Math.abs(live.speed) < 0.3 ? "N" : "D";
    const a0 = -220, a1 = 40, angle = a0 + (a1 - a0) * frac;
    const pt = (deg: number, r: number) => [60 + r * Math.cos((deg * Math.PI) / 180), 60 + r * Math.sin((deg * Math.PI) / 180)];
    const arc = (from: number, to: number, r: number) => { const [x0, y0] = pt(from, r), [x1, y1] = pt(to, r); return `M${x0} ${y0} A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x1} ${y1}`; };
    const [nx, ny] = pt(angle, 40);
    return (
      <div className={`flex items-center gap-2 rounded-panel ${compact ? "px-2 py-1" : "gap-3 px-3 py-2"} ${glass}`} role="status" aria-label={`${v} kilometres per hour, gear ${gear}`}>
        <svg viewBox="0 0 120 120" className={compact ? "size-16" : "size-24"} aria-hidden="true">
          <path d={arc(a0, a1, 48)} stroke="rgba(255,255,255,0.18)" strokeWidth="8" fill="none" strokeLinecap="round" />
          <path d={arc(a0, Math.max(a0 + 0.5, angle), 48)} stroke={frac > 0.85 ? "#e63946" : "#ffb703"} strokeWidth="8" fill="none" strokeLinecap="round" />
          {Array.from({ length: 9 }, (_, i) => { const d = a0 + ((a1 - a0) * i) / 8, [x0, y0] = pt(d, 36), [x1, y1] = pt(d, 40); return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke="rgba(255,255,255,0.5)" strokeWidth="2" />; })}
          <line x1="60" y1="60" x2={nx} y2={ny} stroke="#fff" strokeWidth="3" strokeLinecap="round" />
          <circle cx="60" cy="60" r="5" fill="#fff" />
          <text x="60" y="88" textAnchor="middle" fill="#fff" fontSize="22" fontWeight="700" fontFamily="var(--font-display)">{v}</text>
          <text x="60" y="102" textAnchor="middle" fill="rgba(255,255,255,0.7)" fontSize="9">km/h</text>
        </svg>
        <div className="text-sm leading-tight">
          <p className={`font-display font-bold text-harvest ${compact ? "text-2xl" : "text-3xl"}`}>{gear}{live.siren && <span className="ml-1 animate-pulse text-sm text-[#ff4d4d]">● SIREN</span>}</p>
          {!compact && <><p className="font-semibold capitalize">{spec.label}</p><p className="text-xs text-white/60">top {max} km/h</p></>}
          <div className="mt-1 w-20" aria-label={`Damage ${Math.round(live.wear * 100)} percent`}>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full" style={{ width: `${Math.max(3, live.wear * 100)}%`, background: live.wear > 0.6 ? "#e63946" : live.wear > 0.25 ? "#ffb703" : "#3fa36f" }} /></div>
            {!compact && <p className="text-[10px] text-white/55">{live.wear < 0.02 ? "No damage" : `Damage ${Math.round(live.wear * 100)}%`}</p>}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className={`${compact ? "w-28 px-2 py-1.5" : "w-44 px-3 py-2"} rounded-panel ${glass}`} role="status" aria-label={`On foot, stamina ${Math.round(live.stamina * 100)} percent`}>
      <p className="text-xs font-semibold uppercase tracking-wider text-white/70">{live.seated ? "Sitting" : live.emote ? live.emote : live.airborne ? "Jumping" : ({ still: live.crouching ? "Crouching" : "On foot", slow: "Strolling", walk: "Walking", run: "Running", sprint: "Sprinting", crouch: "Crouching" } as const)[live.gait]}</p>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-leaf transition-[width]" style={{ width: `${live.stamina * 100}%`, background: live.stamina < 0.2 ? "#e63946" : "#3fa36f" }} /></div>
      {!compact && <p className="mt-1 text-[11px] text-white/60">Stamina</p>}
    </div>
  );
}

function WeatherGlyph({ w }: { w: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      {w === "clear" && <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5" /></>}
      {w === "cloudy" && <path d="M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 18Z" />}
      {w === "rain" && <><path d="M7 14h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 14Z" /><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3" /></>}
      {w === "fog" && <path d="M4 9h16M3 13h18M5 17h14" />}
    </svg>
  );
}

export function Hud({ position, live, traffic, marks, dest, route, touch, onStopNav, onOpenMap, tokens, children }: {
  position: RefObject<Position>; live: RefObject<Live>; traffic: RefObject<TrafficCar[]>; marks: RefObject<MapMarks>; tokens: RefObject<Set<string>>;
  dest: Destination | null; route: Pt[] | null; touch: boolean; onStopNav: () => void; onOpenMap: () => void; children?: ReactNode;
}) {
  const [snap, setSnap] = useState<{ live: Live; street: StreetRecord | null; hour: number; weather: string; left: number; turn: number }>(() => ({ live: { ...live.current }, street: null, hour: env.hour, weather: env.settings.weather, left: 0, turn: 0 }));
  useEffect(() => {
    const id = setInterval(() => {
      const p = position.current, L = live.current;
      let left = 0, turn = 0;
      if (dest && route && route.length > 1) {
        left = Math.round(progressAlong(route, p.x, p.z).remaining);
        // Point the arrow at the route a little way ahead, relative to where the camera looks.
        let bestI = 0, bestD = Infinity;
        route.forEach(([x, z], i) => { const d = Math.hypot(x - p.x, z - p.z); if (d < bestD) { bestD = d; bestI = i; } });
        let target = route[route.length - 1];
        for (let i = bestI; i < route.length; i++) if (Math.hypot(route[i][0] - p.x, route[i][1] - p.z) > 14) { target = route[i]; break; }
        const world = Math.atan2(target[0] - p.x, target[1] - p.z);
        turn = Math.atan2(Math.sin(world - L.view), Math.cos(world - L.view));
      } else if (dest) {
        left = Math.round(Math.hypot(dest.x - p.x, dest.z - p.z));
        const world = Math.atan2(dest.x - p.x, dest.z - p.z);
        turn = Math.atan2(Math.sin(world - L.view), Math.cos(world - L.view));
      }
      setSnap({ live: { ...L }, street: streetAt(p.x, p.z), hour: env.hour, weather: env.settings.weather, left, turn });
    }, 120);
    return () => clearInterval(id);
  }, [position, live, dest, route]);
  const { street } = snap;
  const [zoom, setZoom] = useState(150);
  // Narrow screens (phones held upright) stack the HUD in rows under the buttons instead of using the corners.
  const [compact, setCompact] = useState(() => innerWidth < 640);
  useEffect(() => { const f = () => setCompact(innerWidth < 640); addEventListener("resize", f); return () => removeEventListener("resize", f); }, []);
  const map = compact ? 104 : touch ? 128 : 168;
  const row3 = dest ? "top-[calc(12.2rem+env(safe-area-inset-top))]" : "top-[calc(8rem+env(safe-area-inset-top))]";
  return (
    <>
      {/* Street name: what a driver would read off the sign. */}
      <div className={`pointer-events-none absolute flex flex-col items-center gap-2 ${compact ? "inset-x-3 top-[calc(3.9rem+env(safe-area-inset-top))]" : "left-1/2 top-[calc(4.1rem+env(safe-area-inset-top))] -translate-x-1/2 2xl:top-[calc(0.75rem+env(safe-area-inset-top))]"}`}>
        <div className={`${compact ? "w-full" : "min-w-48 max-w-[min(80vw,28rem)]"} rounded-panel px-4 py-1.5 text-center ${glass}`} role="status" aria-live="polite">
          {snap.live.room ? <>
            <p className="truncate font-display text-base font-bold sm:text-lg">{(snap.live.place ?? "Building").replace(/ \(placeholder\)$/, "")}</p>
            <p className="truncate text-[11px] text-white/70">Inside: {ROOMS[snap.live.room as RoomId]?.label ?? "room"} · a generic placeholder interior, not the real building</p>
          </> : <>
            <p className="truncate font-display text-base font-bold sm:text-lg">{street ? street.name : "Off the road"}</p>
            <p className="truncate text-[11px] text-white/70">
              {street ? [street.neighbourhoods.join(" · ") || "Ikole-Ekiti", STATUS_TEXT[street.status]].join(" — ") : "Ikole-Ekiti (game map)"}
            </p>
          </>}
        </div>
        {dest && (
          <div className={`pointer-events-auto flex items-center gap-3 rounded-panel px-3 py-1.5 ${compact ? "w-full" : ""} ${glass}`} role="status">
            <svg viewBox="0 0 24 24" className="size-8 shrink-0 text-harvest" style={{ transform: `rotate(${-snap.turn}rad)` }} aria-hidden="true">
              <path d="M12 2 20 20 12 15 4 20Z" fill="currentColor" />
            </svg>
            <div className="min-w-0 grow text-sm leading-tight">
              <p className="truncate font-semibold">To {dest.name}</p>
              <p className="text-white/70">{snap.left >= 1000 ? `${(snap.left / 1000).toFixed(1)} km` : `${snap.left} m`} · {Math.abs(snap.turn) < 0.35 ? "straight on" : snap.turn > 0 ? "bear left" : "bear right"}</p>
            </div>
            <button type="button" onClick={onStopNav} className="min-h-11 rounded-control border border-white/40 px-3 text-sm font-semibold hover:bg-white/10">End</button>
          </div>
        )}
      </div>

      {/* Minimap and clock. */}
      <div className={`pointer-events-none absolute flex flex-col items-start gap-2 ${compact ? `left-3 ${row3}` : touch ? "left-3 top-[calc(4.5rem+env(safe-area-inset-top))]" : "bottom-4 left-4"}`}>
        <div className={`flex items-center gap-2 rounded-control px-2.5 py-1 text-xs font-semibold ${glass}`} role="status" aria-label={`Time ${clockText(snap.hour)}, ${snap.weather}`}>
          <WeatherGlyph w={snap.weather} />
          <span>{clockText(snap.hour)}</span>
          <span className="text-white/60">{WEATHERS.find((w) => w.id === snap.weather)?.label}</span>
          <span className="text-white/60">· {CAMERA_LABEL[env.camera]}</span>
        </div>
        {!snap.live.room && <div className="relative">
          <Minimap position={position} live={live} traffic={traffic} marks={marks} size={map} onOpen={onOpenMap} zoom={zoom} tokens={tokens} />
          <div className="pointer-events-auto absolute -right-1 bottom-0 flex flex-col gap-1">
            <button type="button" aria-label="Zoom the minimap in" onClick={() => setZoom((z) => Math.max(60, z - 40))} className={`grid size-7 place-items-center rounded-full text-sm font-bold ${glass}`}>+</button>
            <button type="button" aria-label="Zoom the minimap out" onClick={() => setZoom((z) => Math.min(320, z + 40))} className={`grid size-7 place-items-center rounded-full text-sm font-bold ${glass}`}>−</button>
          </div>
        </div>}
      </div>

      {/* Speed or stamina. */}
      <div className={`pointer-events-none absolute ${compact ? `right-3 ${row3}` : touch ? "right-3 top-[calc(4.5rem+env(safe-area-inset-top))]" : "bottom-4 right-4"}`}>
        <Gauge live={snap.live} compact={compact} />
      </div>
      {children}
    </>
  );
}
