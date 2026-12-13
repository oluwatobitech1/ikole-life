"use client";
import { useMemo, type ReactNode } from "react";
import { RoundedBox } from "@react-three/drei";
import { INTERIOR_ORIGIN, ROOMS, type Furniture, type RoomId } from "@ikole/shared";
import { RoomPerson } from "./people";
// Rooms are generic placeholder interiors drawn in code. Furniture pieces are original simple shapes.

const HEIGHT = 3.1;
type Box = { size: [number, number, number]; at: [number, number, number]; colour: string; round?: number; rough?: number; glow?: string };

/** A rounded or square block, the building brick of every piece of furniture. */
function B({ size, at, colour, round = 0.03, rough = 0.7, glow }: Box) {
  const material = <meshStandardMaterial color={colour} roughness={rough} emissive={glow ?? "#000000"} emissiveIntensity={glow ? 0.9 : 0} />;
  return round > 0
    ? <RoundedBox args={size} radius={Math.min(round, Math.min(...size) / 2 - 0.001)} smoothness={3} position={at} castShadow={false}>{material}</RoundedBox>
    : <mesh position={at}><boxGeometry args={size} />{material}</mesh>;
}
const legs = (w: number, d: number, h: number, colour: string, t = 0.05): ReactNode =>
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z], i) => <B key={i} size={[t, h, t]} at={[(x * (w - t)) / 2, h / 2, (z * (d - t)) / 2]} colour={colour} round={0} />);

