// Moves a character's limbs for walking, sitting and dancing. Shared by the player and the townspeople.
import { pose, type Emote } from "./controls-settings";
import type { Rig } from "./figure";

type Walk = ReturnType<typeof pose>;

/** Walking and running: opposite arms and legs swing, knees and elbows bend. */
export function applyWalk(r: Rig, a: Walk): void {
  r.legs.forEach((leg, n) => { if (leg) { leg.rotation.x = a.leg * (n ? -1 : 1); leg.rotation.z = 0; } });
  r.arms.forEach((arm, n) => { if (arm) { arm.rotation.x = a.arm * (n ? -1 : 1); arm.rotation.z = 0; } });
  // Knees bend backwards and elbows forwards, so rotation.x is positive for one and negative for the other.
  r.shins.forEach((shin, n) => { if (shin) shin.rotation.x = a.knee[n] ?? 0; });
  r.forearms.forEach((fa) => { if (fa) fa.rotation.x = -a.elbow; });
  if (r.body) { r.body.rotation.order = "YXZ"; r.body.rotation.x = a.lean; r.body.rotation.y = 0; r.body.rotation.z = 0; r.body.position.y = a.bob; r.body.scale.y = 1 + a.breathe; }
}

/** A fixed pose from controls-settings (sitting) or a moving one (dancing). Left arm is index 0 and swings out to the left. */
export function applyEmote(r: Rig, e: Emote): void {
  r.legs.forEach((leg, n) => { if (leg) { leg.rotation.x = e.legs[n]; leg.rotation.z = 0; } });
  r.shins.forEach((shin, n) => { if (shin) shin.rotation.x = e.shins[n]; });
  r.arms.forEach((arm, n) => { if (arm) { arm.rotation.x = e.arms[n]; arm.rotation.z = (n ? 1 : -1) * e.spread; } });
  r.forearms.forEach((fa) => { if (fa) fa.rotation.x = -e.elbow; });
  if (r.body) { r.body.rotation.order = "YXZ"; r.body.rotation.x = e.lean; r.body.rotation.y = e.twist; r.body.rotation.z = e.sway; r.body.position.y = e.bodyY; r.body.scale.y = 1; }
}
