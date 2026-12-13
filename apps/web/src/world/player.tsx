"use client";
/* eslint-disable react-hooks/immutability -- per-frame game state lives in refs passed down by design; re-rendering at 60 fps would be the bug. */
// The player: walking, running, jumping, getting in and out of vehicles, driving, and the camera that follows all of it.
import { useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { PerspectiveCamera, Quaternion, Vector3, type Group } from "three";
import {
  COLLIDERS, PLAYER_RADIUS, VEHICLE_SPECS, WALK_SPEED, driveStep, exitPoint, forwardOf, leftOf, nearestVehicle, pushOut, step, vehicleColliders,
  type Build, type Collider, type Look, type TrafficCar, type VehicleState,
} from "@ikole/shared";
import { clearDistance, toWorld } from "./camera";
import { damp, IDLE, pose, turnBetween, updateBlend, type Blend } from "./controls-settings";
import { env } from "./env";
import { Figure, newRig, type Rig } from "./figure";
import { movement, type Input } from "./input";
import type { Fx, Live } from "./live";

export type Position = { x: number; z: number; facing: number };
export type Transition = { kind: "in" | "out"; t: number; id: string; from: { x: number; z: number }; to: { x: number; z: number } };
export type Drive = { id: string | null; transition?: Transition | null };
export type Rules = { canDrive: boolean };

const exposeForTests = process.env.NEXT_PUBLIC_USE_EMULATORS === "true" || process.env.NEXT_PUBLIC_EXPOSE_WORLD === "true";
const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const GRAVITY = 15, JUMP = 5.0, EYE = 1.62;
const ENTER_TIME = 0.55, EXIT_TIME = 0.4;

export function Player({ avatar, build, input, position, fleet, traffic, crowd, drive, live, rules, fx }: {
  avatar: Look; build?: Build; input: RefObject<Input>; position: RefObject<Position>;
  fleet: RefObject<VehicleState[]>; traffic: RefObject<TrafficCar[]>; crowd: RefObject<{ x: number; z: number }[]>;
  drive: RefObject<Drive>; live: RefObject<Live>; rules: RefObject<Rules>; fx: RefObject<Fx>;
}) {
  const outer = useRef<Group>(null);
  const rig = useRef<Rig>(newRig());
  const stride = useRef(0);
  const blend = useRef<Blend>(IDLE);
  const clock = useRef(0);
  const jump = useRef({ y: 0, vy: 0 });
  const focus = useRef({ x: position.current.x, z: position.current.z, y: 0 });
  const camDistance = useRef(0);
  const lookIdle = useRef(10);
  const lastLooked = useRef(0);
  const camBlend = useRef({ key: "", t: 1, from: new Vector3(), fromQ: new Quaternion() });
  const tmp = useRef({ target: new Vector3(), look: new Vector3(), q: new Quaternion() });
  const horn = useRef(false);

  useFrame(({ camera, size, gl }, delta) => {
    const dt = Math.min(delta, 0.1);
    clock.current += dt;
    const i = input.current, p = position.current, d = drive.current, L = live.current, sound = fx.current;
    L.clock = clock.current;
    const held = (...codes: string[]) => codes.some((c) => i.keys.has(c));

    // Camera: R swings it behind, C switches between third and first person.
    if (i.keys.delete("KeyR")) i.recentre = p.facing + Math.PI;
    if (i.keys.delete("KeyC")) env.camera = env.camera === "third" ? "first" : "third";
    if (i.recentre !== null) {
      const gap = turnBetween(i.yaw, i.recentre);
      i.yaw += gap * Math.min(1, dt * (reducedMotion() ? 2 : 3.5));
      if (Math.abs(gap) < 0.01) i.recentre = null;
    }
    if (i.looked !== lastLooked.current) { lastLooked.current = i.looked; lookIdle.current = 0; } else lookIdle.current += dt;

    const { right, forward, run } = movement(i);
    let vehicle = d.id ? fleet.current.find((v) => v.id === d.id) ?? null : null;
    const action = i.keys.delete("KeyE") || i.keys.delete("KeyF");
    // Space is a held handbrake in a vehicle, and a single jump on foot.
    const space = vehicle ? false : i.keys.delete("Space");

    // ---- Getting in and out ----
    const tr = d.transition;
    if (tr) {
      tr.t += dt / (tr.kind === "in" ? ENTER_TIME : EXIT_TIME);
      const e = Math.min(1, tr.t);
      const k = tr.kind === "in" ? Math.min(1, e / 0.7) : e;
      p.x = tr.from.x + (tr.to.x - tr.from.x) * k;
      p.z = tr.from.z + (tr.to.z - tr.from.z) * k;
      const target = fleet.current.find((v) => v.id === tr.id);
      if (tr.kind === "in" && target) p.facing += turnBetween(p.facing, Math.atan2(target.x - p.x, target.z - p.z)) * Math.min(1, dt * 10);
      if (e >= 1) {
        if (tr.kind === "in" && target) { d.id = target.id; vehicle = target; p.x = target.x; p.z = target.z; p.facing = target.heading; sound.door(); }
        d.transition = null;
      }
    } else if (action && vehicle) {
      if (Math.abs(vehicle.speed) < 2.5) {
        const out = exitPoint(vehicle);
        vehicle.speed = 0; vehicle.braking = false; vehicle.steer = 0;
        d.transition = { kind: "out", t: 0, id: vehicle.id, from: { x: vehicle.x + (out.x - vehicle.x) * 0.45, z: vehicle.z + (out.z - vehicle.z) * 0.45 }, to: out };
        // Step out facing the way the vehicle points, with the camera swinging round behind: the vehicle is beside you, not in the way.
        p.facing = vehicle.heading;
        i.recentre = vehicle.heading + Math.PI;
        d.id = null; vehicle = null;
        sound.door(); sound.engine(null); sound.horn(false); sound.skid(0);
      }
    } else if (action && !vehicle && rules.current.canDrive && jump.current.y === 0) {
      const v = nearestVehicle(fleet.current, p.x, p.z);
      if (v) d.transition = { kind: "in", t: 0, id: v.id, from: { x: p.x, z: p.z }, to: exitPoint(v) };
    }

    // What the action button would do now.
    const prompt = d.transition ? null
      : vehicle ? (Math.abs(vehicle.speed) < 1 ? `Get out (E)` : null)
      : rules.current.canDrive ? (() => { const n = nearestVehicle(fleet.current, p.x, p.z); return n ? `Get in the ${VEHICLE_SPECS[n.type].label} (E)` : null; })()
      : null;
    L.prompt = prompt;

    let speed = 0;
    const transitioning = !!d.transition;
    if (vehicle) {
      // ---- Driving ----
      const spec = VEHICLE_SPECS[vehicle.type];
      const obstacles: Collider[] = [];
      for (const o of fleet.current) if (o !== vehicle && Math.abs(o.x - vehicle.x) < 25 && Math.abs(o.z - vehicle.z) < 25) obstacles.push(...vehicleColliders(o));
      for (const o of traffic.current) if (Math.abs(o.x - vehicle.x) < 25 && Math.abs(o.z - vehicle.z) < 25) obstacles.push(...vehicleColliders(o));
      for (const c of crowd.current) if (Math.abs(c.x - vehicle.x) < 12 && Math.abs(c.z - vehicle.z) < 12) obstacles.push({ x: c.x, z: c.z, radius: 0.35 });
      const out = driveStep(vehicle, forward, right, dt, COLLIDERS, obstacles, held("Space"));
      Object.assign(vehicle, { x: out.x, z: out.z, heading: out.heading, speed: out.speed, steer: out.steer, braking: out.braking });
      i.walked += Math.abs(out.speed) * dt;
      p.x = out.x; p.z = out.z; p.facing = out.heading;
      // The camera swings round behind the vehicle once it is moving, unless the player has just looked around.
      if (Math.abs(out.speed) > 1.5 && lookIdle.current > 1.2) i.yaw += turnBetween(i.yaw, out.heading + Math.PI) * Math.min(1, dt * 2.2);
      sound.engine(Math.abs(out.speed) / spec.maxSpeed, vehicle.type);
      sound.skid(out.braking && Math.abs(out.speed) > 7 ? Math.min(1, Math.abs(out.speed) / spec.maxSpeed + 0.2) : Math.abs(out.yawRate * out.speed) > 9 ? 0.5 : 0);
      if (out.impact > 2.5) sound.impact(Math.min(1, out.impact / 12));
      const honk = held("KeyH");
      if (honk !== horn.current) { horn.current = honk; sound.horn(honk); }
      L.speed = out.speed;
    } else if (!transitioning) {
      // ---- On foot ----
      sound.engine(null);
      if (horn.current) { horn.current = false; sound.horn(false); }
      // Running needs stamina: once it runs out, the player walks until some has come back.
      const wantsRun = run && (L.running ? L.stamina > 0 : L.stamina > 0.15);
      const dir = toWorld(right, forward, i.yaw);
      const next = step(p, dir, dt, wantsRun);
      // People and vehicles are solid too.
      for (const o of [...fleet.current, ...traffic.current]) {
        if (Math.abs(o.x - next.x) > 8 || Math.abs(o.z - next.z) > 8) continue;
        for (const c of vehicleColliders(o)) pushOut(next, c, PLAYER_RADIUS);
      }
      const moved = Math.hypot(next.x - p.x, next.z - p.z);
      speed = moved / dt;
      L.running = wantsRun && speed > WALK_SPEED + 0.5;
      L.stamina = Math.max(0, Math.min(1, L.stamina + (L.running ? -dt / 9 : dt / (speed > 0.3 ? 7 : 4))));
      if (moved > 1e-4) {
        const aim = env.camera === "first" ? i.yaw + Math.PI : Math.atan2(next.x - p.x, next.z - p.z);
        p.facing += turnBetween(p.facing, aim) * Math.min(1, dt * 12);
        const before = Math.floor(stride.current / Math.PI);
        stride.current += moved * 3.2;
        if (Math.floor(stride.current / Math.PI) !== before && jump.current.y === 0) sound.footstep();
        i.walked += moved;
        if (L.running) i.done.run = true;
      } else if (env.camera === "first") p.facing = i.yaw + Math.PI;
      p.x = next.x; p.z = next.z;
      // Jumping: up and back down, with a soft landing.
      const j = jump.current;
      if (space && j.y === 0) { j.vy = JUMP; sound.jump(); }
      if (j.vy !== 0 || j.y > 0) {
        j.vy -= GRAVITY * dt; j.y += j.vy * dt;
        if (j.y <= 0) { j.y = 0; j.vy = 0; sound.footstep(); }
      }
      L.speed = speed;
    } else {
      speed = WALK_SPEED * 0.7;
      stride.current += speed * dt * 3.2;
    }
    L.airborne = jump.current.y > 0;
    L.vehicleId = vehicle?.id ?? null;
    L.vehicleType = vehicle?.type ?? null;
    if (i.walked > 2) i.done.walk = true;
    if (i.looked > 60) i.done.look = true;

    // ---- The body ----
    blend.current = updateBlend(blend.current, speed, WALK_SPEED, dt);
    const a = pose(blend.current, stride.current, clock.current);
    const r = rig.current;
    const air = Math.min(1, jump.current.y * 2.5);
    r.legs.forEach((leg, n) => { if (leg) leg.rotation.x = a.leg * (n ? -1 : 1) * (1 - air) + air * (n ? -0.15 : -0.7); });
    r.arms.forEach((arm, n) => { if (arm) arm.rotation.x = a.arm * (n ? -1 : 1) * (1 - air) - air * 0.9; });
    r.shins.forEach((shin, n) => { if (shin) shin.rotation.x = (a.knee[n] ?? 0) * (1 - air) + air * (n ? 0.5 : 1.1); });
    r.forearms.forEach((fa) => { if (fa) fa.rotation.x = -a.elbow; });
    r.feet.forEach((foot, n) => { if (foot) foot.rotation.x = a.foot[n] ?? 0; });
    r.hands.forEach((hand) => { if (hand) hand.rotation.x = -0.15 - a.wrist; });
    if (r.torso) { r.torso.rotation.y = -a.twist; r.torso.rotation.z = a.twist * 0.25; }
    if (r.head) { r.head.rotation.y = a.twist * 0.8; r.head.rotation.z = -a.twist * 0.2; }
    if (r.body) { r.body.rotation.order = "YXZ"; r.body.rotation.x = a.lean; r.body.rotation.z = 0; r.body.position.y = a.bob; r.body.scale.y = 1 + a.breathe; }
    const onBike = vehicle?.type === "bike";
    if (onBike) {
      r.legs.forEach((leg) => { if (leg) leg.rotation.x = -1.05; });
      r.shins.forEach((shin) => { if (shin) shin.rotation.x = 1.2; });
      r.feet.forEach((foot) => { if (foot) foot.rotation.x = 0.2; });
      r.arms.forEach((arm) => { if (arm) arm.rotation.x = -1.0; });
      r.forearms.forEach((fa) => { if (fa) fa.rotation.x = -0.35; });
      // Lean into the bend with the motorcycle.
      const lean = Math.max(-0.5, Math.min(0.5, (vehicle!.steer ?? 0) * Math.abs(vehicle!.speed) * -0.035));
      if (r.body) { r.body.position.y = 0; r.body.rotation.x = 0.12; r.body.rotation.z = lean; }
    }
    const first = env.camera === "first";
    if (outer.current) {
      outer.current.visible = !first && (!vehicle || onBike) && !(d.transition?.kind === "in" && d.transition.t > 0.85);
      outer.current.position.set(p.x, onBike ? 0.3 : jump.current.y, p.z);
      outer.current.rotation.y = p.facing;
    }

    // ---- The camera ----
    const portrait = size.width < size.height;
    const t = tmp.current;
    let fov = portrait ? 68 : 52;
    const f = focus.current;
    const steady = i.settings.steadyCamera;
    let key: string;
    if (vehicle && first) {
      // From the driver's seat, looking where the vehicle points (or where the player turns their head).
      const spec = VEHICLE_SPECS[vehicle.type], fw = forwardOf(vehicle.heading), lf = leftOf(vehicle.heading);
      t.target.set(vehicle.x + fw.x * spec.eye.forward + lf.x * spec.eye.left, spec.eye.y, vehicle.z + fw.z * spec.eye.forward + lf.z * spec.eye.left);
      const elev = (0.38 - i.pitch) * 1.1 - 0.06;
      t.look.set(t.target.x - Math.sin(i.yaw) * 10, t.target.y + Math.tan(elev) * 10, t.target.z - Math.cos(i.yaw) * 10);
      fov = portrait ? 75 : 66;
      f.x = vehicle.x; f.z = vehicle.z;
      key = "vehicle-first";
    } else if (vehicle) {
      // Chase camera: further back for bigger vehicles, a little lag, and a wider lens at speed.
      const spec = VEHICLE_SPECS[vehicle.type];
      f.x = steady ? damp(f.x, vehicle.x, 8, dt) : vehicle.x;
      f.z = steady ? damp(f.z, vehicle.z, 8, dt) : vehicle.z;
      const back = { x: Math.sin(i.yaw), z: Math.cos(i.yaw) };
      const dist = spec.chase.distance * (i.distance / 7);
      const pitch = Math.max(0.12, i.pitch * 0.75);
      const wanted = dist * Math.cos(pitch);
      const clear = clearDistance(f.x, f.z, back.x, back.z, wanted);
      camDistance.current = camDistance.current === 0 ? clear : damp(camDistance.current, clear, clear < camDistance.current ? 25 : 3, dt);
      const c = Math.min(camDistance.current, clear);
      t.target.set(f.x + back.x * c, spec.chase.height * 0.45 + dist * Math.sin(pitch) * (0.5 + 0.5 * (c / wanted)) + 0.6, f.z + back.z * c);
      const fw = forwardOf(vehicle.heading);
      t.look.set(f.x + fw.x * 1.5, spec.eye.y * 0.75, f.z + fw.z * 1.5);
      fov += Math.min(14, Math.abs(vehicle.speed) * 0.6);
      key = "vehicle-third";
    } else if (first) {
      // Through the player's eyes.
      f.x = p.x; f.z = p.z;
      t.target.set(p.x + Math.sin(p.facing) * 0.12, EYE + jump.current.y + a.bob * 0.6, p.z + Math.cos(p.facing) * 0.12);
      const elev = (0.38 - i.pitch) * 1.3;
      t.look.set(t.target.x - Math.sin(i.yaw) * 10, t.target.y + Math.tan(elev) * 10, t.target.z - Math.cos(i.yaw) * 10);
      fov = portrait ? 75 : 68;
      key = "foot-first";
    } else {
      // Over the shoulder, pulled in before walls so a building never hides the player.
      f.x = steady ? damp(f.x, p.x, 9, dt) : p.x;
      f.z = steady ? damp(f.z, p.z, 9, dt) : p.z;
      f.y = damp(f.y, jump.current.y * 0.5, 6, dt);
      const back = { x: Math.sin(i.yaw), z: Math.cos(i.yaw) };
      const wanted = i.distance * Math.cos(i.pitch);
      const clear = clearDistance(f.x, f.z, back.x, back.z, wanted);
      if (!steady || camDistance.current === 0) camDistance.current = clear;
      else camDistance.current = damp(camDistance.current, clear, clear < camDistance.current ? 30 : 3, dt);
      const c = Math.min(camDistance.current, clear);
      t.target.set(f.x + back.x * c, 1.5 + f.y + i.distance * Math.sin(i.pitch) * (0.5 + 0.5 * (c / wanted)), f.z + back.z * c);
      t.look.set(f.x, 1.4 + f.y, f.z);
      key = "foot-third";
    }
    if (camera instanceof PerspectiveCamera) {
      const fovNow = damp(camera.fov, fov, 6, dt);
      if (Math.abs(fovNow - camera.fov) > 0.01) { camera.fov = fovNow; camera.updateProjectionMatrix(); }
    }
    // Switching camera, or getting in and out, glides from the old view to the new one instead of cutting.
    const cb = camBlend.current;
    if (cb.key && cb.key !== key && !reducedMotion()) { cb.from.copy(camera.position); cb.fromQ.copy(camera.quaternion); cb.t = 0; }
    cb.key = key;
    camera.position.copy(t.target);
    camera.lookAt(t.look);
    if (cb.t < 1) {
      cb.t = Math.min(1, cb.t + dt / 0.6);
      const e = cb.t * cb.t * (3 - 2 * cb.t);
      t.q.copy(camera.quaternion);
      camera.position.lerpVectors(cb.from, t.target, e);
      camera.quaternion.slerpQuaternions(cb.fromQ, t.q, e);
    }
    L.view = i.yaw + Math.PI;

    if (exposeForTests) {
      Object.assign(window, { __world: {
        x: p.x, z: p.z, y: jump.current.y, facing: p.facing, yaw: i.yaw, pitch: i.pitch, done: { ...i.done }, move: blend.current.move, run: blend.current.run,
        vehicle: vehicle ? { id: vehicle.id, type: vehicle.type, x: vehicle.x, z: vehicle.z, speed: vehicle.speed, heading: vehicle.heading } : null,
        camera: env.camera, cam: { x: camera.position.x, y: camera.position.y, z: camera.position.z }, stamina: L.stamina, prompt: L.prompt,
        calls: gl.info.render.calls, triangles: gl.info.render.triangles,
      } });
    }
  });

  return <group ref={outer}><Figure avatar={avatar} rig={rig} build={build} /></group>;
}
