// The road network: every road joined into a graph of junctions, so that cars can drive routes and players can be guided.
// Built from ROADS in town.ts. Units are metres; x is east and z is south.
import { LANDMARKS, ROADS, type Landmark } from "./town";

export type Pt = [number, number];
export type RoadLink = { to: number; len: number; width: number };
export type RoadNode = { id: number; x: number; z: number; links: RoadLink[] };

/** Vertices closer than this are the same junction. */
const SNAP = 8;
/** A road ending within this of another road is joined onto it. */
const JOIN = 14;

function project(p: Pt, a: Pt, b: Pt) {
  const vx = b[0] - a[0], vz = b[1] - a[1], len2 = vx * vx + vz * vz;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vz) / len2));
  const pt: Pt = [a[0] + t * vx, a[1] + t * vz];
  return { pt, d: Math.hypot(p[0] - pt[0], p[1] - pt[1]) };
}

function build(): RoadNode[] {
  const polys = ROADS.map((r) => ({ width: r.width, pts: r.points.map((p): Pt => [p[0], p[1]]) }));
  // Where a road ends beside another road, split that road there and join the end onto it.
  polys.forEach((road, ri) => {
    for (const end of [0, road.pts.length - 1]) {
      const e = road.pts[end];
      let best: { rj: number; seg: number; pt: Pt; d: number } | null = null;
      for (let rj = 0; rj < polys.length; rj++) {
        if (rj === ri) continue;
        const other = polys[rj];
        for (let s = 0; s + 1 < other.pts.length; s++) {
          const pr = project(e, other.pts[s], other.pts[s + 1]);
          if (pr.d <= JOIN && (best === null || pr.d < best.d)) best = { rj, seg: s, pt: pr.pt, d: pr.d };
        }
      }
      if (!best) continue;
      const other = polys[best.rj];
      const near = other.pts.findIndex((v) => Math.hypot(v[0] - best!.pt[0], v[1] - best!.pt[1]) < SNAP);
      let target: Pt;
      if (near >= 0) target = other.pts[near];
      else { other.pts.splice(best.seg + 1, 0, best.pt); target = best.pt; }
      road.pts[end] = [target[0], target[1]];
    }
  });
  const nodes: RoadNode[] = [];
  const nodeAt = (p: Pt) => {
    const hit = nodes.find((n) => Math.hypot(n.x - p[0], n.z - p[1]) < SNAP);
    if (hit) return hit.id;
    nodes.push({ id: nodes.length, x: p[0], z: p[1], links: [] });
    return nodes.length - 1;
  };
  for (const road of polys) {
    let prev = -1;
    for (const p of road.pts) {
      const id = nodeAt(p);
      if (prev >= 0 && prev !== id) {
        const a = nodes[prev], b = nodes[id], len = Math.hypot(a.x - b.x, a.z - b.z);
        if (!a.links.some((l) => l.to === id)) { a.links.push({ to: id, len, width: road.width }); b.links.push({ to: prev, len, width: road.width }); }
      }
      prev = id;
    }
  }
  return nodes;
}

export const NODES: RoadNode[] = build();

// Only the largest connected piece of road is used for routes and traffic, so nothing is ever sent somewhere unreachable.
const MAIN_NODES: Set<number> = (() => {
  const seen = new Set<number>();
  let best = new Set<number>();
  for (const n of NODES) {
    if (seen.has(n.id)) continue;
    const comp = new Set<number>([n.id]);
    const queue = [n.id];
    while (queue.length) for (const l of NODES[queue.pop()!].links) if (!comp.has(l.to)) { comp.add(l.to); queue.push(l.to); }
    comp.forEach((id) => seen.add(id));
    if (comp.size > best.size) best = comp;
  }
  return best;
})();
export const isOnNetwork = (id: number) => MAIN_NODES.has(id);
export const NETWORK_NODES: RoadNode[] = NODES.filter((n) => MAIN_NODES.has(n.id));

