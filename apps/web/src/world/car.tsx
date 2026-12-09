"use client";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import { CanvasTexture, SRGBColorSpace, type Group } from "three";
import type { Car } from "@ikole/shared";
import type { Position } from "./player";

function plateTexture(id: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 256; canvas.height = 64;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#f3f1e8"; g.fillRect(0, 0, 256, 64);
  g.strokeStyle = "#1c3d8f"; g.lineWidth = 5; g.strokeRect(3, 3, 250, 58);
  g.fillStyle = "#1a1a1a"; g.font = "bold 34px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(`IKL ${String(100 + ((id * 137) % 900))} EK`, 128, 34);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}

const GLASS = "#141b22", TYRE = "#17181a", RIM = "#c9ccd1", BUMPER = "#26282b";

/** One car, nose towards +z. Built from rounded boxes, tinted glass, wheels with rims, lights and a number plate. */
function CarModel({ index, cars }: { index: number; cars: RefObject<Car[]> }) {
  const outer = useRef<Group>(null);
  const front = useRef<(Group | null)[]>([]);
  const plate = useMemo(() => plateTexture(index), [index]);
  useEffect(() => () => plate.dispose(), [plate]);
  const colour = cars.current[index].colour;
  useFrame(({ camera }) => {
    const c = cars.current[index], o = outer.current;
    if (!o) return;
    const far = Math.hypot(camera.position.x - c.x, camera.position.z - c.z) > 150;
    o.visible = !far;
    if (far) return;
    o.position.set(c.x, 0, c.z);
    o.rotation.y = c.heading;
    front.current.forEach((w) => { if (w) w.rotation.y = -c.steer * 0.5; });
  });
  const wheel = (x: number, z: number, steered: boolean, i: number) => (
    <group key={i} position={[x, 0.34, z]} ref={(g) => { if (steered) front.current[i] = g; }}>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.34, 0.34, 0.24, 18]} /><meshStandardMaterial color={TYRE} roughness={0.9} /></mesh>
      <mesh rotation={[0, 0, Math.PI / 2]} position={[x > 0 ? 0.125 : -0.125, 0, 0]}><cylinderGeometry args={[0.21, 0.21, 0.02, 14]} /><meshStandardMaterial color={RIM} metalness={0.6} roughness={0.35} /></mesh>
    </group>
  );
  return (
    <group ref={outer}>
      <RoundedBox args={[1.86, 0.56, 4.4]} radius={0.14} smoothness={3} position={[0, 0.62, 0]} castShadow receiveShadow><meshStandardMaterial color={colour} roughness={0.38} metalness={0.3} /></RoundedBox>
      <RoundedBox args={[1.62, 0.5, 2.25]} radius={0.16} smoothness={3} position={[0, 1.12, -0.2]} castShadow><meshStandardMaterial color={GLASS} roughness={0.15} metalness={0.4} /></RoundedBox>
      <RoundedBox args={[1.52, 0.09, 1.8]} radius={0.04} smoothness={2} position={[0, 1.4, -0.22]} castShadow><meshStandardMaterial color={colour} roughness={0.38} metalness={0.3} /></RoundedBox>
      <mesh position={[0, 0.42, 2.2]}><boxGeometry args={[1.88, 0.2, 0.14]} /><meshStandardMaterial color={BUMPER} roughness={0.7} /></mesh>
      <mesh position={[0, 0.42, -2.2]}><boxGeometry args={[1.88, 0.2, 0.14]} /><meshStandardMaterial color={BUMPER} roughness={0.7} /></mesh>
      {[-0.62, 0.62].map((x) => (
        <group key={x}>
          <mesh position={[x, 0.74, 2.21]}><boxGeometry args={[0.4, 0.14, 0.04]} /><meshStandardMaterial color="#fff6d8" emissive="#fff0c0" emissiveIntensity={1.2} /></mesh>
          <mesh position={[x, 0.74, -2.21]}><boxGeometry args={[0.42, 0.12, 0.04]} /><meshStandardMaterial color="#8a1111" emissive="#b01414" emissiveIntensity={0.9} /></mesh>
          <mesh position={[x * 1.52, 1.0, 0.7]}><boxGeometry args={[0.14, 0.1, 0.2]} /><meshStandardMaterial color={colour} roughness={0.4} /></mesh>
        </group>
      ))}
      <mesh position={[0, 0.5, 2.28]}><planeGeometry args={[0.52, 0.13]} /><meshBasicMaterial map={plate} /></mesh>
      <mesh position={[0, 0.5, -2.28]} rotation={[0, Math.PI, 0]}><planeGeometry args={[0.52, 0.13]} /><meshBasicMaterial map={plate} /></mesh>
      {[[-0.92, 1.4], [0.92, 1.4], [-0.92, -1.4], [0.92, -1.4]].map(([x, z], i) => wheel(x, z, z > 0, i))}
    </group>
  );
}

/** Every car in town, parked or being driven. Their positions are kept in a ref that the player updates. */
export function Cars({ cars }: { cars: RefObject<Car[]>; position: RefObject<Position> }) {
  return <>{cars.current.map((c, i) => <CarModel key={c.id} index={i} cars={cars} />)}</>;
}
