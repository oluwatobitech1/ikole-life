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

## Not done (first prototype; see the later sections for what has changed since)
Not tested on a real phone or screen reader. Frame rates measured only with software rendering. Touch control feel is unverified on real touchscreens.
Keyboard users can walk, but a screen reader user gets only the canvas label.

## Avatar and controls (Prompt 6)

**Avatar.** A character is six choices from fixed lists in `packages/shared/src/index.ts` (`AVATAR_OPTIONS`): skin tone, hair style, hair colour, outfit colour, outfit style and accessory. Values are never file paths or URLs; the app maps them to built-in shapes (`world/figure.tsx` in 3D, `components/avatar.tsx` in 2D). The same lists are checked in the client form, the zod schema and `firebase/firestore.rules` (`validProfile`), and a unit test fails if the rules file stops listing them. Profiles saved before outfit style and accessories existed load with defaults. Saving goes to the user's own `profiles/{uid}` document only.

**Movement.** `packages/shared/src/world.ts` `step()` does walking, running, collision and boundaries, so a future server can reuse it. Keyboard: WASD or arrows, Shift to run, Q/E turn the camera, R puts it behind the player, Esc opens the menu. Mouse: drag to look, wheel to zoom. Touch: round pad (push to the edge to run) and drag anywhere else to look; the page does not scroll in the world.

**Animation.** `controls-settings.ts` eases `move` and `run` weights; `pose()` turns them into leg, arm, lean, bob and breathing, so idle, walk and run blend without snapping.

**Comfort.** The camera follows with smoothing (Steady camera, on by default), eases in and out near walls, never rolls, and R recentres slowly (slower still with `prefers-reduced-motion`). Settings (turn speed 0.4 to 2x, invert Y, steady camera, pad side) live in `localStorage` under `ikole:controls` and are validated on load. A short tutorial runs on first visit (`ikole:tutorial`); replay it from the in-world menu or Settings.

**Not yet done.** Arrow-key camera turning, a gamepad, and a non-touch alternative to the pad for screen-reader users.

## Ikole 3D upgrade (December 2026)

The build was broken by a half-finished refactor (interiors, an older car model). Those files were set aside, the interiors
were later rebuilt in the live code, and the leftovers were deleted. Everything below builds and is covered by `pnpm test`.

