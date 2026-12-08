import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { deleteObject, getBytes, ref, uploadBytes, type FirebaseStorage } from "firebase/storage";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { arrange, members, testEnv } from "./helpers";

let env: RulesTestEnvironment;
const st = (uid?: string, claims?: Record<string, unknown>) => (uid ? env.authenticatedContext(uid, { email_verified: true, ...claims }) : env.unauthenticatedContext()).storage() as unknown as FirebaseStorage;
const put = (s: FirebaseStorage, path: string, size = 10, contentType = "image/png") => uploadBytes(ref(s, path), new Uint8Array(size), { contentType });
const AVATAR = "public/avatars/a";
const COVER = "public/events/e1/cover";

beforeAll(async () => { env = await testEnv(); });
beforeEach(async () => {
  await env.clearFirestore();
  await members(env, "a", "b");
  // clearStorage() does not recurse into folders, so reset the known paths by hand.
  await env.withSecurityRulesDisabled(async (ctx) => {
    const s = ctx.storage() as unknown as FirebaseStorage;
    await deleteObject(ref(s, COVER)).catch(() => {});
    await put(s, AVATAR);
  });
});
afterAll(async () => { await env?.cleanup(); });

describe("storage rules", () => {
  it("accepts no user uploads yet", async () => {
    await assertFails(put(st("a"), "pending/a/avatar"));
    await assertFails(put(st("a"), AVATAR));
  });
  it("shows approved avatars to members only", async () => {
    await assertSucceeds(getBytes(ref(st("b"), AVATAR)));
    await assertFails(getBytes(ref(st(), AVATAR)));
    await assertFails(getBytes(ref(st("noaccount"), AVATAR)));
    await assertFails(getBytes(ref(st("a", { email_verified: false }), AVATAR)));
  });
  it("applies sanctions until they expire", async () => {
    const sanction = (until: Date | null) => arrange(env, (d) => setDoc(doc(d, "sanctions", "b"), { type: until ? "suspend" : "ban", until, updatedAt: serverTimestamp() }));
    await sanction(null);
    await assertFails(getBytes(ref(st("b"), AVATAR)));
    await sanction(new Date(Date.now() - 1000));
    await assertSucceeds(getBytes(ref(st("b"), AVATAR)));
  });
  it("lets only admins add event covers, within type and size limits", async () => {
    const admin = st("x", { role: "admin" });
    await assertFails(put(st("a"), COVER));
    await assertFails(put(admin, COVER, 10, "image/svg+xml"));
    await assertFails(put(admin, COVER, 5 * 1024 * 1024));
    await assertSucceeds(put(admin, COVER));
  });
});
