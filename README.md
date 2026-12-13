# Ikole 3D – Explore Ikole-Ekiti

An open 3D world of Ikole-Ekiti in the browser. You can:
- walk, run, sprint, crouch, jump, climb low walls, sit on benches and go into buildings;
- drive cars, SUVs, taxis, vans, buses, lorries, motorcycles, a patrol car and an ambulance, through AI traffic and townspeople;
- look up streets from the Ikole-Ekiti Street & Road Directory and follow a route to them;
- collect tokens, earn achievements, take on challenges, dress your character;
- explore with friends on a shared multiplayer server.

(The project was previously called Ikole Life; the account, legal and onboarding pages still use that name.)

**This is a game map, not a survey.** Main roads were traced from screenshots of an online map at about one fifth of real
size. Buildings and interiors are placeholders. Street names come from a preliminary directory: most are placed on game streets
at provisional positions, some are not placed yet, and none are verified. The game always says which. See
`docs/product/street-database.md`.

## Play
Open the site, pick a character, choose a mode and press Start. The modes are:
- Free Explore
- Drive
- Street Discovery
- Walk
- Navigation
- Challenge
- Multiplayer

| Computer | Phone or tablet |
|---|---|
| W A S D / arrows: walk or drive · Shift (hold): run, then sprint · Alt: walk slowly · Z: crouch | Left pad: walk or steer |
| Space: jump or climb; handbrake when driving | RUN, JUMP, CROUCH, EMOTE, GAS, BRAKE/REV, HANDBRAKE, HORN buttons |
| E or F: get in or out, go into a building, sit down · H: horn · Q: siren | Drag anywhere else: look around |
| C: next camera (third person, shoulder, first person; in a vehicle: chase, driver's view, cinematic) | Buttons along the top for search, map, camera, sound, full screen, journal, emotes, pause |
| 1–8 or B: emotes · J / I: journal, inventory · T: chat in multiplayer | |
| Mouse: look (click the view first) · wheel: zoom · R: camera behind you · M: map · N: search · Esc or P: pause | |

## Put it online (GitHub + Vercel)
1. Create a GitHub repository (for example `ikole-3d`). Upload the contents of this folder, not the folder itself.
2. In Vercel: **Add New → Project**, import the repository.
3. Set **Root Directory** to `apps/web`. Leave the other settings as Vercel detects them (Next.js, pnpm).
4. Click **Deploy**. The game works without any environment variables.
   - Sign-in and profiles need the Firebase variables described in `docs/operations/firebase-setup.md`. Nothing in the 3D world uses them.

**Multiplayer is optional and needs one more step.** Vercel can't host the multiplayer server, because it doesn't keep WebSocket connections open.
- Host the server elsewhere (Render, Railway or Fly.io) and set `NEXT_PUBLIC_REALTIME_URL` in Vercel. Step by step: `packages/realtime/README.md`.
- Until you do, the Multiplayer screen says plainly that no server is set up. Nothing is faked.

## Develop
`pnpm install`, then `pnpm dev` and open http://localhost:3000.
- **Multiplayer locally:** `pnpm --filter @ikole/realtime start`, then `NEXT_PUBLIC_REALTIME_URL=ws://localhost:8787 pnpm dev`.
- **Checks:** `pnpm typecheck`, `pnpm test`, `pnpm --filter web build`.
- **Firebase rule tests:** `pnpm test:rules` (needs Node 24.12+ and Java 21).
- **Regenerate the 3D model kit:** `pnpm assets`.

## Where things are
- **3D world, HUD and menus:** `apps/web/src/world`. See `docs/architecture/world.md`.
- **Game logic:** `packages/shared/src`. This covers the town layout, roads, movement, vehicles, traffic, people, interiors, progress and the multiplayer protocol. It is pure logic, unit-tested and shared by the browser and the server.
- **Multiplayer server:** `packages/realtime`. See `docs/architecture/multiplayer.md`.
- **Assets and licences:** `docs/product/assets.md`.

## Status (December 2026)
See the "Ultimate upgrade" section of `docs/architecture/world.md` for what was built, what was tested and what is not done.
In short, everything listed above works and was tested in a headless browser with software rendering, including two
players in a shared session.

Not done:
- verified street positions, real building models or scanned people;
- motion-captured animation (the animation is procedural);
- importing OpenStreetMap data;
- vehicle physics from a full physics engine (the physics is written in TypeScript in `packages/shared`);
- ambient traffic and townspeople shared between players (each player sees their own);
- testing on real phones and real graphics cards.