### Pieces added
| File | Job |
|---|---|
| `packages/shared/src/streets.ts` | Street database: every road and every directory name, with neighbourhood, geometry, connections, nearby landmarks and verification status. `streetAt()` for the HUD, `searchStreets()` for search |
| `packages/shared/src/vehicles.ts` | Five vehicle types; bicycle-model steering (turning circle from wheelbase), eased wheel, pedals, handbrake, collisions along the whole body, exit points |
| `packages/shared/src/traffic.ts` | Mixed traffic; stops at lights, keeps gaps sized to vehicle length, stops for the player, the player's vehicle and people |
| `world/player.tsx` | Walk, run (stamina), jump, enter and exit with a short walk to the door, driving, cameras (third person, first person, chase, driver's seat) with smooth transitions |
| `world/vehicle-models.tsx` | Original vehicle models from extruded side profiles; wheel spin and steer, spring suspension (pitch and roll), motorcycle lean, brake lights |
| `world/atmosphere.tsx` | Day/night (sun and moon), sky, stars, fog, clouds, rain, street lamps with a small pool of real lights, the headlight beam |
| `world/streetscape.tsx` | Tarmac and laterite roads that darken and shine when wet, pavements, centre and edge lines, zebra crossings, stop signs and street-name signs |
| `world/people.tsx` | Townspeople on pavements; they stop and wait when a vehicle comes at them, and are solid to vehicles |
| `world/hud.tsx`, `minimap.tsx`, `search-panel.tsx`, `pause-menu.tsx`, `title-screen.tsx`, `touch-controls.tsx` | HUD, minimap and town map, Street Discovery, pause menu (modes, time and weather, sound, controls, graphics, keys), title screen with modes, touch pedals |
| `world/env.ts`, `live.ts`, `audio.ts` | Time and weather state, what the HUD reads from the game loop, generated sound (engines per vehicle type, horn, skids, impacts, doors, rain, wind, birds, crickets, traffic hum) |

### Performance choices
Buildings stay one instanced draw call per kind. Vehicles and street-name signs beyond about 110–175 m are not drawn;
people are drawn only within 85 m, and how many depends on quality. Street lamps are one instanced mesh; only 4 (medium)
or 6 (high) real lights move to the lamps nearest the player, and lights are never added or removed at run time (that
would recompile every material). One headlight beam follows the driven vehicle instead of one per vehicle. Rain is one
instanced mesh around the camera. Low quality drops shadows, sky, clouds, stars, lamp lights and the headlight beam, and
uses fewer cars and people. Measured with software rendering at 1280×720: about 330–460 draw calls and 120–310k triangles.

### Not done yet
Real building models and textures (the kit is still placeholder geometry), level-of-detail models for vehicles, sidewalks
on side streets, bridges (none verified), real phone testing, gamepad support. Character animation is procedural (a
jointed figure with blended idle/walk/run/jump poses), not motion-captured clips.

## Ultimate upgrade (December 2026)

### Town
- **New building kinds** (all original geometry from `scripts/build-assets.ts`, kit now 143 KB): bungalow, two-storey house, shop row, church, school, mosque, restaurant, bus shelter, palm, water tank, compound wall.
  - Every kind lists its windows (`WINDOWS` in `kinds.ts`). About 58% of them light up at night (`WindowLights`).
  - Compound walls and fences stand beside some houses.
- **Roundabout** on the main road (`ROUNDABOUTS`): an island with a palm and a ring.
  - Road lines and pavements stop at the ring.
  - Traffic goes round it anticlockwise.
- **Car parks:** three (`CAR_PARKS`), with marked bays. A patrol car waits at the Secretariat and an ambulance at the Medical Centre.
- **Bus stops:** nine on the main roads. Buses pull in and wait there; townspeople wait at them.
- Where two roads overlap at a fork, one road's edge lines and pavement stop on the other's tarmac.

### Character (`world/player.tsx`, `emotes.ts`, `packages/shared/src/world.ts`)
- **Gaits:** slow walk (Alt) 1.7 m/s, walk 3.6, run 6.2, sprint 8.4 after holding run for about a second (stamina), crouch 1.6.
- **Moves:** jumping with a landing pose, and climbing walls and fences up to 2 m when there is room on the far side.
- **Sitting:** on benches, bus-stop seats and indoor chairs.
- **Emotes:** eight (wave, greet, thumbs up, point, laugh, celebrate, dance, sit on the ground), from keys 1–8 or a wheel.
- **Posing:** poses blend through `mixPose`, a small state machine with one current pose and an eased blend.
- **Cameras:** third person, over the shoulder (strafe), and first person. In a vehicle: chase, driver's view and a cinematic roadside camera. All cameras are clamped indoors.
- **Character creator** (`character-creator.tsx`): a rotating 3D preview with body, hair, clothes and extras. Some pieces unlock with tokens. The character is saved in this browser.

### Buildings you can enter (`packages/shared/src/interiors.ts`, `world/interior.tsx`)
- **Interiors:** house, shop, hall, restaurant, church, school, mosque. Each has furniture and people.
- **Doors:** every enterable building has a door. E at the door opens it, and the player walks in. Inside, the town is hidden and the HUD says so.
- **Honest labelling:** interiors are generic placeholders, and the HUD says "not the real building".

### Vehicles (`packages/shared/src/vehicles.ts`, `world/vehicle-models.tsx`)
- **Types:** saloon, taxi, SUV, van, bus, lorry, motorcycle, patrol car, ambulance.
  - All are original, unbranded models.
  - The patrol car and ambulance carry only generic words, no emblems or red cross.
- **Physics:**
  - Mass per type affects collisions and damage.
  - Steering tightens less at speed.
  - Doors swing open when getting in and out.
- **Damage:** per side. It shows as scuffed paint, broken headlights, crumpling and smoke, and reduces power. A repair costs game money (no real payments).
- **Siren:** Q, on the patrol car and ambulance.

### Traffic and people (`traffic.ts`, `npcs.ts`, `world/people.tsx`)
- **Traffic:**
  - Density setting (off/light/normal/busy).
  - Taxis and vans join the mix.
  - Buses stop at bus stops.
  - Some cars park at the kerb for a while.
  - Emergency vehicles sometimes answer a call with the siren on (setting).
- **People:**
  - walkers, some in pairs;
  - people who stand and talk, phone, look around or wave;
  - people who cross at crossings;
  - visitors who go into and out of shops, restaurants and churches;
  - people waiting at bus stops.

### Progress (`progress.ts`, `wardrobe.ts`, `world/use-progress.ts`, `journal.tsx`, `game-ui.tsx`)
- **What is recorded:** streets, neighbourhoods and places discovered, rooms visited, emotes used, distance walked and driven, and saved places.
- **Collectables:** 30 tokens around town, which unlock clothes.
- **Achievements:** 12, each paying game money.
- **Challenges:** four kinds, each against the clock (find a street, explore a neighbourhood, race to a place, token hunt), with an objective banner.
- **Journal:** tabs for profile, achievements, inventory, saved places and challenges.
- **Storage:** everything is saved in this browser only (`ikole:progress`, `ikole:player`) and checked on load.

### Graphics and performance
- **Quality levels:** Low, Medium, High and Ultra. Ultra adds ambient occlusion, bloom, SMAA antialiasing and a vignette (`post.tsx`, `@react-three/postprocessing`).
- **Distance culling:** scattered scenery is grouped into 200 m areas, and areas beyond the fog are not drawn.
- **Wind:** trees, palms, shrubs and grass sway in a vertex shader, more in rain.
- **Lighting:** High and Ultra add soft environment lighting.
- **FPS counter:** can be switched on in the pause menu.
- **Measured** with software rendering (headless Chromium, no graphics card) at 1280×720:
  - about 120–260 draw calls and 170–320k triangles, depending on level;
  - about 17 frames a second on Low (Medium/High are far slower in software).
  - These are not real-device numbers.

### Multiplayer
See `multiplayer.md`.

### What was tested
- **Unit tests:** 96 in `packages/shared` and 11 in `packages/realtime`.
- **Browser tests** (headless Chromium):
  - each gait's speed, emotes, shoulder strafing, first person;
  - walking into a restaurant through its door and sitting down;
  - climbing a wall;
  - the patrol car's door, siren and every camera;
  - collision damage and repair;
  - the character creator, journal, night lighting, rain on Ultra, and the phone layout;
  - two players in one multiplayer session, with chat and a server correction.

### Honest limits
- **Physics:** no third-party physics engine (such as Rapier). Vehicle and character physics are written in TypeScript in `packages/shared`, so the multiplayer server can run the same rules. They are simpler than a full rigid-body engine: there is no rolling over and no suspension geometry.
- **Animation:** procedural, on a jointed figure. There is no motion capture and no inverse kinematics beyond feet following the pose.
- **People:** low-detail and stylised, not realistic scanned humans.
- **Map:** no OpenStreetMap import. There was no network access to fetch the data. OSM data would also need its ODbL attribution and the same verified/provisional labelling the directory uses.
- **Shared world:** ambient traffic and townspeople are not shared in multiplayer.
- **Devices:** not tested on real phones or graphics cards.
- **Accessibility:** the 3D view still offers a screen reader little beyond its label and the HUD text.
