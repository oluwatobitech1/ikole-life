import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch, type Firestore } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { account, arrange, befriend, createAccount, dbFor, members, profile, testEnv } from "./helpers";

let env: RulesTestEnvironment;
beforeAll(async () => { env = await testEnv(); });
beforeEach(async () => { await env.clearFirestore(); });
afterAll(async () => { await env?.cleanup(); });

const db = (uid?: string, claims?: Record<string, unknown>) => dbFor(env, uid, claims);
const mod = () => db("mod", { role: "moderator" });
const adm = () => db("adm", { role: "admin" });
const now = serverTimestamp;
const request = (d: Firestore, from: string, to: string) => setDoc(doc(d, "friendRequests", `${from}_${to}`), { fromUid: from, toUid: to, createdAt: now() });
const block = (by: string, who: string) => arrange(env, (d) => setDoc(doc(d, "users", by, "blocks", who), { createdAt: now() }));
const sanction = (uid: string, until: Timestamp | null = null) => arrange(env, (d) => setDoc(doc(d, "sanctions", uid), { type: until ? "suspend" : "ban", until, updatedAt: now() }));

function send(d: Firestore, from: string, messageId: string, fresh = true, text = "hello") {
  const batch = writeBatch(d);
  const c = doc(d, "conversations", "a_b");
  const latest = { lastMessageAt: now(), lastMessageId: messageId };
  if (fresh) batch.set(c, { members: ["a", "b"], createdAt: now(), ...latest });
  else batch.update(c, latest);
  batch.set(doc(c, "messages", messageId), { senderUid: from, text, createdAt: now() });
  return batch.commit();
}

describe("default deny", () => {
  it("refuses unknown collections, even for admins", async () => {
    await assertFails(setDoc(doc(adm(), "anything", "x"), { a: 1 }));
    await assertFails(getDoc(doc(db(), "anything", "x")));
  });
});

describe("onboarding", () => {
  it("lets a verified adult complete it", () => assertSucceeds(createAccount(db("a"), "a")));
  it("refuses unverified accounts", () => assertFails(createAccount(db("a", { email_verified: false }), "a")));
  it("refuses under-18s", () => assertFails(createAccount(db("a"), "a", { born: `${new Date().getUTCFullYear() - 10}-01-01` })));
  it("refuses creating someone else's account", () => assertFails(createAccount(db("b"), "a")));
  it("refuses a partial onboarding", async () => {
    await assertFails(setDoc(doc(db("a"), "profiles", "a"), profile()));
    await assertFails(setDoc(doc(db("a"), "users", "a", "private", "account"), account()));
    await assertFails(setDoc(doc(db("a"), "usernames", "grabbed"), { uid: "a", createdAt: now() }));
  });
  it("keeps usernames unique", async () => {
    await assertSucceeds(createAccount(db("a"), "a"));
    await assertFails(createAccount(db("b"), "b"));
    await assertSucceeds(createAccount(db("b"), "b", { username: "bayo_two" }));
  });
  it("refuses reserved, badly formed and borrowed usernames", async () => {
    for (const username of ["admin", "ab", "Upper", "has-dash"]) await assertFails(createAccount(db("a"), "a", { username }));
    await assertFails(createAccount(db("a"), "a", { owner: "b" }));
  });
  it("gives each account one username that it cannot change or release", async () => {
    await createAccount(db("a"), "a");
    await assertFails(setDoc(doc(db("a"), "usernames", "second_name"), { uid: "a", createdAt: now() }));
    await assertFails(setDoc(doc(db("a"), "profiles", "a"), profile("Test User", "second_name")));
    await assertFails(deleteDoc(doc(db("a"), "usernames", "ade_one")));
    await assertSucceeds(setDoc(doc(db("a"), "profiles", "a"), profile("New Name", "ade_one")));
  });
});

