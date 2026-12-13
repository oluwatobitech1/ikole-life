// Builds the prototype's PLACEHOLDER models from code: `pnpm assets`.
// Original geometry made for this project. No third-party models or textures.
import { Document, NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { meshopt, weld } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, ExtrudeGeometry, IcosahedronGeometry, Matrix4, Shape, SphereGeometry, Vector3 } from "three";
import { mkdirSync } from "node:fs";
import { KINDS, type Kind } from "../packages/shared/src/world";

type Part = { geometry: BufferGeometry; colour: string };
const part = (geometry: BufferGeometry, colour: string, x = 0, y = 0, z = 0, turnY = 0): Part => ({
  geometry: geometry.applyMatrix4(new Matrix4().makeRotationY(turnY).setPosition(x, y, z)), colour,
});
const box = (w: number, h: number, d: number, colour: string, x = 0, y = h / 2, z = 0) => part(new BoxGeometry(w, h, d), colour, x, y, z);
const post = (r: number, h: number, colour: string, x = 0, z = 0) => part(new CylinderGeometry(r, r, h, 6), colour, x, h / 2, z);
/** A four-sided roof covering w by d, starting at height y. */
const roof = (w: number, d: number, h: number, colour: string, y: number) => {
  const g = new ConeGeometry(Math.SQRT1_2, h, 4).rotateY(Math.PI / 4).scale(w, 1, d);
  return part(g, colour, 0, y + h / 2, 0);
};
/** Lumpy, smooth-shaded clumps of foliage: a sphere pushed in and out by a smooth function of position, so a clump looks grown, not machined. */
function clumps(seed: number, spec: [number, number, number, number][], colours: string[]): Part[] {
  return spec.map(([x, y, z, r], i) => {
    const g = new IcosahedronGeometry(r, 2);
    const pos = g.getAttribute("position");
    const normal = new Float32Array(pos.count * 3);
    const v = new Vector3();
    const phase = seed * 0.37 + i * 1.9;
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k);
      const d = v.clone().normalize();
      // Same position gives the same push, so the surface stays closed.
      const bump = 1 + 0.1 * Math.sin(d.x * 5.1 + phase) * Math.cos(d.y * 4.3 + phase * 0.7) + 0.07 * Math.sin(d.z * 7.3 + d.x * 3.1 + phase);
      pos.setXYZ(k, d.x * r * bump, d.y * r * bump * 0.86, d.z * r * bump);
      normal.set([d.x, d.y, d.z], k * 3);
    }
    g.setAttribute("normal", new BufferAttribute(normal, 3));
    g.userData.smooth = true;
    return part(g, colours[i % colours.length], x, y, z);
  });
}
const size = (kind: Kind) => (KINDS[kind].footprint as { box: [number, number] }).box;

/** Doors and windows are thin slabs on the +z face, kept inside the footprint. */
function building(kind: "hall" | "house" | "shop" | "kiosk", wall: string, roofColour: string, height: number, windows: number[], sideWindows = false): Part[] {
  const [w, d] = size(kind);
  const front = d / 2 - 0.06;
  return flat(
    box(w, 0.25, d, "#8a7a6a"),
    box(w - 0.2, height, d - 0.2, wall, 0, 0.25 + height / 2, 0),
    roof(w + 0.6, d + 0.6, height * 0.45, roofColour, height + 0.25),
    box(1.1, 2, 0.1, "#4a3324", 0, 1.25, front),
    windows.map((x) => win(x, 1.75, front, 1, 0.9)).flat(),
    sideWindows ? [winSide(w / 2 - 0.06, 1.75, 0, 1, 0.9), winSide(-(w / 2 - 0.06), 1.75, 0, 1, 0.9)].flat() : [],
  );
}

