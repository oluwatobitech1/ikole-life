// Standalone preview of the town: no login, no network. Same layout and movement as the real app.
import {
  AmbientLight, Color, CircleGeometry, DirectionalLight, Fog, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial,
  PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer, CapsuleGeometry, SphereGeometry, BoxGeometry, Group, Sprite, SpriteMaterial,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { LANDMARKS, PATCHES, PLACEMENTS, ROADS, SPAWN, step, type Kind } from "../../packages/shared/src/world";
import { roadGeometry } from "../../apps/web/src/world/roads";
import { labelTexture, styleOf } from "../../apps/web/src/world/labels";
import { clearDistance, toWorld } from "../../apps/web/src/world/camera";

declare const KIT_BASE64: string;
const bytes = Uint8Array.from(atob(KIT_BASE64), (c) => c.charCodeAt(0)).buffer;
const hud = document.getElementById("hud")!;

async function main() {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) { hud.textContent = "This browser can't show WebGL 2."; return; }
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  document.getElementById("stage")!.appendChild(renderer.domElement);

  const scene = new Scene();
  scene.background = new Color("#bcd8ee");
  scene.fog = new Fog("#bcd8ee", 60, 200);
  scene.add(new HemisphereLight("#dcecff", "#7a6248", 1.5), new AmbientLight("#ffffff", 0.2));
  const sun = new DirectionalLight("#fff1d6", 1.8);
  sun.position.set(18, 28, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 80 });
  scene.add(sun);

  const flat = (w: number, h: number, colour: string, x: number, z: number, y: number) => {
    const mesh = new Mesh(new PlaneGeometry(w, h), new MeshLambertMaterial({ color: colour, polygonOffset: y > 0, polygonOffsetFactor: -y * 40, polygonOffsetUnits: -y * 40 }));
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, y, z); mesh.receiveShadow = true; scene.add(mesh);
  };
  flat(2200, 2200, "#7f9e55", 0, 0, 0);
  PATCHES.forEach((q, i) => flat(q.w, q.d, q.colour, q.x, q.z, 0.02 + i * 0.002));
  const road = (width: (w: number) => boolean, colour: string, y: number) => {
    const mesh = new Mesh(roadGeometry(ROADS.filter((r) => width(r.width))), new MeshLambertMaterial({ color: colour, polygonOffset: true, polygonOffsetFactor: -y * 40, polygonOffsetUnits: -y * 40 }));
    mesh.position.y = y; mesh.receiveShadow = true; scene.add(mesh);
  };
  for (const l of LANDMARKS) {
    const style = styleOf(l), { texture, aspect } = labelTexture(l.name, style);
    const sprite = new Sprite(new SpriteMaterial({ map: texture, transparent: true, depthWrite: false, fog: style.fog }));
    sprite.position.set(l.x, l.height, l.z); sprite.scale.set(style.height * aspect, style.height, 1); scene.add(sprite);
  }
  road((w) => w < 6, "#b9774f", 0.04); road((w) => w >= 6, "#4f5358", 0.06);

  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, "");
  gltf.scene.updateMatrixWorld(true);
  const byKind = new Map<Kind, typeof PLACEMENTS>();
  for (const p of PLACEMENTS) byKind.set(p.kind, [...(byKind.get(p.kind) ?? []), p]);
  for (const [kind, places] of byKind) {
    const node = gltf.scene.getObjectByName(kind);
    const mesh = node instanceof Mesh ? node : node?.children.find((c): c is Mesh => c instanceof Mesh);
    if (!mesh) continue;
    const inst = new InstancedMesh(mesh.geometry, mesh.material, places.length);
    const m = new Matrix4();
    const tint = new Color();
    places.forEach((p, i) => { m.makeRotationY(((p.turn ?? 0) * Math.PI) / 2).setPosition(p.x, 0, p.z).multiply(mesh.matrixWorld); inst.setMatrixAt(i, m); inst.setColorAt(i, tint.set(p.tint ?? "#ffffff")); });
    inst.castShadow = kind !== "grass" && kind !== "fence"; inst.receiveShadow = true;
    scene.add(inst);
  }

  // Placeholder character.
  const me = new Group();
  const part = (g: BoxGeometry | SphereGeometry | CapsuleGeometry, c: string, y: number) => { const m = new Mesh(g, new MeshLambertMaterial({ color: c })); m.position.y = y; m.castShadow = true; me.add(m); };
  part(new BoxGeometry(0.4, 0.7, 0.22), "#33363b", 0.35); part(new CapsuleGeometry(0.25, 0.35, 3, 10), "#26347a", 1.02);
  part(new SphereGeometry(0.22, 14, 10), "#6f4320", 1.58); scene.add(me);

  const camera = new PerspectiveCamera(52, 1, 0.1, 600);
  const resize = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h); camera.aspect = w / h; camera.fov = w < h ? 68 : 52; camera.updateProjectionMatrix();
  };
  addEventListener("resize", resize); resize();

  // Input
  const keys = new Set<string>();
  let yaw = 0, pitch = 0.38, dist = 7, stick = { x: 0, y: 0 };
  addEventListener("keydown", (e) => { if (/^(Key[WASD]|Arrow|Shift)/.test(e.code)) { keys.add(e.code); e.preventDefault(); } });
  addEventListener("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());
  addEventListener("wheel", (e) => { dist = Math.max(4, Math.min(11, dist + e.deltaY * 0.005)); }, { passive: true });
  const stage = document.getElementById("stage")!;
  let drag: { id: number; x: number; y: number } | null = null;
  stage.addEventListener("pointerdown", (e) => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener("pointermove", (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    yaw -= (e.clientX - drag.x) * 0.006; pitch = Math.max(0.12, Math.min(1.1, pitch + (e.clientY - drag.y) * 0.004));
    drag.x = e.clientX; drag.y = e.clientY;
  });
  stage.addEventListener("pointerup", () => { drag = null; });
  const pad = document.getElementById("pad")!, knob = document.getElementById("knob")!;
  let padId: number | null = null;
  const movePad = (e: PointerEvent) => {
    if (e.pointerId !== padId) return;
    const b = pad.getBoundingClientRect();
    let x = (e.clientX - b.left - b.width / 2) / 48, y = (e.clientY - b.top - b.height / 2) / 48;
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    stick = l < 0.15 ? { x: 0, y: 0 } : { x, y }; knob.style.transform = `translate(${x * 48}px,${y * 48}px)`;
  };
  pad.addEventListener("pointerdown", (e) => { padId = e.pointerId; pad.setPointerCapture(e.pointerId); movePad(e); e.stopPropagation(); });
  pad.addEventListener("pointermove", movePad);
  const endPad = () => { padId = null; stick = { x: 0, y: 0 }; knob.style.transform = ""; };
  pad.addEventListener("pointerup", endPad); pad.addEventListener("pointercancel", endPad);
  if (!matchMedia("(any-pointer: coarse)").matches) pad.style.display = "none";

  const start = new URLSearchParams(location.hash.slice(1));
  const num = (k: string, d: number) => (Number.isFinite(Number(start.get(k))) && start.has(k) ? Number(start.get(k)) : d);
  if (start.has("fog") && scene.fog) (scene.fog as Fog).far = num("fog", 200);
  yaw = num("yaw", yaw); pitch = num("pitch", pitch); dist = num("dist", dist);
  let p = { x: num("x", SPAWN.x), z: num("z", SPAWN.z) }, facing = Math.PI, last = performance.now();
  const held = (...c: string[]) => (c.some((k) => keys.has(k)) ? 1 : 0);
  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    const right = held("KeyD", "ArrowRight") - held("KeyA", "ArrowLeft") + stick.x;
    const fwd = held("KeyW", "ArrowUp") - held("KeyS", "ArrowDown") - stick.y;
    const next = step(p, toWorld(right, fwd, yaw), dt, held("ShiftLeft", "ShiftRight") === 1 || Math.hypot(stick.x, stick.y) > 0.95);
    if (Math.hypot(next.x - p.x, next.z - p.z) > 1e-4) {
      const aim = Math.atan2(next.x - p.x, next.z - p.z);
      facing += Math.atan2(Math.sin(aim - facing), Math.cos(aim - facing)) * Math.min(1, dt * 12);
    }
    p = next; me.position.set(p.x, 0, p.z); me.rotation.y = facing;
    const bx = Math.sin(yaw), bz = Math.cos(yaw), flatD = dist * Math.cos(pitch), clear = clearDistance(p.x, p.z, bx, bz, flatD);
    camera.position.set(p.x + bx * clear, 1.5 + dist * Math.sin(pitch) * (0.5 + 0.5 * (clear / flatD)), p.z + bz * clear);
    camera.lookAt(p.x, 1.4, p.z);
    sun.position.set(p.x + 18, 28, p.z + 12); sun.target.position.set(p.x, 0, p.z); sun.target.updateMatrixWorld();
    (window as unknown as { __pos: unknown }).__pos = { x: p.x, z: p.z };
    renderer.render(scene, camera);
  });
  hud.style.display = "none";
}
main().catch((e) => { hud.textContent = "Something went wrong: " + e.message; });
