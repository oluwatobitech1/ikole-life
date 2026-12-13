"use client";
/* eslint-disable react-hooks/immutability -- animation runs in useFrame on refs, never through React state. */
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { CapsuleGeometry, CylinderGeometry, BoxGeometry, SphereGeometry, MeshLambertMaterial, type Group } from "three";
import { NPCS, npcPosition, type Npc, type Person as RoomPersonSpec } from "@ikole/shared";
import { applyWalk } from "./animate";
import { damp, IDLE, pose, turnBetween, type Blend } from "./controls-settings";
import type { Rig } from "./figure";
import { newRig } from "./figure";
import type { Position } from "./player";

// One set of shapes and materials for everyone: a crowd of 24 costs no more memory than a crowd of two.
const G = {
  leg: new CapsuleGeometry(0.08, 0.56, 3, 8), shoe: new BoxGeometry(0.14, 0.07, 0.27), arm: new CapsuleGeometry(0.055, 0.48, 3, 8), hand: new SphereGeometry(0.06, 8, 6),
  torso: new CapsuleGeometry(0.24, 0.34, 3, 10), skirt: new CylinderGeometry(0.29, 0.36, 0.55, 12), neck: new CylinderGeometry(0.075, 0.085, 0.14, 8),
  head: new SphereGeometry(0.21, 14, 10), afro: new SphereGeometry(0.29, 10, 8), cap: new SphereGeometry(0.225, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.45),
  wrap: new CylinderGeometry(0.23, 0.2, 0.22, 10), back: new BoxGeometry(0.34, 0.42, 0.09),
};
const materials = new Map<string, MeshLambertMaterial>();
const mat = (colour: string) => {
  let m = materials.get(colour);
  if (!m) { m = new MeshLambertMaterial({ color: colour }); materials.set(colour, m); }
  return m;
};

type Look = { skin: string; hair: string; hairColor: string; outfit: string; outfitStyle: "tee" | "tunic"; accessory: string };

/** A lighter character for crowds: the same proportions as the player, a few shapes instead of dozens, and no knees or elbows. */
function SimpleFigure({ look, rig }: { look: Look; rig: RefObject<Rig> }) {
  const { skin, hair, hairColor, outfit, outfitStyle, accessory } = look;
  return (
    <group ref={(g) => { rig.current.body = g; }}>
      {[-0.12, 0.12].map((x, i) => (
        <group key={x} ref={(g) => { rig.current.legs[i] = g; }} position={[x, 0.74, 0]}>
          <mesh geometry={G.leg} material={mat("#33363b")} position={[0, -0.36, 0]} castShadow />
          <mesh geometry={G.shoe} material={mat("#f2f0ea")} position={[0, -0.7, 0.05]} />
        </group>
      ))}
      <mesh geometry={G.torso} material={mat(outfit)} position={[0, 1.02, 0]} castShadow />
      {outfitStyle === "tunic" && <mesh geometry={G.skirt} material={mat(outfit)} position={[0, 0.58, 0]} />}
      <mesh geometry={G.neck} material={mat(skin)} position={[0, 1.42, 0]} />
      {[-0.31, 0.31].map((x, i) => (
        <group key={x} ref={(g) => { rig.current.arms[i] = g; }} position={[x, 1.28, 0]}>
          <mesh geometry={G.arm} material={mat(skin)} position={[0, -0.3, 0]} castShadow />
          <mesh geometry={G.hand} material={mat(skin)} position={[0, -0.6, 0]} />
        </group>
      ))}
      <mesh geometry={G.head} material={mat(skin)} position={[0, 1.58, 0]} castShadow />
      {hair === "afro" && <mesh geometry={G.afro} material={mat(hairColor)} position={[0, 1.7, -0.07]} />}
      {(hair === "short" || hair === "braids") && <mesh geometry={G.cap} material={mat(hairColor)} position={[0, 1.62, -0.02]} />}
      {hair === "braids" && <mesh geometry={G.back} material={mat(hairColor)} position={[0, 1.4, -0.17]} />}
      {hair === "wrap" && <mesh geometry={G.wrap} material={mat(outfit)} position={[0, 1.8, -0.03]} />}
      {accessory === "cap" && <mesh geometry={G.cap} material={mat("#222831")} position={[0, 1.65, -0.01]} />}
    </group>
  );
}

export type Mover = { x: number; z: number; heading: number; speed: number };

/**
 * A person walking along their street or standing about. Their place comes from the clock, so it is the same for everyone.
 * When a vehicle comes towards them they stop and wait for it, and carry on afterwards.
 */
