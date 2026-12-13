# Ikole 3D – Explore Ikole-Ekiti

An open 3D world of Ikole-Ekiti in the browser: walk, run and jump, drive saloon cars, SUVs, buses, lorries and motorcycles,
look up streets from the Ikole-Ekiti Street & Road Directory, and follow a route to them. (The project was previously called
Ikole Life; the account, legal and onboarding pages still use that name.)

**This is a game map, not a survey.** Main roads were traced from screenshots of an online map at about one fifth of real
size. Buildings are placeholders. Street names come from a preliminary directory: most are placed on game streets at
provisional positions, some are not placed yet, and none are verified. See `docs/product/street-database.md`.

## Play
Open the site, pick a character, choose a mode (Free Explore, Drive, Street Discovery, Walk, Navigation) and press Start.

| Computer | Phone or tablet |
|---|---|
| W A S D / arrows: walk or drive · Shift: run · Space: jump, or handbrake when driving | Left pad: walk or steer |
| E or F: get in or out · H: horn · C: first / third person | RUN, JUMP, GAS, BRAKE/REV, HANDBRAKE, HORN buttons |
| Mouse: look (click the view first) · wheel: zoom · R: camera behind you | Drag anywhere else: look around |
| M: town map · N: search streets · Esc or P: pause · L: full screen | Buttons along the top for search, map, camera, sound, full screen, pause |

## Put it online (GitHub + Vercel)
1. Create a GitHub repository (for example `ikole-3d`) and upload the contents of this folder (not the folder itself).
2. In Vercel: **Add New → Project**, import the repository.
3. Set **Root Directory** to `apps/web`. Leave the other settings as Vercel detects them (Next.js, pnpm).
4. Click **Deploy**. The game works without any environment variables. Sign-in and profiles need the Firebase variables
   described in `docs/operations/firebase-setup.md`, but nothing in the 3D world uses them.

## Develop
`pnpm install`, then `pnpm dev` and open http://localhost:3000.
Checks: `pnpm typecheck`, `pnpm test`, `pnpm --filter web build`. Firebase rule tests: `pnpm test:rules` (Node 24.12+, Java 21).

## Where things are
- 3D world and HUD: `apps/web/src/world` (see `docs/architecture/world.md`)
- Town layout, roads, vehicles, traffic, people, street database: `packages/shared/src` (pure logic, unit-tested)
- Assets and licences: `docs/product/assets.md`
- Unfinished building interiors set aside from an earlier refactor: `archive/unfinished-interiors`

## Status (December 2026)
Working: the 3D town, walking/running/jumping with stamina, five vehicle types with physics and collisions, getting in and out,
chase and first-person cameras, AI traffic with traffic lights, pedestrians that wait for vehicles, street search and
navigation with minimap and full map, day/night cycle, rain, fog and clouds, street lamps and headlights, generated sound,
touch controls, and graphics levels. Not yet: verified street positions, real building models, enterable buildings,
multiplayer. Tested in a headless browser with software rendering, not yet on real phones.