// ---- Pieces for the town's buildings ----
const GLASS = "#2f4558", FRAME = "#ece6da", DOOR = "#5a3a24";
/** A window on a front or back face (in the x-y plane), with a light frame and louvre bars. */
function win(x: number, y: number, z: number, w: number, h: number): Part[] {
  return [box(w + 0.16, h + 0.16, 0.08, FRAME, x, y, z), box(w, h, 0.12, GLASS, x, y, z), ...[-0.25, 0, 0.25].map((k) => box(w, 0.04, 0.14, "#8fa3b3", x, y + k * h, z))];
}
/** A window on a side face (in the z-y plane). */
function winSide(x: number, y: number, z: number, w: number, h: number): Part[] {
  return [box(0.08, h + 0.16, w + 0.16, FRAME, x, y, z), box(0.12, h, w, GLASS, x, y, z), ...[-0.25, 0, 0.25].map((k) => box(0.14, 0.04, w, "#8fa3b3", x, y + k * h, z))];
}
/** A pitched roof with its ridge along z: w wide, d long, h high, sitting at height y, centred on z. */
function gable(w: number, d: number, h: number, colour: string, y: number, z = 0): Part {
  const s = new Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
  const g = new ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
  return part(g, colour, 0, y, z);
}
const cyl = (rTop: number, rBottom: number, h: number, colour: string, x = 0, y = h / 2, z = 0, seg = 12) => part(new CylinderGeometry(rTop, rBottom, h, seg), colour, x, y, z);
type Nested = Part | Nested[];
const flat = (...parts: Nested[]): Part[] => parts.flat(Infinity as 10) as Part[];

