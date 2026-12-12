"use client";
/* eslint-disable react-hooks/immutability -- vehicle state lives in a ref that the game loop updates every frame. */
import { useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import type { VehicleState } from "@ikole/shared";

const Mat = ({ colour, rough = 0.6, metal = 0 }: { colour: string; rough?: number; metal?: number }) => <meshStandardMaterial color={colour} roughness={rough} metalness={metal} />;
const TYRE = "#1b1c1f";
const GLASS = "#2b3b4a";

function Wheel({ x, y, z, r, width, refs }: { x: number; y: number; z: number; r: number; width: number; refs: RefObject<(Group | null)[]> }) {
  return (
    <group position={[x, y, z]}>
      <group ref={(g) => { refs.current.push(g); }}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[r, r, width, 20]} /><Mat colour={TYRE} rough={0.9} /></mesh>
        <mesh rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[r * 0.55, r * 0.55, width + 0.02, 12]} /><Mat colour="#c9ccd1" rough={0.3} metal={0.6} /></mesh>
        <mesh position={[0, r * 0.45, 0]}><boxGeometry args={[width + 0.03, 0.06, 0.06]} /><Mat colour="#8c9096" /></mesh>
      </group>
    </group>
  );
}

function Car({ colour, wheels }: { colour: string; wheels: RefObject<(Group | null)[]> }) {
  return (
    <>
      <mesh position={[0, 0.62, 0]} castShadow><boxGeometry args={[1.8, 0.55, 4.2]} /><Mat colour={colour} rough={0.35} metal={0.3} /></mesh>
      <mesh position={[0, 0.5, 1.9]} castShadow><boxGeometry args={[1.76, 0.4, 0.5]} /><Mat colour={colour} rough={0.35} metal={0.3} /></mesh>
      <mesh position={[0, 1.12, -0.25]} castShadow><boxGeometry args={[1.62, 0.55, 2.3]} /><Mat colour={colour} rough={0.35} metal={0.3} /></mesh>
      <mesh position={[0, 1.14, 0.9]} rotation={[0.55, 0, 0]}><boxGeometry args={[1.5, 0.52, 0.06]} /><Mat colour={GLASS} rough={0.15} metal={0.5} /></mesh>
      <mesh position={[0, 1.14, -1.4]} rotation={[-0.55, 0, 0]}><boxGeometry args={[1.5, 0.5, 0.06]} /><Mat colour={GLASS} rough={0.15} metal={0.5} /></mesh>
      {[-0.82, 0.82].map((x) => <mesh key={x} position={[x, 1.14, -0.25]}><boxGeometry args={[0.03, 0.4, 1.9]} /><Mat colour={GLASS} rough={0.15} metal={0.5} /></mesh>)}
      {[-0.65, 0.65].map((x) => <mesh key={x} position={[x, 0.7, 2.12]}><boxGeometry args={[0.38, 0.16, 0.06]} /><meshStandardMaterial color="#fff6c8" emissive="#fff0a0" emissiveIntensity={0.6} /></mesh>)}
      {[-0.65, 0.65].map((x) => <mesh key={x} position={[x, 0.7, -2.12]}><boxGeometry args={[0.38, 0.14, 0.06]} /><meshStandardMaterial color="#b3261e" emissive="#b3261e" emissiveIntensity={0.4} /></mesh>)}
      <mesh position={[0, 0.34, 2.14]}><boxGeometry args={[1.7, 0.14, 0.1]} /><Mat colour="#222427" rough={0.7} /></mesh>
      <mesh position={[0, 0.34, -2.14]}><boxGeometry args={[1.7, 0.14, 0.1]} /><Mat colour="#222427" rough={0.7} /></mesh>
      {[[-0.92, 1.3], [0.92, 1.3], [-0.92, -1.3], [0.92, -1.3]].map(([x, z]) => <Wheel key={`${x},${z}`} x={x} y={0.36} z={z} r={0.36} width={0.26} refs={wheels} />)}
    </>
  );
}

function Bike({ colour, wheels }: { colour: string; wheels: RefObject<(Group | null)[]> }) {
  return (
    <>
      {[-0.62, 0.62].map((z) => (
        <group key={z} position={[0, 0.34, z]}>
          <group ref={(g) => { wheels.current.push(g); }}>
            <mesh rotation={[0, Math.PI / 2, 0]} castShadow><torusGeometry args={[0.32, 0.05, 8, 24]} /><Mat colour={TYRE} rough={0.9} /></mesh>
            <mesh rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.02, 0.02, 0.08, 6]} /><Mat colour="#8c9096" /></mesh>
            <mesh><boxGeometry args={[0.02, 0.6, 0.02]} /><Mat colour="#8c9096" /></mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}><boxGeometry args={[0.02, 0.6, 0.02]} /><Mat colour="#8c9096" /></mesh>
          </group>
        </group>
      ))}
      <mesh position={[0, 0.72, 0.05]} rotation={[Math.PI / 2 - 0.55, 0, 0]} castShadow><cylinderGeometry args={[0.04, 0.04, 0.95, 8]} /><Mat colour={colour} rough={0.35} metal={0.3} /></mesh>
      <mesh position={[0, 0.5, -0.1]} rotation={[Math.PI / 2 + 0.2, 0, 0]} castShadow><cylinderGeometry args={[0.04, 0.04, 0.8, 8]} /><Mat colour={colour} rough={0.35} metal={0.3} /></mesh>
      <mesh position={[0, 0.78, 0.55]} rotation={[0.35, 0, 0]}><cylinderGeometry args={[0.03, 0.03, 0.5, 8]} /><Mat colour="#8c9096" metal={0.6} rough={0.3} /></mesh>
      <mesh position={[0, 1.02, 0.5]}><boxGeometry args={[0.62, 0.04, 0.04]} /><Mat colour="#222427" /></mesh>
      <mesh position={[0, 0.86, -0.28]} castShadow><boxGeometry args={[0.16, 0.06, 0.32]} /><Mat colour="#222427" rough={0.8} /></mesh>
      <mesh position={[0, 0.7, 0.66]}><boxGeometry args={[0.1, 0.1, 0.06]} /><meshStandardMaterial color="#fff6c8" emissive="#fff0a0" emissiveIntensity={0.6} /></mesh>
    </>
  );
}

function One({ fleet, id }: { fleet: RefObject<VehicleState[]>; id: string }) {
  const group = useRef<Group>(null);
  const wheels = useRef<(Group | null)[]>([]);
  const first = fleet.current.find((v) => v.id === id)!;
  const radius = first.type === "car" ? 0.36 : 0.34;
  useFrame((_, delta) => {
    const v = fleet.current.find((x) => x.id === id);
    const g = group.current;
    if (!v || !g) return;
    g.position.set(v.x, 0, v.z);
    g.rotation.y = v.heading;
    const spin = (v.speed * Math.min(delta, 0.1)) / radius;
    wheels.current.forEach((w) => { if (w) w.rotation.x += spin; });
  });
  // The ref callbacks above run on every render, so start from a clean list.
  wheels.current = [];
  return (
    <group ref={group} position={[first.x, 0, first.z]} rotation={[0, first.heading, 0]}>
      {first.type === "car" ? <Car colour={first.colour} wheels={wheels} /> : <Bike colour={first.colour} wheels={wheels} />}
    </group>
  );
}

/** Every car and bike in town. Their positions are read each frame from the fleet, which the player's driving updates. */
export function Vehicles({ fleet }: { fleet: RefObject<VehicleState[]> }) {
  return <>{fleet.current.map((v) => <One key={v.id} fleet={fleet} id={v.id} />)}</>;
}