describe("accounts and profiles", () => {
  it("lets unverified owners read their records but change nothing", async () => {
    await members(env, "a", "b");
    await befriend(env, "a", "b");
    const unverified = db("a", { email_verified: false });
    await assertSucceeds(getDoc(doc(unverified, "profiles", "a")));
    await assertFails(getDoc(doc(unverified, "profiles", "b")));
    await assertFails(setDoc(doc(unverified, "profiles", "a"), profile("Changed", "user_a")));
    await assertFails(send(unverified, "a", "m1"));
  });
  it("accepts only listed avatar choices and never a path", async () => {
    await members(env, "a");
    const avatar = (over: object) => ({ ...profile("Test a", "user_a"), avatar: { ...profile().avatar, ...over } });
    const write = (over: object) => setDoc(doc(db("a"), "profiles", "a"), avatar(over));
    await assertSucceeds(write({ accessory: "glasses", outfitStyle: "tunic", hair: "bald", skin: "#e0b48a" }));
    for (const bad of [{ accessory: "../../models/secret.glb" }, { outfitStyle: "https://evil.test/x.glb" }, { skin: "#ffffff" }, { hair: "afro " }, { outfit: 7 }])
      await assertFails(write(bad));
    await assertFails(setDoc(doc(db("a"), "profiles", "a"), { ...profile("Test a", "user_a"), avatar: { ...profile().avatar, model: "/models/x.glb" } }));
    const { accessory: _omitted, ...incomplete } = profile().avatar;
    await assertFails(setDoc(doc(db("a"), "profiles", "a"), { ...profile("Test a", "user_a"), avatar: incomplete }));
    await assertFails(setDoc(doc(db("a"), "profiles", "a"), { ...profile("Test a", "user_a"), avatar: "short" }));
  });
  it("refuses role, moderation and verification fields on a profile", async () => {
    await members(env, "a");
    for (const extra of [{ role: "admin" }, { banned: false }, { verified: true }, { emailVerified: true }]) {
      await assertFails(setDoc(doc(db("a"), "profiles", "a"), { ...profile("Test a", "user_a"), ...extra }));
      await assertFails(updateDoc(doc(db("a"), "profiles", "a"), { ...extra, updatedAt: now() }));
    }
  });
  it("keeps the birth date private and unchangeable", async () => {
    await members(env, "a", "b");
    await assertFails(getDoc(doc(db("b"), "users", "a", "private", "account")));
    await assertFails(getDoc(doc(adm(), "users", "a", "private", "account")));
    await assertFails(updateDoc(doc(db("a"), "users", "a", "private", "account"), { birthDate: Timestamp.fromMillis(0) }));
  });
  it("refuses extra profile fields and other editors", async () => {
    await members(env, "a", "b");
    await assertFails(setDoc(doc(db("a"), "profiles", "a"), { ...profile("Test a", "user_a"), role: "admin" }));
    await assertFails(setDoc(doc(db("b"), "profiles", "a"), profile("Test a", "user_a")));
  });
  it("shows a profile to others only by preference or friendship", async () => {
    await members(env, "a", "b");
    await assertFails(getDoc(doc(db("b"), "profiles", "a")));
    await befriend(env, "a", "b");
    await assertSucceeds(getDoc(doc(db("b"), "profiles", "a")));
    await block("a", "b");
    await assertFails(getDoc(doc(db("b"), "profiles", "a")));
  });
  it("allows members when the owner opts in, but no listing", async () => {
    await members(env, "a", "b");
    await assertSucceeds(setDoc(doc(db("a"), "userPreferences", "a"), { profileVisibility: "members", allowFriendRequests: true, lowGraphics: false, updatedAt: now() }));
    await assertSucceeds(getDoc(doc(db("b"), "profiles", "a")));
    await assertFails(getDoc(doc(db(), "profiles", "a")));
    await assertFails(getDocs(query(collection(db("b"), "profiles"), limit(5))));
    await assertFails(getDoc(doc(db("b"), "userPreferences", "a")));
  });
});

