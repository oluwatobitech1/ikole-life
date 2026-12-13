# Ikole 3D multiplayer server

A small WebSocket server that runs shared sessions of Ikole 3D. It is the authority: players report where they are, and the
server checks every move before anyone else sees it (speed, walls, town edge, doors, vehicle ownership). See
`docs/architecture/multiplayer.md` for the design.

Vercel cannot host it (Vercel functions don't keep WebSocket connections open), so it runs on its own host.

## Run it on your computer
```
pnpm install
pnpm --filter @ikole/realtime start          # listens on ws://localhost:8787
```
Then start the website with `NEXT_PUBLIC_REALTIME_URL=ws://localhost:8787 pnpm dev`, open it in two browser windows, choose
**Multiplayer** on the title screen and start or join a session.

## Put it online (Render, free plan works for trying it)
1. Push the repository to GitHub.
2. Render: **New → Web Service**, connect the repository, choose **Docker**.
3. Dockerfile path: `packages/realtime/Dockerfile`. Docker build context: the repository root (`.`).
4. Environment: `ALLOWED_ORIGINS` = your site's address, for example `https://ikole-3d.vercel.app` (comma-separate several).
5. Deploy. Check `https://<your-service>.onrender.com/health` shows `{"ok":true,...}`.
6. Vercel: Project → Settings → Environment Variables: `NEXT_PUBLIC_REALTIME_URL` = `wss://<your-service>.onrender.com`.
   Redeploy the site (the address is built into the page).

Railway and Fly.io work the same way with the same Dockerfile. Free Render services go to sleep when unused, so the first
player may wait up to a minute while it wakes.

## Settings
| Variable | Meaning |
|---|---|
| `PORT` | Port to listen on (default 8787; hosts usually set it) |
| `ALLOWED_ORIGINS` | Web addresses allowed to connect. Leave empty only for local testing |
| `FIREBASE_PROJECT_ID` (+ Google credentials) | Optional. Checks a signed-in player's Firebase token so others see a ✓ by their name. Without it, everyone plays as a guest. The current client sends no token yet, so this is ready on the server only |

## Endpoints
- `GET /health`: is it up, how many connections
- `GET /sessions`: open sessions (code, players, full)
- WebSocket on `/`: the game protocol in `packages/shared/src/net.ts`

## Tests
`pnpm --filter @ikole/realtime test`: rule tests for sessions, plus a test that starts the real server and connects two players.
