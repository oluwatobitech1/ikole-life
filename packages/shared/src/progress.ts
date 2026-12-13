// Exploring pays off: streets and neighbourhoods discovered, places visited, tokens collected, achievements and challenges.
// Pure functions over a plain record, so they can be tested and, later, checked by a server.
// IMPORTANT: progress is kept in the player's own browser. Anyone can edit that, so nothing of real value (prizes,
// rankings) may depend on it until it is stored and validated on a server.
import { LANDMARKS, ROADS } from "./town";
import { NEIGHBOURHOOD_AREAS, STREETS, neighbourhoodAt, streetAt, type StreetRecord } from "./streets";

export type Achievement = { id: string; label: string; text: string; reward: number };
export const ACHIEVEMENTS: Achievement[] = [
  { id: "first-steps", label: "First steps", text: "Walk 200 metres.", reward: 500 },
  { id: "behind-the-wheel", label: "Behind the wheel", text: "Drive 1 kilometre.", reward: 1000 },
  { id: "street-finder", label: "Street finder", text: "Discover 10 streets.", reward: 2000 },
  { id: "street-scholar", label: "Street scholar", text: "Discover 30 streets.", reward: 5000 },
  { id: "good-neighbour", label: "Good neighbour", text: "Visit all seven neighbourhoods.", reward: 4000 },
  { id: "sightseer", label: "Sightseer", text: "Visit 8 named places.", reward: 3000 },
  { id: "collector", label: "Collector", text: "Collect 10 town tokens.", reward: 3000 },
  { id: "night-owl", label: "Night owl", text: "Be out in town after 21:00.", reward: 800 },
  { id: "rainy-day", label: "Rainy day", text: "Drive 500 metres in the rain.", reward: 1000 },
  { id: "window-shopper", label: "Window shopper", text: "Go into 5 different buildings.", reward: 1500 },
  { id: "life-of-the-party", label: "Life of the party", text: "Use 5 different emotes.", reward: 800 },
  { id: "challenger", label: "Challenger", text: "Complete 3 challenges.", reward: 5000 },
];

/** Town tokens: small markers to find, spread along the roads. Every 5 unlock a piece of clothing. */
export type Token = { id: string; x: number; z: number };
export const TOKENS: Token[] = (() => {
  const out: Token[] = [];
  let seed = 4242;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const roads = ROADS.filter((r) => r.points.length > 1);
  for (let k = 0; out.length < 30 && k < 400; k++) {
    const r = roads[Math.floor(rand() * roads.length)], i = Math.floor(rand() * (r.points.length - 1));
    const [a, b] = [r.points[i], r.points[i + 1]], t = 0.2 + rand() * 0.6, side = rand() < 0.5 ? -1 : 1;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len;
    // On the pavement or verge, never in the middle of the road.
    const off = (r.width / 2 + (r.width >= 6 ? 1.2 : 0.8)) * side;
    const x = a[0] + (b[0] - a[0]) * t + nx * off, z = a[1] + (b[1] - a[1]) * t + nz * off;
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 60)) continue;
    out.push({ id: `token-${out.length + 1}`, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 });
  }
  return out;
})();

export type SavedPlace = { name: string; x: number; z: number };
export type Challenge = {
  id: string; label: string; text: string; reward: number; seconds: number;
  /** What finishes it: reaching a street, visiting streets in a neighbourhood, reaching a place, or collecting tokens. */
  goal: { kind: "street"; streetId: string } | { kind: "hood"; name: string; count: number } | { kind: "place"; name: string; x: number; z: number } | { kind: "tokens"; count: number };
};
export type ActiveChallenge = Challenge & { started: number; startCount: number };

export type Progress = {
  streets: string[]; hoods: string[]; places: string[]; tokens: string[]; rooms: string[]; emotes: string[];
  achievements: string[]; challenges: string[];
  walked: number; driven: number; rainDriven: number;
  saved: SavedPlace[];
  last: { x: number; z: number; facing: number; vehicle: string | null } | null;
};
export const newProgress = (): Progress => ({
  streets: [], hoods: [], places: [], tokens: [], rooms: [], emotes: [], achievements: [], challenges: [], walked: 0, driven: 0, rainDriven: 0, saved: [], last: null,
});

