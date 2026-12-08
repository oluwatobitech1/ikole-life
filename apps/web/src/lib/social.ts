// Multi-document writes that the rules expect to arrive together. No screens use these yet.
import { pairId, pairMembers } from "@ikole/shared";
import { collection, doc, getDoc, serverTimestamp, writeBatch } from "firebase/firestore";
import { firebase } from "./firebase";

export async function acceptFriendRequest(me: string, from: string): Promise<void> {
  const { db } = firebase();
  const batch = writeBatch(db);
  batch.set(doc(db, "friendships", pairId(me, from)), { members: pairMembers(me, from), createdAt: serverTimestamp() });
  batch.delete(doc(db, "friendRequests", `${from}_${me}`));
  await batch.commit();
}

/** Blocking also ends the friendship and removes requests in both directions. */
export async function blockUser(me: string, other: string): Promise<void> {
  const { db } = firebase();
  const batch = writeBatch(db);
  batch.set(doc(db, "users", me, "blocks", other), { createdAt: serverTimestamp() });
  batch.delete(doc(db, "friendships", pairId(me, other)));
  batch.delete(doc(db, "friendRequests", `${me}_${other}`));
  batch.delete(doc(db, "friendRequests", `${other}_${me}`));
  await batch.commit();
}

export async function sendMessage(me: string, other: string, text: string): Promise<void> {
  const { db } = firebase();
  const id = pairId(me, other);
  const conversation = doc(db, "conversations", id);
  const message = doc(collection(conversation, "messages"));
  const write = async (exists: boolean) => {
    const batch = writeBatch(db);
    const latest = { lastMessageAt: serverTimestamp(), lastMessageId: message.id };
    if (exists) batch.update(conversation, latest);
    else batch.set(conversation, { members: pairMembers(me, other), createdAt: serverTimestamp(), ...latest });
    batch.set(message, { senderUid: me, text: text.trim(), createdAt: serverTimestamp() });
    await batch.commit();
  };
  const existed = (await getDoc(conversation)).exists();
  try {
    await write(existed);
  } catch (error) {
    // Both people may send the first message at once: if it exists now, send as a follow-up.
    if (existed || !(await getDoc(conversation)).exists()) throw error;
    await write(true);
  }
}
