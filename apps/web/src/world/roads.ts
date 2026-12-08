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
