# Tasks: Multi-Agent RAG Survival Guardian (v2)

Status: APPROVED 2026-12-03. Step 1 is built and tested except 1.5 (deploy), which needs your GitHub repo and Render account. Step 2 has not started. The weapon guard (rule-based part of 2.5) and the heat-stroke rule (part of 2.9) were moved into Step 1 at your request.

Order follows `docs/specs/design.md` section 8. One task at a time. A task is done only when it runs and its test passes. After each task: update `DEVLOG.md`, and report files changed and how to test in 3 lines.

## Step 1: Deploy and pre-check tests (needs D4)
- [x] 1.1 Test setup: `npm test` runs `node --test` (no dependency) over `tests/`. Done: 103 tests, all pass.
- [x] 1.2 Pre-check tests and fix (R1, R11): input is normalised (curly and straight apostrophes, case, spaces, zero-width characters) before matching. Tests cover "not breathing", "isn't/isn’t/isnt breathing", "stopped breathing", "can't/can’t/cant breathe", each other rule, and non-matches. Before the fix, the curly-apostrophe cases did not match (checked against the baseline commit).
- [x] 1.2a Heat-stroke rule (S11), CDC-based steps, no fluids. Added at your request. Not yet linked to a KB source (Step 3).
- [x] 1.2b Weapon and combat guard (S12, R6): `server/guard.js`, declined with fixed text and no model call, both modes, emergency steps first if the message is also an emergency. Added at your request. The reviewer agent A7 and the wording audit (row 20) stay in 2.5.
- [x] 1.2c Emergency contact from config, default Rescue 1122, Punjab, Pakistan (D8, R31).
- [x] 1.3 Fallback and inventory tests: urgency samples, raise and lower on update, inventory notes, add, merge, cap, update, remove, load of corrupt data, server sanitising. Pass.
- [x] 1.4 Git: repository initialised on `main`, `.env` and `node_modules` confirmed ignored, secret scan clean. Baseline commit `3b80a92` at 2026-12-03 09:43 +05:00. Step 1 commit recorded in `DEVLOG.md`.
- [ ] 1.5 Deploy to Render with env vars set on the host (no secrets in the repo). Prepared: `/api/health`, `PORT` handling, `docs/DEPLOY.md`. Waiting for you to create the GitHub repo and Render service. Then I check the live link in both modes with the AI off.
- [~] 1.6 README refreshed: F05-F07 built, `npm test`, architecture, demo steps. The live link is still to be added after 1.5.

## Step 2: State, core agents, Recon stage 1, "Do this now"
- [x] 2.0 Steering updated (D7): `product.md`, `tech.md`, `structure.md`, `dev-rules.md`, `security.md` now point to `docs/specs/specs.md` and `docs/specs/design.md`. Done early, in Step 1.
- [ ] 2.1 State schema, validation, merge, size limits, and migration from today's `history` and `previousUrgency` (R2, D3). Test: valid and invalid state, open needs survive a new message, oversized state rejected.
- [ ] 2.2 Agent loop in `server/loop.js`: per-agent and per-turn timeouts, tool-call cap, schema validation, fallback with `degraded` flag, mock provider for tests (R7, R27, R30). Test: timeout, invalid JSON, provider error each give the fallback.
- [ ] 2.3 Orchestrator A0: rule-based routing, priority order, A1-first rule, constraints passed on, merge and dedupe (R2, R3). Test: S02 routing order and merge with a mock.
- [ ] 2.4 A1 Medical and A2 Shelter with tools `get_inventory` and a first `search_kb` over the current knowledge-base JSON. Test: injury adds a mobility constraint and A2 respects it.
- [ ] 2.5 A7 Safety Reviewer (the rule-based weapon guard already exists, see 1.2b) (R6, R10): rule checks first, one model call second; remove or send back, never add advice. Reword the current "defend" wording in `fallback.js` and the Apocalypse prompt (row 20). Test: S12 declines weapon help and offers escape and hiding, in both modes.
- [ ] 2.6 `POST /api/assess` with streamed events, input limits, rate limiter (hand-written), escaped output (R4, R28). Keep `/api/chat` until 2.7 is done. Test: stream order, 400 on bad input, 429 after the limit.
- [ ] 2.7 UI: agent activity panel, streamed progress, working and degraded states, switch to `/api/assess` and remove `/api/chat` (R4, R25). Test in headless Edge: names appear and clear, AI-off notice shows.
- [ ] 2.8 "Do this now" first, what-changed line, max two questions, RECON threat list with REPORTED/FEED/SIMULATED labels, Critical state with pinned emergency number (R12, R13, R15, R25). Test in headless Edge, both modes.
- [ ] 2.9 Scenarios with the mock provider: S01, S02, S11 (the heat-stroke rule already exists, see 1.2a), S13, S14, S15. Test: all pass; S01 shows static steps before any model call.

