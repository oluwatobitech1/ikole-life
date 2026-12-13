"use client";
/* eslint-disable react-hooks/immutability -- the figure hands its limb groups to the player through a ref so animation never re-renders. */
import { useMemo, type ReactNode, type RefObject } from "react";
import { CanvasTexture, Color, RepeatWrapping, SRGBColorSpace, type Group, type Texture } from "three";
import type { Build, Look } from "@ikole/shared";

/** Limb pivots the player animates. Index 0 is the left side of the screen, 1 the right. */
export type Rig = {
  legs: (Group | null)[]; shins: (Group | null)[]; feet: (Group | null)[];
  arms: (Group | null)[]; forearms: (Group | null)[]; hands: (Group | null)[];
  body: Group | null; torso: Group | null; head: Group | null;
};
export const newRig = (): Rig => ({ legs: [], shins: [], feet: [], arms: [], forearms: [], hands: [], body: null, torso: null, head: null });

const SOLES = "#2a2a2d";

type V3 = [number, number, number];
/** An ellipsoid: a smooth sphere stretched to the given half-sizes. */
function Blob({ at, size, colour, rough = 0.8, shadow = true, rot, map }: { at: V3; size: V3; colour: string; rough?: number; shadow?: boolean; rot?: V3; map?: Texture | null }) {
  return (
    <mesh position={at} scale={size} rotation={rot} castShadow={shadow}>
      <sphereGeometry args={[1, 24, 16]} />
      <meshStandardMaterial color={map ? "#ffffff" : colour} map={map ?? null} roughness={rough} />
    </mesh>
  );
}

/** Cloth patterns drawn in code: plain, stripes, or a bold geometric print in the spirit of Ankara wax prints (an original design). */
const patterns = new Map<string, Texture>();
function clothTexture(colour: string, pattern: "plain" | "ankara" | "stripes"): Texture | null {
  if (pattern === "plain") return null;
  const key = `${colour}|${pattern}`;
  let t = patterns.get(key);
  if (t) return t;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const base = new Color(colour), light = base.clone().lerp(new Color("#ffffff"), 0.55), dark = base.clone().multiplyScalar(0.45), gold = new Color("#e0a92a");
  g.fillStyle = `#${base.getHexString()}`; g.fillRect(0, 0, 128, 128);
  if (pattern === "stripes") {
    g.fillStyle = `#${light.getHexString()}`;
    for (let y = 0; y < 128; y += 32) g.fillRect(0, y, 128, 10);
  } else {
    // Circles inside diamonds, offset rows, in three colours.
    for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
      const x = col * 32 + (row % 2) * 16 + 16, y = row * 32 + 16;
      g.fillStyle = `#${dark.getHexString()}`;
      g.beginPath(); g.moveTo(x, y - 15); g.lineTo(x + 15, y); g.lineTo(x, y + 15); g.lineTo(x - 15, y); g.closePath(); g.fill();
      g.fillStyle = `#${gold.getHexString()}`; g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fill();
      g.fillStyle = `#${light.getHexString()}`; g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill();
    }
  }
  t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(2, 2);
  patterns.set(key, t);
  return t;
}
/** Clumps of hair spread over the top and back of the head, so the outline is soft and lumpy rather than a smooth cap. */
function curls(count: number, cy: number, spread: number, r: number, colour: string, drop: number): ReactNode {
  return Array.from({ length: count }, (_, k) => {
    const t = (k + 0.5) / count, ang = k * 2.39996, ph = Math.acos(1 - 0.85 * t);
    const x = Math.sin(ph) * Math.cos(ang) * spread, z = Math.sin(ph) * Math.sin(ang) * spread * 1.05 - 0.01, y = cy + Math.cos(ph) * spread * 0.95 - drop * (1 - t) * 0.3;
    if (z > 0.045 && y < cy + 0.04) return null; // keep the forehead clear
    return <Blob key={k} at={[x, y, z]} size={[r, r, r]} colour={colour} rough={1} />;
  });
}
/** A tapered limb segment from radius `top` to `bottom`, centred at `at`. */
function Limb({ at, top, bottom, length, colour, rough = 0.8, squash = 1, map, rot }: { at: V3; top: number; bottom: number; length: number; colour: string; rough?: number; squash?: number; map?: Texture | null; rot?: V3 }) {
  return (
    <mesh position={at} scale={[1, 1, squash]} rotation={rot} castShadow>
      <cylinderGeometry args={[top, bottom, length, 20, 1]} />
      <meshStandardMaterial color={map ? "#ffffff" : colour} map={map ?? null} roughness={rough} />
    </mesh>
  );
}
const Mat = ({ colour, rough = 0.8 }: { colour: string; rough?: number }) => <meshStandardMaterial color={colour} roughness={rough} />;

