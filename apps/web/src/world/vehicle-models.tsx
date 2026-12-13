"use client";
/* eslint-disable react-hooks/refs -- each vehicle reads its kind and colour from the fleet ref once, when it is first drawn; positions then move every frame without re-rendering. */
// Every vehicle in town, drawn from original generic designs (no real makes, models or logos).
// Bodies are side profiles extruded to the vehicle's width, so they have a car's outline rather than a stack of boxes.
// Geometries and materials are shared between all vehicles of a kind, so twenty cars cost little more memory than one.
import { useRef, type ReactNode, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BoxGeometry, CanvasTexture, CylinderGeometry, ExtrudeGeometry, MeshStandardMaterial, SRGBColorSpace, Shape,
  TorusGeometry, type Group, type BufferGeometry, type Mesh,
} from "three";
import { VEHICLE_SPECS, type VehicleState, type VehicleType } from "@ikole/shared";
import { env } from "./env";

// ---- Shared shapes ----
function profile(points: [number, number][], width: number, bevel = 0.04): BufferGeometry {
  const s = new Shape();
  points.forEach(([u, v], i) => (i ? s.lineTo(u, v) : s.moveTo(u, v)));
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 4 });
  // Outline is drawn as (forward, up); the extrusion becomes the vehicle's width, centred.
  g.rotateY(-Math.PI / 2);
  g.translate((width - bevel * 2) / 2, 0, 0);
  g.computeVertexNormals();
  return g;
}

const G = {
  box: new BoxGeometry(1, 1, 1),
  wheel: new CylinderGeometry(1, 1, 1, 22).rotateZ(Math.PI / 2),
  hub: new CylinderGeometry(0.58, 0.58, 1.04, 12).rotateZ(Math.PI / 2),
  rod: new CylinderGeometry(1, 1, 1, 8),
  ring: new TorusGeometry(1, 0.16, 8, 26).rotateY(Math.PI / 2),
  saloon: {
    body: profile([[-2.2, 0.32], [-2.2, 0.82], [-1.8, 0.96], [1.25, 0.97], [2.05, 0.86], [2.22, 0.62], [2.22, 0.32]], 1.84),
    glass: profile([[-1.62, 0.95], [-0.92, 1.36], [0.42, 1.38], [1.18, 0.95]], 1.68, 0.02),
    roof: profile([[-0.98, 1.33], [-0.95, 1.42], [0.44, 1.43], [0.52, 1.35]], 1.7, 0.03),
  },
  suv: {
    body: profile([[-2.4, 0.45], [-2.4, 1.12], [2.08, 1.12], [2.38, 0.96], [2.42, 0.62], [2.42, 0.45]], 1.98),
    glass: profile([[-2.3, 1.1], [-2.24, 1.74], [0.92, 1.77], [1.6, 1.1]], 1.86, 0.02),
    roof: profile([[-2.32, 1.71], [-2.3, 1.84], [0.96, 1.86], [1.02, 1.75]], 1.92, 0.03),
  },
  bus: {
    body: profile([[-3.7, 0.45], [-3.7, 1.3], [3.35, 1.3], [3.7, 1.1], [3.72, 0.45]], 2.3),
    glass: profile([[-3.62, 1.28], [-3.62, 2.0], [3.05, 2.0], [3.6, 1.28]], 2.26, 0.02),
    roof: profile([[-3.7, 1.96], [-3.7, 2.18], [3.0, 2.18], [3.15, 1.96]], 2.3, 0.04),
  },
  truck: {
    cab: profile([[2.25, 0.55], [2.25, 2.35], [3.55, 2.35], [3.95, 1.7], [4.02, 1.1], [4.02, 0.55]], 2.32),
    cabGlass: profile([[3.5, 1.55], [3.5, 2.28], [3.58, 2.28], [3.93, 1.72]], 2.24, 0.01),
  },
};
// Windows down the sides of the bus: pillars in the body colour stand slightly proud of the glass.
const BUS_PILLARS = [-3.55, -2.4, -1.25, -0.1, 1.05, 2.2, 3.0];

