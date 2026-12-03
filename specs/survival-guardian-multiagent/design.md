# Design: Multi-Agent RAG Survival Guardian (v2)

Status: APPROVED on 2026-12-03 with the changes in section 2.4. Step 1 is built (see `tasks.md`). Agent IDs (A0-A7), the state schema, limits and the scenarios S01-S15 are defined in `docs/specs/specs.md`. The companion behavior, pillars and layout are in `docs/specs/design.md`. This file does not repeat them. It records how they fit the current code and what must be decided.

## 1. What exists today (kept)
Pre-check (`server/precheck.js`), rule-based fallback (`fallback.js`, `topics.js`), provider-neutral adapter (`ai.js`, openai-compatible only), one agent function (`agent.js`), knowledge base JSON with 8 verified topics (`data/knowledge-base.json`, `knowledge.js`), inventory in localStorage (`public/inventory.js`), per-mode client sessions, Outbreak theme and fiction banner. The server is stateless: the browser sends history and the previous urgency with each request. There is no `tests/` folder, no `npm test`, and no git repository in the project folder.

## 2. Conflicts and decisions

Rule applied, as you asked: `docs/specs/design.md` wins over `specs.md` on build order and inventory categories. Everything else that conflicts is listed, with a recommendation. "Needs answer" items block the step named in the last column.

### 2.1 Between specs.md and design.md
| # | Topic | specs.md | design.md | Resolution | Status |
|---|-------|----------|-----------|------------|--------|
| 1 | Build order | Phase 0 ship, 1 core agents, 2 RAG, 3 A3/A4/A6 plus HUD and inventory grid, 4 map plus A5, 5 finish | 1 deploy plus pre-check tests, 2 state plus core agents plus Recon stage 1 plus "Do this now", 3 RAG, 4 Supplies redesign plus remaining agents, 5 Recon stage 2 (map, feeds), 6 check-in timer and polish | design.md order (section 8). Check-in timer is its own step 6. | Followed |
| 2 | Inventory categories | Not listed, "keep inventory" | 9 categories: water, food, medicine, tools, light and power, shelter and clothing, communication, weapons (Apocalypse only), other. Says "map onto the app's existing 9". | The app's 9 and the design's 9 are different lists, so "map onto" cannot mean "keep as is". I use the design's list as the new set and migrate saved items (section 5). | Followed. Reading confirmed (D9). Items that map to nothing go to Other. |
| 3 | Recon agent in stage 1 | A5 is Phase 4 (needs map tools) | Recon stage 1 has no map: threats come from what the user says | Stage 1 threats are extracted by the orchestrator into `state.threats` with source `user`. A5 is built in step 5. | Proposed |
| 4 | Check-in timer | Not in phases | Step 6 | Added as R14 and task 6.1 | Followed |

