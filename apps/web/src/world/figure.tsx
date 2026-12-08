"use client";
/* eslint-disable react-hooks/immutability -- the figure hands its limb groups to the player through a ref so animation never re-renders. */
import type { RefObject } from "react";
import type { Group } from "three";
import type { Avatar } from "@ikole/shared";

/** Limb pivots the player animates. Index 0 is the left side of the screen, 1 the right. */
export type Rig = { legs: (Group | null)[]; shins: (Group | null)[]; arms: (Group | null)[]; forearms: (Group | null)[]; body: Group | null };
export const newRig = (): Rig => ({ legs: [], shins: [], arms: [], forearms: [], body: null });

const TROUSERS = "#33363b";
const SHOES = "#f2f0ea";
const SOLES = "#1c1e22";

/**
 * Stylised character built from simple rounded shapes, coloured from the avatar's listed choices.
 * Only fixed shapes are drawn: no avatar value is ever used as a file path.
 * Every limb hangs from a pivot group, and the lower half (shin, forearm) hangs from a second pivot at the
 * knee or elbow, so rotating a group bends the limb at a real joint. The face looks along +z.
 *
 * Heights (metres): sole 0, knee 0.38, hip 0.74, shoulder 1.28, neck 1.42, head centre 1.58.
 */
export function Figure({ avatar, rig }: { avatar: Avatar; rig: RefObject<Rig> }) {
  const { skin, hair, hairColor, outfit, outfitStyle, accessory } = avatar;
  const tunic = outfitStyle === "tunic";
  return (
    <group ref={(g) => { rig.current.body = g; }}>
      {/* Legs: thigh, knee pivot, shin, then a shoe with a sole and a rounded toe. */}
      {[-0.12, 0.12].map((x, i) => (
        <group key={x} ref={(g) => { rig.current.legs[i] = g; }} position={[x, 0.74, 0]}>
          <mesh position={[0, -0.18, 0]} castShadow><capsuleGeometry args={[0.085, 0.2, 3, 8]} /><meshLambertMaterial color={TROUSERS} /></mesh>
          <group ref={(g) => { rig.current.shins[i] = g; }} position={[0, -0.36, 0]}>
            <mesh position={[0, -0.17, 0]} castShadow><capsuleGeometry args={[0.07, 0.17, 3, 8]} /><meshLambertMaterial color={TROUSERS} /></mesh>
            <mesh position={[0, -0.3, 0.05]} castShadow><capsuleGeometry args={[0.065, 0.12, 3, 8]} /><meshLambertMaterial color={SHOES} /></mesh>
            <mesh position={[0, -0.335, 0.03]}><boxGeometry args={[0.14, 0.03, 0.27]} /><meshLambertMaterial color={SOLES} /></mesh>
          </group>
        </group>
      ))}

      {/* Torso, neck and (for the long tunic) a skirt that hides the hips. */}
      <mesh position={[0, 1.02, 0]} castShadow><capsuleGeometry args={[0.25, 0.35, 3, 10]} /><meshLambertMaterial color={outfit} /></mesh>
      {tunic && <mesh position={[0, 0.58, 0]} castShadow><cylinderGeometry args={[0.3, 0.37, 0.55, 12]} /><meshLambertMaterial color={outfit} /></mesh>}
      <mesh position={[0, 1.42, 0]}><cylinderGeometry args={[0.075, 0.085, 0.14, 10]} /><meshLambertMaterial color={skin} /></mesh>
      {accessory === "scarf" && <mesh position={[0, 1.38, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.14, 0.055, 6, 14]} /><meshLambertMaterial color="#d99a2b" /></mesh>}

      {/* Arms: sleeve and upper arm, elbow pivot, forearm, then a hand with four fingers' worth of palm and a thumb. */}
      {[-0.32, 0.32].map((x, i) => (
        <group key={x} ref={(g) => { rig.current.arms[i] = g; }} position={[x, 1.28, 0]}>
          <mesh position={[0, -0.14, 0]} castShadow><capsuleGeometry args={[0.065, 0.14, 3, 8]} /><meshLambertMaterial color={skin} /></mesh>
          <mesh position={[0, -0.08, 0]} castShadow><cylinderGeometry args={[0.085, 0.09, 0.18, 10]} /><meshLambertMaterial color={outfit} /></mesh>
          <group ref={(g) => { rig.current.forearms[i] = g; }} position={[0, -0.28, 0]}>
            <mesh position={[0, -0.13, 0]} castShadow><capsuleGeometry args={[0.055, 0.14, 3, 8]} /><meshLambertMaterial color={skin} /></mesh>
            <mesh position={[0, -0.31, 0]} castShadow><boxGeometry args={[0.07, 0.1, 0.1]} /><meshLambertMaterial color={skin} /></mesh>
            <mesh position={[0, -0.37, 0]}><capsuleGeometry args={[0.032, 0.04, 2, 6]} /><meshLambertMaterial color={skin} /></mesh>
            <mesh position={[x < 0 ? 0.05 : -0.05, -0.3, 0.035]} rotation={[0.5, 0, x < 0 ? -0.4 : 0.4]}><capsuleGeometry args={[0.022, 0.05, 2, 6]} /><meshLambertMaterial color={skin} /></mesh>
          </group>
        </group>
      ))}

      {/* Head: face with eyes, nose and ears. */}
      <mesh position={[0, 1.58, 0]} castShadow><sphereGeometry args={[0.22, 16, 12]} /><meshLambertMaterial color={skin} /></mesh>
      {[-0.22, 0.22].map((x) => <mesh key={x} position={[x, 1.57, 0]}><sphereGeometry args={[0.045, 8, 6]} /><meshLambertMaterial color={skin} /></mesh>)}
      <mesh position={[0, 1.555, 0.215]}><sphereGeometry args={[0.03, 8, 6]} /><meshLambertMaterial color={skin} /></mesh>
      {[-0.08, 0.08].map((x) => (
        <group key={x}>
          <mesh position={[x, 1.6, 0.2]}><sphereGeometry args={[0.03, 8, 6]} /><meshBasicMaterial color="#ffffff" /></mesh>
          <mesh position={[x, 1.6, 0.227]}><sphereGeometry args={[0.016, 6, 6]} /><meshBasicMaterial color="#17120f" /></mesh>
        </group>
      ))}
      {accessory === "glasses" && [-0.08, 0.08].map((x) => <mesh key={x} position={[x, 1.6, 0.225]}><torusGeometry args={[0.05, 0.01, 5, 12]} /><meshBasicMaterial color="#222831" /></mesh>)}

      {hair === "afro" && <mesh position={[0, 1.7, -0.07]} castShadow><sphereGeometry args={[0.29, 12, 10]} /><meshLambertMaterial color={hairColor} /></mesh>}
      {(hair === "short" || hair === "braids") && <mesh position={[0, 1.62, -0.02]}><sphereGeometry args={[0.235, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42]} /><meshLambertMaterial color={hairColor} /></mesh>}
      {hair === "braids" && <mesh position={[0, 1.4, -0.17]} castShadow><boxGeometry args={[0.38, 0.45, 0.1]} /><meshLambertMaterial color={hairColor} /></mesh>}
      {hair === "wrap" && <mesh position={[0, 1.8, -0.03]} castShadow><cylinderGeometry args={[0.24, 0.2, 0.22, 12]} /><meshLambertMaterial color={outfit} /></mesh>}
      {accessory === "cap" && <>
        <mesh position={[0, 1.65, -0.01]}><sphereGeometry args={[0.24, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45]} /><meshLambertMaterial color="#222831" /></mesh>
        <mesh position={[0, 1.67, 0.2]}><boxGeometry args={[0.3, 0.02, 0.2]} /><meshLambertMaterial color="#222831" /></mesh>
      </>}
    </group>
  );
}
