# Multiplayer

Players explore the same town together in **sessions** of up to 16. Each session has a short code that friends type to
join. Players in a session see each other walk, run, drive, emote and go into buildings, and they can chat.

## Pieces
| Where | What |
|---|---|
| `packages/shared/src/net.ts` | The protocol. Every message a client may send is a zod schema (`ClientMessage`); the server rejects anything else. Limits: 15 updates a second, 16 players, chat up to 200 characters. `cleanChat`/`cleanName` strip control and invisible characters |
| `packages/realtime/src/session.ts` | One session's rules: joining, leaving, checking every move, vehicles, chat. No networking, so it is unit-tested directly |
| `packages/realtime/src/server.ts` | HTTP + WebSocket server: sessions by code, snapshots 15 times a second, connection and message limits, heartbeats, optional Firebase token check |
| `apps/web/src/world/multiplayer.tsx` | Browser side: the connection, other players in the scene (smoothed, animated, with name tags), chat, the lobby |

## Who decides: the server
The browser runs its own physics for a smooth feel and reports the result. The server accepts a report only if it agrees
with the rules the game itself uses (`packages/shared`):
- **Speed:** no further than a sprint allows on foot since the last accepted report, or than the vehicle's top speed allows when driving (with 15% and 1.2 m of slack for timing).
- **Walls:** on foot in town, not inside a building, tree, post or anything else solid. Low things such as benches can be stood on.
- **Edges:** inside the town; when indoors, inside the room.
- **Doors:** into or out of a building only at one of its doors.
- **Vehicles:**
  - A player asks to get in. The server agrees only if they are within reach and nobody else is driving it.
  - Only the driver can move that vehicle, and not faster than it can go.
  - The server owns the shared vehicles. Everyone sees them where the server says. A vehicle someone else is driving can't be entered.
- **Jumps** (search results, saved places, back to start): only to a spot beside a road, on foot, at most once every 8 seconds.
- **Chat:** cleaned, at most 5 messages in 10 seconds.

If a report fails, the server keeps the last accepted position and sends `correct`, and the browser moves the player back.
Other players never see a rejected move. Malformed messages get an `error` reply and are otherwise ignored.

Connection limits:
- 8 KB per message;
- 40 messages a second per connection;
- 5 connections per address;
- `ALLOWED_ORIGINS` limits which websites may connect;
- dead connections are dropped by ping/pong every 20 s.

## What is shared and what is not
**Shared:**
- players (position, facing, gait, emote, room, vehicle, name, look);
- the parked and driven vehicles;
- chat;
- who is in the session.

**Not shared (local to each player):**
- the ambient traffic and townspeople, which are decoration;
- time of day and weather;
- tokens, achievements, wallet and challenges, which are saved in each player's browser only.

Making ambient traffic shared would mean the server running the traffic simulation. That is possible, because `traffic.ts`
has no browser code, but it is not done.

Inside a building, players see others in the same *kind* of room. Rooms of one kind share one space, so two players in
different shops would see each other. This is a known simplification.

## Accounts
Players join with the name and look from their character. The server can verify a Firebase sign-in token
(`FIREBASE_PROJECT_ID`) and mark the player with a ✓. The client does not send a token yet, so everyone is currently a
guest. Nothing about a player is stored after they leave.

## Hosting
Vercel can't keep WebSocket connections open, so the server runs on its own host. `packages/realtime/README.md` has
step-by-step instructions (Render, Railway or Fly.io, with the included Dockerfile). The site finds the server through
`NEXT_PUBLIC_REALTIME_URL`. Without it, the Multiplayer screen explains that no server is configured, and the rest of the
game works as before.

## Tested
- **Unit tests** (`packages/realtime/src/session.test.ts`):
  - joining;
  - normal walking;
  - a speed hack;
  - standing inside a building;
  - entering a building away from a door;
  - one driver per vehicle, reach and the vehicle speed limit;
  - chat cleaning and rate limit;
  - jump rules.
- **Integration test** (`server.test.ts`): starts the real server and connects two clients, which see each other move, emote and chat, and see each other leave. Malformed messages get an error.
- **Browser test:** two headless browsers joined one session by code. Each saw the other with a name tag, and chat appeared on the other screen. A forced jump across town through the test hook was put back by the server.

Not tested: many players at once, real networks with latency or packet loss, and the hosted deployment.