function bungalow(): Part[] {
  // Main block set back behind a veranda on four pillars, under one hipped roof.
  return flat(
    box(8, 0.3, 6, "#8a7a6a"),
    box(7.8, 2.7, 4.2, "#f1e9dc", 0, 0.3 + 1.35, -0.8),
    box(7.8, 0.12, 1.7, "#b9ad9c", 0, 0.36, 2.15),
    [-3.6, -1.2, 1.2, 3.6].map((x) => box(0.28, 2.6, 0.28, "#f6f1e8", x, 0.3 + 1.3, 2.75)),
    box(1.0, 2.1, 0.1, DOOR, 0, 0.3 + 1.05, 1.32),
    win(-2.4, 1.6, 1.32, 1.1, 1), win(2.4, 1.6, 1.32, 1.1, 1), win(0, 1.6, -2.93, 1.1, 1),
    winSide(3.93, 1.6, -0.8, 1.1, 1), winSide(-3.93, 1.6, -0.8, 1.1, 1),
    roof(8.8, 6.8, 1.5, "#8a8f94", 3.0),
    box(8.2, 0.2, 0.2, "#7b7f83", 0, 2.95, 3.0),
  );
}
function storey(): Part[] {
  return flat(
    box(8, 0.25, 7, "#8a7a6a"),
    box(7.8, 3, 6.8, "#efe4d0", 0, 0.25 + 1.5, 0),
    box(7.8, 2.75, 5.8, "#efe4d0", 0, 3.25 + 1.375, -0.5),
    box(7.8, 0.18, 1.2, "#cfc4b2", 0, 3.3, 2.9),
    [-3.5, -1.75, 0, 1.75, 3.5].map((x) => box(0.08, 0.9, 0.08, "#3d3f42", x, 3.85, 3.45)),
    box(7.8, 0.08, 0.08, "#3d3f42", 0, 4.3, 3.45),
    box(1.2, 2.2, 0.1, DOOR, 0, 0.25 + 1.1, 3.42), box(1.0, 2.1, 0.1, DOOR, 0, 3.3 + 1.05, 2.42),
    win(-2.2, 1.5, 3.42, 1.1, 1), win(2.2, 1.5, 3.42, 1.1, 1), win(-2.2, 4.3, 2.42, 1.1, 1), win(2.2, 4.3, 2.42, 1.1, 1),
    winSide(3.93, 1.5, 0, 1.1, 1), winSide(3.93, 4.3, 0, 1.1, 1), winSide(-3.93, 4.3, 0, 1.1, 1), winSide(-3.93, 1.5, 0, 1.1, 1),
    roof(8.6, 6.6, 1.6, "#7a4a3a", 6.0),
  );
}
function shopRow(): Part[] {
  const signs = ["#c0392b", "#1f6b45", "#26347a"];
  return flat(
    box(13, 0.3, 5, "#8a7a6a"),
    box(12.8, 3.4, 4.8, "#e9dcc6", 0, 0.3 + 1.7, 0),
    box(13, 0.5, 5, "#d7c8b0", 0, 3.95, 0),
    [-4.3, 0, 4.3].map((x, i) => [
      box(3.9, 0.75, 0.12, signs[i], x, 3.25, 2.5),
      // Left and right shutters are down; the middle shop is open, with goods on display.
      i === 1 ? [box(3.4, 2.6, 0.06, "#2a2522", x, 1.6, 2.38), ...[[-1, "#d9a441"], [0, "#c0392b"], [1, "#3f7a3a"]].map(([k, c]) => box(0.8, 0.6, 0.5, c as string, x + (k as number) * 1.05, 0.65, 2.1))]
        : [box(3.4, 2.6, 0.08, "#9ea3a8", x, 1.6, 2.42), ...[0.4, 0.9, 1.4, 1.9, 2.4].map((y) => box(3.4, 0.03, 0.1, "#7f8489", x, 0.3 + y, 2.44))],
    ]).flat(2),
    [-6.4, -2.15, 2.15, 6.4].map((x) => box(0.25, 3.4, 0.2, "#d7c8b0", x, 2.0, 2.42)),
  );
}
function church(): Part[] {
  return flat(
    box(10, 0.3, 16, "#8a7a6a"),
    box(9.8, 6, 12, "#f2efe6", 0, 0.3 + 3, -2),
    gable(10.6, 12.6, 3.2, "#7a2f2a", 6.3, -2),
    box(3.6, 11, 3.6, "#f2efe6", 0, 0.3 + 5.5, 6),
    roof(4.2, 4.2, 3, "#7a2f2a", 11.3),
    box(0.25, 2, 0.25, "#d4af37", 0, 15.3, 6), box(1.1, 0.25, 0.25, "#d4af37", 0, 15.6, 6),
    box(1.6, 3, 0.1, DOOR, 0, 0.3 + 1.5, 7.82),
    box(0.9, 1.4, 0.1, GLASS, 0, 7.5, 7.82),
    [-1, -4.5, -7].map((z) => [winSide(4.93, 3, z, 0.8, 2.2), winSide(-4.93, 3, z, 0.8, 2.2)]).flat(),
  );
}
function school(): Part[] {
  return flat(
    box(20, 0.3, 7, "#8a7a6a"),
    box(19.8, 3.2, 4.8, "#f3e7b7", 0, 0.3 + 1.6, -1.0),
    box(19.8, 0.12, 2.0, "#bdb29e", 0, 0.36, 2.4),
    [-9.5, -7, -4.5, -2, 0.5, 3, 5.5, 8, 9.5].map((x) => box(0.3, 3.0, 0.3, "#f6f1e8", x, 0.3 + 1.5, 3.2)),
    [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].map((x) => win(x, 1.7, 1.42, 1.4, 1.1)),
    [-6, 0, 6].map((x) => box(1.0, 2.2, 0.1, "#2f5c8a", x, 0.3 + 1.1, 1.42)),
    roof(20.6, 7.4, 1.8, "#7e858c", 3.5),
    box(0.1, 5, 0.1, "#cfd2d6", -10.5 + 0.6, 2.5, 3.4),
  );
}
function mosque(): Part[] {
  return flat(
    box(12, 0.3, 12, "#8a7a6a"),
    box(11.8, 5, 11.8, "#f4f1e8", 0, 0.3 + 2.5, 0),
    box(12, 0.5, 12, "#dfe9df", 0, 5.55, 0),
    part(new SphereGeometry(3.4, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), "#2f7a55", 0, 5.8, 0),
    cyl(0.2, 0.2, 1, "#d4af37", 0, 9.6, 0, 6),
    cyl(0.7, 0.8, 14, "#f4f1e8", 5.1, 7, -5.1),
    cyl(1.0, 1.0, 0.4, "#dfe9df", 5.1, 11.5, -5.1),
    part(new SphereGeometry(0.75, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), "#2f7a55", 5.1, 14, -5.1),
    box(2.2, 3.4, 0.1, "#3f6a54", 0, 0.3 + 1.7, 5.92),
    win(-3, 2.3, 5.92, 1, 1.6), win(3, 2.3, 5.92, 1, 1.6), winSide(5.92, 2.3, 0, 1, 1.6), winSide(-5.92, 2.3, 0, 1, 1.6),
  );
}
function restaurant(): Part[] {
  const stripes = ["#d35400", "#f5f0e6"];
  return flat(
    box(9, 0.3, 7, "#8a7a6a"),
    box(8.8, 3.2, 5.3, "#f6e3c2", 0, 0.3 + 1.6, -0.75),
    box(8.8, 0.6, 0.15, "#c0392b", 0, 3.2, 1.95),
    Array.from({ length: 8 }, (_, i) => box(1.1, 0.1, 1.7, stripes[i % 2], -3.85 + i * 1.1, 2.75, 2.75)),
    [-4.2, 4.2].map((x) => box(0.12, 2.5, 0.12, "#4a3324", x, 0.3 + 1.25, 3.4)),
    [-2.2, 2.2].map((x) => [box(1.2, 0.08, 0.8, "#8a5a33", x, 1.05, 2.8), box(0.1, 0.75, 0.1, "#4a3324", x, 0.65, 2.8), box(1.2, 0.08, 0.3, "#8a5a33", x, 0.65, 3.35), box(1.2, 0.08, 0.3, "#8a5a33", x, 0.65, 2.25)]).flat(),
    box(1.1, 2.2, 0.1, DOOR, 0, 0.3 + 1.1, 1.92),
    win(-2.8, 1.6, 1.92, 2.2, 1.3), win(2.8, 1.6, 1.92, 2.2, 1.3),
    roof(9.4, 6, 1.2, "#5d4037", 3.5),
  );
}
function busStop(): Part[] {
  return flat(
    box(4, 2.2, 0.1, "#c9d1d6", 0, 1.1, 0),
    [-1.9, 1.9].map((x) => box(0.08, 2.4, 0.08, "#3d4146", x, 1.2, 1.3)),
    box(4.4, 0.1, 1.9, "#2d6a8a", 0, 2.45, 0.7),
    box(3.2, 0.08, 0.45, "#8a5a33", 0, 0.5, 0.35), [-1.4, 1.4].map((x) => box(0.08, 0.5, 0.4, "#3d4146", x, 0.25, 0.35)),
    cyl(0.04, 0.04, 2.8, "#3d4146", 2.3, 1.4, 1.4, 6), box(0.1, 0.5, 0.5, "#f2c200", 2.3, 2.6, 1.4),
  );
}
function palm(): Part[] {
  const parts: Part[] = [];
  // A slightly leaning trunk in segments, then drooping fronds.
  for (let i = 0; i < 6; i++) parts.push(cyl(0.17 - i * 0.012, 0.2 - i * 0.012, 1.25, i % 2 ? "#7a6248" : "#6d5640", i * 0.07, 0.6 + i * 1.2, 0, 7));
  const top = { x: 0.42, y: 7.3 };
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    const g = new ConeGeometry(0.35, 3.2, 4).rotateZ(Math.PI / 2).scale(1, 0.25, 1).translate(1.6, 0, 0).rotateZ(-0.45).rotateY(a);
    parts.push(part(g, k % 2 ? "#3f7d36" : "#4f8f3c", top.x, top.y, 0));
  }
  parts.push(part(new SphereGeometry(0.35, 8, 6), "#5d4a2a", top.x, top.y - 0.2, 0));
  return parts;
}
function tank(): Part[] {
  return flat(
    [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]].map(([x, z]) => box(0.08, 2.5, 0.08, "#4a4d52", x, 1.25, z)),
    box(1.8, 0.12, 1.8, "#4a4d52", 0, 2.5, 0),
    cyl(0.78, 0.82, 1.5, "#22252a", 0, 3.31, 0, 16),
    cyl(0.3, 0.3, 0.12, "#22252a", 0, 4.12, 0, 10),
  );
}
function wall(): Part[] {
  return flat(box(6, 1.8, 0.25, "#cfc6b6", 0, 0.9, 0), box(6.1, 0.1, 0.35, "#b5ab9a", 0, 1.85, 0), [-3, 0, 3].map((x) => box(0.35, 1.95, 0.35, "#bfb5a4", x, 0.975, 0)));
}

