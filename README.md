# Worldopoly 🌍🎲

A full-featured online multiplayer Monopoly-style board game, inspired by richup.io.
Play with friends via a shared room link, or practice against bots.

## Features

- **Two boards**: Classic (40 tiles) and Mr. Worldwide (48 tiles, 3 companies)
- **Full rules**: dice + doubles (3 → prison), buying, rent (color groups, airports, companies),
  houses/hotels with even-build, mortgage/unmortgage, Treasure & Surprise cards, taxes,
  vacation cash pot, prison (fine / doubles / get-out card), auctions, player trading,
  debt settlement, bankruptcy, last-player-standing wins
- **Multiplayer**: private rooms with shareable links, 2–8 players, spectators, chat,
  reconnect after refresh/drop, vote-kick, host-configurable rules, turn timers with auto-play
- **Bots**: fill empty seats or practice offline (the whole game also runs 100% in-browser)

## Project layout

```
packages/shared   pure TypeScript rules engine + board data + protocol (no dependencies)
packages/server   Node + Socket.IO authoritative game server (in-memory rooms)
packages/client   React + Vite web app
```

The engine is a pure state machine (`applyAction(state, action) → {state, events}`) with all
randomness injected — the same engine runs on the server, in the browser for bot games, in the
test suite, and (later) in the 3D client.

## Develop

```bash
npm install
npm run dev        # server on :3001 + client on :5173
npm test           # engine test suite (77 tests)
npm run typecheck
```

## Deploy (free)

**1. Game server → Render**
- Push this repo to GitHub, then in [Render](https://render.com): *New → Blueprint* → pick the repo
  (uses `render.yaml`), or create a *Web Service* manually with build `npm install` and
  start `npm run start -w @monopoly/server`.
- Note the URL, e.g. `https://monopoly-server.onrender.com`.

**2. Client → Netlify**
- In [Netlify](https://netlify.com): *Add new site → Import from Git* → pick the repo
  (uses `netlify.toml`).
- Add environment variable `VITE_SERVER_URL = https://monopoly-server.onrender.com`.
- Deploy, then set `CLIENT_ORIGIN = https://<your-site>.netlify.app` on the Render service.

**Notes on the free tier**: the Render server sleeps after ~15 min idle — the first person to
create a room may wait up to a minute (the client shows a waking-up message). A server restart
clears in-memory rooms; finished/idle rooms are garbage-collected automatically.
