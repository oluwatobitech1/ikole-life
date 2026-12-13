"use client";
/* eslint-disable react-hooks/immutability -- lights, fog and particles are updated every frame from the shared environment. */
// Sun and moon, sky, fog, clouds, stars, rain and street lamps: everything that changes with the time of day and the weather.
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Sky, Stars } from "@react-three/drei";
import {
  AdditiveBlending, BoxGeometry, CanvasTexture, Color, DirectionalLight, Fog, HemisphereLight, InstancedMesh, Matrix4, MeshBasicMaterial, Object3D, PointLight,
  SRGBColorSpace, ShaderMaterial, SpotLight, SpriteMaterial, type Group, type Mesh, type Sprite,
} from "three";
import { PLACEMENTS, VEHICLE_SPECS, forwardOf, type VehicleState } from "@ikole/shared";
import { env, tickEnv } from "./env";
import type { Position } from "./player";

const C = {
  daySky: new Color("#bcd8ee"), overcast: new Color("#9fa9b2"), fog: new Color("#c7ccd0"), night: new Color("#0b1222"), dusk: new Color("#e7a073"),
  sun: new Color("#fff1d6"), lowSun: new Color("#ffb37a"), moon: new Color("#9fb4ff"),
  skyTop: new Color("#dcecff"), ground: new Color("#7a6248"), nightTop: new Color("#4a5d94"), nightGround: new Color("#2a2620"),
};
const tmp = new Color(), tmp2 = new Color();

/** Moves the clock, then sets light, sky colour and fog from it. */
export function Atmosphere({ position, shadowMap, sky, detail }: { position: RefObject<Position>; shadowMap: number; sky: boolean; detail: boolean }) {
  const scene = useThree((s) => s.scene);
  const light = useRef<DirectionalLight>(null);
  const hemi = useRef<HemisphereLight>(null);
  const skyGroup = useRef<Group>(null);
  const skyMesh = useRef<Mesh<BoxGeometry, ShaderMaterial>>(null);
  const stars = useRef<Group>(null);
  const shadows = shadowMap > 0;
  useLayoutEffect(() => {
    scene.background = new Color(C.daySky);
    scene.fog = new Fog(C.daySky.getHex(), 70, 240);
    return () => { scene.fog = null; scene.background = null; };
  }, [scene]);
  useFrame((_, delta) => {
    tickEnv(Math.min(delta, 0.1));
    const { x, z } = position.current;
    const { sun, night, cloud, fog, rain } = env;
    const up = sun.y;
    // Background and fog: blue by day, grey under cloud, orange at dawn and dusk, dark blue at night.
    const dusk = Math.max(0, 1 - Math.abs(up) / 0.25) * (1 - cloud * 0.6);
    tmp.copy(C.daySky).lerp(C.overcast, Math.min(1, cloud * 0.9)).lerp(C.fog, fog * 0.8).lerp(C.dusk, dusk * 0.45).lerp(C.night, night * 0.88);
    (scene.background as Color).copy(tmp);
    const f = scene.fog as Fog;
    f.color.copy(tmp);
    f.near = 70 - fog * 58 - rain * 15;
    f.far = Math.max(f.near + 40, 240 - fog * 160 - rain * 60 - night * 50);
    const l = light.current;
    if (l) {
      // By day the sun; by night a faint moon from the other side of the sky.
      const day = up > -0.05;
      const dir = day ? sun : { x: -sun.x, y: -sun.y, z: sun.z };
      l.position.set(x + dir.x * 40, Math.max(8, dir.y * 40), z + dir.z * 40);
      l.target.position.set(x, 0, z);
      l.target.updateMatrixWorld();
      l.color.copy(day ? tmp2.copy(C.sun).lerp(C.lowSun, dusk) : C.moon);
      l.intensity = day ? Math.max(0, Math.min(1, up * 4)) * 2.2 * (1 - cloud * 0.5) * (1 - fog * 0.3) : 0.4;
    }
    if (hemi.current) {
      hemi.current.color.copy(C.skyTop).lerp(C.nightTop, night);
      hemi.current.groundColor.copy(C.ground).lerp(C.nightGround, night);
      hemi.current.intensity = 1.2 * (1 - night * 0.45) * (1 - cloud * 0.15);
    }
    skyGroup.current?.position.set(x, 0, z);
    if (skyMesh.current) {
      skyMesh.current.visible = cloud < 0.6 && fog < 0.4 && night < 0.85;
      const u = skyMesh.current.material.uniforms;
      u.sunPosition?.value.set(sun.x * 100, sun.y * 100, sun.z * 100);
    }
    if (stars.current) { stars.current.visible = night > 0.35 && cloud < 0.7 && fog < 0.5; stars.current.position.set(x, 0, z); }
  });
  return (
    <>
      <hemisphereLight ref={hemi} args={["#dcecff", "#7a6248", 1.45]} />
      <group ref={skyGroup}>{sky && <Sky ref={skyMesh} distance={400} sunPosition={[40, 55, 25]} turbidity={5} rayleigh={1.2} />}</group>
      {detail && <group ref={stars}><Stars radius={180} depth={40} count={1400} factor={4} fade speed={0.3} /></group>}
      <directionalLight
        ref={light} key={shadowMap} intensity={1.8} color="#fff1d6" castShadow={shadows}
        shadow-mapSize={[shadowMap || 1, shadowMap || 1]} shadow-bias={-0.0005} shadow-normalBias={0.03}
        shadow-camera-left={-34} shadow-camera-right={34} shadow-camera-top={34} shadow-camera-bottom={-34} shadow-camera-near={1} shadow-camera-far={90}
      />
    </>
  );
}