function Townsperson({ npc, movers, spots }: { npc: Npc; movers: RefObject<Mover[]>; spots: Map<number, { x: number; z: number }> }) {
  const outer = useRef<Group>(null);
  const rig = useRef<Rig>(newRig());
  const state = useRef({ stride: 0, blend: IDLE as Blend, facing: NaN, x: NaN, z: NaN, clock: npc.id * 3.7, waited: 0, waiting: false });
  useEffect(() => () => { spots.delete(npc.id); }, [npc.id, spots]);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const s = state.current;
    s.clock += dt;
    // Is a vehicle bearing down on them? Close and coming this way, or simply very close. (Not mid-crossing: they carry on.)
    const before = npcPosition(npc, performance.now() / 1000 - s.waited);
    s.waiting = !Number.isNaN(s.x) && (npc.speed > 0 || npc.path !== undefined) && before.pausable && movers.current.some((m) => {
      const dx = s.x - m.x, dz = s.z - m.z, d = Math.hypot(dx, dz);
      if (d < 3.2 && Math.abs(m.speed) > 0.5) return true;
      return d < 11 && Math.abs(m.speed) > 1 && (Math.sin(m.heading) * dx + Math.cos(m.heading) * dz) * Math.sign(m.speed) > d * 0.6;
    });
    if (s.waiting) s.waited += dt;
    const p = npcPosition(npc, performance.now() / 1000 - s.waited);
    const moved = Number.isNaN(s.x) ? 0 : Math.hypot(p.x - s.x, p.z - s.z);
    s.x = p.x; s.z = p.z;
    s.facing = Number.isNaN(s.facing) ? p.facing : s.facing + turnBetween(s.facing, p.facing) * Math.min(1, dt * 6);
    s.stride += moved * 3.2;
    s.blend = { move: damp(s.blend.move, p.walking && !s.waiting ? 1 : 0, 8, dt), run: 0 };
    const r = rig.current;
    applyWalk(r, pose(s.blend, s.stride, s.clock));
    // Standing about: chatting with gestures, on the phone, looking around, or waving to someone now and then.
    const still = 1 - s.blend.move;
    if (still > 0.5) {
      const c = s.clock;
      if (npc.idle === "talk") { const g = Math.max(0, Math.sin(c * 1.7)) * 0.7; if (r.arms[1]) r.arms[1].rotation.x = -0.4 - g; if (r.arms[0]) r.arms[0].rotation.x = -0.2 * Math.max(0, Math.sin(c * 1.1 + 1)); }
      else if (npc.idle === "phone") { if (r.arms[1]) { r.arms[1].rotation.x = -2.3; r.arms[1].rotation.z = 0.5; } }
      else if (npc.idle === "wave" && Math.sin(c * 0.4) > 0.85) { if (r.arms[1]) { r.arms[1].rotation.x = -2.7; r.arms[1].rotation.z = 0.3 + Math.sin(c * 9) * 0.25; } }
      if (r.body && (npc.idle === "look" || npc.idle === "talk")) r.body.rotation.y = Math.sin(c * 0.5) * 0.35;
    }
    if (p.visible) spots.set(npc.id, { x: p.x, z: p.z }); else spots.delete(npc.id);
    if (outer.current) { outer.current.visible = p.visible; outer.current.position.set(p.x, 0, p.z); outer.current.rotation.y = s.facing; }
  });
  return <group ref={outer}><SimpleFigure look={npc} rig={rig} /></group>;
}

/**
 * The townspeople close to the player. Only these are drawn, so a big town stays light.
 * `crowd` receives where each drawn person is, so vehicles can treat them as solid; `movers` are the vehicles to watch for.
 */
export function People({ position, limit, crowd, movers }: { position: RefObject<Position>; limit: number; crowd: RefObject<{ x: number; z: number }[]>; movers: RefObject<Mover[]> }) {
  const spots = useMemo(() => new Map<number, { x: number; z: number }>(), []);
  useFrame(() => { crowd.current = [...spots.values()]; });
  const [near, setNear] = useState<number[]>([]);
  useEffect(() => {
    const look = () => {
      const t = performance.now() / 1000, { x, z } = position.current;
      const ids = NPCS.map((n) => { const p = npcPosition(n, t); return { id: n.id, d: Math.hypot(p.x - x, p.z - z) }; })
        .filter((n) => n.d < 85).sort((a, b) => a.d - b.d).slice(0, limit).map((n) => n.id).sort((a, b) => a - b);
      setNear((old) => (old.join() === ids.join() ? old : ids));
    };
    look();
    const id = setInterval(look, 500);
    return () => clearInterval(id);
  }, [position, limit]);
  return <>{near.map((id) => <Townsperson key={id} npc={NPCS[id]} movers={movers} spots={spots} />)}</>;
}

/** Someone at work indoors, such as the person behind a shop counter. They breathe and shift their weight. */
export function RoomPerson({ person, origin }: { person: RoomPersonSpec; origin: { x: number; z: number } }) {
  const rig = useRef<Rig>(newRig());
  const look = useMemo<Look>(() => ({ skin: person.skin, hair: "short", hairColor: person.hair, outfit: person.outfit, outfitStyle: "tunic", accessory: "none" }), [person]);
  useFrame(({ clock }) => { applyWalk(rig.current, pose(IDLE, 0, clock.elapsedTime + person.x)); });
  return <group position={[origin.x + person.x, 0, origin.z + person.z]} rotation={[0, person.facing, 0]}><SimpleFigure look={look} rig={rig} /></group>;
}
