import { DEFAULT_AVATAR, POLICY_VERSION, profileSchema, type Onboarding, type Profile, type StoredProfile } from "@ikole/shared";
import { doc, getDocFromServer, serverTimestamp, setDoc, Timestamp, writeBatch } from "firebase/firestore";
import { firebase } from "./firebase";

/** Fail instead of waiting for ever when the connection is down. */
function withTimeout<T>(work: Promise<T>, ms = 15000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/** Returns null when the signed-in person has not finished onboarding. */
export async function loadProfile(uid: string): Promise<StoredProfile | null> {
  const snap = await withTimeout(getDocFromServer(doc(firebase().db, "profiles", uid)));
  const data = snap.data();
  if (!data?.username) return null;
  const parsed = profileSchema.safeParse(data);
  const profile: Profile = parsed.success ? parsed.data : { displayName: String(data.displayName ?? ""), bio: "", avatar: DEFAULT_AVATAR };
  return { ...profile, username: String(data.username) };
}

export async function isUsernameFree(username: string): Promise<boolean> {
  return !(await withTimeout(getDocFromServer(doc(firebase().db, "usernames", username)))).exists();
}

/** Writes the private age record, the profile and the username claim together, or none of them. */
export async function completeOnboarding(uid: string, input: Onboarding): Promise<StoredProfile> {
  const { db } = firebase();
  const profile: StoredProfile = { displayName: input.displayName, username: input.username, bio: input.bio, avatar: input.avatar };
  const batch = writeBatch(db);
  batch.set(doc(db, "users", uid, "private", "account"), {
    birthDate: Timestamp.fromDate(new Date(`${input.birthDate}T00:00:00Z`)),
    termsAcceptedAt: serverTimestamp(),
    policyVersion: POLICY_VERSION,
  });
  batch.set(doc(db, "profiles", uid), { ...profile, updatedAt: serverTimestamp() });
  batch.set(doc(db, "usernames", input.username), { uid, createdAt: serverTimestamp() });
  await withTimeout(batch.commit());
  return profile;
}

export async function saveProfile(uid: string, profile: StoredProfile): Promise<void> {
  await withTimeout(setDoc(doc(firebase().db, "profiles", uid), { ...profile, updatedAt: serverTimestamp() }));
}
