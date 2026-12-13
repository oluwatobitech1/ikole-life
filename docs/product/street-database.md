# Street database: what is known and how to improve it

`packages/shared/src/streets.ts` holds one record per street. Each record says how much is known about it:

| Status | Meaning | How many (Dec 2026) |
|---|---|---|
| `verified` | Checked on the ground or against an authoritative map. Has real `coordinates`. | 0 |
| `map-traced` | A main road traced from screenshots of an online map: shape and order roughly right, about 1:5 scale. | 6 |
| `provisional` | A directory name put on a generated game street near a placeholder neighbourhood centre. **The real street may be elsewhere.** | 51 (48 named, 3 unnamed) |
| `unplaced` | In the directory, position unknown. Searchable, but has no place in the game. | 40 |

Fields: `name`, `neighbourhoods`, `kind`, `status`, `coordinates` (WGS84, null until verified), `roadIndex` and `geometry`
(game metres), `connected` (streets it meets in the game), `landmarks` (named places within 40 m), `note`.

The game shows the status everywhere a name appears: the HUD street banner, search results, and a small "provisional
location" line on in-game street signs. Routes follow the game's road network; for provisional streets that network is
itself generated, so a route is a way to reach the name in the game, not directions in the real town.

## To verify a street
1. Confirm its position with residents, the local government or a current map you are allowed to use (for example
   OpenStreetMap, which needs attribution under the ODbL).
2. Record the source and date.
3. Set `status: "verified"` and fill in `coordinates`. To move it in the game, its game geometry needs to be drawn in
   `town.ts` in game metres (the map-to-game scale is described there).
4. Run `pnpm test`: the tests check that nothing claims more than it should.

## Source
The Ikole-Ekiti Street & Road Directory supplied by the project owner (December 2026), which describes itself as a
preliminary compilation: not official, not verified and not exhaustive. Two of its section headings ("Online road maps and
directories", "Verification before use") had been loaded as neighbourhoods; that is fixed.