### 2.2 Between the v2 docs and the existing code or steering
| # | Topic | Conflict | Recommendation | Status | Blocks |
|---|-------|----------|----------------|--------|--------|
| 5 | Frozen scope | `product.md` says F01-F07 are frozen: do not change, expand or add features. v2 adds many. `dev-rules.md` says to follow `docs/spec.md` and ask before adding features. | Treat your approval of this spec as the ask. Update the steering files after approval (D7). | Resolved, see 2.4 (steering updated) | None |
| 6 | Spec file path | Steering points to `docs/spec.md`. That file does not exist. There are `docs/specs.md` (v1, F01-F07) and `docs/specs/specs.md` (v2). | Steering should point to `docs/specs/specs.md` and `docs/specs/design.md`, and v1 becomes history. | Resolved, see 2.4 (steering updated to `docs/specs/`) | None |
| 7 | One agent vs many | `tech.md`: one agent function. v2: orchestrator plus specialists. | Keep `runAgent(input)` as the one entry point. It calls the orchestrator inside. Update `tech.md`. | Proposed | Step 2 |
| 8 | Knowledge base | `tech.md` and the F06 spec: small JSON, no retrieval pipeline. v2: `kb/*/*.md` with front matter, chunking, BM25. | Build `search_kb` in step 3. Convert the 8 verified topics into `kb/` files, then retire `data/knowledge-base.json` so there is one source. A human checks the converted files. | Proposed | Step 3 |
| 9 | Storage | `tech.md`: localStorage, no database. v2 state has `sessionId` and a `state/store`. | D3: keep state in the browser and send it with each request (as history is today). The server validates it with the schema on every request. This works on any host and needs no store. | Resolved, see 2.4 | Step 2 |
| 10 | Tests | `tech.md`: tests only for pre-check, fallback, inventory. v2: scenarios S01-S15, schema and search tests. | Allow tests for the new core logic: schema validation, orchestration, search, scenarios with a mock provider. Use Node's built-in `node --test` (Node 18+), no new dependency. Update `tech.md`. | Proposed | Step 1 |
| 11 | Repo layout | `structure.md` lists one `specs/survival-guardian/` folder and no `kb/`, `agents/`, `tools/`, `state/`, `rag/`. | Update `structure.md` after approval. Existing five spec folders stay. | Proposed | Step 2 |
| 12 | Sourced guidance | `security.md`: every piece of factual emergency guidance needs a KB source. Pre-check and fallback text is not sourced (noted in the F06 design). | Step 3 adds sources to the pre-check rules where the KB covers them, and the UI keeps labelling the rest as rule-based. | Proposed | Step 3 |
| 13 | Plan shape | v2 state plan is `{do, avoid, sources}`. The UI and F03 show do, next, prepare, avoid. | Keep `next` and `prepare` in the plan. | Proposed | Step 2 |
| 14 | Urgency casing | v2 uses lower case, the UI and API use Critical/High/Moderate/Low. | Convert at the boundary. The UI keeps its current labels. | Proposed | Step 2 |
| 15 | Endpoint and streaming | v2: `POST /api/assess` with SSE. Browsers' `EventSource` only does GET. Today: `POST /api/chat`. | Add `/api/assess` and read the stream with `fetch` and a stream reader (no dependency). Keep `/api/chat` until the UI has switched, then remove it. SSE needs a host that does not buffer responses. | Proposed | Step 2 |
| 16 | Tool calling | v2: "adding tool calling". Today's adapter has no tool support. | D5: tools are plain server functions that the agent loop runs (search_kb, get_inventory, ...). Retrieval results go into the prompt. This is testable with a mock and cheaper than provider-native tool calling. | Resolved, see 2.4 | Step 2 |
| 17 | Credit use | Up to 6 model calls per turn (specialists, reviewer) against one today. `dev-rules.md` and your earlier request stress minimum tokens. | D6: see section 3.5. | Resolved, see 2.4 | Step 2 |
| 18 | Inventory in General mode | You asked to hide inventory in General mode (done). v2 S06 says "Uses real inventory", A3 plans from the inventory, and specs 2 says General keeps the same functions. | D1: either show SUPPLIES in General with the calm layout and send inventory only when A3 runs, or keep it hidden and drop A3 and S06 from General. Recommended: show it. | Resolved, see 2.4 | Step 4 |
| 19 | Tab names in General | You said to keep RECON, SUPPLIES, INTEL. Today those names exist in Apocalypse only. General says Assess, Inventory, Knowledge. | D2: rename General to RECON, SUPPLIES, INTEL as well, or keep both sets. | Resolved, see 2.4 | Step 4 |
| 20 | Weapon wording in current text | R6 and A4 forbid weapon and combat help. `fallback.js` says "anything you can use to defend or signal", and the Apocalypse prompt allows "dealing with other survivors" without limits. | The rule-based weapon guard is built in Step 1. The wording audit and the A7 reviewer stay in Step 2. | Partly done | Step 2 |
| 21 | Pre-check gaps | "isn’t breathing" and "can’t breathe" with curly apostrophes do not match (checked). No rule exists for heatstroke (S11) or for weapon requests (S12). | Fixed and tested in Step 1 (R11). Per your answer, the heat-stroke rule (S11) and the weapon guard (S12) were also built in Step 1. The heat-stroke text follows CDC first-aid guidance and is linked to a KB source in Step 3. | Done in Step 1 | None |
| 22 | Git | The project has no `.git` folder. The old competition checklist (since deleted) asked for a commit per task and the initial commit time. | D4: create a repo (or point me to the existing one) before step 1. | Resolved, see 2.4 | Step 1 |
| 23 | Deployment | Phase 0 says deploy and add a live link. No target is chosen. AWS use is meant to have a real function. | D4: choose the host. It must keep Express running, allow streaming, and take env vars. | Resolved, see 2.4 | Step 1 |
| 24 | New dependencies | Leaflet (browser), a rate limiter, an AWS SDK for Bedrock. `tech.md`: no dependency without a clear need. | Hand-written limiter, no package. Leaflet: decide at step 5 between a pinned CDN link with integrity hash and vendored files. Bedrock: decide at step 6 or later, only if credentials exist. | Deferred | Step 5 |
| 25 | Offline | design says INTEL works offline "once cached". That needs a service worker, which no task covers. | Optional task 6.2. Cut first if time runs short. | Deferred | Step 6 |
| 26 | Emergency numbers | v2 mentions Punjab: Rescue 1122, configurable. The current pre-check says "your local emergency number" and the KB sources are mostly US bodies. | One config value for the emergency number text, default generic. I will not add numbers you have not given me. Regional sources are added by a human in step 3. | Resolved, see 2.4 (default text built in Step 1) | Step 3 |
| 27 | Mode switch | F07.6 said a switch starts a new session. The app keeps one session per mode. v2 says each mode has its own state. | Consistent with v2. No change. | Resolved | None |

