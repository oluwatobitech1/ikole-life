// The Firestore data model. Described in docs/architecture/firebase.md.
import { z } from "zod";
import type { StoredProfile } from "./index";

/** Satisfied by both the web and Admin SDK Timestamp classes. */
export type Stamp = { toDate(): Date; toMillis(): number };

export const PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;
export const MAX_MESSAGE_LENGTH = 1000;

export type AccountDoc = { birthDate: Stamp; termsAcceptedAt: Stamp; policyVersion: string };
export type UsernameDoc = { uid: string; createdAt: Stamp };
export type ProfileDoc = StoredProfile & { updatedAt: Stamp };
export type PreferencesDoc = { profileVisibility: "members" | "friends"; allowFriendRequests: boolean; lowGraphics: boolean; updatedAt: Stamp };
export type BlockDoc = { createdAt: Stamp };
export type FriendRequestDoc = { fromUid: string; toUid: string; createdAt: Stamp };
export type FriendshipDoc = { members: [string, string]; createdAt: Stamp };
export type ConversationDoc = { members: [string, string]; createdAt: Stamp; lastMessageAt: Stamp; lastMessageId: string };
export type MessageDoc = { senderUid: string; text: string; createdAt: Stamp };
export type EventDoc = { title: string; description: string; area: string; startsAt: Stamp; endsAt: Stamp; status: "draft" | "published" | "cancelled"; createdBy: string; updatedAt: Stamp };
export type RsvpDoc = { status: "going" | "interested"; updatedAt: Stamp };

export const REPORT_REASONS = ["harassment", "hate", "sexual", "scam", "impersonation", "underage", "other"] as const;
export type ReportDoc = {
  reporterUid: string; targetUid: string; reason: (typeof REPORT_REASONS)[number]; details: string;
  status: "open" | "resolved" | "dismissed"; createdAt: Stamp;
  /** Present only for a reported direct message. The rules check it against the original. */
  evidence?: { conversationId: string; messageId: string; text: string };
};

export const MODERATION_ACTIONS = ["warn", "suspend", "ban", "lift", "dismiss"] as const;
export type ModerationActionDoc = { moderatorUid: string; targetUid: string; action: (typeof MODERATION_ACTIONS)[number]; reason: string; reportId: string | null; until: Stamp | null; createdAt: Stamp };
export type SanctionDoc = { type: "suspend" | "ban"; until: Stamp | null; updatedAt: Stamp };
export type SavedProgressDoc = { area: string; x: number; y: number; z: number; updatedAt: Stamp };
export type AchievementDoc = { awardedAt: Stamp };

const id = z.string().min(1).max(128).regex(/^[A-Za-z0-9-]+$/);

export const moderationRequestSchema = z.strictObject({
  targetUid: id,
  action: z.enum(MODERATION_ACTIONS),
  reason: z.string().trim().min(3).max(500),
  reportId: z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/).optional(),
  days: z.number().int().min(1).max(90).optional(),
}).refine((r) => (r.action === "suspend") === (r.days !== undefined), { path: ["days"], error: "Give a number of days for a suspension, and only then." })
  .refine((r) => r.action !== "dismiss" || r.reportId !== undefined, { path: ["reportId"], error: "Dismiss needs a report." });
export type ModerationRequest = z.infer<typeof moderationRequestSchema>;

/**
 * Two-person document ID: the UIDs in code-unit order joined by "_".
 * Relies on UIDs containing no "_", which holds for Firebase-generated UIDs.
 */
export function pairId(a: string, b: string): string {
  if (a === b || !a || !b || a.includes("_") || b.includes("_")) throw new Error("invalid-pair");
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}
export const pairMembers = (a: string, b: string) => pairId(a, b).split("_") as [string, string];