// ---- Clouds: soft sprites high above the player, drifting with the wind ----
function cloudTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  let seed = 11;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 9; i++) {
    const x = 30 + rand() * 68, y = 44 + rand() * 40, r = 22 + rand() * 22;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, "rgba(255,255,255,0.9)"); grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
export function Clouds({ position, count = 22 }: { position: RefObject<Position>; count?: number }) {
  const group = useRef<Group>(null);
  const sprites = useRef<(Sprite | null)[]>([]);
  const { texture, material, spots } = useMemo(() => {
    const texture = cloudTexture();
    const material = new SpriteMaterial({ map: texture, transparent: true, depthWrite: false, fog: false, opacity: 0.5 });
    let seed = 3;
    const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const spots = Array.from({ length: count }, () => ({ x: (r() - 0.5) * 700, z: (r() - 0.5) * 700, y: 95 + r() * 45, s: 90 + r() * 110 }));
    return { texture, material, spots };
  }, [count]);
  useEffect(() => () => { texture.dispose(); material.dispose(); }, [texture, material]);
  const drift = useRef(0);
  useFrame((_, delta) => {
    drift.current += delta * (2 + env.rain * 4);
    const { x, z } = position.current;
    material.opacity = 0.15 + env.cloud * 0.7;
    material.color.setScalar(1 - env.rain * 0.45 - env.night * 0.75);
    spots.forEach((s, i) => {
      const sp = sprites.current[i];
      if (!sp) return;
      // Wrap the clouds round the player so the sky never runs out.
      const wx = ((s.x + drift.current - x) % 700 + 1050) % 700 - 350, wz = ((s.z - z) % 700 + 1050) % 700 - 350;
      sp.position.set(x + wx, s.y, z + wz);
    });
    if (group.current) group.current.visible = env.cloud > 0.05;
  });
  return <group ref={group}>{spots.map((s, i) => <sprite key={i} ref={(sp) => { sprites.current[i] = sp; }} material={material} scale={[s.s, s.s * 0.45, 1]} />)}</group>;
}

