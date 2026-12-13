// Pure decision logic for moderation, kept apart from Firebase so it can be tested.
import type { ModerationRequest } from "../../../packages/shared/src/model";

export type Role = "admin" | "moderator" | undefined;
export const isStaffRole = (role: unknown) => role === "admin" || role === "moderator";
export class Refused extends Error {
  constructor(readonly code: "permission-denied" | "failed-precondition", message: string) { super(message); }
}

export function planModeration(input: { actorUid: string; actorRole: Role; targetRole: Role; request: ModerationRequest; now: Date }) {
  const { actorUid, actorRole, targetRole, request, now } = input;
  if (!isStaffRole(actorRole)) throw new Refused("permission-denied", "Moderators only.");
  if (request.targetUid === actorUid) throw new Refused("failed-precondition", "You cannot moderate yourself.");
  if (targetRole && actorRole !== "admin") throw new Refused("permission-denied", "Only an admin can act on staff.");

  const until = request.action === "suspend" ? new Date(now.getTime() + request.days! * 86_400_000) : null;
  const sanction =
    request.action === "ban" || request.action === "suspend" ? { set: { type: request.action, until } }
    : request.action === "lift" ? ("delete" as const)
    : null;
  return {
    until,
    sanction,
    /** true or false to disable or enable sign-in; null to leave it. */
    disableSignIn: request.action === "ban" ? true : request.action === "lift" || request.action === "suspend" ? false : null,
    reportStatus: request.reportId ? (request.action === "dismiss" ? ("dismissed" as const) : ("resolved" as const)) : null,
  };
}