describe("friends", () => {
  beforeEach(async () => { await members(env, "a", "b", "c"); });
  it("sends a request as yourself only", async () => {
    await assertFails(request(db("c"), "a", "b"));
    await assertSucceeds(request(db("a"), "a", "b"));
    await assertFails(request(db("b"), "b", "a"));
  });
  it("lets the recipient see who is asking, and blocking twice works", async () => {
    await request(db("a"), "a", "b");
    await assertSucceeds(getDoc(doc(db("b"), "profiles", "a")));
    await assertFails(getDoc(doc(db("c"), "profiles", "a")));
    await assertSucceeds(setDoc(doc(db("b"), "users", "b", "blocks", "a"), { createdAt: now() }));
    await assertSucceeds(setDoc(doc(db("b"), "users", "b", "blocks", "a"), { createdAt: now() }));
  });
  it("respects blocks", async () => {
    await block("b", "a");
    await assertFails(request(db("a"), "a", "b"));
  });
  it("creates a friendship only when the recipient accepts and consumes the request", async () => {
    await request(db("a"), "a", "b");
    const pair = { members: ["a", "b"], createdAt: now() };
    await assertFails(setDoc(doc(db("a"), "friendships", "a_b"), pair));
    await assertFails(setDoc(doc(db("b"), "friendships", "a_b"), pair));
    const d = db("b");
    const batch = writeBatch(d);
    batch.set(doc(d, "friendships", "a_b"), pair);
    batch.delete(doc(d, "friendRequests", "a_b"));
    await assertSucceeds(batch.commit());
    await assertFails(getDoc(doc(db("c"), "friendships", "a_b")));
  });
  it("lists only your own, with a limit", async () => {
    await befriend(env, "a", "b");
    const mine = (d: Firestore, uid: string, n: number) => getDocs(query(collection(d, "friendships"), where("members", "array-contains", uid), orderBy("createdAt", "desc"), limit(n)));
    await assertSucceeds(mine(db("a"), "a", 20));
    await assertFails(mine(db("a"), "a", 500));
    await assertFails(mine(db("c"), "a", 20));
  });
});

describe("direct messages", () => {
  beforeEach(async () => { await members(env, "a", "b", "c"); await befriend(env, "a", "b"); });
  it("lets friends start and continue a conversation", async () => {
    await assertSucceeds(send(db("a"), "a", "m1"));
    await assertSucceeds(send(db("b"), "b", "m2", false));
    await assertSucceeds(getDocs(query(collection(db("a"), "conversations", "a_b", "messages"), orderBy("createdAt", "desc"), limit(20))));
  });
  it("hides messages from outsiders and staff", async () => {
    await send(db("a"), "a", "m1");
    for (const d of [db("c"), mod(), adm(), db()]) await assertFails(getDoc(doc(d, "conversations", "a_b", "messages", "m1")));
  });
  it("refuses a message that does not move the conversation", async () => {
    await send(db("a"), "a", "m1");
    await assertFails(setDoc(doc(db("a"), "conversations", "a_b", "messages", "m2"), { senderUid: "a", text: "flood", createdAt: now() }));
  });
  it("refuses impersonation, long text and edits", async () => {
    await assertFails(send(db("a"), "b", "m1"));
    await assertFails(send(db("a"), "a", "m1", true, "x".repeat(1001)));
    await send(db("a"), "a", "m1");
    await assertFails(updateDoc(doc(db("a"), "conversations", "a_b", "messages", "m1"), { text: "changed" }));
    await assertFails(deleteDoc(doc(db("a"), "conversations", "a_b", "messages", "m1")));
  });
  it("refuses bumping a conversation without a new message", async () => {
    await send(db("a"), "a", "m1");
    await assertFails(updateDoc(doc(db("a"), "conversations", "a_b"), { lastMessageAt: now(), lastMessageId: "m1" }));
  });
  it("stops messages after a block, unfriending or a ban", async () => {
    await send(db("a"), "a", "m1");
    await block("b", "a");
    await assertFails(send(db("a"), "a", "m2", false));
    await arrange(env, (d) => deleteDoc(doc(d, "users", "b", "blocks", "a")));
    await sanction("a");
    await assertFails(send(db("a"), "a", "m3", false));
    await arrange(env, (d) => deleteDoc(doc(d, "sanctions", "a")));
    await assertSucceeds(send(db("a"), "a", "m3b", false));
    await arrange(env, (d) => deleteDoc(doc(d, "friendships", "a_b")));
    await assertFails(send(db("a"), "a", "m4", false));
  });
  it("allows messaging again once a suspension has ended", async () => {
    await sanction("a", Timestamp.fromMillis(Date.now() - 1000));
    await assertSucceeds(send(db("a"), "a", "m1"));
  });
});

