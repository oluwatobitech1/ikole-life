"use client";
/* eslint-disable react-hooks/immutability -- per-frame game state lives in refs passed down by design; re-rendering at 60 fps would be the bug. */
// The player: every gait on foot, jumping, climbing, crouching, emotes and sitting; going into buildings; getting in and
// out of vehicles and driving them; and the cameras that follow all of it.
//
// Animation is a small state machine: each frame picks one main state (drive, climb, sit, emote, air, move or idle),
// and blends its pose with the last one so changes never snap.
import { useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { PerspectiveCamera, Quaternion, Vector3, type Group } from "three";
import {
  BENCH_SEATS, BOUNDS, COLLIDERS, PLAYER_RADIUS, ROOMS, VEHICLE_SPECS, WALK_SPEED, addDamage, climbable, doorNear, driveStep, exitPoint, forwardOf,
  groundAt, leftOf, nearestVehicle, pushOut, roomArea, roomColliders, roomDoor, roomEntry, roomSeats, seatNear, step, vehicleColliders, wear,
  type Build, type Collider, type Door, type Gait, type Look, type RoomId, type Seat, type TrafficCar, type VehicleState,
} from "@ikole/shared";
import { clearDistance, toWorld } from "./camera";
import { damp, IDLE, pose, turnBetween, updateBlend, type Blend } from "./controls-settings";
import { applyPose, climbPose, crouchPose, EMOTES, emotePose, landingPose, mixPose, REST, seatPose, type EmoteId, type Pose } from "./emotes";
import { env, nextCamera } from "./env";
import { Figure, newRig, type Rig } from "./figure";
import { movement, type Input } from "./input";
import type { Fx, Live } from "./live";
import { insideView } from "./vehicle-models";

export type Position = { x: number; z: number; facing: number };
export type Transition = { kind: "in" | "out"; t: number; id: string; from: { x: number; z: number }; to: { x: number; z: number } };
export type Drive = { id: string | null; transition?: Transition | null };
/** What the player may do: drive at all, and (in multiplayer) which vehicles someone else is driving. */
export type Rules = { canDrive: boolean; blocked?: Set<string> };
/** Where the player is besides the town: a room, a seat, a climb, an emote. Kept in a ref like everything per-frame. */
export type Game = {
  room: RoomId | null; place: string | null; outside: { x: number; z: number; facing: number } | null;
  seat: Seat | null; sitT: number;
  emote: { id: EmoteId; t: number } | null;
  crouch: boolean;
  climb: { from: { x: number; z: number }; to: { x: number; z: number }; h: number; t: number; dur: number } | null;
  door: { t: number; entering: Door | null; leaving: boolean } | null;
};
export const newGame = (): Game => ({ room: null, place: null, outside: null, seat: null, sitT: 0, emote: null, crouch: false, climb: null, door: null });

const exposeForTests = process.env.NEXT_PUBLIC_USE_EMULATORS === "true" || process.env.NEXT_PUBLIC_EXPOSE_WORLD === "true";
const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const GRAVITY = 15, JUMP = 5.0, EYE = 1.62;
const ENTER_TIME = 0.9, EXIT_TIME = 0.75, DOOR_TIME = 0.7;
const EMOTE_KEYS = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8"];

export function Player({ avatar, build, input, position, fleet, traffic, crowd, drive, live, rules, fx, game }: {
  avatar: Look; build?: Build; input: RefObject<Input>; position: RefObject<Position>;
  fleet: RefObject<VehicleState[]>; traffic: RefObject<TrafficCar[]>; crowd: RefObject<{ x: number; z: number }[]>;
  drive: RefObject<Drive>; live: RefObject<Live>; rules: RefObject<Rules>; fx: RefObject<Fx>; game: RefObject<Game>;
}) {
  const outer = useRef<Group>(null);
  const rig = useRef<Rig>(newRig());
  const stride = useRef(0);
  const blend = useRef<Blend>(IDLE);
  const clock = useRef(0);
  const jump = useRef({ y: 0, vy: 0, ground: 0, land: 1, landing: 0 });
  const sprintHold = useRef(0);
  const lastPose = useRef<Pose>(REST);
  const focus = useRef({ x: position.current.x, z: position.current.z, y: 0 });
  const camDistance = useRef(0);
  const lookIdle = useRef(10);
  const lastLooked = useRef(0);
  const camBlend = useRef({ key: "", t: 1, from: new Vector3(), fromQ: new Quaternion() });
  const cinema = useRef({ x: 0, z: 0, set: false });
  const tmp = useRef({ target: new Vector3(), look: new Vector3(), q: new Quaternion() });
  const horn = useRef(false);

  useFrame(({ camera, size, gl }, delta) => {
    const dt = Math.min(delta, 0.1);
    clock.current += dt;
    const i = input.current, p = position.current, d = drive.current, L = live.current, sound = fx.current, g = game.current;
    L.clock = clock.current;
    const held = (...codes: string[]) => codes.some((c) => i.keys.has(c));
    let vehicle = d.id ? fleet.current.find((v) => v.id === d.id) ?? null : null;

    // ---- Camera keys: R swings it behind, C picks the next view ----
    if (i.keys.delete("KeyR")) i.recentre = p.facing + Math.PI;
    if (i.keys.delete("KeyC")) env.camera = nextCamera(env.camera, !!vehicle);
    if (vehicle && env.camera === "shoulder") env.camera = "third";
    if (!vehicle && env.camera === "cinematic") env.camera = "third";
    if (i.recentre !== null) {
      const gap = turnBetween(i.yaw, i.recentre);
      i.yaw += gap * Math.min(1, dt * (reducedMotion() ? 2 : 3.5));
      if (Math.abs(gap) < 0.01) i.recentre = null;
    }
    if (i.looked !== lastLooked.current) { lastLooked.current = i.looked; lookIdle.current = 0; } else lookIdle.current += dt;

    const { right, forward, run, slow } = movement(i);
    const moving = Math.hypot(right, forward) > 0.05;
    const action = i.keys.delete("KeyE") || i.keys.delete("KeyF");
    const space = vehicle ? false : i.keys.delete("Space");
    if (i.keys.delete("KeyZ") && !vehicle) { g.crouch = !g.crouch; g.emote = null; }
    if (i.keys.delete("KeyQ") && vehicle && VEHICLE_SPECS[vehicle.type].emergency) vehicle.siren = !vehicle.siren;
    for (const k of EMOTE_KEYS) if (i.keys.delete(k) && !vehicle && !g.seat && !g.climb) {
      const e = EMOTES[EMOTE_KEYS.indexOf(k)];
      g.emote = g.emote?.id === e.id ? null : { id: e.id, t: 0 };
      g.crouch = false;
    }
    const inRoom = g.room;
    const colliders: Collider[] = inRoom ? roomColliders(inRoom) : COLLIDERS;
    const area = inRoom ? roomArea(inRoom) : BOUNDS;

    // ---- What E does here, most specific first ----
    const tr = d.transition;
    const blocked = rules.current.blocked;
    const nearVehicle = !vehicle && !tr && !inRoom && rules.current.canDrive && !g.seat ? nearestVehicle(blocked?.size ? fleet.current.filter((v) => !blocked.has(v.id)) : fleet.current, p.x, p.z) : null;
    const nearDoor = !vehicle && !tr && !inRoom && !g.seat && !nearVehicle ? doorNear(p.x, p.z) : null;
    const exitDoor = inRoom && !g.seat ? Math.hypot(p.x - roomDoor(inRoom).x, p.z - roomDoor(inRoom).z) < 1.2 : false;
    const seatHere = !vehicle && !tr && !g.seat && !nearVehicle && !nearDoor && !exitDoor ? seatNear(inRoom ? roomSeats(inRoom) : BENCH_SEATS, p.x, p.z) : null;
    L.prompt = g.door || tr || g.climb ? null
      : vehicle ? (Math.abs(vehicle.speed) < 1 ? "Get out (E)" : null)
      : g.seat ? "Stand up (E)"
      : exitDoor ? "Go outside (E)"
      : nearVehicle ? `Get in the ${VEHICLE_SPECS[nearVehicle.type].label} (E)`
      : nearDoor ? `Go into the ${nearDoor.name.replace(/ \(placeholder\)$/, "")} (E)`
      : seatHere ? "Sit down (E)" : null;

    if (action && !g.door && !g.climb) {
      if (vehicle && !tr && Math.abs(vehicle.speed) < 1) {
        const out = exitPoint(vehicle), spec = VEHICLE_SPECS[vehicle.type], fw = forwardOf(vehicle.heading), lf = leftOf(vehicle.heading);
        const seat = { x: vehicle.x + fw.x * spec.eye.forward + lf.x * spec.eye.left, z: vehicle.z + fw.z * spec.eye.forward + lf.z * spec.eye.left };
        vehicle.speed = 0; vehicle.braking = false; vehicle.steer = 0;
        d.transition = { kind: "out", t: 0, id: vehicle.id, from: vehicle.type === "bike" ? { x: vehicle.x, z: vehicle.z } : seat, to: out };
        p.facing = vehicle.heading; i.recentre = vehicle.heading + Math.PI;
        d.id = null; vehicle = null;
        sound.engine(null); sound.horn(false); sound.skid(0); sound.siren(0);
      } else if (g.seat) {
        p.x = g.seat.stand.x; p.z = g.seat.stand.z; g.seat = null; g.sitT = 0;
      } else if (exitDoor) {
        g.door = { t: 0, entering: null, leaving: true };
      } else if (nearVehicle) {
        d.transition = { kind: "in", t: 0, id: nearVehicle.id, from: { x: p.x, z: p.z }, to: exitPoint(nearVehicle) };
        g.emote = null; g.crouch = false;
      } else if (nearDoor) {
        g.door = { t: 0, entering: nearDoor, leaving: false };
        g.emote = null;
      } else if (seatHere) {
        g.seat = seatHere; g.sitT = 0; g.emote = null; g.crouch = false;
      }
    }

    // ---- Going through a door: a short walk in, then the room (or the town) ----
    if (g.door) {
      g.door.t += dt / DOOR_TIME;
      L.roomDoor = Math.sin(Math.min(1, g.door.t) * Math.PI);
      if (g.door.entering) {
        const dr = g.door.entering;
        p.facing += turnBetween(p.facing, dr.facing + Math.PI) * Math.min(1, dt * 10);
        p.x += Math.sin(dr.facing + Math.PI) * dt * 1.6; p.z += Math.cos(dr.facing + Math.PI) * dt * 1.6;
      }
      if (g.door.t >= 1) {
        if (g.door.entering) {
          const dr = g.door.entering, e = roomEntry(dr.room);
          g.outside = { x: dr.x, z: dr.z, facing: dr.facing };
          g.room = dr.room; g.place = dr.name;
          p.x = e.x; p.z = e.z; p.facing = e.facing; i.yaw = e.facing + Math.PI; i.recentre = null;
          sound.door();
        } else {
          const o = g.outside ?? { x: p.x, z: p.z, facing: 0 };
          p.x = o.x; p.z = o.z; p.facing = o.facing; i.yaw = o.facing + Math.PI; i.recentre = null;
          g.room = null; g.place = null; g.outside = null;
          sound.door();
        }
        g.door = null; L.roomDoor = 0;
        camBlend.current.t = 1; camBlend.current.key = "";
      }
    }

    // ---- Getting in and out of a vehicle: walk to the door, door opens, climb in, door shuts ----
    if (tr) {
      tr.t += dt / (tr.kind === "in" ? ENTER_TIME : EXIT_TIME);
      const e = Math.min(1, tr.t);
      const target = fleet.current.find((v) => v.id === tr.id);
      if (target) target.door = target.type === "bike" ? 0 : tr.kind === "in" ? (e < 0.35 ? e / 0.35 : e < 0.75 ? 1 : Math.max(0, (1 - e) / 0.25)) : (e < 0.25 ? e / 0.25 : e < 0.7 ? 1 : Math.max(0, (1 - e) / 0.3));
      if (tr.kind === "in" && target) {
        // To the door, then across into the seat.
        const spec = VEHICLE_SPECS[target.type], fw = forwardOf(target.heading), lf = leftOf(target.heading);
        const seat = { x: target.x + fw.x * spec.eye.forward + lf.x * spec.eye.left, z: target.z + fw.z * spec.eye.forward + lf.z * spec.eye.left };
        const k1 = Math.min(1, e / 0.45), k2 = Math.max(0, (e - 0.45) / 0.55);
        const doorX = tr.from.x + (tr.to.x - tr.from.x) * k1, doorZ = tr.from.z + (tr.to.z - tr.from.z) * k1;
        p.x = doorX + (seat.x - doorX) * k2; p.z = doorZ + (seat.z - doorZ) * k2;
        p.facing += turnBetween(p.facing, k2 > 0 ? target.heading : Math.atan2(target.x - p.x, target.z - p.z)) * Math.min(1, dt * 10);
      } else {
        p.x = tr.from.x + (tr.to.x - tr.from.x) * e; p.z = tr.from.z + (tr.to.z - tr.from.z) * e;
      }
      if (e >= 1) {
        if (tr.kind === "in" && target) { d.id = target.id; vehicle = target; p.x = target.x; p.z = target.z; p.facing = target.heading; target.door = 0; }
        else if (target) target.door = 0;
        sound.door();
        d.transition = null;
      }
    }

    let speed = 0, gait: Live["gait"] = "still";
    let localForward = 1, localSide = 0;
    if (vehicle) {
      // ---- Driving ----
      const spec = VEHICLE_SPECS[vehicle.type];
      const obstacles: Collider[] = [];
      for (const o of fleet.current) if (o !== vehicle && Math.abs(o.x - vehicle.x) < 25 && Math.abs(o.z - vehicle.z) < 25) obstacles.push(...vehicleColliders(o));
      for (const o of traffic.current) if (Math.abs(o.x - vehicle.x) < 25 && Math.abs(o.z - vehicle.z) < 25) obstacles.push(...vehicleColliders(o));
      for (const c of crowd.current) if (Math.abs(c.x - vehicle.x) < 12 && Math.abs(c.z - vehicle.z) < 12) obstacles.push({ x: c.x, z: c.z, radius: 0.35 });
      // A damaged engine gives less power.
      const power = 1 - wear(vehicle.damage) * 0.45;
      const out = driveStep(vehicle, forward > 0 ? forward * power : forward, right, dt, COLLIDERS, obstacles, held("Space"));
      Object.assign(vehicle, { x: out.x, z: out.z, heading: out.heading, speed: out.speed, steer: out.steer, braking: out.braking });
      if (out.impact > 1.2 && out.impactSide) {
        vehicle.damage = addDamage(vehicle.damage, out.impactSide, out.impact, spec.mass);
        env.shake = 0.35; env.shakeStrength = Math.min(0.35, out.impact * 0.03);
      }
      L.driven += Math.abs(out.speed) * dt;
      i.walked += Math.abs(out.speed) * dt;
      p.x = out.x; p.z = out.z; p.facing = out.heading;
      if (Math.abs(out.speed) > 1.5 && lookIdle.current > 1.2) i.yaw += turnBetween(i.yaw, out.heading + Math.PI) * Math.min(1, dt * 2.2);
      sound.engine(Math.abs(out.speed) / spec.maxSpeed, vehicle.type);
      sound.skid(out.braking && Math.abs(out.speed) > 7 ? Math.min(1, Math.abs(out.speed) / spec.maxSpeed + 0.2) : Math.abs(out.yawRate * out.speed) > 9 ? 0.5 : 0);
      if (out.impact > 2.5) sound.impact(Math.min(1, out.impact / 12));
      sound.siren(vehicle.siren ? 1 : 0);
      const honk = held("KeyH");
      if (honk !== horn.current) { horn.current = honk; sound.horn(honk); }
      L.speed = out.speed;
      L.wear = wear(vehicle.damage);
      L.siren = !!vehicle.siren;
    } else if (!d.transition && !g.door) {
      sound.engine(null);
      if (horn.current) { horn.current = false; sound.horn(false); }
      const j = jump.current;
      if (g.seat) {
        // ---- Sitting: stay put until E, or until the player starts walking ----
        g.sitT = Math.min(1, g.sitT + dt * 3);
        p.x = damp(p.x, g.seat.x, 12, dt); p.z = damp(p.z, g.seat.z, 12, dt);
        p.facing += turnBetween(p.facing, g.seat.facing) * Math.min(1, dt * 10);
        if (moving && g.sitT >= 1) { p.x = g.seat.stand.x; p.z = g.seat.stand.z; g.seat = null; g.sitT = 0; }
      } else if (g.climb) {
        // ---- Climbing over: an arc up and across ----
        const c = g.climb;
        c.t += dt / c.dur;
        const e = Math.min(1, c.t);
        p.x = c.from.x + (c.to.x - c.from.x) * e; p.z = c.from.z + (c.to.z - c.from.z) * e;
        j.y = Math.sin(e * Math.PI) * (c.h + 0.15);
        if (e >= 1) { g.climb = null; j.y = 0; j.vy = 0; j.land = 0; j.landing = 0.5; sound.footstep(); }
      } else {
        // ---- On foot ----
        // The gait: crouch, stroll, walk, run, or sprint after holding run for a moment (if there is stamina).
        sprintHold.current = run && moving ? sprintHold.current + dt : 0;
        let want: Gait = g.crouch ? "crouch" : slow ? "slow" : "walk";
        if (run && !g.crouch) want = L.running ? (L.stamina > 0 ? (sprintHold.current > 0.9 ? "sprint" : "run") : "walk") : L.stamina > 0.15 ? "run" : "walk";
        // The shoulder and first-person cameras keep the player facing the way the camera looks, so they can step back and sideways.
        const strafe = env.camera === "shoulder" || env.camera === "first";
        const dir = toWorld(right, forward, i.yaw);
        const feet = j.ground + j.y;
        const next = step(p, dir, dt, want, colliders, feet, area);
        if (!inRoom) for (const o of [...fleet.current, ...traffic.current]) {
          if (Math.abs(o.x - next.x) > 8 || Math.abs(o.z - next.z) > 8) continue;
          for (const c of vehicleColliders(o)) pushOut(next, c, PLAYER_RADIUS);
        }
        const moved = Math.hypot(next.x - p.x, next.z - p.z);
        speed = moved / dt;
        L.running = (want === "run" || want === "sprint") && speed > WALK_SPEED + 0.5;
        const drain = want === "sprint" ? 1 / 6 : want === "run" ? 1 / 11 : 0;
        L.stamina = Math.max(0, Math.min(1, L.stamina + (L.running ? -dt * drain : dt / (speed > 0.3 ? 7 : 4))));
        gait = speed < 0.2 ? "still" : want === "crouch" ? "crouch" : L.running ? (want === "sprint" ? "sprint" : "run") : want === "slow" ? "slow" : "walk";
        if (moved > 1e-4) {
          g.emote = null; // walking off ends an emote
          const aim = strafe ? i.yaw + Math.PI : Math.atan2(next.x - p.x, next.z - p.z);
          p.facing += turnBetween(p.facing, aim) * Math.min(1, dt * (strafe ? 16 : 12));
          // Which way the feet are going relative to where the body faces: forwards, backwards or sideways.
          const mx = (next.x - p.x) / moved, mz = (next.z - p.z) / moved;
          localForward = mx * Math.sin(p.facing) + mz * Math.cos(p.facing);
          localSide = mx * Math.cos(p.facing) - mz * Math.sin(p.facing);
          const before = Math.floor(stride.current / Math.PI);
          // The stride follows the ground actually covered, so feet don't slide.
          stride.current += moved * (gait === "crouch" ? 4.2 : gait === "sprint" ? 2.6 : 3.2) * (localForward < -0.3 ? -1 : 1);
          if (Math.floor(stride.current / Math.PI) !== before && j.y === 0) sound.footstep();
          i.walked += moved; L.walked += moved;
          if (L.running) i.done.run = true;
        } else if (strafe) p.facing += turnBetween(p.facing, i.yaw + Math.PI) * Math.min(1, dt * 10);
        p.x = next.x; p.z = next.z;
        // Jump, or climb over a fence or wall that is right in front.
        if (space && j.y === 0 && !g.crouch) {
          const over = moving ? climbable(p.x, p.z, dir.x, dir.z, colliders) : null;
          if (over && !inRoom) { g.climb = { from: { x: p.x, z: p.z }, to: over.to, h: over.h, t: 0, dur: over.h > 1.2 ? 1.1 : 0.7 }; sound.jump(); }
          else { j.vy = JUMP; sound.jump(); g.emote = null; }
        }
        if (space && g.crouch) g.crouch = false;
        // Gravity, and the ground underfoot (a bench top, or the street).
        const ground = inRoom ? 0 : groundAt(p.x, p.z, j.ground + j.y);
        if (j.vy !== 0 || j.y > 0 || ground !== j.ground) {
          const abs = j.ground + j.y;
          j.ground = ground;
          let y = abs - ground;
          j.vy -= GRAVITY * dt; y += j.vy * dt;
          if (y <= 0) { if (j.vy < -2) { j.landing = Math.min(1, -j.vy / 9); j.land = 0; sound.footstep(); } y = 0; j.vy = 0; }
          j.y = y;
        }
        j.land = Math.min(1, j.land + dt / 0.28);
        L.speed = speed;
      }
    } else {
      speed = WALK_SPEED * 0.7;
      stride.current += speed * dt * 3.2;
      gait = "walk";
    }
    if (g.emote) {
      g.emote.t += dt;
      const e = EMOTES.find((x) => x.id === g.emote!.id)!;
      if (!e.loop && g.emote.t > e.length) g.emote = null;
    }
    env.indoors = !!g.room;
    L.gait = gait; L.crouching = g.crouch; L.room = g.room; L.place = g.place; L.seated = !!g.seat; L.emote = g.emote?.id ?? null;
    L.airborne = jump.current.y > 0;
    L.vehicleId = vehicle?.id ?? null;
    L.vehicleType = vehicle?.type ?? null;
    if (!vehicle) { L.wear = 0; L.siren = false; }
    if (i.walked > 2) i.done.walk = true;
    if (i.looked > 60) i.done.look = true;

    // ---- The body: pick the animation state, blend into it ----
    blend.current = updateBlend(blend.current, gait === "sprint" ? speed * 1.2 : speed, WALK_SPEED, dt);
    const walkPose = pose(blend.current, stride.current, clock.current);
    const r = rig.current;
    const onBike = vehicle?.type === "bike" || (d.transition?.kind === "out" && fleet.current.find((v) => v.id === d.transition!.id)?.type === "bike" && d.transition.t < 0.2);
    let target: Pose;
    if (vehicle) target = onBike ? { ...seatPose(1, true), legs: [-1.05, -1.05], shins: [1.2, 1.2], bodyY: 0, lean: 0.12, sway: Math.max(-0.5, Math.min(0.5, (vehicle.steer ?? 0) * Math.abs(vehicle.speed) * -0.035)) } : seatPose(1, true);
    else if (d.transition?.kind === "in" && d.transition.t > 0.5) target = seatPose(Math.min(1, (d.transition.t - 0.5) * 2.5), true);
    else if (g.climb) target = climbPose(g.climb.t);
    else if (g.seat) target = g.seat.floor ? emotePose("sit", 1, 1, true) : seatPose(g.sitT);
    else if (g.emote) { const e = EMOTES.find((x) => x.id === g.emote!.id)!; target = emotePose(e.id, g.emote.t, e.length, e.loop); }
    else if (g.crouch) target = crouchPose(1, stride.current, blend.current.move);
    else {
      // Walking, running or standing: the gait pose, turned to step backwards or sideways when strafing.
      const side = Math.abs(localSide) > 0.5 && blend.current.move > 0.3 ? Math.sign(localSide) : 0;
      target = {
        legs: [walkPose.leg * (side ? 0.4 : 1), -walkPose.leg * (side ? 0.4 : 1)], legsZ: side ? [Math.sin(stride.current) * 0.25 * side, -Math.sin(stride.current) * 0.25 * side] : [0, 0],
        shins: [walkPose.knee[0], walkPose.knee[1]], feet: [walkPose.foot[0], walkPose.foot[1]],
        arms: [walkPose.arm, -walkPose.arm], armsZ: [0, 0], forearms: [walkPose.elbow, walkPose.elbow],
        lean: walkPose.lean * (localForward < -0.3 ? -0.5 : 1) + (gait === "sprint" ? 0.12 : 0), twist: walkPose.twist, sway: 0, bodyY: walkPose.bob, headX: 0, headY: walkPose.twist * 0.8,
      };
      if (jump.current.y > 0) target = mixPose(target, { ...REST, legs: [-0.7, -0.15], shins: [1.1, 0.5], arms: [-0.9, -0.9] }, Math.min(1, jump.current.y * 2.5));
      if (jump.current.land < 1) target = mixPose(target, landingPose(jump.current.land, jump.current.landing), 1);
    }
    // Ease from last frame's pose: quick, so it stays responsive, but never a snap.
    const settled = mixPose(lastPose.current, target, Math.min(1, dt * 14));
    lastPose.current = settled;
    applyPose(r, settled);
    r.hands.forEach((hand) => { if (hand) hand.rotation.x = -0.15 - walkPose.wrist; });
    if (r.body) r.body.scale.y = 1 + walkPose.breathe;

    const camMode = env.camera;
    const first = camMode === "first";
    if (outer.current) {
      // In a car the driver is seen through the windows, sitting at the wheel; on a motorcycle astride it.
      const seated = vehicle && !onBike;
      const spec = vehicle ? VEHICLE_SPECS[vehicle.type] : null;
      let ox = p.x, oz = p.z, oy = jump.current.ground + jump.current.y;
      if (vehicle && spec) {
        const fw = forwardOf(vehicle.heading), lf = leftOf(vehicle.heading);
        if (seated) { ox = vehicle.x + fw.x * (spec.eye.forward - 0.15) + lf.x * spec.eye.left; oz = vehicle.z + fw.z * (spec.eye.forward - 0.15) + lf.z * spec.eye.left; oy = spec.eye.y - 1.25; }
        else oy = 0.3;
      }
      if (g.seat) oy = g.seat.floor ? 0 : 0.05;
      outer.current.visible = !first;
      outer.current.position.set(ox, oy, oz);
      outer.current.rotation.y = p.facing;
    }

    // ---- The camera ----
    const portrait = size.width < size.height;
    const t = tmp.current;
    let fov = portrait ? 68 : 52;
    const f = focus.current;
    const steady = i.settings.steadyCamera;
    const headY = jump.current.ground + jump.current.y + (g.crouch ? -0.5 : 0) + (g.seat ? -0.45 : 0);
    let key: string;
    insideView.id = vehicle && camMode === "first" ? vehicle.id : null;
    if (vehicle && camMode === "first") {
      // Driver's view, from the driver's eyes. These simple models have no cockpit, so the vehicle's own body is hidden; the view follows where the vehicle points (or where the player turns their head).
      const spec = VEHICLE_SPECS[vehicle.type], fw = forwardOf(vehicle.heading), lf = leftOf(vehicle.heading);
      t.target.set(vehicle.x + fw.x * spec.eye.forward + lf.x * spec.eye.left, spec.eye.y, vehicle.z + fw.z * spec.eye.forward + lf.z * spec.eye.left);
      const elev = (0.38 - i.pitch) * 1.1 - 0.06;
      t.look.set(t.target.x - Math.sin(i.yaw) * 10, t.target.y + Math.tan(elev) * 10, t.target.z - Math.cos(i.yaw) * 10);
      fov = portrait ? 75 : 66;
      f.x = vehicle.x; f.z = vehicle.z;
      key = "vehicle-first";
    } else if (vehicle && camMode === "cinematic") {
      // A roadside camera ahead of the vehicle, which waits as it passes, then moves on to the next spot.
      const fw = forwardOf(vehicle.heading), lf = leftOf(vehicle.heading), c = cinema.current;
      const ahead = (c.x - vehicle.x) * fw.x + (c.z - vehicle.z) * fw.z;
      if (!c.set || Math.hypot(c.x - vehicle.x, c.z - vehicle.z) > 55 || ahead < -22) {
        const lead = 18 + Math.abs(vehicle.speed) * 1.6;
        c.x = vehicle.x + fw.x * lead + lf.x * 7; c.z = vehicle.z + fw.z * lead + lf.z * 7; c.set = true;
      }
      t.target.set(c.x, 1.6 + Math.sin(clock.current * 0.3) * 0.3, c.z);
      t.look.set(vehicle.x + fw.x * 2, 1.1, vehicle.z + fw.z * 2);
      fov = Math.max(26, Math.min(55, 1400 / Math.max(10, Math.hypot(c.x - vehicle.x, c.z - vehicle.z) + 15)));
      f.x = vehicle.x; f.z = vehicle.z;
      key = "vehicle-cinematic";
    } else if (vehicle) {
      // Chase camera: further back for bigger vehicles, a little lag, and a wider lens at speed.
      cinema.current.set = false;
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
      f.x = p.x; f.z = p.z;
      t.target.set(p.x + Math.sin(p.facing) * 0.12, EYE + headY + walkPose.bob * 0.6, p.z + Math.cos(p.facing) * 0.12);
      const elev = (0.38 - i.pitch) * 1.3;
      t.look.set(t.target.x - Math.sin(i.yaw) * 10, t.target.y + Math.tan(elev) * 10, t.target.z - Math.cos(i.yaw) * 10);
      fov = portrait ? 75 : 68;
      key = "foot-first";
    } else {
      // Third person, or close over the right shoulder.
      const shoulder = camMode === "shoulder";
      f.x = steady ? damp(f.x, p.x, shoulder ? 14 : 9, dt) : p.x;
      f.z = steady ? damp(f.z, p.z, shoulder ? 14 : 9, dt) : p.z;
      f.y = damp(f.y, headY * 0.6, 6, dt);
      const back = { x: Math.sin(i.yaw), z: Math.cos(i.yaw) };
      const dist = shoulder ? 2.4 : i.distance;
      const wanted = dist * Math.cos(i.pitch);
      // Over the right shoulder: the camera sits a little to the player's right.
      const side = shoulder ? 0.62 : 0;
      const sx = -Math.cos(i.yaw) * side, sz = Math.sin(i.yaw) * side;
      const clear = inRoom ? wanted : clearDistance(f.x + sx, f.z + sz, back.x, back.z, wanted);
      if (!steady || camDistance.current === 0) camDistance.current = clear;
      else camDistance.current = damp(camDistance.current, clear, clear < camDistance.current ? 30 : 3, dt);
      const c = Math.min(camDistance.current, clear);
      t.target.set(f.x + sx + back.x * c, (shoulder ? 1.55 : 1.5) + f.y + dist * Math.sin(i.pitch) * (shoulder ? 0.6 : 0.5 + 0.5 * (c / wanted)), f.z + sz + back.z * c);
      t.look.set(f.x + sx - back.x * (shoulder ? 6 : 0), (shoulder ? 1.5 : 1.4) + f.y, f.z + sz - back.z * (shoulder ? 6 : 0));
      if (shoulder) fov -= 4;
      key = shoulder ? "foot-shoulder" : "foot-third";
    }
    // Indoors the camera stays inside the walls and under the ceiling.
    if (inRoom) {
      const a = roomArea(inRoom), h = ROOMS[inRoom].id === "church" ? 5 : 2.9;
      t.target.x = Math.max(a.minX + 0.3, Math.min(a.maxX - 0.3, t.target.x));
      t.target.z = Math.max(a.minZ + 0.3, Math.min(a.maxZ - 0.3, t.target.z));
      t.target.y = Math.min(h, t.target.y);
    }
    // A knock shakes the view for a moment.
    if (env.shake > 0 && !reducedMotion()) {
      const s = env.shakeStrength * (env.shake / 0.35);
      t.target.x += (Math.random() - 0.5) * s; t.target.y += (Math.random() - 0.5) * s; t.target.z += (Math.random() - 0.5) * s;
    }
    if (camera instanceof PerspectiveCamera) {
      const fovNow = damp(camera.fov, fov, key === "vehicle-cinematic" ? 2 : 6, dt);
      if (Math.abs(fovNow - camera.fov) > 0.01) { camera.fov = fovNow; camera.updateProjectionMatrix(); }
    }
    const cb = camBlend.current;
    if (cb.key && cb.key !== key && !reducedMotion() && key !== "vehicle-cinematic" && cb.key !== "vehicle-cinematic") { cb.from.copy(camera.position); cb.fromQ.copy(camera.quaternion); cb.t = 0; }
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
        x: p.x, z: p.z, y: jump.current.y, ground: jump.current.ground, facing: p.facing, yaw: i.yaw, pitch: i.pitch, done: { ...i.done }, move: blend.current.move, run: blend.current.run,
        vehicle: vehicle ? { id: vehicle.id, type: vehicle.type, x: vehicle.x, z: vehicle.z, speed: vehicle.speed, heading: vehicle.heading, damage: vehicle.damage ?? null, siren: !!vehicle.siren } : null,
        camera: env.camera, cam: { x: camera.position.x, y: camera.position.y, z: camera.position.z }, stamina: L.stamina, prompt: L.prompt, gait: L.gait,
        crouch: g.crouch, room: g.room, place: g.place, seated: !!g.seat, emote: g.emote?.id ?? null, climbing: !!g.climb,
        calls: gl.info.render.calls, triangles: gl.info.render.triangles,
      } });
    }
  });

  return <group ref={outer}><Figure avatar={avatar} rig={rig} build={build} /></group>;
}
