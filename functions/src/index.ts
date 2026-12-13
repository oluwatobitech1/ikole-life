import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { admin } from "../../../packages/server/src/admin";
import { moderationRequestSchema } from "../../../packages/shared/src/model";
import { isStaffRole, planModeration, Refused, type Role } from "./plan";

const emulated = process.env.FUNCTIONS_EMULATOR === "true";

/**
 * The only writer of moderation records and sanctions. It needs a trusted server because it
 * disables sign-in, revokes sessions and keeps an audit trail that clients cannot edit.
 */
export const moderate = onCall(
  { region: process.env.FUNCTIONS_REGION || "europe-west1", enforceAppCheck: !emulated, maxInstances: 3 },
  async (call) => {
    if (!call.auth) throw new HttpsError("unauthenticated", "Sign in first.");
    const parsed = moderationRequestSchema.safeParse(call.data);
    if (!parsed.success) throw new HttpsError("invalid-argument", "Check the request fields.");
    const request = parsed.data;
    const { auth, db } = admin();

    // Read both accounts fresh, so a removed role or disabled moderator takes effect at once.
    const actor = await auth.getUser(call.auth.uid);
    if (actor.disabled) throw new HttpsError("permission-denied", "Account disabled.");
    if (!actor.emailVerified) throw new HttpsError("permission-denied", "Verify your email first.");
    // Refuse non-staff before looking up the target, so they cannot probe which accounts exist.
    if (!isStaffRole(actor.customClaims?.role)) throw new HttpsError("permission-denied", "Moderators only.");
    const target = await auth.getUser(request.targetUid).catch(() => null);
    if (!target) throw new HttpsError("not-found", "No such user.");

    let plan;
    try {
      plan = planModeration({
        actorUid: actor.uid, actorRole: actor.customClaims?.role as Role,
        targetRole: target.customClaims?.role as Role, request, now: new Date(),
      });
    } catch (e) {
      if (e instanceof Refused) throw new HttpsError(e.code, e.message);
      throw e;
    }

    const batch = db.batch();
    if (request.reportId) {
      const report = db.doc(`reports/${request.reportId}`);
      const snap = await report.get();
      if (snap.get("targetUid") !== request.targetUid) throw new HttpsError("failed-precondition", "The report is about someone else.");
      batch.update(report, { status: plan.reportStatus });
    }
    const until = plan.until ? Timestamp.fromDate(plan.until) : null;
    const action = db.collection("moderationActions").doc();
    batch.create(action, {
      moderatorUid: actor.uid, targetUid: request.targetUid, action: request.action, reason: request.reason,
      reportId: request.reportId ?? null, until, createdAt: FieldValue.serverTimestamp(),
    });
    const sanction = db.doc(`sanctions/${request.targetUid}`);
    if (plan.sanction === "delete") batch.delete(sanction);
    else if (plan.sanction) batch.set(sanction, { type: plan.sanction.set.type, until, updatedAt: FieldValue.serverTimestamp() });
    await batch.commit();

    // Done after the record is saved. If this fails the caller sees an error and can repeat the action.
    if (plan.disableSignIn !== null) await auth.updateUser(request.targetUid, { disabled: plan.disableSignIn });
    if (plan.disableSignIn) await auth.revokeRefreshTokens(request.targetUid);
    return { actionId: action.id };
  },
);