const mats = new Map<string, MeshStandardMaterial>();
const paint = (colour: string, rough = 0.38, metal = 0.35) => {
  const k = `${colour}|${rough}|${metal}`;
  let m = mats.get(k);
  if (!m) { m = new MeshStandardMaterial({ color: colour, roughness: rough, metalness: metal }); mats.set(k, m); }
  return m;
};
const M = {
  glass: new MeshStandardMaterial({ color: "#16212b", roughness: 0.08, metalness: 0.6 }),
  tyre: new MeshStandardMaterial({ color: "#1a1b1d", roughness: 0.92 }),
  rim: new MeshStandardMaterial({ color: "#c4c8ce", roughness: 0.3, metalness: 0.7 }),
  trim: new MeshStandardMaterial({ color: "#26282b", roughness: 0.7 }),
  chrome: new MeshStandardMaterial({ color: "#d8dbe0", roughness: 0.2, metalness: 0.9 }),
  wood: new MeshStandardMaterial({ color: "#8a6239", roughness: 0.9 }),
  seat: new MeshStandardMaterial({ color: "#232323", roughness: 0.8 }),
  head: new MeshStandardMaterial({ color: "#fff8e0", emissive: "#fff2c4", emissiveIntensity: 0.4 }),
  tailOff: new MeshStandardMaterial({ color: "#7a1010", emissive: "#a01212", emissiveIntensity: 0.35 }),
  tailOn: new MeshStandardMaterial({ color: "#ff2a1a", emissive: "#ff2010", emissiveIntensity: 2.4 }),
  indicator: new MeshStandardMaterial({ color: "#f2a33a", emissive: "#d97a12", emissiveIntensity: 0.3 }),
};

const plates: CanvasTexture[] = [];
function plate(i: number) {
  if (plates[i % 6]) return plates[i % 6];
  const c = document.createElement("canvas");
  c.width = 256; c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "#f4f2ea"; g.fillRect(0, 0, 256, 64);
  g.strokeStyle = "#2d6a3e"; g.lineWidth = 5; g.strokeRect(3, 3, 250, 58);
  g.fillStyle = "#1a1a1a"; g.font = "bold 32px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  // Invented, generic numbers: not real registrations.
  g.fillText(`IKL ${100 + ((i * 271) % 900)} EK`, 128, 35);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return (plates[i % 6] = t);
}

type V3 = [number, number, number];
const Part = ({ g, m, at = [0, 0, 0], size, rot, shadow = true }: { g: BufferGeometry; m: MeshStandardMaterial; at?: V3; size?: V3; rot?: V3; shadow?: boolean }) =>
  <mesh geometry={g} material={m} position={at} scale={size} rotation={rot} castShadow={shadow} />;

type Refs = { spin: (Group | null)[]; steer: (Group | null)[]; tails: (Mesh | null)[] };

function Wheel({ at, r, width, steer, refs }: { at: V3; r: number; width: number; steer?: boolean; refs: Refs }) {
  return (
    <group position={at} ref={(g) => { if (steer && g && !refs.steer.includes(g)) refs.steer.push(g); }}>
      <group ref={(g) => { if (g && !refs.spin.includes(g)) refs.spin.push(g); }}>
        <Part g={G.wheel} m={M.tyre} size={[width, r, r]} />
        <Part g={G.hub} m={M.rim} size={[width, r * 0.95, r * 0.95]} shadow={false} />
        <Part g={G.box} m={M.trim} at={[0, r * 0.32, 0]} size={[width * 1.08, r * 0.14, r * 0.14]} shadow={false} />
      </group>
    </group>
  );
}