/** Each piece is drawn facing +z, centred on its spot; the caller turns it. Sizes follow the piece's own w and d. */
function Piece({ item }: { item: Furniture }) {
  const { w, d } = item;
  switch (item.kind) {
    case "rug": return <B size={[w, 0.02, d]} at={[0, 0.011, 0]} colour="#7c3b34" round={0.01} rough={1} />;
    case "sofa": return (<>
      <B size={[w, 0.4, d]} at={[0, 0.25, 0]} colour="#5b5f77" round={0.08} />
      <B size={[w, 0.5, 0.25]} at={[0, 0.65, -d / 2 + 0.125]} colour="#50546b" round={0.1} />
      {[-1, 1].map((x) => <B key={x} size={[0.22, 0.58, d]} at={[x * (w / 2 - 0.11), 0.4, 0]} colour="#50546b" round={0.09} />)}
      {[-1, 1].map((x) => <B key={x} size={[(w - 0.5) / 2, 0.14, d - 0.3]} at={[x * ((w - 0.5) / 4), 0.5, 0.08]} colour="#6a6f8a" round={0.06} />)}
    </>);
    case "armchair": return (<>
      <B size={[w, 0.4, d]} at={[0, 0.25, 0]} colour="#7a5a3c" round={0.08} />
      <B size={[w, 0.5, 0.22]} at={[0, 0.65, -d / 2 + 0.11]} colour="#6e5036" round={0.1} />
      {[-1, 1].map((x) => <B key={x} size={[0.18, 0.5, d]} at={[x * (w / 2 - 0.09), 0.42, 0]} colour="#6e5036" round={0.07} />)}
      <B size={[w - 0.4, 0.12, d - 0.3]} at={[0, 0.5, 0.08]} colour="#8c6a4a" round={0.05} />
    </>);
    case "coffeeTable": return (<><B size={[w, 0.05, d]} at={[0, 0.42, 0]} colour="#4a3426" round={0.02} rough={0.4} />{legs(w, d, 0.4, "#3a2a1f")}</>);
    case "diningTable": return (<><B size={[w, 0.06, d]} at={[0, 0.74, 0]} colour="#6b4a30" round={0.02} rough={0.45} />{legs(w, d, 0.72, "#55391f", 0.07)}</>);
    case "chair": return (<>
      <B size={[w, 0.05, d]} at={[0, 0.45, 0]} colour="#7a5a3c" round={0.02} />
      <B size={[w, 0.5, 0.05]} at={[0, 0.72, -d / 2 + 0.025]} colour="#7a5a3c" round={0.02} />
      {legs(w, d, 0.43, "#55391f", 0.04)}
    </>);
    case "tv": return (<>
      <B size={[w, 0.5, d]} at={[0, 0.25, 0]} colour="#3a2d25" round={0.03} />
      <B size={[1.45, 0.82, 0.06]} at={[0, 1.0, 0.02]} colour="#0c0f14" round={0.02} rough={0.2} />
      <B size={[1.36, 0.74, 0.02]} at={[0, 1.0, 0.06]} colour="#173a63" round={0} glow="#2a6fb5" />
    </>);
    case "bed": return (<>
      <B size={[w, 0.3, d]} at={[0, 0.2, 0]} colour="#5c3d25" round={0.04} />
      <B size={[w - 0.1, 0.24, d - 0.12]} at={[0, 0.47, 0.02]} colour="#e9e4da" round={0.08} />
      <B size={[w - 0.1, 0.06, d * 0.55]} at={[0, 0.6, 0.35]} colour="#2f6b7a" round={0.03} />
      <B size={[w, 0.9, 0.08]} at={[0, 0.6, -d / 2 + 0.04]} colour="#4d3320" round={0.03} />
      {[-1, 1].map((x) => <B key={x} size={[0.55, 0.14, 0.34]} at={[x * 0.38, 0.65, -d / 2 + 0.4]} colour="#f5f2ea" round={0.06} />)}
    </>);
    case "wardrobe": return (<>
      <B size={[w, 2.0, d]} at={[0, 1.0, 0]} colour="#6b4a30" round={0.03} rough={0.5} />
      <B size={[0.02, 1.8, 0.02]} at={[0, 1.0, d / 2 + 0.005]} colour="#2c1d12" round={0} />
      {[-0.08, 0.08].map((x) => <B key={x} size={[0.03, 0.2, 0.03]} at={[x, 1.0, d / 2 + 0.02]} colour="#c9b56a" round={0} />)}
    </>);
    case "shelf": return (<>
      <B size={[w, 2.1, d]} at={[0, 1.05, 0]} colour="#8a6a47" round={0.02} />
      {[0.45, 0.95, 1.45, 1.95].map((y, row) => (
        <group key={y}>
          <B size={[w - 0.1, 0.03, d + 0.02]} at={[0, y, 0.01]} colour="#a88660" round={0} />
          {Array.from({ length: 6 }, (_, k) => <B key={k} size={[0.16, 0.26, 0.14]} at={[-w / 2 + 0.2 + (k * (w - 0.4)) / 5, y + 0.15, d / 2 - 0.1]} colour={["#b8392b", "#d99a2b", "#2f6b4f", "#26347a", "#e6d9c4", "#6b3f8c"][(k + row) % 6]} round={0.02} />)}
        </group>
      ))}
    </>);
    case "counter": return (<>
      <B size={[w, 0.95, d]} at={[0, 0.475, 0]} colour="#7a5a3c" round={0.03} rough={0.5} />
      <B size={[w + 0.1, 0.05, d + 0.12]} at={[0, 0.97, 0]} colour="#d8d2c4" round={0.02} rough={0.3} />
      <B size={[0.4, 0.22, 0.3]} at={[w / 2 - 0.5, 1.12, 0]} colour="#2a2d31" round={0.03} />
      <B size={[0.3, 0.2, 0.02]} at={[w / 2 - 0.5, 1.28, 0.05]} colour="#173a63" round={0} glow="#2a6fb5" />
    </>);
    case "bench": return (<>
      <B size={[w, 0.08, d]} at={[0, 0.45, 0]} colour="#8a6a47" round={0.03} />
      <B size={[w, 0.4, 0.06]} at={[0, 0.7, -d / 2 + 0.03]} colour="#8a6a47" round={0.03} />
      {legs(w, d, 0.43, "#3a2d25", 0.06)}
    </>);
    case "plant": return (<>
      <mesh position={[0, 0.2, 0]}><cylinderGeometry args={[0.22, 0.17, 0.4, 14]} /><meshStandardMaterial color="#9a5a3a" roughness={0.8} /></mesh>
      {[[0, 0.75, 0, 0.32], [0.14, 0.95, 0.06, 0.24], [-0.12, 1.0, -0.05, 0.22]].map(([x, y, z, r], i) => <mesh key={i} position={[x, y, z]}><icosahedronGeometry args={[r, 1]} /><meshStandardMaterial color="#3f7a3a" roughness={0.8} /></mesh>)}
    </>);
    case "pew": return (<>
      <B size={[w, 0.07, d * 0.7]} at={[0, 0.45, 0.05]} colour="#7a4f2c" round={0.02} />
      <B size={[w, 0.55, 0.06]} at={[0, 0.75, -d / 2 + 0.05]} colour="#6b4426" round={0.02} />
      {[-1, 1].map((x) => <B key={x} size={[0.07, 0.9, d]} at={[x * (w / 2 - 0.035), 0.45, 0]} colour="#5c3a20" round={0.02} />)}
    </>);
    case "altar": return (<>
      <B size={[w, 1.0, d]} at={[0, 0.5, 0]} colour="#e9e2d2" round={0.03} />
      <B size={[w + 0.2, 0.06, d + 0.2]} at={[0, 1.03, 0]} colour="#7a2f2a" round={0.02} />
      <B size={[0.08, 0.9, 0.08]} at={[0, 1.5, -d / 2 + 0.1]} colour="#d4af37" round={0} />
      <B size={[0.5, 0.08, 0.08]} at={[0, 1.7, -d / 2 + 0.1]} colour="#d4af37" round={0} />
    </>);
    case "desk": return (<><B size={[w, 0.05, d]} at={[0, 0.72, 0]} colour="#a07a50" round={0.02} />{legs(w, d, 0.7, "#4a4d52", 0.04)}</>);
    case "blackboard": return (<>
      <B size={[w, 1.3, d]} at={[0, 1.55, 0]} colour="#8a6a47" round={0.02} />
      <B size={[w - 0.12, 1.18, 0.02]} at={[0, 1.55, d / 2]} colour="#1f3a2c" round={0} rough={0.95} />
      <B size={[1.2, 0.03, 0.02]} at={[-0.6, 1.8, d / 2 + 0.012]} colour="#e8e8e0" round={0} />
      <B size={[0.8, 0.03, 0.02]} at={[-0.8, 1.6, d / 2 + 0.012]} colour="#e8e8e0" round={0} />
    </>);
    case "mat": return (<>
      <B size={[w, 0.015, d]} at={[0, 0.008, 0]} colour="#2f6b4f" round={0} rough={1} />
      {Array.from({ length: Math.floor(w / 1.1) }, (_, i) => <B key={i} size={[0.9, 0.018, d - 0.2]} at={[-w / 2 + 0.55 + i * 1.1, 0.01, 0]} colour={i % 2 ? "#3f7a5a" : "#8a3b2b"} round={0} rough={1} />)}
    </>);
    case "fridge": return (<>
      <B size={[w, 1.7, d]} at={[0, 0.85, 0]} colour="#e8ecef" round={0.05} rough={0.3} />
      <B size={[0.04, 0.5, 0.04]} at={[w / 2 - 0.1, 1.2, d / 2 + 0.02]} colour="#9aa0a6" round={0} />
    </>);
    case "pot": return (<>
      <mesh position={[0, 0.35, 0]}><cylinderGeometry args={[0.32, 0.28, 0.55, 16]} /><meshStandardMaterial color="#3b3b3b" roughness={0.5} metalness={0.4} /></mesh>
      <mesh position={[0, 0.07, 0]}><cylinderGeometry args={[0.35, 0.35, 0.14, 16]} /><meshStandardMaterial color="#5a4a3a" roughness={0.9} /></mesh>
    </>);
    case "speaker": return (<>
      <B size={[w, 1.1, d]} at={[0, 0.55, 0]} colour="#1b1c1f" round={0.03} />
      {[0.35, 0.8].map((y) => <mesh key={y} position={[0, y, d / 2 + 0.005]}><circleGeometry args={[y > 0.5 ? 0.1 : 0.17, 20]} /><meshStandardMaterial color="#2d2f34" emissive="#3b6fb0" emissiveIntensity={0.25} /></mesh>)}
    </>);
  }
}

