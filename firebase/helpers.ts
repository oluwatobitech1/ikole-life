import { readFileSync } from "node:fs";
import { initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, serverTimestamp, setDoc, Timestamp, writeBatch, type Firestore } from "firebase/firestore";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");
export const testEnv = () => initializeTestEnvironment({
  projectId: "demo-ikole-life",
  firestore: { rules: read("./firestore.rules") },
  storage: { rules: read("./storage.rules") },
});

export const dbFor = (env: RulesTestEnvironment, uid?: string, claims: Record<string, unknown> = {}) =>
  (uid ? env.authenticatedContext(uid, { email_verified: true, ...claims }) : env.unauthenticatedContext()).firestore() as unknown as Firestore;

export const profile = (name = "Test User", username = "testuser") => ({ displayName: name, username, bio: "", avatar: { skin: "#6f4320", hair: "short", hairColor: "#17120f", outfit: "#26347a", outfitStyle: "tee", accessory: "none" }, updatedAt: serverTimestamp() });

/** Write fixtures with rules switched off. */
export const arrange = (env: RulesTestEnvironment, fn: (db: Firestore) => Promise<unknown>) =>
  env.withSecurityRulesDisabled(async (ctx) => { await fn(ctx.firestore() as unknown as Firestore); });

export const members = (env: RulesTestEnvironment, ...uids: string[]) => arrange(env, async (db) => {
  for (const uid of uids) {
    await setDoc(doc(db, "users", uid, "private", "account"), account());
    await setDoc(doc(db, "profiles", uid), profile(`Test ${uid}`, `user_${uid}`));
    await setDoc(doc(db, "usernames", `user_${uid}`), { uid, createdAt: serverTimestamp() });
  }
});

export const befriend = (env: RulesTestEnvironment, a: string, b: string) =>
  arrange(env, (db) => setDoc(doc(db, "friendships", `${a}_${b}`), { members: [a, b], createdAt: serverTimestamp() }));

export const account = (born = "1995-04-02") => ({ birthDate: Timestamp.fromDate(new Date(`${born}T00:00:00Z`)), termsAcceptedAt: serverTimestamp(), policyVersion: "2026-12-draft" });

/** The same three writes the onboarding screen makes. */
export function createAccount(db: Firestore, uid: string, { born, username = "ade_one", owner = uid }: { born?: string; username?: string; owner?: string } = {}) {
  const batch = writeBatch(db);
  batch.set(doc(db, "users", uid, "private", "account"), account(born));
  batch.set(doc(db, "profiles", uid), profile("Test User", username));
  batch.set(doc(db, "usernames", username), { uid: owner, createdAt: serverTimestamp() });
  return batch.commit();
}
