# 3D town of Ikole (prototype)

Route `/world`, behind the access gate. The page shows controls and a quality choice; the 3D code and model
load only after "Enter the world" (`next/dynamic`-style `import()` in `world/entrance.tsx`).

## Pieces
| File | Job |
|---|---|
| `packages/shared/src/kinds.ts` | The kinds of thing that can be placed and the size of each one's solid part |
| `packages/shared/src/town.ts` | The town layout: roads, named places and every building, generated the same way every time from a fixed seed |
| `packages/shared/src/world.ts` | Collision grid, `step()` movement and the playable bounds. No 3D code, so the multiplayer server can run the same step |
| `world/roads.ts` | Turns the road list into one flat mesh |
| `world/kit.ts` | Downloads the model with progress and a 20 s stall timeout, decodes Meshopt |
| `world/scenery.tsx` | Lights, sky, ground, instanced models |
| `world/player.tsx`, `input.ts`, `joystick.tsx`, `camera.ts` | Character, keyboard, touch pad, drag-to-look, camera that pulls in before buildings (it can still show a wall close up) |
| `world/quality.ts` | Low, medium, high, and device detection |
| `world/world-app.tsx` | Canvas, loading, error and menu panels |

## The town layout
`town.ts` is built from screenshots of an online map supplied by the project owner (December 2026). It is a **layout guide only**: roads and
named places keep their real directions and order, at about one fifth of real size (1 map pixel = 1.2 m), so the town is roughly 940 m by 1000 m and
crossing it takes a few minutes. No map imagery is copied.

From the map: the main north-south road, the west road, the north road, the Itapaji-Ikole road, and the places the map names (Local Government Secretariat,
Medical Centre, Stadium, FFC Eatery, Odo Ara, and the university campus). **Invented**: every house and shop, the side streets, the market, the school,
church, mosque and the shop names, and all positions of those. They are marked "(placeholder)" where they are labelled. Nothing may imply endorsement by
any named institution. Replace invented parts as real references are verified (see `docs/product/assets.md`).

Houses and shops are placed along every road on both sides, in two rows, each with a different tint. A spot is used only if it is off the roads and at
least 3 m from its neighbours, so there is always room to walk between buildings. Place names float above their places as labels drawn on canvas.

## Size and safety
The playable area is a rectangle (`BOUNDS`), 940 m by 1000 m, edged with a line of trees; the player is also stopped at the edge. Every solid thing
(halls, houses, shops, kiosks, pavilion posts, trees, shrubs, benches, lamps, sign) has a collision footprint derived from the same list that draws it.
Colliders sit in a 16 m grid so a step only looks at what is nearby. Steps are split small, so fast movement and long frames can't pass through walls.
Tests walk into every solid thing from 16 directions, check that no building stands on a road, and check that over 99% of the open ground (on a 1 m grid
over the whole town) can be reached from the spawn point.

The sun, its shadow and the sky follow the player, so shadows stay sharp anywhere in town. Fog starts at 60 m and ends at 200 m. All buildings are drawn
as one instanced draw call per kind (about 1,000 houses); the model is 31 KB.

## Quality
Automatic picks low, medium or high from memory, cores, touch and Save-Data. Phones never start on high. In automatic mode the
renderer steps down when the frame rate drops. Low: no shadows, no sky, no grass, pixel ratio 1, cheap materials. Antialiasing is decided when the world opens
(off if low then) and does not change until the next visit. Automatic mode ignores the first 4 seconds and steps down at most once every 6; it never steps up and does not remember. Choice is remembered in this browser.

## Failure states
No WebGL 2: explained, with a way back. Model download fails or stalls: retry. GPU context lost or render error: restart or lower quality.
While the world is open the rest of the page is made inert and scrolling is locked.

## Not done
Not tested on a real phone or screen reader. No frame-rate measurement (headless software rendering only).
Buildings cannot be entered yet: no interiors, rooms, doors or shop counters. Not multiplayer: no other players, chat or saved position. Touch control feel is unverified on real touchscreens.
Keyboard users can walk, but a screen reader user gets only the canvas label.

## Avatar and controls (Prompt 6)

**Avatar.** A character is six choices from fixed lists in `packages/shared/src/index.ts` (`AVATAR_OPTIONS`): skin tone, hair style, hair colour, outfit colour, outfit style and accessory. Values are never file paths or URLs; the app maps them to built-in shapes (`world/figure.tsx` in 3D, `components/avatar.tsx` in 2D). The same lists are checked in the client form, the zod schema and `firebase/firestore.rules` (`validProfile`), and a unit test fails if the rules file stops listing them. Profiles saved before outfit style and accessories existed load with defaults. Saving goes to the user's own `profiles/{uid}` document only.

**Movement.** `packages/shared/src/world.ts` `step()` does walking, running, collision and boundaries, so a future server can reuse it. Keyboard: WASD or arrows, Shift to run, Q/E turn the camera, R puts it behind the player, Esc opens the menu. Mouse: drag to look, wheel to zoom. Touch: round pad (push to the edge to run) and drag anywhere else to look; the page does not scroll in the world.

**Animation.** `controls-settings.ts` eases `move` and `run` weights; `pose()` turns them into leg, arm, lean, bob and breathing, so idle, walk and run blend without snapping.

**Comfort.** The camera follows with smoothing (Steady camera, on by default), eases in and out near walls, never rolls, and R recentres slowly (slower still with `prefers-reduced-motion`). Settings (turn speed 0.4 to 2x, invert Y, steady camera, pad side) live in `localStorage` under `ikole:controls` and are validated on load. A short tutorial runs on first visit (`ikole:tutorial`); replay it from the in-world menu or Settings.

**Not yet done.** Arrow-key camera turning, a gamepad, and a non-touch alternative to the pad for screen-reader users.