const models: Record<Exclude<Kind, "post">, Part[]> = {
  hall: building("hall", "#e8d3a8", "#8c3b2b", 4, [-4.2, -2.4, 2.4, 4.2]),
  house: building("house", "#d9a577", "#6e6f73", 2.8, [-1.8, 1.8], true),
  shop: [
    ...building("shop", "#e4c79b", "#7a5a48", 2.9, [-2.4, 2.4]),
    // Awning over the front door, held up by two posts.
    box(6, 0.12, 1.3, "#b8392b", 0, 2.55, 2.5 + 0.5),
    post(0.06, 2.5, "#4a3324", -2.8, 2.95), post(0.06, 2.5, "#4a3324", 2.8, 2.95),
  ],
  kiosk: building("kiosk", "#3f7d8c", "#b0b4b8", 2.3, [0.9]),
  pavilion: [
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => post(0.18, 3, "#7a5536", x * 2.7, z * 2.7)),
    roof(7, 7, 1.4, "#9c4a30", 3),
  ],
  // Organic foliage: several overlapping, slightly lumpy clumps in different greens, not one smooth ball.
  tree: [
    part(new CylinderGeometry(0.16, 0.34, 2.8, 8), "#5e4430", 0, 1.4, 0),
    part(new CylinderGeometry(0.06, 0.12, 1.4, 6).rotateZ(0.7), "#5e4430", 0.45, 3.0, 0),
    part(new CylinderGeometry(0.05, 0.1, 1.2, 6).rotateZ(-0.7), "#5e4430", -0.4, 3.1, 0.1),
    ...clumps(0x7a1, [[0, 4.1, 0, 1.5], [0.9, 3.7, 0.3, 1.1], [-0.9, 3.6, -0.2, 1.15], [0.2, 4.9, -0.2, 1.0], [-0.3, 3.5, 0.9, 1.0], [0.4, 3.6, -0.9, 0.95]], ["#2f6a34", "#3f7a3a", "#4f8f43", "#376f3a"]),
  ],
  shrub: clumps(0x5b3, [[0, 0.42, 0, 0.5], [0.4, 0.34, 0.15, 0.38], [-0.38, 0.32, -0.1, 0.4], [0.05, 0.3, 0.4, 0.34], [-0.1, 0.55, -0.1, 0.34]], ["#3d7a37", "#4c8a3f", "#5a9a47", "#356f33"]),
  grass: [0, 1, 2].map((i) => part(new ConeGeometry(0.07, 0.4, 3), "#6f9a45", (i - 1) * 0.12, 0.2, (i % 2) * 0.1)),
  bench: [
    box(1.8, 0.1, 0.5, "#8a5a33", 0, 0.5, 0), box(1.8, 0.45, 0.08, "#8a5a33", 0, 0.82, -0.25),
    box(0.1, 0.5, 0.5, "#3a3a3a", -0.75), box(0.1, 0.5, 0.5, "#3a3a3a", 0.75),
  ],
  lamp: [post(0.08, 3.2, "#33363b"), box(0.35, 0.3, 0.35, "#ffe6a3", 0, 3.35, 0)],
  fence: [box(4, 0.12, 0.1, "#9a7b55", 0, 0.8, 0), box(4, 0.12, 0.1, "#9a7b55", 0, 0.45, 0), post(0.1, 1, "#7d6243", -1.9), post(0.1, 1, "#7d6243", 0)],
  sign: [post(0.07, 1.4, "#5a4632", -0.95), post(0.07, 1.4, "#5a4632", 0.95), box(2.2, 0.9, 0.1, "#f2ead8", 0, 1.35, 0)],
  bungalow: bungalow(), storey: storey(), shopRow: shopRow(), church: church(), school: school(), mosque: mosque(),
  restaurant: restaurant(), busStop: busStop(), palm: palm(), tank: tank(), wall: wall(),
};

