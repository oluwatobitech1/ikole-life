# Asset register

Every asset in the 3D prototype, with its source and licence. Update this when anything is added.

| Asset | File | Source and licence | Status |
|---|---|---|---|
| Buildings (hall, house, bungalow, two-storey house, shop, shop row, kiosk, church, school, mosque, restaurant, bus shelter, water tank, compound wall), trees, palms, shrubs, grass, benches, lamps, fences, sign, pavilion | `apps/web/public/models/starter-kit.glb` (143 KB) | Generated from code by `scripts/build-assets.ts` (`pnpm assets`). Original geometry made for this project; no third-party models. Same licence as the project. | **Placeholder.** Replace with locally researched references. |
| Character | `apps/web/src/world/player.tsx` | Primitive shapes drawn in code, coloured from the player's avatar choices | **Placeholder** |
| Ground and paths | `apps/web/src/world/scenery.tsx` | Flat coloured planes in code | **Placeholder** |
| Sign text | `apps/web/src/world/scenery.tsx` | Drawn in code on a canvas | Final wording; says "Prototype area" |
| Sky | `Sky` from `@react-three/drei` (MIT) | Library shader, no image files | Keep |
| Layout | `packages/shared/src/town.ts` | Roads and named places laid out from screenshots of an online map supplied by the project owner (Dec 2026), at about 1/5 scale; map imagery not copied. Houses, shops, side streets, market, school, church, mosque and shop names are invented. | **Placeholder**: verify and replace invented parts |
| Place labels | `apps/web/src/world/scenery.tsx` | Drawn in code on a canvas | Keep |
| Vehicles: saloon, taxi, SUV, van, minibus, lorry, motorcycle, patrol car, ambulance | `apps/web/src/world/vehicle-models.tsx` | Original generic designs built in code from extruded outlines and simple shapes. No real makes, models, logos or liveries; the patrol car and ambulance carry only the generic words "POLICE" / "AMBULANCE", with no force emblem, crest or red cross (the red cross is a protected emblem). Number plates are invented text. | Original; could be replaced by better models later |
| Interiors and furniture | `apps/web/src/world/interior.tsx` | Simple shapes in code | **Placeholder**, labelled as such in the game |
| Clothing, hair and accessories | `apps/web/src/world/figure.tsx`, `packages/shared/src/wardrobe.ts` | Shapes and colours in code; patterns are generic (stripes, checks, dots). No brands. | Original |
| Emotes and animation | `apps/web/src/world/emotes.ts`, `controls-settings.ts` | Procedural poses written for this project; no motion capture, no clips from games | Original |
| Post-processing (Ultra only) | `apps/web/src/world/post.tsx` | `@react-three/postprocessing` (MIT), `postprocessing` (Zlib), `n8ao` (ISC) | Libraries |
| Multiplayer server | `packages/realtime` | `ws` (MIT), `zod` (MIT), optional `firebase-admin` (Apache-2.0) | Libraries |
| Street signs, stop signs, road markings, pavements | `apps/web/src/world/streetscape.tsx` | Drawn in code (canvas text, flat geometry) | Original |
| Sky, clouds, rain, stars, lamp glow | `apps/web/src/world/atmosphere.tsx` | Code: canvas-drawn cloud puffs, instanced streaks; `Sky` and `Stars` from `@react-three/drei` (MIT) | Original / MIT |
| All sound (music, engines, horn, skids, impacts, doors, footsteps, rain, wind, birds, crickets, traffic) | `apps/web/src/world/audio.ts` | Generated live with the Web Audio API. No recordings or third-party sounds. | Original |
| HUD icons | `apps/web/src/world/hud.tsx`, `title-screen.tsx` | Simple SVG paths drawn for this project | Original |

The only texture is the sign text, drawn on a canvas in code. No image files, audio or fonts are used by the world. Libraries: three, @react-three/fiber, @react-three/drei, meshoptimizer, @react-three/postprocessing (MIT), postprocessing (Zlib), n8ao (ISC). All permit commercial use with their notices kept.

## To replace with locally researched references
Everything above marked placeholder. Specifically: the hall, houses and kiosk (real Ikole building types, roofing,
colours, signage), the vegetation (species actually found there), street furniture, ground colour and path
materials, and the layout. Follow `docs/product/` source logging: source, date, photographer, permission.
Nothing should be modelled from a real location until it has been verified, and nothing may imply FUOYE endorsement.

## Optimisation
- One mesh per kind with vertex colours and no textures, so there are no texture downloads and no texture compression is needed yet.
  When textured models arrive, use KTX2 (Basis) compression.
- Models are Meshopt-compressed and welded. Each kind is drawn with one instanced draw call.
- The model download is 143 KB (it was 28 KB before the extra building kinds). The 3D code is a separate chunk (measured once at about 270 KB gzipped, before the final changes) fetched only when "Enter the world" is pressed.
