// Flat road meshes from the road list. Only three.js is imported, so the standalone preview can use it too.
import { BufferGeometry, Float32BufferAttribute } from "three";
import type { Road } from "@ikole/shared";

/** One flat strip for every road segment, in a single mesh. Each strip is lengthened by half a width so bends have no gaps. */
export function roadGeometry(roads: Road[]): BufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  for (const road of roads) {
    const half = road.width / 2;
    for (let i = 0; i + 1 < road.points.length; i++) {
      const [ax, az] = road.points[i], [bx, bz] = road.points[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len === 0) continue;
      const dx = (bx - ax) / len, dz = (bz - az) / len;
      const px = -dz * half, pz = dx * half;
      const ex = dx * half, ez = dz * half;
      const base = positions.length / 3;
      positions.push(ax - ex + px, 0, az - ez + pz, ax - ex - px, 0, az - ez - pz, bx + ex - px, 0, bz + ez - pz, bx + ex + px, 0, bz + ez + pz);
      index.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

type Strip = { a: [number, number]; b: [number, number] };
function pushQuad(positions: number[], index: number[], a: [number, number], b: [number, number], offset: number, halfWidth: number, y = 0) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len === 0) return;
  const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, nx = -dz, nz = dx;
  const ox = nx * offset, oz = nz * offset, px = nx * halfWidth, pz = nz * halfWidth;
  const base = positions.length / 3;
  positions.push(a[0] + ox + px, y, a[1] + oz + pz, a[0] + ox - px, y, a[1] + oz - pz, b[0] + ox - px, y, b[1] + oz - pz, b[0] + ox + px, y, b[1] + oz + pz);
  index.push(base, base + 2, base + 1, base, base + 3, base + 2);
}
function finish(positions: number[], index: number[]) {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Dashed paint along each road, `offset` metres from its middle (0 is the centre line). */
export function dashGeometry(roads: Road[], dash: number, gap: number, width: number, offset = 0, skipEnds = 6): BufferGeometry {
  const positions: number[] = [], index: number[] = [];
  for (const road of roads) {
    const pts = road.points;
    let total = 0;
    for (let i = 0; i + 1 < pts.length; i++) total += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    let walked = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len === 0) continue;
      const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
      for (let s = (dash + gap) - (walked % (dash + gap)); s < len; s += dash + gap) {
        const at = walked + s;
        if (at < skipEnds || at > total - skipEnds) continue;
        const e = Math.min(len, s + dash);
        pushQuad(positions, index, [a[0] + dx * s, a[1] + dz * s], [a[0] + dx * e, a[1] + dz * e], offset, width / 2);
      }
      walked += len;
    }
  }
  return finish(positions, index);
}

/** A band beside each road on both sides, from `inner` to `outer` metres out from the road's middle: pavements and kerbs. */
export function bandGeometry(roads: Road[], inner: (r: Road) => number, outer: (r: Road) => number): BufferGeometry {
  const positions: number[] = [], index: number[] = [];
  for (const road of roads) {
    const i0 = inner(road), o0 = outer(road), mid = (i0 + o0) / 2, half = (o0 - i0) / 2;
    for (let i = 0; i + 1 < road.points.length; i++) {
      const a = road.points[i], b = road.points[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len === 0) continue;
      // Stretch each piece a little so bends have no gaps.
      const dx = (b[0] - a[0]) / len * half, dz = (b[1] - a[1]) / len * half;
      const s: Strip = { a: [a[0] - dx, a[1] - dz], b: [b[0] + dx, b[1] + dz] };
      pushQuad(positions, index, s.a, s.b, mid, half);
      pushQuad(positions, index, s.a, s.b, -mid, half);
    }
  }
  return finish(positions, index);
}

/** Zebra crossings: white bars across the road a little before a junction, on every road that meets it. */
export function crossingGeometry(spots: { x: number; z: number; dirs: { d: [number, number]; width: number }[]; width: number }[]): BufferGeometry {
  const positions: number[] = [], index: number[] = [];
  for (const spot of spots) {
    for (const { d: [dx, dz], width } of spot.dirs) {
      // Across the road it belongs to, from kerb to kerb, set back from the junction.
      const cx = spot.x + dx * (spot.width / 2 + 3.5), cz = spot.z + dz * (spot.width / 2 + 3.5);
      const nx = -dz, nz = dx, bars = Math.floor((width / 2 - 0.4) / 1.0);
      for (let k = -bars; k <= bars; k++) {
        const ox = cx + nx * k * 1.0, oz = cz + nz * k * 1.0;
        pushQuad(positions, index, [ox - dx * 1.4, oz - dz * 1.4], [ox + dx * 1.4, oz + dz * 1.4], 0, 0.25);
      }
    }
  }
  return finish(positions, index);
}