// ---- Rain: streaks falling in a box that moves with the camera ----
export function Rain({ count }: { count: number }) {
  const mesh = useRef<InstancedMesh>(null);
  const camera = useThree((s) => s.camera);
  const drops = useMemo(() => {
    let seed = 7;
    const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    return Float32Array.from({ length: count * 3 }, (_, i) => (i % 3 === 1 ? rand() * 30 : (rand() - 0.5) * 60));
  }, [count]);
  const geometry = useMemo(() => new BoxGeometry(0.02, 0.6, 0.02), []);
  const material = useMemo(() => new MeshBasicMaterial({ color: "#c9d6e4", transparent: true, opacity: 0.35, depthWrite: false }), []);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  const m = useMemo(() => new Matrix4(), []);
  useFrame((_, delta) => {
    const r = mesh.current;
    if (!r) return;
    const visible = env.rain > 0.02 && !env.indoors;
    r.visible = visible;
    if (!visible) return;
    const dt = Math.min(delta, 0.1);
    const n = Math.floor(count * env.rain);
    r.count = n;
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    for (let i = 0; i < n; i++) {
      drops[i * 3 + 1] -= dt * 22;
      if (drops[i * 3 + 1] < -2) drops[i * 3 + 1] += 30;
      // Streaks lean and drift with the wind.
      const y = drops[i * 3 + 1];
      m.makeRotationZ(-env.wind * 0.5).setPosition(cx + drops[i * 3] + env.wind * (30 - y) * 0.25, Math.max(0.3, cy - 6 + y), cz + drops[i * 3 + 2]);
      r.setMatrixAt(i, m);
    }
    r.instanceMatrix.needsUpdate = true;
    material.opacity = 0.18 + env.rain * 0.22 - env.night * 0.1;
  });
  return <instancedMesh ref={mesh} args={[geometry, material, count]} frustumCulled={false} />;
}

// ---- Street lamps: bulbs that glow at night, and a few real lights near the player ----
const LAMPS = PLACEMENTS.filter((p) => p.kind === "lamp");
export function StreetLamps({ position, lights }: { position: RefObject<Position>; lights: number }) {
  const bulbs = useRef<InstancedMesh>(null);
  const glow = useRef<InstancedMesh>(null);
  const pool = useRef<(PointLight | null)[]>([]);
  const geometry = useMemo(() => new BoxGeometry(0.38, 0.22, 0.38), []);
  const halo = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const bulbMat = useMemo(() => new MeshBasicMaterial({ color: "#5c5a52" }), []);
  const haloMat = useMemo(() => new MeshBasicMaterial({ color: "#ffcf7a", transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }), []);
  useEffect(() => () => { geometry.dispose(); halo.dispose(); bulbMat.dispose(); haloMat.dispose(); }, [geometry, halo, bulbMat, haloMat]);
  useLayoutEffect(() => {
    const m = new Matrix4();
    LAMPS.forEach((l, i) => {
      bulbs.current?.setMatrixAt(i, m.makeTranslation(l.x, 3.24, l.z));
      glow.current?.setMatrixAt(i, m.makeTranslation(l.x, 3.2, l.z).multiply(new Matrix4().makeScale(0.9, 0.5, 0.9)));
    });
    if (bulbs.current) bulbs.current.instanceMatrix.needsUpdate = true;
    if (glow.current) glow.current.instanceMatrix.needsUpdate = true;
    bulbs.current?.computeBoundingSphere(); glow.current?.computeBoundingSphere();
  }, []);
  const last = useRef(0);
  useFrame(({ clock }) => {
    const on = env.night;
    bulbMat.color.set("#5c5a52").lerp(tmp.set("#ffe2a6"), Math.min(1, on * 1.4));
    haloMat.opacity = on * 0.35;
    if (glow.current) glow.current.visible = on > 0.05;
    // Every half second, move the real lights to the lamps nearest the player.
    if (clock.elapsedTime - last.current < 0.5) return;
    last.current = clock.elapsedTime;
    const { x, z } = position.current;
    const nearest = on > 0.1 ? [...LAMPS].sort((a, b) => (a.x - x) ** 2 + (a.z - z) ** 2 - ((b.x - x) ** 2 + (b.z - z) ** 2)).slice(0, lights) : [];
    // Lights are never added or removed (that would make every material recompile): unused ones are just switched to zero.
    pool.current.forEach((p, i) => {
      if (!p) return;
      const l = nearest[i];
      if (l) { p.position.set(l.x, 3.1, l.z); p.intensity = on * 18; } else p.intensity = 0;
    });
  });
  return (
    <>
      <instancedMesh ref={bulbs} args={[geometry, bulbMat, LAMPS.length]} />
      <instancedMesh ref={glow} args={[halo, haloMat, LAMPS.length]} />
      {Array.from({ length: lights }, (_, i) => <pointLight key={i} ref={(p) => { pool.current[i] = p; }} color="#ffc979" distance={16} decay={1.6} intensity={0} position={[0, -50, 0]} />)}
    </>
  );
}