/**
 * A person built from smooth, human-proportioned shapes (about 1.78 m tall), coloured from the avatar's listed choices.
 * Only fixed shapes are drawn: no avatar value is ever used as a file path.
 * Every joint is a pivot group: hip, knee, ankle, shoulder, elbow, wrist, and the neck. The chest turns against the hips
 * while walking, so the whole body moves like a person's, not a doll's. The face looks along +z.
 *
 * Heights (metres): sole 0, ankle 0.07, knee 0.48, hip 0.92, shoulder 1.45, neck base 1.5, head centre 1.66, crown 1.78.
 */
export function Figure({ avatar, rig, build = "male" }: { avatar: Look; rig: RefObject<Rig>; build?: Build }) {
  const woman = build === "female";
  const { skin, hair, hairColor, outfit, outfitStyle, accessory } = avatar;
  const TROUSERS = avatar.trousers ?? "#2b3347", SHOES = avatar.shoeColour ?? "#ebe8e1", shoes = avatar.shoes ?? "sneakers";
  const cloth = useMemo(() => clothTexture(outfit, avatar.pattern ?? "plain"), [outfit, avatar.pattern]);
  const robe = outfitStyle === "agbada" || outfitStyle === "kaftan";
  const tunic = outfitStyle === "tunic" || robe;
  const shade = useMemo(() => {
    const s = new Color(skin);
    return {
      lips: `#${s.clone().lerp(new Color("#6b2a2a"), 0.4).multiplyScalar(0.85).getHexString()}`,
      nails: `#${s.clone().lerp(new Color("#e8c9b8"), 0.35).getHexString()}`,
      brow: `#${new Color(hairColor).multiplyScalar(0.9).getHexString()}`,
      blush: `#${s.clone().lerp(new Color("#c4524a"), 0.22).getHexString()}`,
    };
  }, [skin, hairColor]);
  const sleeve = (x: number): ReactNode => outfitStyle === "agbada"
    // Agbada sleeves: wide and flowing, folded over the shoulder.
    ? <Limb at={[x < 0 ? -0.04 : 0.04, -0.2, 0]} top={0.09} bottom={0.2} length={0.46} colour={outfit} squash={0.55} map={cloth} />
    : tunic
      ? <Limb at={[0, -0.14, 0]} top={0.07} bottom={0.063} length={0.3} colour={outfit} map={cloth} />
      : <Limb at={[0, -0.09, 0]} top={0.066} bottom={0.06} length={0.2} colour={outfit} map={cloth} />;

  return (
    <group ref={(g) => { rig.current.body = g; }} scale={woman ? 0.96 : 1}>
      {/* Legs: thigh and calf in trousers, a knee, an ankle pivot and a trainer. */}
      {[-0.095, 0.095].map((x, i) => (
        <group key={x} ref={(g) => { rig.current.legs[i] = g; }} position={[x, 0.92, 0]}>
          <Limb at={[0, -0.22, 0]} top={0.092} bottom={0.066} length={0.46} colour={TROUSERS} squash={1.05} />
          <Blob at={[0, -0.45, 0.005]} size={[0.068, 0.06, 0.07]} colour={TROUSERS} />
          <group ref={(g) => { rig.current.shins[i] = g; }} position={[0, -0.46, 0]}>
            <Limb at={[0, -0.2, 0]} top={0.063} bottom={0.04} length={0.4} colour={TROUSERS} />
            <Blob at={[0, -0.1, -0.025]} size={[0.062, 0.12, 0.062]} colour={TROUSERS} />
            <group ref={(g) => { rig.current.feet[i] = g; }} position={[0, -0.4, 0]}>
              {shoes === "sandals" ? <>
                {/* Bare foot on a flat sole with two straps. */}
                <Blob at={[0, -0.012, 0.045]} size={[0.042, 0.03, 0.11]} colour={skin} rough={0.6} />
                <Blob at={[0, -0.044, 0.035]} size={[0.05, 0.01, 0.14]} colour={SHOES} rough={0.8} />
                {[0.0, 0.07].map((z) => <mesh key={z} position={[0, -0.01, z]}><boxGeometry args={[0.09, 0.012, 0.018]} /><Mat colour={SHOES} /></mesh>)}
              </> : <>
                <Blob at={[0, shoes === "boots" ? 0.03 : -0.01, 0.0]} size={[0.05, shoes === "boots" ? 0.1 : 0.06, 0.055]} colour={SHOES} />
                <Blob at={[0, -0.018, 0.06]} size={[0.05, 0.04, 0.12]} colour={SHOES} rough={0.6} />
                <Blob at={[0, -0.04, 0.025]} size={[0.054, 0.018, 0.145]} colour={SOLES} rough={0.9} />
              </>}
            </group>
          </group>
        </group>
      ))}

      {/* Pelvis and belt. */}
      <Blob at={[0, 0.94, 0]} size={[woman ? 0.18 : 0.17, 0.11, 0.115]} colour={TROUSERS} />

      {/* Upper body. It turns a little against the hips with every step. */}
      <group ref={(g) => { rig.current.torso = g; }} position={[0, 0.92, 0]} scale={woman ? [0.9, 1, 0.96] : [1, 1, 1]}>
        <Limb at={[0, 0.28, 0]} top={0.175} bottom={0.15} length={0.56} colour={outfit} squash={0.62} rough={0.9} map={cloth} />
        <Blob at={[0, 0.5, 0]} size={[0.2, 0.1, 0.115]} colour={outfit} rough={0.9} map={cloth} />
        <Blob at={[0, 0.2, 0.005]} size={[0.16, 0.14, 0.11]} colour={outfit} rough={0.9} map={cloth} />
        {outfitStyle === "polo" && <>
          {[-0.05, 0.05].map((x) => <mesh key={x} position={[x, 0.55, 0.075]} rotation={[0.5, 0, x < 0 ? 0.5 : -0.5]}><boxGeometry args={[0.07, 0.012, 0.05]} /><Mat colour={outfit} rough={0.9} /></mesh>)}
          {[0.48, 0.44].map((y) => <Blob key={y} at={[0, y, 0.105]} size={[0.008, 0.008, 0.004]} colour="#f4f1ea" shadow={false} />)}
        </>}
        {outfitStyle === "tee" && <>
          <mesh position={[0, 0.4, 0.108]}><boxGeometry args={[0.012, 0.5, 0.012]} /><Mat colour="#d8d8d8" rough={0.4} /></mesh>
          <Blob at={[0, 0.42, 0.095]} size={[0.07, 0.17, 0.03]} colour="#f4f1ea" rough={0.9} shadow={false} />
          <Blob at={[0, 0.0, 0.02]} size={[0.185, 0.04, 0.125]} colour={outfit} rough={0.9} />
        </>}
        {outfitStyle === "tunic" && <Limb at={[0, -0.08, 0]} top={0.16} bottom={0.235} length={0.62} colour={outfit} squash={0.78} rough={0.9} map={cloth} />}
        {outfitStyle === "kaftan" && <>
          {/* A long kaftan to below the knee, with embroidery down the front. */}
          <Limb at={[0, -0.2, 0]} top={0.16} bottom={0.21} length={0.86} colour={outfit} squash={0.72} rough={0.9} map={cloth} />
          <mesh position={[0, 0.34, 0.11]}><boxGeometry args={[0.05, 0.42, 0.01]} /><Mat colour="#d4af37" rough={0.5} /></mesh>
        </>}
        {outfitStyle === "agbada" && <>
          {/* Agbada: a wide outer robe over a long inner garment, falling almost to the feet. */}
          <Limb at={[0, -0.3, 0]} top={0.16} bottom={0.2} length={1.0} colour={outfit} squash={0.75} rough={0.9} map={cloth} />
          <Limb at={[0, 0.05, 0]} top={0.3} bottom={0.42} length={0.95} colour={outfit} squash={0.45} rough={0.9} map={cloth} />
          <mesh position={[0, 0.36, 0.13]}><boxGeometry args={[0.12, 0.3, 0.01]} /><Mat colour="#d4af37" rough={0.5} /></mesh>
        </>}
        {/* Collar and neck. */}
        <mesh position={[0, 0.575, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.062, 0.016, 8, 20]} /><Mat colour={outfit} rough={0.9} /></mesh>
        <Limb at={[0, 0.6, 0]} top={0.048} bottom={0.056} length={0.12} colour={skin} rough={0.65} />
        {accessory === "beads" && Array.from({ length: 16 }, (_, k) => { const a = (k / 16) * Math.PI * 2; return <Blob key={k} at={[Math.sin(a) * 0.085, 0.555 - Math.max(0, Math.cos(a)) * 0.05, Math.cos(a) * 0.075]} size={[0.012, 0.012, 0.012]} colour={k % 2 ? "#c0392b" : "#d4af37"} rough={0.3} shadow={false} />; })}
        {accessory === "scarf" && <mesh position={[0, 0.585, 0.005]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.075, 0.032, 10, 22]} /><Mat colour="#d99a2b" rough={0.9} /></mesh>}

        {/* Arms: shoulder, upper arm, elbow, forearm, wrist, and a hand with four fingers and a thumb. */}
        {[-0.205, 0.205].map((x, i) => (
          <group key={x} ref={(g) => { rig.current.arms[i] = g; }} position={[x, 0.52, 0]}>
            <Blob at={[0, 0, 0]} size={[0.068, 0.072, 0.07]} colour={outfit} rough={0.9} />
            <Limb at={[0, -0.14, 0]} top={0.054} bottom={0.042} length={0.3} colour={skin} rough={0.65} />
            {sleeve(x)}
            <group ref={(g) => { rig.current.forearms[i] = g; }} position={[0, -0.29, 0]}>
              <Blob at={[0, 0, 0]} size={[0.045, 0.045, 0.045]} colour={skin} rough={0.65} />
              <Limb at={[0, -0.13, 0]} top={0.042} bottom={0.03} length={0.27} colour={skin} rough={0.65} />
              <Blob at={[0, -0.07, 0.004]} size={[0.045, 0.085, 0.045]} colour={skin} rough={0.65} />
              {accessory === "watch" && i === 0 && <mesh position={[0, -0.24, 0]}><cylinderGeometry args={[0.036, 0.036, 0.025, 14]} /><Mat colour="#2a2d31" rough={0.4} /></mesh>}
              <group ref={(g) => { rig.current.hands[i] = g; }} position={[0, -0.275, 0]} rotation={[-0.15, 0, 0]}>
                <Blob at={[0, -0.04, 0]} size={[0.037, 0.05, 0.017]} colour={skin} rough={0.65} />
                {[-0.024, -0.008, 0.008, 0.024].map((fx, k) => (
                  <group key={fx} position={[fx, -0.085, 0]} rotation={[-0.25 - 0.05 * (k % 2), 0, 0]}>
                    <Blob at={[0, -0.025, 0]} size={[0.009, 0.034, 0.009]} colour={skin} rough={0.65} shadow={false} />
                    <Blob at={[0, -0.062, 0.004]} size={[0.0085, 0.024, 0.0085]} colour={skin} rough={0.65} shadow={false} rot={[-0.35, 0, 0]} />
                  </group>
                ))}
                <Blob at={[i === 0 ? 0.04 : -0.04, -0.045, 0.012]} size={[0.011, 0.04, 0.011]} colour={skin} rough={0.65} shadow={false} rot={[-0.5, 0, i === 0 ? -0.5 : 0.5]} />
              </group>
            </group>
          </group>
        ))}

        {/* Head: a friendly, stylised face with large eyes, a smile, cheeks and layered hair. */}
        <group ref={(g) => { rig.current.head = g; }} position={[0, 0.585, 0.005]}>
          <Blob at={[0, 0.085, 0]} size={[0.088, 0.11, 0.1]} colour={skin} rough={0.55} />
          <Blob at={[0, 0.02, 0.018]} size={[0.076, 0.07, 0.08]} colour={skin} rough={0.55} />
          {[-0.088, 0.088].map((x) => <Blob key={x} at={[x, 0.075, -0.005]} size={[0.014, 0.03, 0.021]} colour={skin} rough={0.55} />)}
          {/* Cheeks and nose. */}
          {[-0.05, 0.05].map((x) => <Blob key={x} at={[x, 0.04, 0.085]} size={[0.026, 0.02, 0.012]} colour={shade.blush} rough={0.6} shadow={false} />)}
          <Blob at={[0, 0.062, 0.102]} size={[0.015, 0.024, 0.02]} colour={skin} rough={0.55} />
          <Blob at={[0, 0.049, 0.11]} size={[0.02, 0.011, 0.013]} colour={skin} rough={0.55} shadow={false} />
          {/* Eyes: white, brown iris, dark pupil, a bright highlight and an upper lid line. */}
          {[-0.036, 0.036].map((x) => (
            <group key={x}>
              <Blob at={[x, 0.094, 0.085]} size={[0.024, 0.02, 0.011]} colour="#fbf8f2" rough={0.25} shadow={false} />
              <Blob at={[x, 0.094, 0.092]} size={[0.0145, 0.0145, 0.006]} colour="#5a3519" rough={0.25} shadow={false} />
              <Blob at={[x, 0.094, 0.0955]} size={[0.008, 0.008, 0.004]} colour="#120a05" rough={0.25} shadow={false} />
              <Blob at={[x + 0.005, 0.099, 0.099]} size={[0.0038, 0.0038, 0.002]} colour="#ffffff" rough={0.1} shadow={false} />
              <mesh position={[x, 0.108, 0.088]} rotation={[0.15, 0, x < 0 ? 0.1 : -0.1]}><boxGeometry args={[0.05, 0.005, 0.008]} /><Mat colour="#1c120c" /></mesh>
              <mesh position={[x + (x < 0 ? -0.002 : 0.002), 0.13, 0.086]} rotation={[0.2, 0, x < 0 ? 0.18 : -0.18]}><boxGeometry args={[0.046, 0.011, 0.012]} /><Mat colour={shade.brow} rough={0.9} /></mesh>
            </group>
          ))}
          {/* A warm, open smile with a hint of teeth. */}
          <mesh position={[0, 0.005, 0.094]} rotation={[0, 0, Math.PI]}><torusGeometry args={[0.025, 0.0045, 6, 16, Math.PI]} /><Mat colour={shade.lips} rough={0.45} /></mesh>
          <Blob at={[0, 0.0, 0.092]} size={[0.02, 0.006, 0.006]} colour="#faf6f0" rough={0.3} shadow={false} />
          {accessory === "glasses" && <>
            {[-0.036, 0.036].map((x) => <mesh key={x} position={[x, 0.094, 0.1]}><torusGeometry args={[0.03, 0.0045, 8, 24]} /><Mat colour="#1c1f26" rough={0.4} /></mesh>)}
            <mesh position={[0, 0.098, 0.1]}><boxGeometry args={[0.02, 0.005, 0.005]} /><Mat colour="#1c1f26" rough={0.4} /></mesh>
            {[-0.082, 0.082].map((x) => <mesh key={x} position={[x, 0.097, 0.055]}><boxGeometry args={[0.005, 0.005, 0.095]} /><Mat colour="#1c1f26" rough={0.4} /></mesh>)}
          </>}

          {/* Hair, built from layers and clumps so it has body and a natural hairline. */}
          {hair === "short" && <>
            <mesh position={[0, 0.098, -0.01]} scale={[0.093, 0.115, 0.108]} castShadow><sphereGeometry args={[1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.47]} /><Mat colour={hairColor} rough={0.9} /></mesh>
            {curls(14, 0.1, 0.082, 0.04, hairColor, 0.12)}
          </>}
          {hair === "lowcut" && <mesh position={[0, 0.098, -0.01]} scale={[0.091, 0.113, 0.105]} castShadow><sphereGeometry args={[1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.45]} /><Mat colour={hairColor} rough={1} /></mesh>}
          {hair === "cornrows" && <>
            <mesh position={[0, 0.098, -0.01]} scale={[0.093, 0.115, 0.108]} castShadow><sphereGeometry args={[1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5]} /><Mat colour={hairColor} rough={0.9} /></mesh>
            {[-0.06, -0.03, 0, 0.03, 0.06].map((x) => <mesh key={x} position={[x, 0.15, -0.02]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 1]}><torusGeometry args={[0.1, 0.008, 6, 20, Math.PI]} /><Mat colour={hairColor} rough={0.8} /></mesh>)}
          </>}
          {hair === "bun" && <>
            <mesh position={[0, 0.098, -0.01]} scale={[0.094, 0.117, 0.109]} castShadow><sphereGeometry args={[1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52]} /><Mat colour={hairColor} rough={0.85} /></mesh>
            <Blob at={[0, 0.2, -0.06]} size={[0.055, 0.05, 0.055]} colour={hairColor} rough={0.85} />
          </>}
          {hair === "locs" && <>
            <mesh position={[0, 0.098, -0.01]} scale={[0.096, 0.12, 0.11]} castShadow><sphereGeometry args={[1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55]} /><Mat colour={hairColor} rough={0.95} /></mesh>
            {Array.from({ length: 14 }, (_, k) => { const a = -1.9 + (k / 13) * 3.8; return (
              <group key={k} position={[Math.sin(a) * 0.09, 0.1, Math.cos(a) * 0.09 - 0.02]} rotation={[Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25]}>
                <Limb at={[0, -0.12, 0]} top={0.016} bottom={0.013} length={0.26 + (k % 3) * 0.03} colour={hairColor} rough={0.95} />
              </group>); })}
          </>}
          {hair === "afro" && <>
            <Blob at={[0, 0.115, -0.012]} size={[0.118, 0.115, 0.12]} colour={hairColor} rough={1} />
            {curls(26, 0.115, 0.12, 0.05, hairColor, 0.2)}
          </>}
          {hair === "braids" && <>
            <mesh position={[0, 0.098, -0.01]} scale={[0.095, 0.118, 0.11]} castShadow><sphereGeometry args={[1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52]} /><Mat colour={hairColor} rough={0.85} /></mesh>
            <Blob at={[0, 0.0, -0.085]} size={[0.1, 0.15, 0.03]} colour={hairColor} rough={0.85} />
            {[-0.095, -0.07, -0.045, -0.02, 0.02, 0.045, 0.07, 0.095].map((x, k) => (
              <group key={x} position={[x, 0.07, -0.06 - Math.abs(x) * 0.2]} rotation={[0.05, 0, x * -0.6]}>
                <Limb at={[0, -0.14, 0]} top={0.016} bottom={0.01} length={0.3 + (k % 3) * 0.05} colour={hairColor} rough={0.85} />
                <Blob at={[0, -0.3 - (k % 3) * 0.05, 0]} size={[0.013, 0.02, 0.013]} colour={hairColor} rough={0.85} />
              </group>
            ))}
          </>}
          {hair === "wrap" && <>
            <mesh position={[0, 0.098, -0.01]} scale={[0.094, 0.116, 0.108]} castShadow><sphereGeometry args={[1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5]} /><Mat colour={outfit} rough={0.85} /></mesh>
            <Blob at={[0.02, 0.205, 0.012]} size={[0.115, 0.055, 0.1]} colour={outfit} rough={0.85} rot={[0, 0, 0.2]} />
            <Blob at={[-0.045, 0.235, 0.0]} size={[0.075, 0.05, 0.075]} colour={outfit} rough={0.85} rot={[0, 0, -0.3]} />
            <Blob at={[0.06, 0.24, 0.015]} size={[0.06, 0.045, 0.06]} colour={outfit} rough={0.85} />
          </>}
          {accessory === "fila" && <>
            {/* A soft cap worn folded over to one side. */}
            <mesh position={[0, 0.125, -0.005]} scale={[0.1, 0.09, 0.112]} castShadow><sphereGeometry args={[1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5]} /><Mat colour={outfit} rough={0.9} /></mesh>
            <Blob at={[0.06, 0.2, 0]} size={[0.07, 0.04, 0.09]} colour={outfit} rough={0.9} rot={[0, 0, -0.6]} />
          </>}
          {accessory === "cap" && <>
            <mesh position={[0, 0.105, -0.005]} scale={[0.096, 0.104, 0.11]} castShadow><sphereGeometry args={[1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5]} /><Mat colour="#222831" rough={0.85} /></mesh>
            <mesh position={[0, 0.118, 0.108]} rotation={[0.12, 0, 0]}><boxGeometry args={[0.16, 0.009, 0.095]} /><Mat colour="#222831" rough={0.85} /></mesh>
          </>}
        </group>
      </group>
    </group>
  );
}
