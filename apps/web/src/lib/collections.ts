// Typed references and the paginated queries the indexes are built for.
import type { ConversationDoc, EventDoc, FriendRequestDoc, FriendshipDoc, MessageDoc } from "@ikole/shared";
import { MAX_PAGE_SIZE, PAGE_SIZE } from "@ikole/shared";
import {
  collection, getDocs, limit, orderBy, query, startAfter, Timestamp, where,
  type CollectionReference, type DocumentData, type Query, type QueryDocumentSnapshot,
} from "firebase/firestore";
import { firebase } from "./firebase";

// A type label only: documents are protected and validated by Security Rules.
const typed = <T extends DocumentData>(path: string, ...rest: string[]) => collection(firebase().db, path, ...rest) as CollectionReference<T, T>;

export const cols = {
  friendRequests: () => typed<FriendRequestDoc>("friendRequests"),
  friendships: () => typed<FriendshipDoc>("friendships"),
  conversations: () => typed<ConversationDoc>("conversations"),
  messages: (conversationId: string) => typed<MessageDoc>("conversations", conversationId, "messages"),
  events: () => typed<EventDoc>("events"),
};

export const queries = {
  incomingRequests: (uid: string) => query(cols.friendRequests(), where("toUid", "==", uid), orderBy("createdAt", "desc")),
  outgoingRequests: (uid: string) => query(cols.friendRequests(), where("fromUid", "==", uid), orderBy("createdAt", "desc")),
  friends: (uid: string) => query(cols.friendships(), where("members", "array-contains", uid), orderBy("createdAt", "desc")),
  inbox: (uid: string) => query(cols.conversations(), where("members", "array-contains", uid), orderBy("lastMessageAt", "desc")),
  messages: (conversationId: string) => query(cols.messages(conversationId), orderBy("createdAt", "desc")),
  upcomingEvents: (now = new Date()) => query(cols.events(), where("status", "==", "published"), where("startsAt", ">=", Timestamp.fromDate(now)), orderBy("startsAt", "asc")),
};

export type PageResult<T extends DocumentData> = { items: (T & { id: string })[]; next: QueryDocumentSnapshot<T, T> | null };

/** Cursor pagination. The size is capped here and again by the rules. */
export async function fetchPage<T extends DocumentData>(base: Query<T, T>, after: QueryDocumentSnapshot<T, T> | null = null, size = PAGE_SIZE): Promise<PageResult<T>> {
  const capped = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
  const snap = await getDocs(query(base, ...(after ? [startAfter(after)] : []), limit(capped)));
  return {
    items: snap.docs.map((d) => ({ ...d.data(), id: d.id })),
    next: snap.docs.length === capped ? snap.docs[snap.docs.length - 1] : null,
  };
}