async function main() {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene("kit");
  const material = doc.createMaterial("placeholder").setRoughnessFactor(0.9).setMetallicFactor(0);
  for (const [name, parts] of Object.entries(models)) {
    // One mesh with vertex colours per model: one draw call per kind when instanced.
    const positions: number[] = [], normals: number[] = [], colours: number[] = [];
    for (const { geometry, colour } of parts) {
      const flat = geometry.index ? geometry.toNonIndexed() : geometry;
      if (!geometry.userData.smooth) flat.computeVertexNormals();
      const c = new Color(colour);
      const p = flat.getAttribute("position"), n = flat.getAttribute("normal"), v = new Vector3();
      for (let i = 0; i < p.count; i++) {
        positions.push(...v.fromBufferAttribute(p, i).toArray());
        normals.push(...v.fromBufferAttribute(n, i).toArray());
        colours.push(c.r, c.g, c.b);
      }
    }
    const accessor = (data: number[]) => doc.createAccessor().setType("VEC3").setArray(new Float32Array(data)).setBuffer(buffer);
    const primitive = doc.createPrimitive().setMaterial(material)
      .setAttribute("POSITION", accessor(positions)).setAttribute("NORMAL", accessor(normals)).setAttribute("COLOR_0", accessor(colours));
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(primitive)));
  }
  await MeshoptEncoder.ready;
  await doc.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
  mkdirSync("apps/web/public/models", { recursive: true });
  await io.write("apps/web/public/models/starter-kit.glb", doc);
}

main().catch((e) => { console.error(e); process.exit(1); });
