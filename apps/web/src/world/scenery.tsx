"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { CanvasTexture, Color, InstancedMesh, Matrix4, MeshLambertMaterial, SRGBColorSpace, type Material, type WebGLProgramParametersWithUniforms } from "three";
import { env } from "./env";
import { LANDMARKS, PATCHES, PLACEMENTS, type Kind, type Landmark, type Placement } from "@ikole/shared";
import { Atmosphere, Clouds, Rain, StreetLamps, WindowLights } from "./atmosphere";
import { Roads, StreetSigns } from "./streetscape";
import type { Kit, Model } from "./kit";
import type { Position } from "./player";
import { SETTINGS, type Quality } from "./quality";

/** Wind for plants: the shader bends each tree and tuft by its height, a little out of step with its neighbours. */
const wind = { uTime: { value: 0 }, uWind: { value: 0.2 } };
function swaying<T extends Material>(m: T): T {
  m.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uTime = wind.uTime; shader.uniforms.uWind = wind.uWind;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uWind;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float phase = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23;
      #else
        float phase = 0.0;
      #endif
      float bend = max(0.0, position.y - 0.6) * uWind;
      transformed.x += sin(uTime * 1.6 + phase) * bend * 0.07;
      transformed.z += cos(uTime * 1.3 + phase) * bend * 0.04;`);
  };
  m.customProgramCacheKey = () => "sway";
  return m;
}
const SWAYS = new Set(["tree", "palm", "shrub", "grass"]);
export function Wind() {
  useFrame(({ clock }) => { wind.uTime.value = clock.elapsedTime; wind.uWind.value = env.wind; });
  return null;
}

/**
 * All copies of one model in one area of town, in a single draw call. Splitting the town into areas means the parts behind
 * the camera or beyond the fog are not drawn at all.
 */
function Instances({ model, places, low, shadows, sway }: { model: Model; places: Placement[]; low: boolean; shadows: boolean; sway: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  const cheap = useMemo(() => { const m = new MeshLambertMaterial({ vertexColors: true }); return sway ? swaying(m) : m; }, [sway]);
  const rich = useMemo(() => (sway ? swaying(model.material.clone()) : model.material), [model, sway]);
  useEffect(() => () => { cheap.dispose(); if (rich !== model.material) rich.dispose(); }, [cheap, rich, model]);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const m = new Matrix4();
    const c = new Color();
    places.forEach((p, i) => {
      m.makeRotationY(((p.turn ?? 0) * Math.PI) / 2).setPosition(p.x, 0, p.z).multiply(model.matrix);
      mesh.setMatrixAt(i, m);
      // The tint multiplies the model's own colours, so neighbouring houses are not all the same.
      mesh.setColorAt(i, c.set(p.tint ?? "#ffffff"));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [model, places, low]);
  return <instancedMesh ref={ref} args={[model.geometry, low ? cheap : rich, places.length]} castShadow={shadows} receiveShadow />;
}

const AREA = 200;
/** The areas of town, each with its models; areas far from the camera are switched off. */
function Areas({ groups, kit, low, shadows }: { groups: [string, [Kind, Placement[]][]][]; kit: Kit; low: boolean; shadows: boolean }) {
  const refs = useRef<(import("three").Group | null)[]>([]);
  useFrame(({ camera }) => {
    const reach = 300 - env.fog * 120;
    groups.forEach(([key], i) => {
      const g = refs.current[i];
      if (!g) return;
      const [ax, az] = key.split(",").map(Number);
      const cx = (ax + 0.5) * AREA, cz = (az + 0.5) * AREA;
      const dx = Math.max(0, Math.abs(camera.position.x - cx) - AREA / 2), dz = Math.max(0, Math.abs(camera.position.z - cz) - AREA / 2);
      g.visible = Math.hypot(dx, dz) < reach;
    });
  });
  return (
    <>
      {groups.map(([key, kinds], i) => (
        <group key={key} ref={(g) => { refs.current[i] = g; }}>
          {kinds.map(([kind, places]) => kit[kind] && (
            <Instances key={`${kind}-${places.length}`} model={kit[kind]} places={places} low={low} shadows={shadows && kind !== "grass" && kind !== "fence"} sway={SWAYS.has(kind)} />
          ))}
        </group>
      ))}
    </>
  );
}

/** Writes a name on a rounded plate. Returns the texture and its shape, so the label can be sized to its text. */
function labelTexture(text: string, major: boolean) {
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d")!;
  const font = `bold ${major ? 40 : 34}px sans-serif`;
  g.font = font;
  const width = Math.ceil(g.measureText(text).width) + 44;
  canvas.width = width;
  canvas.height = 84;
  g.font = font;
  g.fillStyle = major ? "#26347a" : "rgba(34,40,49,0.88)";
  g.beginPath();
  g.roundRect(0, 0, width, 84, 22);
  g.fill();
  g.fillStyle = "#ffffff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, width / 2, 44);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return { texture, aspect: width / 84 };
}

/** Names of places, floating above them. Distant ordinary shops fade into the fog; major places stay readable. */
function Labels() {
  const labels = useMemo(() => LANDMARKS.map((l) => ({ l, ...labelTexture(l.name, !!l.major) })), []);
  useEffect(() => () => labels.forEach(({ texture }) => texture.dispose()), [labels]);
  return (
    <>
      {labels.map(({ l, texture, aspect }: { l: Landmark; texture: CanvasTexture; aspect: number }) => {
        const h = l.major ? 2.2 : 1.5;
        return (
          <sprite key={l.name} position={[l.x, l.height, l.z]} scale={[h * aspect, h, 1]}>
            <spriteMaterial map={texture} transparent depthWrite={false} fog={!l.major} />
          </sprite>
        );
      })}
    </>
  );
}

function SignText() {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 200;
    const g = canvas.getContext("2d")!;
    g.fillStyle = "#f2ead8";
    g.fillRect(0, 0, 512, 200);
    g.fillStyle = "#26347a";
    g.textAlign = "center";
    g.font = "bold 50px sans-serif";
    g.font = "bold 44px sans-serif";
    g.fillText("WELCOME TO IKOLE-EKITI", 256, 66);
    g.font = "26px sans-serif";
    g.fillText("Ikole 3D: a game map, not a survey.", 256, 118);
    g.fillText("Placeholder buildings and street positions.", 256, 160);
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  const sign = PLACEMENTS.find((p) => p.kind === "sign")!;
  return (
    <mesh position={[sign.x, 1.35, sign.z + 0.06]}>
      <planeGeometry args={[2.05, 0.8]} />
      <meshBasicMaterial map={texture} />
    </mesh>
  );
}

const flat = [-Math.PI / 2, 0, 0] as const;
function Ground({ shadows, low }: { shadows: boolean; low: boolean }) {
  return (
    <>
      <mesh rotation={flat} receiveShadow={shadows}>
        <planeGeometry args={[2200, 2200]} />
        <meshLambertMaterial color="#7f9e55" />
      </mesh>
      {/* Pitches, the market square and lawns lie a little above the grass; roads above those. */}
      {PATCHES.map((p, i) => (
        <mesh key={i} rotation={flat} position={[p.x, 0.02 + i * 0.002, p.z]} receiveShadow={shadows}>
          <planeGeometry args={[p.w, p.d]} />
          <meshLambertMaterial color={p.colour} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
        </mesh>
      ))}
      <Roads shadows={shadows} low={low} />
    </>
  );
}

export function Scenery({ kit, quality, position }: { kit: Kit; quality: Quality; position: RefObject<Position> }) {
  const { detail, shadowMap, sky } = SETTINGS[quality];
  const groups = useMemo(() => {
    const areas = new Map<string, Map<Kind, Placement[]>>();
    for (const p of PLACEMENTS) {
      if (p.detail && !detail) continue;
      const key = `${Math.floor(p.x / AREA)},${Math.floor(p.z / AREA)}`;
      const kinds = areas.get(key) ?? areas.set(key, new Map()).get(key)!;
      kinds.set(p.kind, [...(kinds.get(p.kind) ?? []), p]);
    }
    return [...areas].map(([k, kinds]) => [k, [...kinds]] as [string, [Kind, Placement[]][]]);
  }, [detail]);
  const shadows = shadowMap > 0;
  const low = quality === "low";
  const rich = quality === "high" || quality === "ultra";
  return (
    <>
      <Atmosphere position={position} shadowMap={shadowMap} sky={sky} detail={detail} />
      <Wind />
      {/* Reflections for cars, glass and wet roads, from a small studio-style environment made here (nothing is downloaded). */}
      {rich && (
        <Environment resolution={128} frames={1} environmentIntensity={0.35}>
          <Lightformer intensity={2} position={[0, 10, 0]} rotation-x={Math.PI / 2} scale={[20, 20, 1]} color="#dcecff" />
          <Lightformer intensity={0.8} position={[0, 2, -12]} scale={[30, 4, 1]} color="#ffe2b8" />
          <Lightformer intensity={0.5} position={[12, 2, 0]} rotation-y={-Math.PI / 2} scale={[30, 4, 1]} color="#9fb4d8" />
        </Environment>
      )}
      {!low && <Clouds position={position} count={rich ? 26 : 16} />}
      <Rain count={low ? 450 : rich ? 1800 : 1100} />
      <StreetLamps position={position} lights={low ? 0 : rich ? 6 : 4} />
      <WindowLights />
      <Ground shadows={shadows} low={low} />
      <Areas groups={groups} kit={kit} low={low} shadows={shadows} />
      <StreetSigns position={position} />
      <SignText />
      <Labels />
    </>
  );
}
