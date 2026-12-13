// Time of day, weather and camera mode: read every frame by the lights, sky, rain, sound and HUD.
// Plain mutable objects, not React state: they change continuously and React must not re-render for them.
// Settings the player chooses are saved in this browser.

export type Weather = "clear" | "cloudy" | "rain" | "fog";
/** On foot: third person, over the shoulder, first person. In a vehicle: chase (third), dashboard (first), cinematic. */
export type CameraMode = "third" | "shoulder" | "first" | "cinematic";
export const CAMERA_LABEL: Record<CameraMode, string> = { third: "Third person", shoulder: "Shoulder", first: "First person", cinematic: "Cinematic" };
/** The next camera when C is pressed. */
export const nextCamera = (now: CameraMode, driving: boolean): CameraMode => driving
  ? (now === "third" || now === "shoulder" ? "first" : now === "first" ? "cinematic" : "third")
  : (now === "third" || now === "cinematic" ? "shoulder" : now === "shoulder" ? "first" : "third");
export type GameMode = "free" | "drive" | "discovery" | "walk" | "navigate" | "challenge" | "multiplayer";

export const WEATHERS: { id: Weather; label: string }[] = [
  { id: "clear", label: "Clear" }, { id: "cloudy", label: "Cloudy" }, { id: "rain", label: "Rain" }, { id: "fog", label: "Fog" },
];
export const GAME_MODES: { id: GameMode; label: string; text: string }[] = [
  { id: "free", label: "Free Explore", text: "Walk, drive and wander the whole town." },
  { id: "drive", label: "Drive Mode", text: "Start behind the wheel and cruise the mapped roads." },
  { id: "discovery", label: "Street Discovery", text: "Search the street directory and visit names in the game town." },
  { id: "walk", label: "Walk Mode", text: "Explore on foot only, at street level." },
  { id: "navigate", label: "Navigation", text: "Pick a destination and follow the route." },
  { id: "challenge", label: "Challenges", text: "Timed street-finding and exploring tasks for rewards." },
  { id: "multiplayer", label: "Multiplayer", text: "Explore together on a shared server (needs a server to be set up)." },
];

export type EnvSettings = {
  /** How many computer-driven vehicles and townspeople, and whether police and ambulances go about. */
  traffic: "off" | "light" | "normal" | "busy"; people: "few" | "normal" | "many"; emergency: boolean;
  showFps: boolean; rotateMap: boolean;
  /** Fixed hour (0 to 24) or null to let the day run. */
  fixedHour: number | null;
  /** Game minutes per real second when the day runs. 1 means a full day in 24 real minutes. */
  daySpeed: number;
  weather: Weather;
  music: number; sfx: number;
};
export const DEFAULT_ENV: EnvSettings = { fixedHour: null, daySpeed: 1, weather: "clear", music: 0.5, sfx: 0.9, traffic: "normal", people: "normal", emergency: true, showFps: false, rotateMap: true };

const KEY = "ikole:env";
export function loadEnv(): EnvSettings {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<EnvSettings> | null;
    if (!o || typeof o !== "object") return DEFAULT_ENV;
    const num = (v: unknown, min: number, max: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : d);
    return {
      fixedHour: o.fixedHour === null || o.fixedHour === undefined ? null : num(o.fixedHour, 0, 24, 10),
      daySpeed: num(o.daySpeed, 0, 20, 1),
      weather: WEATHERS.some((w) => w.id === o.weather) ? (o.weather as Weather) : "clear",
      music: num(o.music, 0, 1, 0.5), sfx: num(o.sfx, 0, 1, 0.9),
      traffic: o.traffic === "off" || o.traffic === "light" || o.traffic === "busy" ? o.traffic : "normal",
      people: o.people === "few" || o.people === "many" ? o.people : "normal",
      emergency: o.emergency !== false, showFps: o.showFps === true, rotateMap: o.rotateMap !== false,
    };
  } catch { return DEFAULT_ENV; }
}
export function saveEnv(s: EnvSettings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* this visit only */ } }

/** What the world looks like right now. `night` is 0 in full day and 1 in full night; the others ease towards the weather. */
export const env = {
  hour: 9.5,
  settings: DEFAULT_ENV,
  camera: "third" as CameraMode,
  night: 0,
  /** 0 to 1: how hard it is raining, how wet the roads are, how thick the fog is, how cloudy, how windy. */
  rain: 0, wet: 0, fog: 0, cloud: 0.2, wind: 0.2,
  /** Inside a building: no rain falls on the camera and the town is not drawn. */
  indoors: false,
  /** Seconds of camera shake left, and how strong. */
  shake: 0, shakeStrength: 0,
  sun: { x: 0.5, y: 0.8, z: 0.3 },
};

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Moves the clock and eases the weather. Called once a frame by the scene. */
export function tickEnv(dt: number) {
  const s = env.settings;
  if (s.fixedHour !== null) env.hour = s.fixedHour;
  else env.hour = (env.hour + (dt * s.daySpeed) / 60 + 24) % 24;
  // Ikole is near the equator: sunrise about 06:30, sunset about 18:45, all year round.
  const angle = ((env.hour - 6.6) / 12.2) * Math.PI;
  const up = Math.sin(angle);
  env.sun = { x: Math.cos(angle) * 0.8, y: up, z: 0.35 };
  env.night = 1 - smooth(-0.12, 0.18, up);
  const ease = (v: number, target: number, rate: number) => v + (target - v) * Math.min(1, dt * rate);
  const w = s.weather;
  env.rain = ease(env.rain, w === "rain" ? 1 : 0, 0.4);
  env.wet = ease(env.wet, w === "rain" ? 1 : 0, w === "rain" ? 0.15 : 0.03);
  env.fog = ease(env.fog, w === "fog" ? 1 : w === "rain" ? 0.45 : 0, 0.3);
  env.cloud = ease(env.cloud, w === "clear" ? 0.2 : w === "cloudy" ? 0.75 : w === "rain" ? 1 : 0.6, 0.3);
  // Wind: gusty in rain and under cloud, a breeze otherwise.
  const gust = 0.5 + 0.5 * Math.sin(env.hour * 40) * Math.sin(env.hour * 97);
  env.wind = ease(env.wind, (w === "rain" ? 0.75 : w === "cloudy" ? 0.45 : 0.2) * (0.7 + 0.3 * gust), 0.5);
  env.shake = Math.max(0, env.shake - dt);
}

export const clockText = (hour: number) => {
  const h = Math.floor(hour), m = Math.floor((hour - h) * 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};