export function nearestNode(x: number, z: number): RoadNode {
  let best = NETWORK_NODES[0], bd = Infinity;
  for (const n of NETWORK_NODES) { const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; best = n; } }
  return best;
}

/** The shortest way along roads between two junctions, as junction ids, or null. */
export function findNodeRoute(from: number, to: number): number[] | null {
  const n = NODES.length;
  const dist = new Array<number>(n).fill(Infinity), prev = new Array<number>(n).fill(-1), done = new Array<boolean>(n).fill(false);
  dist[from] = 0;
  for (;;) {
    let u = -1, best = Infinity;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
    if (u < 0 || u === to) break;
    done[u] = true;
    for (const l of NODES[u].links) if (dist[u] + l.len < dist[l.to]) { dist[l.to] = dist[u] + l.len; prev[l.to] = u; }
  }
  if (!Number.isFinite(dist[to])) return null;
  const path = [to];
  while (path[0] !== from) path.unshift(prev[path[0]]);
  return path;
}

export const polylineLength = (pts: Pt[]) => pts.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

export type Route = { points: Pt[]; length: number };
/** A road route between two places: from where you are, along the roads, to the door. */
export function findRoute(from: { x: number; z: number }, to: { x: number; z: number }): Route | null {
  const a = nearestNode(from.x, from.z), b = nearestNode(to.x, to.z);
  const ids = findNodeRoute(a.id, b.id);
  if (!ids) return null;
  const points: Pt[] = [[from.x, from.z], ...ids.map((i): Pt => [NODES[i].x, NODES[i].z]), [to.x, to.z]];
  return { points, length: polylineLength(points) };
}

/** How far along a route a point is, how far it is from the route, and how much is left. */
export function progressAlong(points: Pt[], x: number, z: number): { remaining: number; offRoute: number } {
  let bestD = Infinity, bestAt = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    const pr = project([x, z], points[i], points[i + 1]);
    if (pr.d < bestD) { bestD = pr.d; bestAt = i; }
  }
  const pr = project([x, z], points[bestAt], points[bestAt + 1] ?? points[bestAt]);
  let remaining = Math.hypot(points[bestAt + 1]?.[0] - pr.pt[0] || 0, points[bestAt + 1]?.[1] - pr.pt[1] || 0);
  for (let i = bestAt + 1; i + 1 < points.length; i++) remaining += Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]);
  return { remaining, offRoute: bestD };
}

export const DESTINATIONS: Landmark[] = [...LANDMARKS].sort((a, b) => Number(!!b.major) - Number(!!a.major) || a.name.localeCompare(b.name));

// ---- Traffic lights ----
export type Light = "green" | "yellow" | "red";
export const CYCLE = 28, GREEN = 11, YELLOW = 3;
/** Group 0 is traffic moving east-west, group 1 north-south. They are never green together. */
export function lightState(junction: number, group: 0 | 1, nowSeconds: number): Light {
  const t = (((nowSeconds + junction * 5) % CYCLE) + CYCLE) % CYCLE;
  const u = (t - (group === 0 ? 0 : CYCLE / 2) + CYCLE) % CYCLE;
  return u < GREEN ? "green" : u < GREEN + YELLOW ? "yellow" : "red";
}
export const approachGroup = (dx: number, dz: number): 0 | 1 => (Math.abs(dx) >= Math.abs(dz) ? 0 : 1);

/** Junctions near the centre where a main road meets another road, at least 40 m apart. */
export const JUNCTIONS: { node: number; x: number; z: number }[] = (() => {
  const out: { node: number; x: number; z: number }[] = [];
  for (const n of NETWORK_NODES) {
    if (n.links.length < 3 || !n.links.some((l) => l.width >= 6) || Math.hypot(n.x, n.z) > 260) continue;
    if (out.some((j) => Math.hypot(j.x - n.x, j.z - n.z) < 40)) continue;
    out.push({ node: n.id, x: n.x, z: n.z });
  }
  return out;
})();
const JUNCTION_NODES = new Set(JUNCTIONS.map((j) => j.node));
export const hasLight = (node: number) => JUNCTION_NODES.has(node);
