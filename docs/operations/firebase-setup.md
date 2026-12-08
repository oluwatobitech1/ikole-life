# Firebase setup

## Local emulators
Needs Node 22+ (**Node 24.12+ for `pnpm test:rules`**), pnpm 10, Java 21 and internet access on first run to download the emulators.

    pnpm install
    cp .env.example apps/web/.env.local     # then set NEXT_PUBLIC_USE_EMULATORS=true in it
    pnpm emulators                          # terminal 1: Auth, Firestore, Storage, Functions
    pnpm seed                               # terminal 2: fictional users
    pnpm dev                                #             http://localhost:3000

A new sign-up needs verifying: the emulator prints the verification link in terminal 1.

Seeded accounts (password `local-test-only-123`): `ada.test@`, `bayo.test@`, `chidi.test@`, `moderator.test@`,
`admin.test@` at `example.com`. The seed script only ever targets the local `demo-ikole-life` emulators.
To browse the data, set `emulators.ui.enabled` to `true` in `firebase.json`.

## Tests
| Command | Needs | Covers |
|---|---|---|
| `pnpm test` | nothing | validation, access states, moderation logic |
| `pnpm test:auth` | Auth emulator | registration, login, reset, disabled and deleted accounts |
| `pnpm test:rules` | Firestore and Storage emulators | access restrictions and onboarding writes |
| `pnpm test:e2e:auth` | Auth emulator, built site, Chromium | sign-up, verification, redirects, sessions, reset |
| `pnpm test:e2e` | all of the above plus Firestore | the same, plus onboarding end to end |

Browser tests need `NEXT_PUBLIC_USE_EMULATORS=true pnpm build` first, and `pnpm --filter web exec playwright install chromium` once.

## Real project (do this yourself)
Use separate development and production projects. Keep a list of project IDs, enabled services, billing status
and environments (no secrets).

1. Create the project; enable Email/Password and Google sign-in.
2. Create Firestore in production mode. **The region is permanent.**
3. Register a web app; copy its values into `apps/web/.env.local` (and your host's settings), `NEXT_PUBLIC_USE_EMULATORS=false`.
4. Deploy rules and indexes: `npx firebase deploy --only firestore --project PROJECT_ID`.
5. Add your site under Authentication, Authorised domains.

Needs the paid Blaze plan (set a budget alert first):

6. Enable Storage, then `npx firebase deploy --only storage --project PROJECT_ID`. Accept the prompt that lets Storage rules read Firestore.
7. Copy `apps/functions/.env.example` to `apps/functions/.env.PROJECT_ID`, set `FUNCTIONS_REGION` near your database,
   set `NEXT_PUBLIC_FUNCTIONS_REGION` to the same value, then `npx firebase deploy --only functions --project PROJECT_ID`.
   The default is `europe-west1`. Deployment from this pnpm workspace has not been tried.

## Authentication settings (Firebase Console)
Do these in each real project. None can be done from this repository.

1. **Sign-in method:** enable Email/Password. Leave "Email link" off.
2. **Settings > Authorised domains:** add your site's domain (and remove `localhost` from production). Without it,
   the verification email cannot return people to your site.
3. **Settings > User actions:** turn on email enumeration protection.
4. **Settings > Password policy:** require at least 8 characters, to match the sign-up form.
5. **Templates:** set the sender name and reply-to for verification and password reset, and send yourself both.
6. **Google (optional):** enable the provider and choose a support email, configure the consent screen, then set
   `NEXT_PUBLIC_ENABLE_GOOGLE_SIGNIN=true`, rebuild, and sign in and out with a real Google account on desktop and phone.
   Leave it unset until that works; the button stays hidden.
7. Deploy the rules (step 4 above). Onboarding fails without them.

To disable a person, use the `moderate` function or the Console; see `docs/architecture/authentication.md`.

## App Check
1. Create a reCAPTCHA Enterprise website key; register it under App Check for the web app.
2. Set `NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_KEY`. For local work against a real project, register a debug token and set
   `NEXT_PUBLIC_APPCHECK_DEBUG_TOKEN` (ignored in production builds).
3. Watch the App Check metrics, then turn on enforcement for Firestore, Storage and Authentication.
   `moderate` already requires App Check outside the emulator, so it will refuse calls until steps 1-2 are done.

## First admin
Sign up in the app, find your UID under Authentication, then with your own Google credentials
(`gcloud auth application-default login`):

    pnpm set-role PROJECT_ID UID admin

Do not download a service-account key for this.