/** One headlight beam, on whichever vehicle the player is driving, lit after dark. One light in the scene, not one per vehicle. */
export function Headlight({ fleet, driven }: { fleet: RefObject<VehicleState[]>; driven: RefObject<{ id: string | null }> }) {
  const { light, target } = useMemo(() => {
    const light = new SpotLight("#fff1cf", 0, 60, 0.5, 0.55, 1.1);
    const target = new Object3D();
    light.target = target;
    return { light, target };
  }, []);
  useEffect(() => () => light.dispose(), [light]);
  useFrame(() => {
    const v = driven.current.id ? fleet.current.find((f) => f.id === driven.current.id) : null;
    if (!v) { light.intensity = 0; return; }
    const spec = VEHICLE_SPECS[v.type], f = forwardOf(v.heading);
    light.position.set(v.x + f.x * spec.halfLength, 0.95, v.z + f.z * spec.halfLength);
    target.position.set(v.x + f.x * (spec.halfLength + 16), 0, v.z + f.z * (spec.halfLength + 16));
    target.updateMatrixWorld();
    light.intensity = env.night * 60;
  });
  return <><primitive object={light} /><primitive object={target} /></>;
}

// ---- Lit windows after dark: one instanced mesh for every window in town that has a light on ----
import { WINDOWS as WINDOW_SPOTS } from "@ikole/shared";
const LIT = (() => {
  const out: { x: number; y: number; z: number; w: number; h: number; turn: number; warm: number }[] = [];
  let seed = 99;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const p of PLACEMENTS) {
    const spots = WINDOW_SPOTS[p.kind];
    if (!spots) continue;
    const a = ((p.turn ?? 0) * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
    for (const [x, y, z, w, h, side] of spots) {
      if (rand() > 0.58) continue; // not every room has a light on
      // The model is turned by `turn` quarter turns about y; so are its windows and the way they face.
      const nx = [0, 1, 0, -1][side], nz = [1, 0, -1, 0][side];
      const wx = x + nx * 0.09, wz = z + nz * 0.09;
      out.push({ x: p.x + wx * c + wz * s, y, z: p.z - wx * s + wz * c, w, h, turn: a + [0, Math.PI / 2, Math.PI, -Math.PI / 2][side], warm: rand() });
    }
  }
  return out;
})();
export function WindowLights() {
  const mesh = useRef<InstancedMesh>(null);
  const geometry = useMemo(() => new BoxGeometry(1, 1, 0.02), []);
  const material = useMemo(() => new MeshBasicMaterial({ color: "#ffffff", toneMapped: false }), []);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  useLayoutEffect(() => {
    const m = mesh.current!;
    const o = new Object3D(), col = new Color();
    LIT.forEach((l, i) => {
      o.position.set(l.x, l.y, l.z); o.rotation.set(0, l.turn, 0); o.scale.set(l.w * 0.92, l.h * 0.92, 1); o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      // Warm bulbs mostly, a few cool fluorescent tubes and a few televisions.
      m.setColorAt(i, col.set(l.warm < 0.65 ? "#ffcf7d" : l.warm < 0.9 ? "#f4f1de" : "#9ec9ff"));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, []);
  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    m.visible = env.night > 0.15;
    material.color.setScalar(Math.min(1, env.night * 1.2));
  });
  return <instancedMesh ref={mesh} args={[geometry, material, LIT.length]} />;
}
