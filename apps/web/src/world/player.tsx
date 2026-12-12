"use client";
/* eslint-disable react-hooks/immutability -- per-frame game state lives in refs passed down by design; re-rendering at 60 fps would be the bug. */
import { useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { PerspectiveCamera, type Group } from "three";
import { driveStep, forwardOf, leftOf, nearestVehicle, step, VEHICLE_SPECS, WALK_SPEED, type Build, type Look, type VehicleState } from "@ikole/shared";
import { clearDistance, toWorld } from "./camera";
import { damp, IDLE, pose, turnBetween, updateBlend, type Blend } from "./controls-settings";
import { Figure, newRig, type Rig } from "./figure";
import { movement, type Input } from "./input";

export type Position = { x: number; z: number; facing: number };
const exposeForTests = process.env.NEXT_PUBLIC_USE_EMULATORS === "true";
const TURN_SPEED = 1.8; // radians per second for Q and E
const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export type Drive = { id: string | null };

export function Player({ avatar, build, input, position, fleet, drive, onStep, onPrompt, onEngine }: {
  avatar: Look; build?: Build; input: RefObject<Input>; position: RefObject<Position>;
  fleet: RefObject<VehicleState[]>; drive: RefObject<Drive>;
  onStep?: () => void; onPrompt?: (text: string | null) => void; onEngine?: (level: number | null) => void;
}) {
  const prompt = useRef<string | null>(null);
  const outer = useRef<Group>(null);
  const rig = useRef<Rig>(newRig());
  const stride = useRef(0);
  const blend = useRef<Blend>(IDLE);
  const clock = useRef(0);
  // What the camera looks at, which trails the player a little so starts and stops feel soft.
  const focus = useRef({ x: position.current.x, z: position.current.z });
  const camDistance = useRef(0);

  useFrame(({ camera, size, gl }, delta) => {
    const dt = Math.min(delta, 0.1);
    clock.current += dt;
    const i = input.current;
    const p = position.current;
    const held = (code: string) => (i.keys.has(code) ? 1 : 0);

    // Camera turning by keyboard, and "R" to swing the camera back behind the player.
    const turn = held("KeyQ") - held("KeyE");
    if (turn) { i.yaw += turn * TURN_SPEED * i.settings.sensitivity * dt; i.recentre = null; i.looked += 200 * dt; }
    if (i.keys.delete("KeyR")) i.recentre = p.facing + Math.PI;
    if (i.recentre !== null) {
      const gap = turnBetween(i.yaw, i.recentre);
      i.yaw += gap * Math.min(1, dt * (reducedMotion() ? 2 : 3.5));
      if (Math.abs(gap) < 0.01) i.recentre = null;
    }

    const { right, forward, run } = movement(i);

    // "F" (or the on-screen button) gets into the nearest vehicle, or out of the one being driven.
    const d = drive.current;
    let vehicle = d.id ? fleet.current.find((v) => v.id === d.id) ?? null : null;
    if (i.keys.delete("KeyF")) {
      if (vehicle) {
        const side = leftOf(vehicle.heading), gap = VEHICLE_SPECS[vehicle.type].radius + 0.9;
        p.x = vehicle.x + side.x * gap; p.z = vehicle.z + side.z * gap; p.facing = vehicle.heading;
        vehicle.speed = 0; d.id = null; vehicle = null;
      } else {
        const near = nearestVehicle(fleet.current, p.x, p.z);
        if (near) { d.id = near.id; vehicle = near; }
      }
    }
    const text = vehicle ? `Get out of the ${vehicle.type} (F)` : (() => { const n = nearestVehicle(fleet.current, p.x, p.z); return n ? `Get in the ${n.type} (F)` : null; })();
    if (text !== prompt.current) { prompt.current = text; onPrompt?.(text); }

    let speed = 0;
    if (vehicle) {
      // Driving: W and S are the pedal, A and D the wheel. The camera drifts round behind the vehicle.
      const out = driveStep(vehicle, forward, right, dt);
      vehicle.x = out.x; vehicle.z = out.z; vehicle.heading = out.heading; vehicle.speed = out.speed;
      i.walked += Math.hypot(out.x - p.x, out.z - p.z);
      p.x = out.x; p.z = out.z; p.facing = out.heading;
      if (Math.abs(out.speed) > 2) i.yaw += turnBetween(i.yaw, out.heading + Math.PI) * Math.min(1, dt * 1.6);
      onEngine?.(Math.abs(out.speed) / VEHICLE_SPECS[vehicle.type].maxSpeed);
    } else {
      onEngine?.(null);
      const next = step(p, toWorld(right, forward, i.yaw), dt, run);
      const moved = Math.hypot(next.x - p.x, next.z - p.z);
      speed = moved / dt;
      if (moved > 1e-4) {
        const aim = Math.atan2(next.x - p.x, next.z - p.z);
        p.facing += turnBetween(p.facing, aim) * Math.min(1, dt * 12);
        const before = Math.floor(stride.current / Math.PI);
        stride.current += moved * 3.2;
        if (Math.floor(stride.current / Math.PI) !== before) onStep?.();
        i.walked += moved;
        if (run && speed > WALK_SPEED + 0.8) i.done.run = true;
      }
      p.x = next.x;
      p.z = next.z;
    }
    if (i.walked > 2) i.done.walk = true;
    if (i.looked > 60) i.done.look = true;

    // Idle, walk and run share one set of eased weights, so changes never snap.
    blend.current = updateBlend(blend.current, speed, WALK_SPEED, dt);
    const a = pose(blend.current, stride.current, clock.current);
    const r = rig.current;
    r.legs.forEach((leg, n) => { if (leg) leg.rotation.x = a.leg * (n ? -1 : 1); });
    r.arms.forEach((arm, n) => { if (arm) arm.rotation.x = a.arm * (n ? -1 : 1); });
    // Knees bend backwards and elbows forwards, so rotation.x is positive for one and negative for the other.
    r.shins.forEach((shin, n) => { if (shin) shin.rotation.x = a.knee[n] ?? 0; });
    r.forearms.forEach((fa) => { if (fa) fa.rotation.x = -a.elbow; });
    r.feet.forEach((foot, n) => { if (foot) foot.rotation.x = a.foot[n] ?? 0; });
    r.hands.forEach((hand) => { if (hand) hand.rotation.x = -0.15 - a.wrist; });
    // Chest turns against the hips and the head stays level, so the walk looks relaxed.
    if (r.torso) { r.torso.rotation.y = -a.twist; r.torso.rotation.z = a.twist * 0.25; }
    if (r.head) { r.head.rotation.y = a.twist * 0.8; r.head.rotation.z = -a.twist * 0.2; }
    if (r.body) { r.body.rotation.order = "YXZ"; r.body.rotation.x = a.lean; r.body.position.y = a.bob; r.body.scale.y = 1 + a.breathe; }
    // On a bike the rider sits with legs forward and hands on the bars. Inside a car the driver is hidden.
    const onBike = vehicle?.type === "bike";
    if (onBike) {
      r.legs.forEach((leg) => { if (leg) leg.rotation.x = -1.05; });
      r.shins.forEach((shin) => { if (shin) shin.rotation.x = 1.2; });
      r.feet.forEach((foot) => { if (foot) foot.rotation.x = 0.2; });
      r.arms.forEach((arm) => { if (arm) arm.rotation.x = -1.0; });
      r.forearms.forEach((fa) => { if (fa) fa.rotation.x = -0.35; });
      if (r.body) { r.body.position.y = 0; r.body.rotation.x = 0.08; }
    }
    if (outer.current) {
      outer.current.visible = vehicle?.type !== "car";
      outer.current.position.set(p.x, onBike ? 0.32 : 0, p.z);
      outer.current.rotation.y = p.facing;
    }

    // A tall, narrow screen needs a wider lens to show what is beside the player.
    const fov = size.width < size.height ? 68 : 52;
    if (camera instanceof PerspectiveCamera && camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }

    const steady = i.settings.steadyCamera;
    const f = focus.current;
    f.x = steady ? damp(f.x, p.x, 9, dt) : p.x;
    f.z = steady ? damp(f.z, p.z, 9, dt) : p.z;
    const back = { x: Math.sin(i.yaw), z: Math.cos(i.yaw) };
    const wanted = (i.distance + (vehicle ? 3 : 0)) * Math.cos(i.pitch);
    const clear = clearDistance(f.x, f.z, back.x, back.z, wanted);
    // Pull in quickly before a wall, ease back out slowly, so the view does not jump around.
    if (!steady || camDistance.current === 0) camDistance.current = clear;
    else camDistance.current = damp(camDistance.current, clear, clear < camDistance.current ? 30 : 3, dt);
    const c = Math.min(camDistance.current, clear);
    camera.position.set(f.x + back.x * c, 1.5 + i.distance * Math.sin(i.pitch) * (0.5 + 0.5 * (c / wanted)), f.z + back.z * c);
    camera.lookAt(f.x, 1.4, f.z);

    if (exposeForTests) {
      Object.assign(window, { __world: { x: p.x, z: p.z, yaw: i.yaw, pitch: i.pitch, done: { ...i.done }, move: blend.current.move, run: blend.current.run, calls: gl.info.render.calls, triangles: gl.info.render.triangles } });
    }
  });

  return <group ref={outer}><Figure avatar={avatar} rig={rig} build={build} /></group>;
}