### 2.3 Decisions that were needed (answered in 2.4)
- **D1** Show SUPPLIES in General mode (recommended) or keep it hidden.
- **D2** Rename General tabs to RECON / SUPPLIES / INTEL, or keep Assess / Inventory / Knowledge there.
- **D3** State kept in the browser (recommended) or in a server session store.
- **D4** Hosting target and git repository.
- **D5** Tools as plain server functions (recommended) or provider-native tool calling.
- **D6** Model-call budget per turn (section 4.4).
- **D7** Steering updates in section 6, applied after approval.
- **D8** Emergency number text and whether to add regional sources.
- **D9** Confirm the category reading in row 2.

### 2.4 Decisions (approved 2026-12-03)
- **D1** SUPPLIES is shown in General mode, in the calm layout. The Weapons category is hidden there. This reverses the earlier "hide inventory in General" change, which stays until Step 4. Inventory goes into a prompt only for agents that use it.
- **D2** The tabs are RECON / SUPPLIES / INTEL in both modes.
- **D3** State stays in the browser. The server validates it on every request, keeps modes separate, and never persists location.
- **D4** Git is initialised (branch `main`). The baseline commit is `3b80a92`, 2026-12-03 09:43 +05:00. Host: Render free web service. Steps in `docs/DEPLOY.md`. You create the GitHub repo and the Render account.
- **D5** Tools are plain server functions run by the agent loop.
- **D6** Model calls follow `docs/specs/specs.md` section 14 (section 3.5 below).
- **D7** Steering files updated to point to `docs/specs/specs.md` and `docs/specs/design.md`. Note: the folder is `docs/specs/`, not `docs/spec/`.
- **D8** Default emergency contact is "Rescue 1122, Punjab, Pakistan", configurable with `EMERGENCY_NUMBER_LABEL` and `EMERGENCY_REGION`. Built in Step 1.
- **D9** The category reading is confirmed. Migration must not lose saved items. Anything that maps to nothing goes to Other.

