"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { Sky } from "@react-three/drei";
import { CanvasTexture, Color, DirectionalLight, type Group, InstancedMesh, Matrix4, MeshLambertMaterial, SRGBColorSpace } from "three";
import { LANDMARKS, PATCHES, PLACEMENTS, ROADS, type Kind, type Landmark, type Placement } from "@ikole/shared";
import type { Kit, Model } from "./kit";
import type { Position } from "./player";
import { roadGeometry } from "./roads";
import { SETTINGS, type Quality } from "./quality";

/** All copies of one model in a single draw call. */
function Instances({ model, places, low, shadows }: { model: Model; places: Placement[]; low: boolean; shadows: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  const cheap = useMemo(() => new MeshLambertMaterial({ vertexColors: true }), []);
  useEffect(() => () => cheap.dispose(), [cheap]);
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
  return <instancedMesh ref={ref} args={[model.geometry, low ? cheap : model.material, places.length]} castShadow={shadows} receiveShadow />;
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
    g.fillText("WELCOME TO IKOLE", 256, 70);
    g.font = "30px sans-serif";
    g.fillText("Prototype layout from a map.", 256, 122);
    g.fillText("Placeholder buildings.", 256, 164);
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
function Ground({ shadows }: { shadows: boolean }) {
  const main = useMemo(() => roadGeometry(ROADS.filter((r) => r.width >= 6)), []);
  const streets = useMemo(() => roadGeometry(ROADS.filter((r) => r.width < 6)), []);
  useEffect(() => () => { main.dispose(); streets.dispose(); }, [main, streets]);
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
      <mesh geometry={streets} position={[0, 0.04, 0]} receiveShadow={shadows}>
        <meshLambertMaterial color="#b9774f" polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
      </mesh>
      <mesh geometry={main} position={[0, 0.06, 0]} receiveShadow={shadows}>
        <meshLambertMaterial color="#4f5358" polygonOffset polygonOffsetFactor={-3} polygonOffsetUnits={-3} />
      </mesh>
    </>
  );
}

/** The sun and the sky travel with the player, so shadows stay sharp and the sky never ends, wherever in town they are. */
function Sun({ position, shadowMap, sky }: { position: RefObject<Position>; shadowMap: number; sky: boolean }) {
  const light = useRef<DirectionalLight>(null);
  const skyGroup = useRef<Group>(null);
  const shadows = shadowMap > 0;
  useFrame(() => {
    const { x, z } = position.current;
    const l = light.current;
    if (l) {
      l.position.set(x + 18, 28, z + 12);
      l.target.position.set(x, 0, z);
      l.target.updateMatrixWorld();
    }
    skyGroup.current?.position.set(x, 0, z);
  });
  return (
    <>
      {sky && <group ref={skyGroup}><Sky distance={400} sunPosition={[40, 55, 25]} turbidity={5} rayleigh={1.2} /></group>}
      <directionalLight
        ref={light} key={shadowMap} intensity={1.8} color="#fff1d6" castShadow={shadows}
        shadow-mapSize={[shadowMap || 1, shadowMap || 1]} shadow-bias={-0.0005} shadow-normalBias={0.03}
        shadow-camera-left={-30} shadow-camera-right={30} shadow-camera-top={30} shadow-camera-bottom={-30} shadow-camera-near={1} shadow-camera-far={80}
      />
    </>
  );
}

export function Scenery({ kit, quality, position }: { kit: Kit; quality: Quality; position: RefObject<Position> }) {
  const { detail, shadowMap, sky } = SETTINGS[quality];
  const groups = useMemo(() => {
    const out = new Map<Kind, Placement[]>();
    for (const p of PLACEMENTS) {
      if (p.detail && !detail) continue;
      out.set(p.kind, [...(out.get(p.kind) ?? []), p]);
    }
    return [...out];
  }, [detail]);
  const shadows = shadowMap > 0;
  return (
    <>
      <color attach="background" args={["#bcd8ee"]} />
      <fog attach="fog" args={["#bcd8ee", 60, 200]} />
      <hemisphereLight args={["#dcecff", "#7a6248", 1.5]} />
      <Sun position={position} shadowMap={shadowMap} sky={sky} />
      <Ground shadows={shadows} />
      {groups.map(([kind, places]) => kit[kind] && (
        <Instances key={`${kind}-${places.length}`} model={kit[kind]} places={places} low={quality === "low"} shadows={shadows && kind !== "grass" && kind !== "fence"} />
      ))}
      <SignText />
      <Labels />
    </>
  );
}