## Step 3: RAG for INTEL
- [ ] 3.1 `kb/` structure, front matter validator (`id`, `title`, `sourceName`, `sourceUrl`, `retrieved`, `mode`), ingest by heading. Convert the 8 verified topics into files. You check each converted file before it counts (R5). Test: invalid front matter is skipped and logged.
- [ ] 3.2 `search_kb` with BM25 behind an interface. Test: known queries return the expected ids, empty result returns none.
- [ ] 3.3 Citations from retrieved ids only, "no source found" text, add sources to pre-check rules where the KB covers them (row 12). Test: invented id is dropped.
- [ ] 3.4 INTEL screen: protocol, questions, sources, searchable cards, emergency contacts from config (needs D8). Test in headless Edge.
- [ ] 3.5 Apocalypse lore in separate files. Medical steps always use the real medical files. Test: lore never appears as a source for medical steps.
- [ ] 3.6 Retire `data/knowledge-base.json` and `/api/knowledge` once INTEL reads from `kb/`. Test: no reference remains.

## Step 4: SUPPLIES redesign, HUD restyle, A3, A4, A6 (needs D1, D2, D9)
- [ ] 4.1 New categories with load-time migration, server acceptance of old and new names, updated `inferCategory`, fallback tags, weapons only in Apocalypse (R16, R17). Test: every row of the migration table, merge of items that become identical, stale tab accepted.
- [ ] 4.2 A3 Supplies: low water and food warnings, "use 1" after confirmation, no invented items, inventory sent only to agents that use it (R18, R30). Test: S06.
- [ ] 4.3 SVG icon set: 9 category icons, "+", shield logo, alert, threat mark. One stroke style, each with a text label (R24). Test: no emoji in the page, all icons have labels.
- [ ] 4.4 HUD frame, header with logo and real clock, angular panels, alert styling, Apocalypse only. General unchanged (R22, R23). Test in headless Edge: theme switches, reduced motion turns scanlines off, no overflow at 375px.
- [ ] 4.5 Inventory grid, quantity badges, "+" slots, detail panel with Edit, Remove, quantity, Pin; keyboard use (R19). Test in headless Edge: add, edit, remove, quantity, persistence.
- [ ] 4.6 Quick access: 4 pinned slots, persisted, tolerant of removed items (R20). Test: pin, reload, remove the item.
- [ ] 4.7 Nearby Threat and Emergency Alert boxes from the latest result, hidden when empty (R21). Test: no box without data; boxes match a result with threats and a pre-check.
- [ ] 4.8 A4 Tactical Movement and A6 Communications (no claim of contacting anyone). Test: S04, S05, S08.
- [ ] 4.9 Whole-step check: both modes, desktop and phone width, AI off, keyboard-only pass (R29).

## Step 5: Recon stage 2, map and feeds
- [ ] 5.1 Check each data service's usage terms and write them in `design.md` (Overpass, Open-Meteo, USGS, OpenStreetMap tiles). Decide the Leaflet delivery (row 24). Test: terms recorded.
- [ ] 5.2 Location consent, manual entry, no storage after the session, refusal works (R9, R26). Test: refuse, allow, manual entry.
- [ ] 5.3 Tools `get_weather`, `find_nearby_threats`, `find_safe_places` with cache and data time and source. Test with recorded responses; empty-result text exact.
- [ ] 5.4 A5 Recon and Map: never says "safe", never mixes fictional and real data (R26). Test: S07, S09, S10.
- [ ] 5.5 MAP tab and Leaflet map, shown only when this step works. Apocalypse uses seeded markers labelled SIMULATED and does not ask for location. Test in headless Edge.

## Step 6: Check-in timer and polish
- [ ] 6.1 In-app check-in timer: Critical 2 min, High 10 min, stoppable, no contact claims (R14). Test with a shortened interval.
- [ ] 6.2 Optional: offline cache of the app shell and knowledge cards (row 25). Cut first if time runs short.
- [ ] 6.3 All scenarios S01-S15 with the mock provider and manual runs in both modes with the provider off (specs section 11).
- [ ] 6.4 Hook and MCP: add one hook and one MCP use, or write why not. (This was an item in the competition checklist, which is deleted. It stays here so it is not lost.) README, DEVLOG, architecture and AWS explanation, demo rehearsal following specs section 13.