function Lights({ front, back, y, x, refs, w = 0.36 }: { front: number; back: number; y: number; x: number; refs: Refs; w?: number }) {
  return (
    <>
      {[-x, x].map((px) => (
        <group key={px}>
          <Part g={G.box} m={M.head} at={[px, y, front]} size={[w, 0.13, 0.05]} shadow={false} />
          <mesh geometry={G.box} material={M.tailOff} position={[px, y, back]} scale={[w, 0.12, 0.05]} ref={(m) => { if (m && !refs.tails.includes(m)) refs.tails.push(m); }} />
        </group>
      ))}
    </>
  );
}

function Plates({ z, y, index }: { z: [number, number]; y: number; index: number }) {
  const map = plate(index);
  return (
    <>
      <mesh position={[0, y, z[0]]}><planeGeometry args={[0.52, 0.13]} /><meshBasicMaterial map={map} /></mesh>
      <mesh position={[0, y, z[1]]} rotation={[0, Math.PI, 0]}><planeGeometry args={[0.52, 0.13]} /><meshBasicMaterial map={map} /></mesh>
    </>
  );
}

function Saloon({ colour, refs, index }: { colour: string; refs: Refs; index: number }) {
  const body = paint(colour), r = VEHICLE_SPECS.saloon.wheelRadius;
  return (
    <>
      <Part g={G.saloon.body} m={body} />
      <Part g={G.saloon.glass} m={M.glass} />
      <Part g={G.saloon.roof} m={body} />
      <Part g={G.box} m={M.trim} at={[0, 0.36, 2.23]} size={[1.86, 0.16, 0.08]} />
      <Part g={G.box} m={M.trim} at={[0, 0.36, -2.21]} size={[1.86, 0.16, 0.08]} />
      <Part g={G.box} m={M.chrome} at={[0, 0.64, 2.235]} size={[0.7, 0.1, 0.02]} shadow={false} />
      {[-0.95, 0.95].map((x) => <Part key={x} g={G.box} m={body} at={[x, 1.0, 0.95]} size={[0.12, 0.08, 0.16]} shadow={false} />)}
      <Lights front={2.22} back={-2.21} y={0.72} x={0.62} refs={refs} />
      <Plates z={[2.28, -2.26]} y={0.5} index={index} />
      {[[-0.9, 1.35, true], [0.9, 1.35, true], [-0.9, -1.35, false], [0.9, -1.35, false]].map(([x, z, s]) =>
        <Wheel key={`${x}${z}`} at={[x as number, r, z as number]} r={r} width={0.24} steer={s as boolean} refs={refs} />)}
    </>
  );
}

function Suv({ colour, refs, index }: { colour: string; refs: Refs; index: number }) {
  const body = paint(colour, 0.45, 0.25), r = VEHICLE_SPECS.suv.wheelRadius;
  return (
    <>
      <Part g={G.suv.body} m={body} />
      <Part g={G.suv.glass} m={M.glass} />
      <Part g={G.suv.roof} m={body} />
      {[-0.7, 0.7].map((x) => <Part key={x} g={G.box} m={M.trim} at={[x, 1.9, -0.6]} size={[0.06, 0.06, 2.6]} shadow={false} />)}
      {[-1.4, 0.2].map((z) => <Part key={z} g={G.box} m={M.trim} at={[0, 1.92, z]} size={[1.5, 0.05, 0.06]} shadow={false} />)}
      <Part g={G.box} m={M.trim} at={[0, 0.55, 2.44]} size={[2.0, 0.24, 0.1]} />
      <Part g={G.box} m={M.trim} at={[0, 0.55, -2.42]} size={[2.0, 0.24, 0.1]} />
      <Part g={G.box} m={M.chrome} at={[0, 0.86, 2.43]} size={[1.1, 0.22, 0.04]} shadow={false} />
      {[-1.01, 1.01].map((x) => <Part key={x} g={G.box} m={M.trim} at={[x, 0.82, 0]} size={[0.06, 0.6, 4.3]} shadow={false} />)}
      <group position={[0, 1.05, -2.56]}><Part g={G.wheel} m={M.tyre} size={[0.26, 0.38, 0.38]} rot={[0, Math.PI / 2, 0]} /></group>
      <Lights front={2.43} back={-2.41} y={0.95} x={0.7} refs={refs} w={0.4} />
      <Plates z={[2.5, -2.48]} y={0.62} index={index} />
      {[[-0.98, 1.45, true], [0.98, 1.45, true], [-0.98, -1.45, false], [0.98, -1.45, false]].map(([x, z, s]) =>
        <Wheel key={`${x}${z}`} at={[x as number, r, z as number]} r={r} width={0.3} steer={s as boolean} refs={refs} />)}
    </>
  );
}

