# Frontend: structure and status (5 December 2026)

## Layout
- `apps/web`: Next.js App Router. `src/app` pages, `src/components` UI, `src/lib` Firebase client and data access.
- `packages/shared`: validation schemas, avatar options, age and redirect checks.
- `firebase`: security rules, indexes and rule tests (see `firebase.md`).

The Firebase client lives in `apps/web/src/lib` until a second app needs it.

## Data
See `firebase.md` and `authentication.md`.

Signed-in pages are guarded in the browser. Security Rules are what protect data.

## Defaults awaiting owner confirmation
Minimum age 18 (self-declared); email and password; Google sign-in off until configured.

## Not built
3D world, multiplayer, chat and friends screens, events and moderation screens, uploads, account deletion and export, final legal text, component tests.

## Known issues
- `pnpm audit --prod` on 5 December 2026: 1 high and 1 low, including `@grpc/grpc-js` pulled in by the
  Firebase SDK (used by its Node build). Review when Firebase updates.
- Onboarding progress is kept only in the current tab.
