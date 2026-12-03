# Technical Steering

Describes the stack as built. Planned changes are marked as planned.

## Stack (built)
- **Frontend:** plain HTML, CSS and JavaScript in `public/`. No framework, no build step (no React, React Three Fiber or Framer Motion). Item pictures are inline SVG with shared gradients (`item-art.js`). The Supplies inspect panel adds real-time 3D for water, can, first-aid kit, flashlight, battery and rope (`item3d.js`, Three.js 0.187.0, MIT, served from `/vendor/three` via an import map). Models are built from shapes in code: no downloaded art. Three.js (about 2.1 MB, unminified) loads only when such an item is opened; one renderer is reused and draws only while something moves. Without WebGL the SVG drawing stays. Motion lives in `motion.css`, and every animation stops under `prefers-reduced-motion`.
- **Map:** Leaflet 1.9.4 (BSD-2-Clause, pinned), served by the app from `/vendor/leaflet`, so the page loads no third-party script. Tiles come from tile.openstreetmap.org with the required attribution; follow the OSM tile usage policy (light use, no bulk downloading). Markers live in sessionStorage per mode (`map-store.js`). Location comes from the browser's geolocation only when the user presses "Locate me" and is never stored.
- **Backend:** Node.js with Express 4 (and Leaflet, served as static files). Requires Node 20.12 or newer (`package.json` engines), which the automatic `.env` loading needs.
- **Routes:** `POST /api/chat`, `GET /api/knowledge`, `GET /api/health`, built in `server/app.js`. `server/index.js` only loads `.env` and starts the server.
- **Limits on `/api/chat`:** JSON body up to 64 KB (413 above), message up to 2000 characters (400 above). In-memory fixed-window rate limits in `server/ratelimit.js`: 10 requests per visitor IP and 60 site-wide per minute by default (`RATE_LIMIT_MAX`, `RATE_LIMIT_GLOBAL_MAX`, `RATE_LIMIT_WINDOW_MS`), then 429 with `Retry-After`. Safety pre-check replies are still sent over the limit. `TRUST_PROXY` (1 on Render) gives the real visitor IP. Counts reset on restart.
- **State:** the server keeps no session state. The browser stores inventory and the chosen mode in localStorage, and each mode's chat in sessionStorage. It sends history and the previous urgency with every request, and `server/session.js` sanitises them.
- **Agent:** `runAgent()` in `server/agent.js` is the single entry point. The order is: safety pre-check and weapon guard (no AI call), then one AI call if configured, then the rule-based fallback on any failure.
- **AI:** one provider-neutral adapter (`server/ai.js`, OpenAI-compatible protocol) configured only by `AI_PROVIDER`, `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, `AI_TIMEOUT_MS`. With no key the app runs on the fallback.
- **Inventory and chat:** the browser's localStorage is the one inventory store. In Apocalypse Mode `server/inventory-tool.js` (with `public/inventory-intent.js`, rule-based, no AI call) answers inventory questions from the copy sent with the message and returns changes as operations; `inventory-ui.js` `apply()` makes them and the chat reports only the confirmed result. Never report an inventory change the store did not make.
- **Knowledge base:** `data/knowledge-base.json`, 8 curated topics with https sources, keyword matching in `server/knowledge.js`. No retrieval pipeline.
- **AWS:** no AWS runtime service is used. Do not claim one.

## Tests (built)
- `npm test` runs `node --test` over `tests/*.test.js`: pre-check variants, weapon guard, fallback, inventory, and `runAgent` against a local mock AI endpoint.
- Tests never call a real AI provider or the network.

## Hosting
- Target: Render free web service, `npm install` then `npm start`, health check `/api/health`, env vars set in the Render dashboard. Steps are in `docs/DEPLOY.md`. Not deployed yet.
- Free instances sleep after 15 idle minutes and lose runtime files.

## Engineering rules
- Keep modules small, one job per file.
- Validate input at the server boundary.
- Handle loading, empty, success and error states in the UI.
- Configuration in environment variables only. Never hard-code credentials.
- No new dependency without a clear need. Ask first.

## Planned (not built; after the Kiroween submission, see `kiroween.md`)
Multi-agent orchestration, RAG over `kb/` files, streamed `/api/assess`, map and data feeds. Design: `docs/specs/specs.md`, `docs/specs/design.md`, `specs/survival-guardian-multiagent/`.
