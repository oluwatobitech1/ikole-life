// Builds the prototype's PLACEHOLDER models from code: `pnpm assets`.
// Original geometry made for this project. No third-party models or textures.
import { Document, NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { meshopt, weld } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import { BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, IcosahedronGeometry, Matrix4, Vector3 } from "three";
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
const size = (kind: Kind) => (KINDS[kind].footprint as { box: [number, number] }).box;

/** Doors and windows are thin slabs on the +z face, kept inside the footprint. */
function building(kind: "hall" | "house" | "shop" | "kiosk", wall: string, roofColour: string, height: number, windows: number[]): Part[] {
  const [w, d] = size(kind);
  const front = d / 2 - 0.06;
  return [
    box(w, 0.25, d, "#8a7a6a"),
    box(w - 0.2, height, d - 0.2, wall, 0, 0.25 + height / 2, 0),
    roof(w + 0.6, d + 0.6, height * 0.45, roofColour, height + 0.25),
    box(1.1, 2, 0.1, "#4a3324", 0, 1.25, front),
    ...windows.map((x) => box(1, 0.9, 0.1, "#33485c", x, 1.75, front)),
  ];
}

const models: Record<Exclude<Kind, "post">, Part[]> = {
  hall: building("hall", "#e8d3a8", "#8c3b2b", 4, [-4.2, -2.4, 2.4, 4.2]),
  house: building("house", "#d9a577", "#6e6f73", 2.8, [-1.8, 1.8]),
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
  tree: [
    post(0.3, 2.4, "#6b4a2f"),
    part(new IcosahedronGeometry(1.7, 0), "#3f7a3a", 0, 3.5, 0),
    part(new IcosahedronGeometry(1.2, 0), "#4f8f43", 0.7, 4.4, 0.3),
  ],
  shrub: [part(new IcosahedronGeometry(0.6, 0), "#4c8a3f", 0, 0.45, 0)],
  grass: [0, 1, 2].map((i) => part(new ConeGeometry(0.07, 0.4, 3), "#6f9a45", (i - 1) * 0.12, 0.2, (i % 2) * 0.1)),
  bench: [
    box(1.8, 0.1, 0.5, "#8a5a33", 0, 0.5, 0), box(1.8, 0.45, 0.08, "#8a5a33", 0, 0.82, -0.25),
    box(0.1, 0.5, 0.5, "#3a3a3a", -0.75), box(0.1, 0.5, 0.5, "#3a3a3a", 0.75),
  ],
  lamp: [post(0.08, 3.2, "#33363b"), box(0.35, 0.3, 0.35, "#ffe6a3", 0, 3.35, 0)],
  fence: [box(4, 0.12, 0.1, "#9a7b55", 0, 0.8, 0), box(4, 0.12, 0.1, "#9a7b55", 0, 0.45, 0), post(0.1, 1, "#7d6243", -1.9), post(0.1, 1, "#7d6243", 0)],
  sign: [post(0.07, 1.4, "#5a4632", -0.95), post(0.07, 1.4, "#5a4632", 0.95), box(2.2, 0.9, 0.1, "#f2ead8", 0, 1.35, 0)],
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
      flat.computeVertexNormals();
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
