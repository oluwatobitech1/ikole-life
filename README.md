# Ikole Life

*Your Town. Your People. Your World.* A browser-based virtual world inspired by Ikole-Ekiti. Early development.

## Run and set up
- Local emulators, a real Firebase project, App Check and staff roles: `docs/operations/firebase-setup.md`
- Data model, security rules and trade-offs: `docs/architecture/firebase.md`
- Frontend: `docs/architecture/frontend.md`
- Authentication and onboarding: `docs/architecture/authentication.md`
- 3D starter area and asset register: `docs/architecture/world.md`, `docs/product/assets.md`

Checks: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:rules` (Node 24.12+, Java 21), `pnpm build`.

On Vercel, set the project root directory to `apps/web` and add the variables from `.env.example`.

## Status
Frontend, Firebase foundation, authentication and onboarding. The security rules have not yet been run. Friends, messages, events, reporting
and moderation have no screens yet. A single-player placeholder 3D town laid out from a map exists (about 1 km across; buildings cannot be entered yet). The multiplayer server is not built.