function Bus({ colour, refs, index }: { colour: string; refs: Refs; index: number }) {
  const body = paint(colour, 0.5, 0.2), stripe = paint("#f3efe4", 0.5, 0.1), r = VEHICLE_SPECS.bus.wheelRadius;
  return (
    <>
      <Part g={G.bus.body} m={body} />
      <Part g={G.bus.glass} m={M.glass} />
      <Part g={G.bus.roof} m={body} />
      {[-1.16, 1.16].map((x) => (
        <group key={x}>
          <Part g={G.box} m={stripe} at={[x, 1.08, -0.2]} size={[0.02, 0.14, 7.0]} shadow={false} />
          {BUS_PILLARS.map((z) => <Part key={z} g={G.box} m={body} at={[x, 1.64, z]} size={[0.04, 0.72, 0.14]} shadow={false} />)}
        </group>
      ))}
      <Part g={G.box} m={M.trim} at={[0, 0.5, 3.74]} size={[2.34, 0.26, 0.1]} />
      <Part g={G.box} m={M.trim} at={[0, 0.5, -3.72]} size={[2.34, 0.26, 0.1]} />
      <Part g={G.box} m={M.trim} at={[0, 2.26, -1.0]} size={[1.9, 0.1, 3.4]} />
      <Lights front={3.73} back={-3.71} y={0.85} x={0.85} refs={refs} w={0.4} />
      <Plates z={[3.8, -3.78]} y={0.62} index={index} />
      {[[-1.05, 2.55, true], [1.05, 2.55, true], [-1.05, -2.3, false], [1.05, -2.3, false]].map(([x, z, s]) =>
        <Wheel key={`${x}${z}`} at={[x as number, r, z as number]} r={r} width={0.3} steer={s as boolean} refs={refs} />)}
    </>
  );
}

function Truck({ colour, refs, index }: { colour: string; refs: Refs; index: number }) {
  const cab = paint(colour, 0.5, 0.25), r = VEHICLE_SPECS.truck.wheelRadius;
  return (
    <>
      <Part g={G.truck.cab} m={cab} />
      <Part g={G.truck.cabGlass} m={M.glass} />
      {[-1.17, 1.17].map((x) => <Part key={x} g={G.box} m={M.glass} at={[x, 1.85, 2.95]} size={[0.02, 0.55, 0.9]} shadow={false} />)}
      <Part g={G.box} m={M.trim} at={[0, 0.62, -0.8]} size={[1.6, 0.25, 6.4]} />
      <Part g={G.box} m={M.wood} at={[0, 0.85, -0.95]} size={[2.36, 0.14, 6.1]} />
      {[-1.15, 1.15].map((x) => <Part key={x} g={G.box} m={M.wood} at={[x, 1.38, -0.95]} size={[0.08, 0.95, 6.1]} />)}
      <Part g={G.box} m={M.wood} at={[0, 1.38, -3.97]} size={[2.36, 0.95, 0.08]} />
      <Part g={G.box} m={M.wood} at={[0, 1.38, 2.08]} size={[2.36, 0.95, 0.08]} />
      {[[-0.5, -2.6], [0.45, -2.1], [-0.3, -0.9], [0.5, 0.4]].map(([x, z], i) => <Part key={i} g={G.box} m={paint(["#c9a26a", "#5f7f47", "#b8562c", "#d8c79a"][i], 0.9, 0)} at={[x, 1.25, z]} size={[0.8, 0.65, 0.9]} />)}
      <Part g={G.box} m={M.chrome} at={[0, 0.95, 4.04]} size={[1.5, 0.45, 0.04]} shadow={false} />
      <Part g={G.box} m={M.trim} at={[0, 0.5, 4.06]} size={[2.36, 0.26, 0.12]} />
      <Lights front={4.05} back={-4.03} y={0.9} x={0.88} refs={refs} w={0.36} />
      <Plates z={[4.13, -4.06]} y={0.62} index={index} />
      {[[-1.07, 3.05, true], [1.07, 3.05, true], [-1.07, -1.9, false], [1.07, -1.9, false], [-1.07, -2.95, false], [1.07, -2.95, false]].map(([x, z, s]) =>
        <Wheel key={`${x}${z}`} at={[x as number, r, z as number]} r={r} width={0.34} steer={s as boolean} refs={refs} />)}
    </>
  );
}

