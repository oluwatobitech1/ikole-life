# Authentication and onboarding

## Access states
| State | Meaning | Allowed pages |
|---|---|---|
| signed out | no session | public pages; protected pages redirect to sign-in |
| unverified | email not verified | `/verify-email` |
| onboarding | verified, no profile | `/onboarding` |
| ready | onboarding complete | `/dashboard`, `/settings` (and the world, once built) |

`accessState` in `packages/shared` decides; `Gate` redirects. This only controls screens. Security Rules protect data:
unverified accounts can read their own records and cannot create profiles, use social features or act as staff.
A few harmless writes stay open to them: blocking, and withdrawing requests or friendships.
The future game server must apply the same checks (verified, onboarded, not sanctioned, not disabled) on join.

## Registration and onboarding
Sign-up takes email, password and an "18 or older" tick, and sends a verification email. After verification:
display name and username, date of birth and bio, avatar, then guidelines and privacy acceptance.
**Finish** writes three documents in one batch (account record, profile, username claim) or none.

- Usernames are unique because `usernames/{name}` can be created only once. 3 to 20 characters; some are reserved;
  they cannot be changed or released from the app. A verified user can check whether a name is taken, which also
  reveals that owner's UID.
- The date of birth is self-declared. The age check runs in the browser and again in the rules.
- The UID is the account identifier. Passwords are handled only by Firebase Authentication.
- Profiles accept only displayName, username, bio, avatar and updatedAt. Roles are token claims, sanctions are
  server-written, and verification comes from the token, so none can be set from a profile.

Validation happens in the browser (zod) and at the trusted boundary (Security Rules). No Cloud Function is needed,
so this works without the paid plan.

## Sessions, disabled and deleted accounts
Sessions persist in the browser (Firebase default). The app rechecks the account on load and when the tab
becomes visible. A disabled or deleted account is signed out. After a page load Firebase gives no reason, so the
message is "session ended"; signing in again shows "disabled". **An already issued ID token can still pass the rules
for up to an hour**; use a sanction (the `moderate` function) to block writes at once.

## Limits
- Sign-up says when an email already has an account. Reset and sign-in do not.
- An under-18 date leaves an email-only sign-in behind unless the person deletes it. Nothing cleans these up yet.
- Profiles saved by the previous build have no username and cannot complete onboarding. Delete such test users.
- No self-service account deletion or email change for completed accounts yet.
- A suspended person is not told so: saving shows "You don't have permission". Add a message with the moderation screens.
