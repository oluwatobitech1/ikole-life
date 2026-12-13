"use client";
/* eslint-disable react-hooks/immutability -- lamp colours and car positions are updated every frame from refs, by design. */
import { useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import { JUNCTIONS, NODES, approachGroup, lightState, stepTraffic, type Light, type Pt, type TrafficCar } from "@ikole/shared";
import type { MeshStandardMaterial } from "three";

const COLOURS: Record<Light, string> = { red: "#ff3b30", yellow: "#ffcc00", green: "#2ecc71" };
const OFF = "#2a2a2a";

/**
 * Moves the computer-driven vehicles every frame. The clock is shared, so every player sees the same lights.
 * `others` lists what else is on the road (the player, the player's vehicle, people), so traffic stops for it.
 */
export function TrafficSim({ traffic, others }: { traffic: RefObject<TrafficCar[]>; others: () => { x: number; z: number; r?: number }[] }) {
  useFrame((_, delta) => stepTraffic(traffic.current, delta, Date.now() / 1000, others()));
  return null;
}

type Head = { group: 0 | 1; at: [number, number, number]; spin: number };
function Lamp({ y, mats, i }: { y: number; mats: RefObject<(MeshStandardMaterial | null)[]>; i: number }) {
  return <mesh position={[0, y, 0.09]}><sphereGeometry args={[0.1, 12, 10]} /><meshStandardMaterial ref={(m) => { mats.current[i] = m; }} color={OFF} emissive={OFF} emissiveIntensity={0} /></mesh>;
}

function Signal({ node, x, z }: { node: number; x: number; z: number }) {
  const mats = useRef<(MeshStandardMaterial | null)[]>([]);
  // One pole at the corner, with a head for each direction of travel, each facing the traffic it controls.
  const heads: Head[] = useMemo(() => {
    const dirs = NODES[node].links.map((l) => { const o = NODES[l.to]; return { dx: o.x - x, dz: o.z - z }; });
    const hasEW = dirs.some((d) => approachGroup(d.dx, d.dz) === 0), hasNS = dirs.some((d) => approachGroup(d.dx, d.dz) === 1);
    return [
      ...(hasEW ? [{ group: 0 as const, at: [0, 3.3, 0] as [number, number, number], spin: Math.PI / 2 }] : []),
      ...(hasNS ? [{ group: 1 as const, at: [0, 2.5, 0] as [number, number, number], spin: 0 }] : []),
    ];
  }, [node, x, z]);
  useFrame(() => {
    const now = Date.now() / 1000;
    heads.forEach((h, k) => {
      const state = lightState(node, h.group, now);
      (["red", "yellow", "green"] as Light[]).forEach((c, j) => {
        const m = mats.current[k * 3 + j];
        if (!m) return;
        const on = c === state;
        m.color.set(on ? COLOURS[c] : OFF); m.emissive.set(on ? COLOURS[c] : OFF); m.emissiveIntensity = on ? 1.6 : 0;
      });
    });
  });
  return (
    <group position={[x + 6, 0, z + 6]}>
      <mesh position={[0, 2.1, 0]} castShadow><cylinderGeometry args={[0.07, 0.09, 4.2, 8]} /><meshStandardMaterial color="#3b3f45" roughness={0.7} /></mesh>
      {heads.map((h, k) => (
        <group key={h.group} position={[0, h.at[1], 0]} rotation={[0, h.spin, 0]}>
          <mesh castShadow><boxGeometry args={[0.32, 0.95, 0.22]} /><meshStandardMaterial color="#1b1c1f" roughness={0.6} /></mesh>
          {[0.3, 0, -0.3].map((y, j) => <Lamp key={y} y={y} mats={mats} i={k * 3 + j} />)}
        </group>
      ))}
    </group>
  );
}

export function TrafficLights() {
  return <>{JUNCTIONS.map((j) => <Signal key={j.node} node={j.node} x={j.x} z={j.z} />)}</>;
}

/** The route being followed, drawn on the ground so it can be seen from the player's camera. */
export function RouteLine({ points }: { points: Pt[] | null }) {
  const pts = useMemo(() => (points && points.length > 1 ? points.map(([x, z]) => [x, 0.25, z] as [number, number, number]) : null), [points]);
  if (!pts) return null;
  return <Line points={pts} color="#ffb703" lineWidth={6} transparent opacity={0.85} renderOrder={5} />;
}