/** A motorcycle: a common way round a Nigerian town. The front fork turns with the bars. */
function Bike({ colour, refs }: { colour: string; refs: Refs }) {
  const tank = paint(colour, 0.3, 0.5), r = VEHICLE_SPECS.bike.wheelRadius;
  const wheel = (z: number, steer: boolean) => (
    <group position={[0, r, z]} ref={(g) => { if (steer && g && !refs.steer.includes(g)) refs.steer.push(g); }}>
      <group ref={(g) => { if (g && !refs.spin.includes(g)) refs.spin.push(g); }}>
        <Part g={G.ring} m={M.tyre} size={[r * 0.9, r * 0.9, r * 0.9]} />
        <Part g={G.hub} m={M.rim} size={[0.08, r * 0.5, r * 0.5]} shadow={false} />
        <Part g={G.box} m={M.rim} size={[0.03, r * 1.5, 0.03]} shadow={false} />
        <Part g={G.box} m={M.rim} size={[0.03, 0.03, r * 1.5]} shadow={false} />
      </group>
      {steer && <>
        {[-0.09, 0.09].map((x) => <Part key={x} g={G.rod} m={M.chrome} at={[x, 0.34, -0.1]} size={[0.025, 0.72, 0.025]} rot={[-0.35, 0, 0]} shadow={false} />)}
        <Part g={G.rod} m={M.trim} at={[0, 0.7, -0.24]} size={[0.02, 0.72, 0.02]} rot={[0, 0, Math.PI / 2]} />
        <Part g={G.box} m={M.head} at={[0, 0.5, 0.05]} size={[0.16, 0.14, 0.08]} shadow={false} />
      </>}
    </group>
  );
  return (
    <>
      {wheel(0.68, true)}
      {wheel(-0.68, false)}
      <Part g={G.box} m={M.trim} at={[0, 0.48, 0]} size={[0.24, 0.28, 0.5]} />
      <Part g={G.box} m={tank} at={[0, 0.84, 0.18]} size={[0.3, 0.2, 0.5]} />
      <Part g={G.box} m={M.seat} at={[0, 0.86, -0.32]} size={[0.28, 0.1, 0.62]} />
      <Part g={G.rod} m={M.trim} at={[0, 0.62, 0.42]} size={[0.035, 0.6, 0.035]} rot={[0.6, 0, 0]} />
      <Part g={G.rod} m={M.chrome} at={[0.16, 0.42, -0.42]} size={[0.04, 0.7, 0.04]} rot={[Math.PI / 2 - 0.15, 0, 0]} />
      <Part g={G.box} m={M.trim} at={[0, 0.9, -0.82]} size={[0.3, 0.04, 0.3]} />
      <mesh geometry={G.box} material={M.tailOff} position={[0, 0.84, -0.98]} scale={[0.14, 0.07, 0.03]} ref={(m) => { if (m && !refs.tails.includes(m)) refs.tails.push(m); }} />
    </>
  );
}