## 3. Architecture

### 3.1 Request flow
```
browser (state, history, inventory) --POST /api/assess--> server
  1. validate and size-limit input, rate limit
  2. pre-check (rules). On a match emit `precheck` event with static steps.
  3. orchestrator A0 updates state, picks specialists (rule-based routing first)
  4. A1 first if injuries exist, then independent specialists in parallel (max 4)
  5. merge, dedupe, constraints win
  6. A7 reviews (rules first, one model call), one revision round at most
  7. emit `final` with plan, state, sources, origin
  any failure, timeout or invalid output -> rule-based fallback, `degraded: true`
```
Events: `agent_start`, `agent_done`, `precheck`, `final`, `error`.

### 3.2 Modules
```
server/
  agents/   orchestrator.js, medical.js, shelter.js, supplies.js, tactical.js, recon.js, comms.js, reviewer.js
  tools/    searchKb.js, inventory.js, weather.js, places.js, threats.js, contacts.js
  state/    schema.js            (validate and merge; no store if D3 is the browser)
  rag/      ingest.js, search.js
  loop.js                        (limits, timeouts, schema validation, fallback)
  precheck.js  fallback.js  ai.js  agent.js (entry point, unchanged name)
kb/{medical,shelter,supplies,movement,comms}/*.md
tests/
```
Files stay small, one job each. Specialists return proposed changes only. Only the orchestrator writes the state.

### 3.3 Validation
Every agent output is checked against a schema (specs section 5). A bad output counts as a failure of that agent. If a required specialist fails, the turn falls back and says so. Retrieved text and user text are passed to the model as quoted data.

### 3.4 Citations
Sources shown in the UI come only from IDs returned by `search_kb`. Model-supplied sources are dropped, as today. If nothing is retrieved the UI says no source was found.

### 3.5 Model and token plan (specs.md section 14, approved as D6)
Section 14 overrides the limits in specs.md section 5 where it is stricter.

| Part | Model | Calls per turn |
|---|---|---|
| Pre-check, weapon guard, retrieval, A5 map | None (code) | 0 |
| A0 Orchestrator | Rules first, a small model only if unclear | 0-1 |
| A1-A4, A6 specialists | Small model (Gemini Flash-Lite in the plan) | 1 each, **max 2 specialists** |
| A7 Reviewer | Code checks always, model only for critical, high or merged plans | 0-1 |
| Fallback 1 | One combined call to a second provider (Groq openai/gpt-oss-120b in the plan) | 1 |
| Fallback 2 | Rule-based | 0 |

- **Max 4 model calls per turn.** About 2,500 input and 600 output tokens per call. Top 3 retrieved chunks, state as compact JSON, last 4 messages only.
- Retrieval runs in code before the call. No open-ended tool loops: at most one extra call if an agent needs more data.
- Identical requests are cached. Specialists dropped by the 2-specialist cap are queued by priority.
- Calls and tokens are logged per day (counts only, no user text). At 80% of quota the app switches to combined single-call mode. On HTTP 429: back off once, then fall back.
- Each agent's provider and model come from `.env`: `AI_PROVIDER_<AGENT>`, `AI_MODEL_<AGENT>`. Model ids and quotas must be checked in each provider console, because free limits change.
- Tests use a mocked provider. Development uses mocks or a separate cheap model.
- Inventory goes into a prompt only for agents that use it.
- Note: the current adapter speaks the OpenAI-compatible protocol. Providers that offer that protocol work with a different `AI_BASE_URL`. Others need a new adapter, decided in Step 2.

## 5. Inventory categories (design wins)
| Old category (saved data) | New category |
|---|---|
| Drinking water | Water |
| Food | Food |
| Medical supplies | Medicine |
| Tools and equipment | Tools, or Light and power when the name is a light or power item (flashlight, torch, lantern, battery, power bank, charger, lighter) |
| Shelter | Shelter and clothing |
| Clothing | Shelter and clothing |
| Communication devices | Communication |
| Transportation | Other |
| Other resources | Other |
| (new) | Weapons, available in Apocalypse mode only |

