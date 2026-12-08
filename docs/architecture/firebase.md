# Firebase architecture

**Verification status:** the Firestore and Storage rules, their tests and the indexes have **never been executed**.
They have been read through by an independent reviewer. Run `pnpm test:rules` (or CI) before relying on them.

## Responsibilities
| Part | Does |
|---|---|
| Browser (`apps/web/src/lib`) | Auth, and Firestore reads and writes that the rules allow |
| `packages/server` | Admin SDK. Server code only; web lint forbids importing it |
| Cloud Functions | One callable, `moderate`, because it needs Admin powers and a tamper-proof record |
| Game server (not built) | Movement, presence, public chat; writes `savedProgress` and achievements |

Everything else is enforced by rules, so core features do not depend on Functions.

## Terms used below
- **Member:** verified email and an account record (written when onboarding completes, after the 18+ check).
- **Active:** a member with no current sanction. Staff also need a verified email.
- **Staff:** custom claim `role` of `moderator` or `admin`. **Pair ID:** two UIDs, sorted, joined by `_`.

## Data model
All times are Firestore timestamps set by the server where a client writes them. Types: `packages/shared/src/model.ts`.
`userProfiles` from the brief is the `profiles` collection; `users` holds private subcollections only.

| Path (ID) | Fields | Read | Write |
|---|---|---|---|
| `users/{uid}/private/account` | birthDate, termsAcceptedAt: timestamp, policyVersion | owner | owner, create once, 18+ only |
| `usernames/{username}` | uid, createdAt | verified users, by name only | owner, once, with onboarding |
| `users/{uid}/blocks/{otherUid}` | createdAt | owner | owner |
| `users/{uid}/achievements/{achievementId}` | awardedAt | owner | server |
| `profiles/{uid}` | username (fixed), displayName 2-30, bio 0-160, avatar {skin, hair, hairColor, outfit}, updatedAt | owner, staff; active members if allowed (below); no listing | owner, unless sanctioned |
| `userPreferences/{uid}` | profileVisibility `members`/`friends`, allowFriendRequests, lowGraphics: bool, updatedAt | owner | owner |
| `friendRequests/{fromUid_toUid}` | fromUid, toUid, createdAt | the two people | sender creates; either deletes |
| `friendships/{pairId}` | members[2], createdAt | the two people | recipient creates by accepting; either deletes |
| `conversations/{pairId}` | members[2], createdAt, lastMessageAt, lastMessageId | the two people | together with a new message |
| `conversations/{pairId}/messages/{autoId}` | senderUid, text 1-1000, createdAt | the two people (not staff) | friends, not blocked; no edit or delete |
| `events/{eventId}` | title 3-80, description 0-2000, area 1-80, startsAt, endsAt, status `draft`/`published`/`cancelled`, createdBy, updatedAt | active (not drafts), staff | admin; no delete |
| `events/{eventId}/rsvps/{uid}` | status `going`/`interested`, updatedAt | owner, staff | owner |
| `reports/{reportId}` | reporterUid, targetUid, reason, details 0-1000, status, createdAt, evidence? {conversationId, messageId, text} | staff | member creates; function resolves |
| `moderationActions/{autoId}` | moderatorUid, targetUid, action, reason, reportId?, until?, createdAt | staff | function only |
| `sanctions/{uid}` | type `suspend`/`ban`, until?, updatedAt | owner, staff | function only |
| `savedProgress/{uid}` | area, x, y, z, updatedAt | owner | server |

A profile is visible to an active member, unless either has blocked the other, when its owner chose `members`,
they are friends, or the owner has sent the viewer a friend request. With no preferences saved, it is friends only.

## Queries, indexes and limits
List queries must set a limit of 50 or less; `fetchPage` pages by cursor (default 20).

| Query | Index (`firebase/firestore.indexes.json`) |
|---|---|
| Incoming / outgoing requests | toUid or fromUid, createdAt desc |
| My friends | members contains, createdAt desc |
| Inbox | members contains, lastMessageAt desc |
| Messages | single field createdAt (automatic) |
| Upcoming events | status, startsAt |
| Report queue / reports about a user | status, createdAt / targetUid, createdAt desc |
| Moderation history | targetUid, createdAt desc |

No document holds a growing list: messages, blocks, RSVPs and records are one document each. There are no counters.

## Storage
| Path | Read | Write |
|---|---|---|
| `public/avatars/{uid}` | active members | server only |
| `public/events/{eventId}/cover` | active members | admin, JPEG/PNG/WebP under 5 MB |
| everything else | denied | denied |

Users cannot upload yet. An uploader can get a shareable link to their own file, so opening uploads needs a
server step that receives, checks and republishes images.

## Trade-offs and known gaps
- No rate limits: a modified client can send many messages, requests or reports. Add App Check enforcement now and server-side limits before public launch.
- Email verification is required, but throwaway addresses still allow fake accounts and ban evasion.
- Rules `get`/`exists` calls are billed reads and capped (10 per single request).
- A blocked person can infer the block from "permission denied".
- Role changes and bans can take up to about an hour to reach an existing ID token. Sanctions apply to member writes at once, because rules read them live.
- Sanctioned users keep read access to their existing messages and friend list, and can still delete requests, friendships and blocks.
- Messages cannot be deleted, so reports can be checked. This needs a retention policy and an account deletion process (Nigeria Data Protection Act 2023).
- Moderators see only the message a user reports, never the conversation.
- Event covers are readable by any member who knows the event ID, including drafts. Approved avatars ignore profile visibility.
- Pair IDs assume UIDs have no `_`. True for Firebase-generated UIDs; do not import custom UIDs containing it.
- A moderator can replace a permanent ban with a short suspension. Restrict this to admins if unwanted.
- Friend request creation reads 9 of the 10 documents a rule may access. Add no further lookup to it, and test the
  worst case (expired suspension, recipient with preferences) when the emulator can run.
- Display names may still contain invisible or right-to-left control characters if written by a modified client.

## Tests
See `docs/operations/firebase-setup.md`. Rules, indexes and Storage have not been run.