/** Turns whatever was stored back into valid progress, dropping anything unknown or malformed. */
export function sanitiseProgress(raw: unknown): Progress {
  const p = newProgress();
  if (typeof raw !== "object" || raw === null) return p;
  const r = raw as Record<string, unknown>;
  const ids = (v: unknown, ok: (s: string) => boolean, max = 500) => (Array.isArray(v) ? [...new Set(v.filter((s): s is string => typeof s === "string" && ok(s)))].slice(0, max) : []);
  const streetIds = new Set(STREETS.map((s) => s.id)), hoodNames = new Set(NEIGHBOURHOOD_AREAS.map((n) => n.name)), placeNames = new Set(LANDMARKS.map((l) => l.name));
  const tokenIds = new Set(TOKENS.map((t) => t.id)), achIds = new Set(ACHIEVEMENTS.map((a) => a.id));
  const num = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(v, max) : 0);
  p.streets = ids(r.streets, (s) => streetIds.has(s)); p.hoods = ids(r.hoods, (s) => hoodNames.has(s)); p.places = ids(r.places, (s) => placeNames.has(s));
  p.tokens = ids(r.tokens, (s) => tokenIds.has(s)); p.rooms = ids(r.rooms, (s) => /^[\w .()'&-]{1,80}@-?\d+,-?\d+$/.test(s), 200);
  p.emotes = ids(r.emotes, (s) => /^[a-z]{2,12}$/.test(s), 20); p.achievements = ids(r.achievements, (s) => achIds.has(s));
  p.challenges = ids(r.challenges, (s) => /^[\w-]{1,60}$/.test(s), 200);
  p.walked = num(r.walked, 1e8); p.driven = num(r.driven, 1e8); p.rainDriven = num(r.rainDriven, 1e8);
  p.saved = Array.isArray(r.saved) ? r.saved.flatMap((s) => {
    const o = s as Record<string, unknown>;
    return typeof o?.name === "string" && typeof o.x === "number" && typeof o.z === "number" && Number.isFinite(o.x) && Number.isFinite(o.z) && Math.abs(o.x) < 2000 && Math.abs(o.z) < 2000
      ? [{ name: o.name.slice(0, 40), x: o.x, z: o.z }] : [];
  }).slice(0, 20) : [];
  const l = r.last as Record<string, unknown> | null;
  if (l && typeof l.x === "number" && typeof l.z === "number" && Number.isFinite(l.x) && Number.isFinite(l.z) && Math.abs(l.x) < 600 && Math.abs(l.z) < 600)
    p.last = { x: l.x, z: l.z, facing: typeof l.facing === "number" && Number.isFinite(l.facing) ? l.facing : 0, vehicle: typeof l.vehicle === "string" ? l.vehicle.slice(0, 40) : null };
  return p;
}

export type ProgressEvent =
  | { kind: "street"; street: StreetRecord } | { kind: "hood"; name: string } | { kind: "place"; name: string } | { kind: "token"; count: number }
  | { kind: "achievement"; achievement: Achievement } | { kind: "challenge"; challenge: Challenge } | { kind: "challenge-failed"; challenge: Challenge };

/** What happened since last time: call a few times a second with where the player is. Returns the new progress and the events. */
export function tickProgress(p: Progress, at: { x: number; z: number; hour: number; raining: boolean; walked: number; driven: number; indoors: boolean }, active: ActiveChallenge | null, now: number): { progress: Progress; events: ProgressEvent[]; active: ActiveChallenge | null } {
  const events: ProgressEvent[] = [];
  const next: Progress = { ...p, walked: p.walked + at.walked, driven: p.driven + at.driven, rainDriven: p.rainDriven + (at.raining ? at.driven : 0) };
  if (!at.indoors) {
    const street = streetAt(at.x, at.z);
    if (street && !street.name.startsWith("Unnamed") && !next.streets.includes(street.id)) { next.streets = [...next.streets, street.id]; events.push({ kind: "street", street }); }
    const hood = neighbourhoodAt(at.x, at.z);
    if (Math.hypot(hood.x - at.x, hood.z - at.z) < 90 && !next.hoods.includes(hood.name)) { next.hoods = [...next.hoods, hood.name]; events.push({ kind: "hood", name: hood.name }); }
    for (const l of LANDMARKS) if (l.major && !next.places.includes(l.name) && Math.hypot(l.x - at.x, l.z - at.z) < 22) { next.places = [...next.places, l.name]; events.push({ kind: "place", name: l.name }); }
    for (const t of TOKENS) if (!next.tokens.includes(t.id) && Math.hypot(t.x - at.x, t.z - at.z) < 1.8) { next.tokens = [...next.tokens, t.id]; events.push({ kind: "token", count: next.tokens.length }); }
  }
  // Challenges: finished or out of time.
  let still = active;
  if (active) {
    const g = active.goal;
    const done = g.kind === "street" ? next.streets.includes(g.streetId) && streetAt(at.x, at.z)?.id === g.streetId
      : g.kind === "hood" ? next.streets.filter((id) => STREETS.find((s) => s.id === id)?.neighbourhoods.includes(g.name)).length - active.startCount >= g.count
      : g.kind === "place" ? Math.hypot(g.x - at.x, g.z - at.z) < 20
      : next.tokens.length - active.startCount >= g.count;
    if (done) { next.challenges = [...next.challenges, active.id]; events.push({ kind: "challenge", challenge: active }); still = null; }
    else if (now - active.started > active.seconds * 1000) { events.push({ kind: "challenge-failed", challenge: active }); still = null; }
  }
  // Achievements.
  const has = (id: string) => next.achievements.includes(id);
  const earn = (id: string, ok: boolean) => { if (ok && !has(id)) { next.achievements = [...next.achievements, id]; events.push({ kind: "achievement", achievement: ACHIEVEMENTS.find((a) => a.id === id)! }); } };
  earn("first-steps", next.walked >= 200);
  earn("behind-the-wheel", next.driven >= 1000);
  earn("street-finder", next.streets.length >= 10);
  earn("street-scholar", next.streets.length >= 30);
  earn("good-neighbour", next.hoods.length >= NEIGHBOURHOOD_AREAS.length);
  earn("sightseer", next.places.length >= 8);
  earn("collector", next.tokens.length >= 10);
  earn("night-owl", !at.indoors && (at.hour >= 21 || at.hour < 4));
  earn("rainy-day", next.rainDriven >= 500);
  earn("window-shopper", next.rooms.length >= 5);
  earn("life-of-the-party", next.emotes.length >= 5);
  earn("challenger", next.challenges.length >= 3);
  return { progress: next, events, active: still };
}

/** A new challenge, picked for where the player is: something that can be done in the time given. */
export function newChallenge(p: Progress, at: { x: number; z: number }, now: number, seed = now): ActiveChallenge {
  let s = Math.floor(seed) % 2147483647 || 1;
  const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const kind = Math.floor(rand() * 4);
  const placed = STREETS.filter((x) => x.geometry && !x.name.startsWith("Unnamed") && x.kind !== "Main road" && !p.streets.includes(x.id));
  const near = placed.map((x) => ({ x, d: Math.hypot(x.geometry![0][0] - at.x, x.geometry![0][1] - at.z) })).filter((o) => o.d > 120 && o.d < 480);
  let c: Challenge;
  if (kind === 0 && near.length) {
    const t = near[Math.floor(rand() * near.length)].x;
    c = { id: `find-${t.id}`, label: `Find ${t.name}`, text: `Get to ${t.name} (${t.neighbourhoods.join(", ")}) before time runs out. Its position in the game is provisional.`, reward: 2500, seconds: 240, goal: { kind: "street", streetId: t.id } };
  } else if (kind === 1) {
    const h = NEIGHBOURHOOD_AREAS[Math.floor(rand() * NEIGHBOURHOOD_AREAS.length)];
    c = { id: `hood-${h.slug}-${now}`, label: `Explore ${h.name}`, text: `Discover 3 new streets in ${h.name} (placeholder area).`, reward: 3000, seconds: 420, goal: { kind: "hood", name: h.name, count: 3 } };
  } else if (kind === 2) {
    const places = LANDMARKS.filter((l) => l.major && Math.hypot(l.x - at.x, l.z - at.z) > 150);
    const l = places[Math.floor(rand() * places.length)] ?? LANDMARKS[0];
    c = { id: `go-${l.name.toLowerCase().replace(/[^a-z]+/g, "-")}-${now}`, label: `Race to ${l.name}`, text: `Get to ${l.name} as fast as you can.`, reward: 2000, seconds: 180, goal: { kind: "place", name: l.name, x: l.x, z: l.z } };
  } else {
    c = { id: `tokens-${now}`, label: "Token hunt", text: "Collect 2 town tokens. They glow gold beside the roads; the map shows the ones near you.", reward: 2500, seconds: 360, goal: { kind: "tokens", count: 2 } };
  }
  const startCount = c.goal.kind === "hood" ? p.streets.filter((id) => STREETS.find((x) => x.id === id)?.neighbourhoods.includes((c.goal as { name: string }).name)).length : c.goal.kind === "tokens" ? p.tokens.length : 0;
  return { ...c, started: now, startCount };
}