Migration runs on load, keeps names, quantities and ids, and merges items that become identical (same name, same new category) by adding quantities up to the cap. The server accepts both old and new names during one release, so a stale browser tab does not fail. `inferCategory` rules and the fallback's inventory tags (`water`, `injury`, `trapped`, `supplies`) are updated to the new names. Weapons entries are rejected outside Apocalypse mode.

## 6. Steering updates proposed (applied only after you approve)
- `product.md`: replace "F01-F07 frozen" with a pointer to the v2 spec and this spec folder.
- `tech.md`: multi-agent allowed behind `runAgent`; RAG over `kb/`; browser-held state; tests allowed for new core logic.
- `structure.md`: new folders (`server/agents`, `tools`, `state`, `rag`, `kb`, `tests`) and the new spec folder.
- `dev-rules.md`: spec path becomes `docs/specs/specs.md` and `docs/specs/design.md`.
- `security.md`: no change except noting that pre-check text is sourced where the KB covers it.

## 7. UI design

### 7.1 Tabs and layout
RECON, SUPPLIES, INTEL in both modes (D2). Until Step 4, General still shows Assess / Inventory / Knowledge, and its inventory tab is hidden. Desktop and phone layouts follow `docs/specs/design.md` section 5. On RECON the chat, input and ASSESS button are visible without scrolling. The fiction banner becomes one line after its first view (remembered in session storage) and never disappears.

### 7.2 Apocalypse HUD (step 4)
- **Frame:** a CSS device bezel around the main area: dark rounded border, corner screws drawn with CSS, a green inner glow. Angular panels use `clip-path` corner cuts. Scanlines are off under reduced motion.
- **Header:** shield logo (inline SVG), title, real clock from `Date` updated each minute, mode toggle. No battery.
- **Panels:** Situation report, Survival protocol, Agent activity, Threat gauge (compact). Existing content, new skin.
- **Alerts:** Nearby Threat box lists `result.threats`. Emergency Alert box shows the pre-check or Critical reason and the emergency number text. Both are hidden when there is nothing to show.
- **Not built:** health, thirst, hunger and stamina bars, map image, location card, missions, settings, battery, equip or drop or inspect buttons.

### 7.3 SUPPLIES (both modes; General uses the calm layout and has no Weapons category)
- Grid of tiles: category icon (inline SVG, one stroke style), item name, quantity badge. Empty slots show "+" and open the add form. Grid shows items in category order, 12 slots minimum.
- Detail panel for the selected item: name, category icon and label, quantity - and +, Edit, Remove, Pin to quick access. Keyboard: arrow keys move through the grid, Enter selects.
- Quick access: 4 slots stored in localStorage as item ids (`sg-quick`). A removed or renamed item clears or updates its slot.
- Warnings: low water or low food from quantities, shown above the grid. "Use 1" asks for confirmation.
- Icons are per category (9 plus "+", shield, alert, radar-style threat mark), not per item, because items are free text.

### 7.4 States and accessibility
Loading, empty, error, degraded, critical and no-threats states follow R25. Urgency always has a text label. Focus styles and aria labels on every icon button.

## 8. Build order (design.md) and where each piece goes
1. Deploy and pre-check tests. 2. State, core agents A0/A1/A2/A7, Recon stage 1, "Do this now", activity panel. 3. RAG and INTEL. 4. SUPPLIES redesign, HUD restyle, A3, A4, A6. 5. Recon stage 2: A5, map, feeds. 6. Check-in timer, polish, scenarios, docs.
If time runs short, cut as specs.md says: map extras (step 5), then quick access, then A6. Never cut the pre-check, A7 or the tests.
