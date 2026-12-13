"use client";
/* eslint-disable react-hooks/immutability -- road materials follow the weather every frame. */
// Pavements, road markings, zebra crossings, stop signs and street-name signs.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import {
  CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, InstancedMesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial,
  Object3D, SRGBColorSpace,
} from "three";
import { JUNCTIONS, NODES, ROADS, STREETS, type StreetRecord } from "@ikole/shared";
import { env } from "./env";
import type { Position } from "./player";
import { bandGeometry, crossingGeometry, dashGeometry, roadGeometry } from "./roads";

const MAIN = ROADS.filter((r) => r.width >= 6);
const SIDE = ROADS.filter((r) => r.width < 6);

/** Tarmac, laterite side streets, pavements and paint. Roads darken and shine when wet. */
export function Roads({ shadows, low }: { shadows: boolean; low: boolean }) {
  const geo = useMemo(() => ({
    main: roadGeometry(MAIN),
    side: roadGeometry(SIDE),
    pavement: bandGeometry(MAIN, (r) => r.width / 2, (r) => r.width / 2 + 2.1),
    centre: dashGeometry(MAIN, 3, 4, 0.16),
    edges: bandGeometry(MAIN, (r) => r.width / 2 - 0.45, (r) => r.width / 2 - 0.3),
    crossings: crossingGeometry(JUNCTIONS.map((j) => ({
      x: j.x, z: j.z, width: 9,
      dirs: NODES[j.node].links.map((l) => { const o = NODES[l.to], d = Math.hypot(o.x - j.x, o.z - j.z) || 1; return { d: [(o.x - j.x) / d, (o.z - j.z) / d] as [number, number], width: l.width }; }),
    }))),
  }), []);
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);
  const mat = useMemo(() => ({
    tarmac: low ? new MeshLambertMaterial({ color: "#4d5156", polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
      : new MeshStandardMaterial({ color: "#4d5156", roughness: 0.92, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    laterite: low ? new MeshLambertMaterial({ color: "#b9774f", polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
      : new MeshStandardMaterial({ color: "#b9774f", roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    pavement: new MeshLambertMaterial({ color: "#b8b2a4", polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    paint: new MeshLambertMaterial({ color: "#f1eee4", polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }),
    yellow: new MeshLambertMaterial({ color: "#e8b923", polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }),
  }), [low]);
  useEffect(() => () => Object.values(mat).forEach((m) => m.dispose()), [mat]);
  const dry = useMemo(() => ({ tarmac: new Color("#4d5156"), laterite: new Color("#b9774f"), wetT: new Color("#2c2f33"), wetL: new Color("#7d4a30") }), []);
  useFrame(() => {
    const w = env.wet;
    mat.tarmac.color.copy(dry.tarmac).lerp(dry.wetT, w);
    mat.laterite.color.copy(dry.laterite).lerp(dry.wetL, w);
    if (mat.tarmac instanceof MeshStandardMaterial) { mat.tarmac.roughness = 0.92 - w * 0.62; mat.tarmac.metalness = w * 0.15; }
    if (mat.laterite instanceof MeshStandardMaterial) mat.laterite.roughness = 1 - w * 0.5;
  });
  return (
    <>
      <mesh geometry={geo.side} material={mat.laterite} position={[0, 0.04, 0]} receiveShadow={shadows} />
      <mesh geometry={geo.pavement} material={mat.pavement} position={[0, 0.05, 0]} receiveShadow={shadows} />
      <mesh geometry={geo.main} material={mat.tarmac} position={[0, 0.06, 0]} receiveShadow={shadows} />
      <mesh geometry={geo.centre} material={mat.yellow} position={[0, 0.075, 0]} />
      <mesh geometry={geo.edges} material={mat.paint} position={[0, 0.075, 0]} />
      <mesh geometry={geo.crossings} material={mat.paint} position={[0, 0.078, 0]} />
    </>
  );
}

// ---- Signs where side streets meet the main roads ----
type SignSpot = { street: StreetRecord; x: number; z: number; facing: number };
const SPOTS: SignSpot[] = STREETS.filter((s) => s.geometry && s.kind !== "Main road").map((s) => {
  const [a, b] = s.geometry!;
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
  // Just into the side street, on its right as you drive out towards the main road.
  const along = 7.5, side = 3.6;
  return { street: s, x: a[0] + dx * along - dz * side, z: a[1] + dz * along + dx * side, facing: Math.atan2(dx, dz) };
});

function stopTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#c81e1e"; g.fillRect(0, 0, 128, 128);
  g.fillStyle = "#fff"; g.font = "bold 40px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("STOP", 64, 66);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}
function nameTexture(name: string, provisional: boolean) {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1f6b45"; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = "#ffffff"; g.lineWidth = 6; g.strokeRect(8, 8, 496, 112);
  g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
  let size = 50; g.font = `bold ${size}px sans-serif`;
  while (g.measureText(name).width > 470 && size > 22) { size -= 2; g.font = `bold ${size}px sans-serif`; }
  g.fillText(name, 256, provisional ? 54 : 66);
  if (provisional) { g.font = "20px sans-serif"; g.fillStyle = "#cfe8d8"; g.fillText("provisional location", 256, 100); }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

function NameSign({ spot }: { spot: SignSpot }) {
  const tex = useMemo(() => nameTexture(spot.street.name, spot.street.status !== "verified"), [spot]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <group position={[spot.x + 0.9 * Math.cos(spot.facing), 0, spot.z - 0.9 * Math.sin(spot.facing)]} rotation={[0, spot.facing + Math.PI / 2, 0]}>
      <mesh position={[0, 1.45, 0]} castShadow><cylinderGeometry args={[0.05, 0.05, 2.9, 6]} /><meshLambertMaterial color="#6b7076" /></mesh>
      <mesh position={[0, 2.75, 0.03]}><planeGeometry args={[2.2, 0.55]} /><meshBasicMaterial map={tex} /></mesh>
      <mesh position={[0, 2.75, -0.03]} rotation={[0, Math.PI, 0]}><planeGeometry args={[2.2, 0.55]} /><meshBasicMaterial map={tex} /></mesh>
    </group>
  );
}

export function StreetSigns({ position }: { position: RefObject<Position> }) {
  const posts = useRef<InstancedMesh>(null);
  const plates = useRef<InstancedMesh>(null);
  const parts = useMemo(() => ({
    post: new CylinderGeometry(0.05, 0.05, 2.3, 6), plate: new CircleGeometry(0.42, 8),
    postMat: new MeshLambertMaterial({ color: "#6b7076" }), stop: new MeshBasicMaterial({ map: stopTexture(), side: DoubleSide }),
  }), []);
  useEffect(() => () => { parts.post.dispose(); parts.plate.dispose(); parts.postMat.dispose(); parts.stop.map?.dispose(); parts.stop.dispose(); }, [parts]);
  useLayoutEffect(() => {
    const o = new Object3D();
    SPOTS.forEach((s, i) => {
      o.position.set(s.x, 1.15, s.z); o.rotation.set(0, 0, 0); o.updateMatrix();
      posts.current?.setMatrixAt(i, o.matrix);
      // The sign faces drivers coming out of the side street towards the main road.
      o.position.set(s.x, 2.2, s.z); o.rotation.set(0, s.facing, Math.PI / 8); o.updateMatrix();
      plates.current?.setMatrixAt(i, o.matrix);
    });
    for (const m of [posts.current, plates.current]) if (m) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }
  }, []);
  // Name signs are separate meshes with their own text, so only those near the player are drawn.
  const [shown, setShown] = useState<number[]>([]);
  useEffect(() => {
    const look = () => {
      const { x, z } = position.current;
      const ids = SPOTS.map((s, i) => ({ i, d: Math.hypot(s.x - x, s.z - z) })).filter((s) => s.d < 110).map((s) => s.i);
      setShown((old) => (old.join() === ids.join() ? old : ids));
    };
    look();
    const id = setInterval(look, 700);
    return () => clearInterval(id);
  }, [position]);
  return (
    <>
      <instancedMesh ref={posts} args={[parts.post, parts.postMat, SPOTS.length]} castShadow />
      <instancedMesh ref={plates} args={[parts.plate, parts.stop, SPOTS.length]} />
      {shown.map((i) => <NameSign key={SPOTS[i].street.id} spot={SPOTS[i]} />)}
    </>
  );
}
