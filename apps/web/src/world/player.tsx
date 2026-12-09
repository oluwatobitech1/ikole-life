"use client";
/* eslint-disable react-hooks/immutability -- per-frame game state lives in refs passed down by design; re-rendering at 60 fps would be the bug. */
import { useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { PerspectiveCamera, type Group } from "three";
import {
  BOUNDS, CAR, COLLIDERS, DOORS, carColliders, doorNear, driveStep, isFree, pushOut, roomArea, roomColliders, roomDoor, roomEntry, roomSeats, step,
  PLAYER_RADIUS, WALK_SPEED, type Avatar, type Car,
} from "@ikole/shared";
import { applyEmote, applyWalk } from "./animate";
import { clearDistance, toWorld } from "./camera";
import { damp, dancePose, IDLE, pose, SITTING, turnBetween, updateBlend, type Blend } from "./controls-settings";
import { Figure, newRig, type Rig } from "./figure";
import type { Game, Prompt } from "./game";
import { movement, type Input } from "./input";

export type Position = { x: number; z: number; facing: number };
const exposeForTests = process.env.NEXT_PUBLIC_USE_EMULATORS === "true";
const TURN_SPEED = 1.8; // radians per second for Q and E
const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The furthest the camera can be along (dx, dz) and still be inside the room, a little way in from the walls. */
function roomClear(x: number, z: number, dx: number, dz: number, wanted: number, a: ReturnType<typeof roomArea>) {
  let d = wanted;
  while (d > 0.4 && (x + dx * d < a.minX + 0.35 || x + dx * d > a.maxX - 0.35 || z + dz * d < a.minZ + 0.35 || z + dz * d > a.maxZ - 0.35)) d -= 0.1;
  return Math.max(0.4, d);
}

export function Player({ avatar, input, position, game, cars, onRoom, onPrompt }: {
  avatar: Avatar; input: RefObject<Input>; position: RefObject<Position>; game: RefObject<Game>; cars: RefObject<Car[]>;
  onRoom: (room: Game["room"], name: string) => void; onPrompt: (p: Prompt) => void;
}) {
  const outer = useRef<Group>(null);
  const rig = useRef<Rig>(newRig());
  const stride = useRef(0);
  const blend = useRef<Blend>(IDLE);
  const clock = useRef(0);
  const prompt = useRef("");
  const lookedBefore = useRef({ value: 0, at: 0 });
  // What the camera looks at, which trails the player a little so starts and stops feel soft.
  const focus = useRef({ x: position.current.x, z: position.current.z });
  const camDistance = useRef(0);
  const snapCamera = useRef(false);

  useFrame(({ camera, size, gl }, delta) => {
    const dt = Math.min(delta, 0.1);
    clock.current += dt;
    const i = input.current;
    const p = position.current;
    const g = game.current;
    const held = (...codes: string[]) => (codes.some((c) => i.keys.has(c)) ? 1 : 0);

    // Camera turning by keyboard, and "R" to swing the camera back behind the player.
    const turn = held("KeyQ") - held("KeyE");
    if (turn) { i.yaw += turn * TURN_SPEED * i.settings.sensitivity * dt; i.recentre = null; i.looked += 200 * dt; }
    if (i.keys.delete("KeyR")) i.recentre = p.facing + Math.PI;
    if (i.recentre !== null) {
      const gap = turnBetween(i.yaw, i.recentre);
      i.yaw += gap * Math.min(1, dt * (reducedMotion() ? 2 : 3.5));
      if (Math.abs(gap) < 0.01) i.recentre = null;
    }

    const area = g.room ? roomArea(g.room) : BOUNDS;
    const colliders = g.room ? roomColliders(g.room) : COLLIDERS;
    g.cooldown = Math.max(0, g.cooldown - dt);
    // F and G are one-shot keys (or buttons): take them out of the set so each press acts once.
    const pressedAct = i.pressed.delete("KeyF");
    const pressedDance = i.pressed.delete("KeyG");
    const act = pressedAct && g.cooldown === 0;
    const { right, forward, run } = movement(i);
    const wantsToMove = Math.hypot(right, forward) > 0.25;
    const driven = g.carId === null ? null : cars.current.find((c) => c.id === g.carId) ?? null;

    // ---- What would F do here? ----
    let todo: { prompt: NonNullable<Prompt>; run: () => void } | null = null;
    if (g.mode === "walk") {
      let car: Car | null = null, carGap = 3.2;
      if (!g.room) for (const c of cars.current) { const gap = Math.hypot(c.x - p.x, c.z - p.z); if (gap < carGap) { carGap = gap; car = c; } }
      const seat = g.room ? roomSeats(g.room).find((s) => Math.hypot(s.x - p.x, s.z - p.z) < 1.5) : undefined;
      const door = !g.room ? doorNear(p.x, p.z, 1.7) : null;
      if (car) {
        const target = car;
        todo = { prompt: { kind: "car", text: "Get in the car" }, run: () => { g.mode = "drive"; g.carId = target.id; g.dancing = false; g.cooldown = 0.5; snapCamera.current = true; } };
      } else if (seat) {
        todo = { prompt: { kind: "sit", text: "Sit down" }, run: () => { g.mode = "sit"; g.seat = seat; g.dancing = false; p.x = seat.x; p.z = seat.z; p.facing = seat.facing; i.recentre = seat.facing + Math.PI; g.cooldown = 0.4; } };
      } else if (door) {
        todo = { prompt: { kind: "enter", text: `Go into ${door.name}` }, run: () => {
          const e = roomEntry(door.room);
          g.room = door.room; g.outside = { x: door.x, z: door.z, facing: door.facing }; g.dancing = false;
          p.x = e.x; p.z = e.z; p.facing = e.facing; i.yaw = e.facing + Math.PI; i.recentre = null; g.cooldown = 0.7; snapCamera.current = true;
          onRoom(door.room, door.name);
        } };
      } else if (g.room) {
        const d = roomDoor(g.room);
        if (Math.hypot(d.x - p.x, d.z - p.z) < 1.3) {
          todo = { prompt: { kind: "exit", text: "Go outside" }, run: () => {
            const o = g.outside ?? { x: BOUNDS.minX + 5, z: 0, facing: 0 };
            // Step out onto the street in front of the door; if something stands there, a little further on.
            let x = o.x, z = o.z;
            for (let k = 0; k < 6 && !isFree(x, z); k++) { x += Math.sin(o.facing) * 0.8; z += Math.cos(o.facing) * 0.8; }
            g.room = null; g.outside = null; p.x = x; p.z = z; p.facing = o.facing; i.yaw = o.facing + Math.PI; i.recentre = null; g.cooldown = 0.7; snapCamera.current = true;
            onRoom(null, "");
          } };
        }
      }
    } else if (g.mode === "sit" && g.seat) {
      const seat = g.seat;
      todo = { prompt: { kind: "stand", text: "Stand up" }, run: () => { g.mode = "walk"; g.seat = null; p.x = seat.stand.x; p.z = seat.stand.z; g.cooldown = 0.3; } };
    } else if (g.mode === "drive" && driven) {
      const slow = Math.abs(driven.speed) < 4;
      todo = { prompt: slow ? { kind: "leave-car", text: "Get out" } : { kind: "slow", text: "Slow down to get out" }, run: () => {
        if (!slow) return;
        const fx = Math.sin(driven.heading), fz = Math.cos(driven.heading);
        // Out of the left door (the driver's side) if there is room, otherwise the right, then further away.
        const spots = [[fz, -fx, 2.3], [-fz, fx, 2.3], [fz, -fx, 3.4], [-fz, fx, 3.4], [fx, fz, 3.6], [-fx, -fz, 3.6]];
        const spot = spots.map(([sx, sz, d]) => ({ x: driven.x + sx * d, z: driven.z + sz * d })).find((s) => isFree(s.x, s.z) && !carColliders(driven).some((c) => Math.hypot(c.x - s.x, c.z - s.z) < 1.3))
          ?? { x: driven.x + fz * 2.3, z: driven.z - fx * 2.3 };
        g.mode = "walk"; g.carId = null; p.x = spot.x; p.z = spot.z; p.facing = driven.heading; g.cooldown = 0.5; driven.speed = 0;
      } };
    }
    if (act && todo) todo.run();

    // Tell the page what the button does, only when that changes.
    const key = g.cooldown > 0 || !todo ? "" : todo.prompt.kind + todo.prompt.text;
    if (key !== prompt.current) { prompt.current = key; onPrompt(key ? todo!.prompt : null); }

    // ---- Moving ----
    let speed = 0;
    const r = rig.current;
    if (g.mode === "drive" && driven) {
      const throttle = held("KeyW", "ArrowUp") - held("KeyS", "ArrowDown") - i.stick.y;
      const steer = held("KeyD", "ArrowRight") - held("KeyA", "ArrowLeft") + i.stick.x;
      const others = cars.current.filter((c) => c !== driven && Math.hypot(c.x - driven.x, c.z - driven.z) < 30).flatMap((c) => carColliders(c));
      Object.assign(driven, driveStep(driven, throttle, steer, dt, others));
      p.x = driven.x; p.z = driven.z; p.facing = driven.heading;
      speed = driven.speed;
      i.walked += Math.abs(speed) * dt;
    } else if (g.mode === "sit") {
      if (wantsToMove && g.cooldown === 0 && g.seat) { const s = g.seat; g.mode = "walk"; g.seat = null; p.x = s.stand.x; p.z = s.stand.z; g.cooldown = 0.3; }
    }
    if (g.mode === "walk") {
      if (pressedDance && !wantsToMove) g.dancing = !g.dancing;
      if (wantsToMove) g.dancing = false;
      const next = step(p, toWorld(right, forward, i.yaw), dt, run, colliders, area);
      // Parked cars are solid to people on foot.
      if (!g.room) for (const c of cars.current) if (Math.abs(c.x - next.x) < 6 && Math.abs(c.z - next.z) < 6) for (const s of carColliders(c)) pushOut(next, s, PLAYER_RADIUS);
      const moved = Math.hypot(next.x - p.x, next.z - p.z);
      speed = moved / dt;
      if (moved > 1e-4) {
        const aim = Math.atan2(next.x - p.x, next.z - p.z);
        p.facing += turnBetween(p.facing, aim) * Math.min(1, dt * 12);
        stride.current += moved * 3.2;
        i.walked += moved;
        if (run && speed > WALK_SPEED + 0.8) i.done.run = true;
      }
      p.x = next.x;
      p.z = next.z;
    }
    if (i.walked > 2) i.done.walk = true;
    if (i.looked > 60) i.done.look = true;

    // ---- Posing the character ----
    blend.current = updateBlend(blend.current, g.mode === "walk" ? speed : 0, WALK_SPEED, dt);
    if (g.mode === "sit") applyEmote(r, SITTING);
    else if (g.mode === "walk" && g.dancing) applyEmote(r, dancePose(clock.current));
    else applyWalk(r, pose(blend.current, stride.current, clock.current));
    if (outer.current) {
      outer.current.visible = g.mode !== "drive";
      outer.current.position.set(p.x, 0, p.z);
      outer.current.rotation.y = p.facing;
    }

    // ---- The camera ----
    // A tall, narrow screen needs a wider lens to show what is beside the player.
    const fov = size.width < size.height ? 68 : g.room ? 66 : 52;
    if (camera instanceof PerspectiveCamera && camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }

    // In a car the camera drifts round behind it, unless the person has just looked around themselves.
    if (g.mode === "drive" && driven) {
      if (i.looked !== lookedBefore.current.value) lookedBefore.current = { value: i.looked, at: clock.current };
      if (clock.current - lookedBefore.current.at > 1.4 && i.recentre === null) i.yaw += turnBetween(i.yaw, driven.heading + Math.PI) * Math.min(1, dt * (Math.abs(driven.speed) > 1 ? 2.2 : 0.6));
    }
    const steady = i.settings.steadyCamera;
    const f = focus.current;
    if (snapCamera.current) { f.x = p.x; f.z = p.z; camDistance.current = 0; snapCamera.current = false; }
    f.x = steady ? damp(f.x, p.x, g.mode === "drive" ? 14 : 9, dt) : p.x;
    f.z = steady ? damp(f.z, p.z, g.mode === "drive" ? 14 : 9, dt) : p.z;
    const back = { x: Math.sin(i.yaw), z: Math.cos(i.yaw) };
    // Indoors the camera looks down from above the ceiling (which can't be seen from above), like looking into a dolls' house.
    const pitch = g.room ? Math.max(i.pitch, 0.8) : i.pitch;
    const reach = i.distance * (g.mode === "drive" ? 1.55 : g.room ? 0.75 : 1);
    const wanted = reach * Math.cos(pitch);
    const clear = g.room ? roomClear(f.x, f.z, back.x, back.z, wanted, area) : clearDistance(f.x, f.z, back.x, back.z, wanted);
    // Pull in quickly before a wall, ease back out slowly, so the view does not jump around.
    if (!steady || camDistance.current === 0) camDistance.current = clear;
    else camDistance.current = damp(camDistance.current, clear, clear < camDistance.current ? 30 : 3, dt);
    const c = Math.min(camDistance.current, clear);
    const height = 1.5 + reach * Math.sin(pitch) * (0.5 + 0.5 * (c / wanted));
    camera.position.set(f.x + back.x * c, height, f.z + back.z * c);
    camera.lookAt(f.x, g.mode === "sit" ? 0.95 : g.mode === "drive" ? 1.1 : 1.4, f.z);

    if (exposeForTests) {
      Object.assign(window, { __tp: (x: number, z: number) => { p.x = x; p.z = z; focus.current = { x, z }; snapCamera.current = true; }, __game: g, __cars: cars.current, __doors: DOORS });
      Object.assign(window, { __world: { x: p.x, z: p.z, yaw: i.yaw, pitch: i.pitch, mode: g.mode, room: g.room, dancing: g.dancing, doors: DOORS.length, carWidth: CAR.halfWidth, done: { ...i.done }, move: blend.current.move, run: blend.current.run, calls: gl.info.render.calls, triangles: gl.info.render.triangles } });
    }
  });

  return <group ref={outer}><Figure avatar={avatar} rig={rig} /></group>;
}
