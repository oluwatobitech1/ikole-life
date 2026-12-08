// Fills the LOCAL emulators with fictional data. Refuses to touch anything else.
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { POLICY_VERSION } from "../../shared/src/index";
import { pairMembers, pairId } from "../../shared/src/model";
import { admin } from "./admin";
import { SEED_PASSWORD, SEED_USERS } from "./seed-data";

const PROJECT = "demo-ikole-life";
// Set before the Admin SDK is first used, so it can only reach this machine.
process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";

async function main() {
  const { auth, db } = admin(PROJECT);
  const now = FieldValue.serverTimestamp();
  for (const u of SEED_USERS) {
    await auth.deleteUser(u.uid).catch(() => {});
    await auth.createUser({ uid: u.uid, email: u.email, password: SEED_PASSWORD, emailVerified: true, displayName: u.profile.displayName });
    if (u.role) await auth.setCustomUserClaims(u.uid, { role: u.role });
    await db.doc(`users/${u.uid}/private/account`).set({ birthDate: Timestamp.fromDate(new Date("1995-01-01")), termsAcceptedAt: now, policyVersion: POLICY_VERSION });
    await db.doc(`profiles/${u.uid}`).set({ ...u.profile, updatedAt: now });
    await db.doc(`usernames/${u.profile.username}`).set({ uid: u.uid, createdAt: now });
    await db.doc(`userPreferences/${u.uid}`).set({ profileVisibility: "members", allowFriendRequests: true, lowGraphics: false, updatedAt: now });
  }
  const pair = pairId("testada", "testbayo");
  const members = pairMembers("testada", "testbayo");
  await db.doc(`friendships/${pair}`).set({ members, createdAt: now });
  await db.doc(`conversations/${pair}`).set({ members, createdAt: now, lastMessageAt: now, lastMessageId: "hello" });
  await db.doc(`conversations/${pair}/messages/hello`).set({ senderUid: "testada", text: "This is a fictional test message.", createdAt: now });
  await db.doc("friendRequests/testchidi_testada").set({ fromUid: "testchidi", toUid: "testada", createdAt: now });
  const start = Date.now() + 7 * 86_400_000;
  await db.doc("events/test-meetup").set({
    title: "Test meet-up (fictional)", description: "Seed data. Not a real event.", area: "Imagined town square",
    startsAt: Timestamp.fromMillis(start), endsAt: Timestamp.fromMillis(start + 3_600_000), status: "published", createdBy: "testadmin", updatedAt: now,
  });
  console.log(`Seeded ${SEED_USERS.length} fictional users. Password for all: ${SEED_PASSWORD}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