const MODELS: Record<VehicleType, (p: { colour: string; refs: Refs; index: number }) => ReactNode> = {
  saloon: (p) => <Saloon {...p} />, suv: (p) => <Suv {...p} />, bus: (p) => <Bus {...p} />, truck: (p) => <Truck {...p} />, bike: (p) => <Bike colour={p.colour} refs={p.refs} />,
};

const CULL = 175;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function One({ fleet, index }: { fleet: RefObject<VehicleState[]>; index: number }) {
  const outer = useRef<Group>(null);
  const body = useRef<Group>(null);
  const refs = useRef<Refs>({ spin: [], steer: [], tails: [] });
  const state = useRef({ speed: 0, heading: NaN, pitch: 0, roll: 0, pv: 0, rv: 0, brake: false });
  const first = fleet.current[index];
  const spec = VEHICLE_SPECS[first.type];
  useFrame(({ camera }, delta) => {
    const v = fleet.current[index], o = outer.current, b = body.current;
    if (!v || !o || !b) return;
    const far = Math.hypot(camera.position.x - v.x, camera.position.z - v.z) > CULL;
    o.visible = !far;
    if (far) return;
    const dt = Math.min(delta, 0.1) || 1 / 60;
    const s = state.current;
    const accel = (v.speed - s.speed) / dt;
    const yawRate = Number.isNaN(s.heading) ? 0 : -wrap(v.heading - s.heading) / dt;
    s.speed = v.speed; s.heading = v.heading;
    // Springy suspension: the nose dips when braking and lifts when pulling away; the body leans out of a bend.
    // A motorcycle leans into the bend instead.
    const lateral = Math.max(-12, Math.min(12, yawRate * v.speed));
    const pitchTarget = Math.max(-0.06, Math.min(0.06, -accel * 0.006));
    const rollTarget = v.type === "bike" ? Math.max(-0.5, Math.min(0.5, lateral * 0.045)) : Math.max(-0.05, Math.min(0.05, -lateral * 0.0045));
    const k = 90, damping = 12;
    s.pv += ((pitchTarget - s.pitch) * k - s.pv * damping) * dt; s.pitch += s.pv * dt;
    s.rv += ((rollTarget - s.roll) * k - s.rv * damping) * dt; s.roll += s.rv * dt;
    o.position.set(v.x, 0, v.z);
    o.rotation.y = v.heading;
    b.rotation.set(s.pitch, 0, s.roll);
    const spin = (v.speed * dt) / spec.wheelRadius;
    refs.current.spin.forEach((w) => { if (w) w.rotation.x += spin; });
    refs.current.steer.forEach((w) => { if (w) w.rotation.y = -(v.steer ?? 0) * spec.maxSteer * 0.85; });
    const braking = !!v.braking;
    if (braking !== s.brake) { s.brake = braking; refs.current.tails.forEach((m) => { if (m) m.material = braking ? M.tailOn : M.tailOff; }); }
  });
  const Model = MODELS[first.type];
  return (
    <group ref={outer} position={[first.x, 0, first.z]} rotation={[0, first.heading, 0]}>
      <group ref={body}>{Model({ colour: first.colour, refs: refs.current, index })}</group>
    </group>
  );
}

/** Shared light materials follow the time of day: headlights glow at night, tail lights dimly all the time. */
export function VehicleLighting() {
  useFrame(() => {
    M.head.emissiveIntensity = 0.3 + env.night * 3;
    M.tailOff.emissiveIntensity = 0.25 + env.night * 1.4;
  });
  return null;
}

/** Every vehicle in a fleet. Positions are read each frame from the ref, which driving and the traffic step update. */
export function Vehicles({ fleet }: { fleet: RefObject<VehicleState[]> }) {
  return <>{fleet.current.map((v, i) => <One key={v.id} fleet={fleet} index={i} />)}</>;
}