describe("events", () => {
  const event = (status: string) => ({ title: "Test event", description: "", area: "Square", startsAt: Timestamp.fromMillis(Date.now() + 1e6), endsAt: Timestamp.fromMillis(Date.now() + 2e6), status, createdBy: "adm", updatedAt: now() });
  beforeEach(async () => { await members(env, "a"); });
  it("lets only admins publish", async () => {
    await assertFails(setDoc(doc(mod(), "events", "e1"), { ...event("published"), createdBy: "mod" }));
    await assertSucceeds(setDoc(doc(adm(), "events", "e1"), event("published")));
  });
  it("hides drafts and accepts an RSVP for published events only", async () => {
    await arrange(env, async (d) => { await setDoc(doc(d, "events", "draft"), event("draft")); await setDoc(doc(d, "events", "live"), event("published")); });
    await assertFails(getDoc(doc(db("a"), "events", "draft")));
    await assertSucceeds(getDocs(query(collection(db("a"), "events"), where("status", "==", "published"), where("startsAt", ">=", Timestamp.now()), orderBy("startsAt"), limit(20))));
    const rsvp = { status: "going", updatedAt: now() };
    await assertSucceeds(setDoc(doc(db("a"), "events", "live", "rsvps", "a"), rsvp));
    await assertFails(setDoc(doc(db("a"), "events", "draft", "rsvps", "a"), rsvp));
    await assertFails(setDoc(doc(db("a"), "events", "live", "rsvps", "b"), rsvp));
  });
});

describe("safety records", () => {
  const report = (extra: object = {}) => ({ reporterUid: "b", targetUid: "a", reason: "harassment", details: "", status: "open", createdAt: now(), ...extra });
  beforeEach(async () => { await members(env, "a", "b"); await befriend(env, "a", "b"); await send(db("a"), "a", "m1", true, "rude words"); });
  it("accepts a report that only staff can read", async () => {
    await assertSucceeds(setDoc(doc(db("b"), "reports", "r1"), report()));
    await assertFails(getDoc(doc(db("b"), "reports", "r1")));
    await assertFails(getDoc(doc(db("a"), "reports", "r1")));
    await assertSucceeds(getDoc(doc(mod(), "reports", "r1")));
  });
  it("refuses reports the moderate function could not act on", async () => {
    await assertFails(setDoc(doc(db("b"), "reports", "r.1"), report()));
    await assertFails(setDoc(doc(db("b"), "reports", "r2"), report({ targetUid: "nobody" })));
  });
  it("verifies reported message text", async () => {
    const evidence = (text: string) => ({ conversationId: "a_b", messageId: "m1", text });
    await assertFails(setDoc(doc(db("b"), "reports", "r1"), report({ evidence: evidence("invented") })));
    await assertSucceeds(setDoc(doc(db("b"), "reports", "r2"), report({ evidence: evidence("rude words") })));
  });
  it("lets no client write sanctions or the audit trail", async () => {
    for (const d of [db("a"), mod(), adm()]) {
      await assertFails(setDoc(doc(d, "sanctions", "b"), { type: "ban", until: null, updatedAt: now() }));
      await assertFails(setDoc(doc(d, "moderationActions", "x"), { action: "ban" }));
    }
  });
  it("lets no client award progress", async () => {
    await assertFails(setDoc(doc(db("a"), "users", "a", "achievements", "first"), { awardedAt: now() }));
    await assertFails(setDoc(doc(db("a"), "savedProgress", "a"), { area: "x", x: 0, y: 0, z: 0, updatedAt: now() }));
  });
});