/** The inside of a room: walls, floor, ceiling, door, windows, light, furniture and anyone who works there. */
export function Interior({ room, door }: { room: RoomId; door?: number }) {
  const r = ROOMS[room];
  const { x: ox, z: oz } = INTERIOR_ORIGIN;
  const hw = r.width / 2, hd = r.depth / 2;
  const windows = useMemo(() => [-1, 1].flatMap((side) => [-hd * 0.45, hd * 0.2].map((z) => ({ side, z }))), [hd]);
  return (
    <group position={[ox, 0, oz]}>
      <ambientLight intensity={0.9} color="#fff3e0" />
      <hemisphereLight args={["#fff6ea", "#9a8a78", 0.8]} />
      <pointLight position={[0, HEIGHT - 0.4, 0]} intensity={26} color="#ffe2b8" decay={2} />
      <pointLight position={[0, HEIGHT - 0.4, hd * 0.6]} intensity={10} color="#ffe9cc" decay={2} />
      {/* Floor and ceiling */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[r.width, r.depth]} /><meshStandardMaterial color={r.floor} roughness={0.55} /></mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, HEIGHT, 0]}><planeGeometry args={[r.width, r.depth]} /><meshStandardMaterial color="#f4f1ea" roughness={0.9} /></mesh>
      {/* Walls, with a skirting board along the foot of each */}
      {[
        { at: [0, HEIGHT / 2, -hd - 0.05] as [number, number, number], size: [r.width + 0.2, HEIGHT, 0.1] as [number, number, number] },
        { at: [0, HEIGHT / 2, hd + 0.05] as [number, number, number], size: [r.width + 0.2, HEIGHT, 0.1] as [number, number, number] },
        { at: [-hw - 0.05, HEIGHT / 2, 0] as [number, number, number], size: [0.1, HEIGHT, r.depth] as [number, number, number] },
        { at: [hw + 0.05, HEIGHT / 2, 0] as [number, number, number], size: [0.1, HEIGHT, r.depth] as [number, number, number] },
      ].map((w, i) => <mesh key={i} position={w.at}><boxGeometry args={w.size} /><meshStandardMaterial color={r.wall} roughness={0.95} /></mesh>)}
      {[[0, -hd + 0.03, r.width, 0.06], [0, hd - 0.03, r.width, 0.06]].map(([x, z, w, d], i) => <mesh key={`s${i}`} position={[x, 0.07, z]}><boxGeometry args={[w, 0.14, d]} /><meshStandardMaterial color="#f7f4ee" roughness={0.6} /></mesh>)}
      {[-hw + 0.03, hw - 0.03].map((x, i) => <mesh key={`e${i}`} position={[x, 0.07, 0]}><boxGeometry args={[0.06, 0.14, r.depth]} /><meshStandardMaterial color="#f7f4ee" roughness={0.6} /></mesh>)}
      {/* The door you came in by, on the south wall, with a frame and handle */}
      <group position={[0, 0, hd - 0.02]}>
        <mesh position={[0, 1.07, 0.01]}><boxGeometry args={[1.3, 2.28, 0.04]} /><meshStandardMaterial color="#f2eee6" roughness={0.6} /></mesh>
        {/* The door swings open into the room when you come in or go out. */}
        <group position={[-0.56, 0, -0.02]} rotation={[0, -(door ?? 0) * 1.4, 0]}>
          <mesh position={[0.56, 1.07, 0]}><boxGeometry args={[1.12, 2.14, 0.06]} /><meshStandardMaterial color="#4d3320" roughness={0.5} /></mesh>
          <mesh position={[0.96, 1.0, -0.05]}><sphereGeometry args={[0.04, 10, 8]} /><meshStandardMaterial color="#c9b56a" metalness={0.5} roughness={0.35} /></mesh>
        </group>
        <mesh position={[0, 1.07, 0.05]}><planeGeometry args={[1.1, 2.12]} /><meshBasicMaterial color="#f6efd8" /></mesh>
      </group>
      {/* Windows on the long walls: frames and bright glass */}
      {windows.map(({ side, z }) => (
        <group key={`${side}${z}`} position={[side * (hw - 0.02), 1.5, z]} rotation={[0, (side * Math.PI) / 2, 0]}>
          <mesh><boxGeometry args={[1.5, 1.2, 0.04]} /><meshStandardMaterial color="#f7f4ee" /></mesh>
          <mesh position={[0, 0, -side * 0.0]}><planeGeometry args={[1.34, 1.04]} /><meshStandardMaterial color="#cfe6f7" emissive="#bcd8ee" emissiveIntensity={1.1} side={2} /></mesh>
          <mesh><boxGeometry args={[0.04, 1.04, 0.05]} /><meshStandardMaterial color="#f7f4ee" /></mesh>
        </group>
      ))}
      {r.furniture.map((item, i) => (
        <group key={i} position={[item.x, 0, item.z]} rotation={[0, (item.turn * Math.PI) / 2, 0]}><Piece item={item} /></group>
      ))}
      {r.people.map((p, i) => <RoomPerson key={i} person={p} origin={{ x: 0, z: 0 }} />)}
    </group>
  );
}
