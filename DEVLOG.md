# Development Log

Write entries during the build, not retrospectively. Add one entry after each meaningful spec/task.

## Entry template

### YYYY-MM-DD — [Task or spec name]
- **Goal:**
- **What I asked Kiro to do:**
- **Kiro feature used:** (Spec / Agent / Hook / MCP / Autopilot / other)
- **What changed:**
- **Checks performed:**
- **Result:** (Pass / Partial / Blocked)
- **Decision or lesson:**

---

## Build entries

### 2026-11-29 — Survival Guardian skeleton
- **Goal:** Runnable skeleton: Node/Express server, plain HTML/CSS/JS frontend, stub agent. No real AI call or knowledge base.
- **What I asked Kiro to do:** Build chat screen, General/Apocalypse mode toggle, a stub agent returning hardcoded structured JSON (urgency, assessment, questions, plan.do, plan.avoid, sources), placeholder panels (urgency, action plan, inventory), `.env.example`, and a README run section. Start with one command.
- **Kiro feature used:** Agent (Autopilot), steering files (`dev-rules.md`, `security.md`, `tech.md`).
- **What changed:** Added `package.json`, `server/index.js` (`POST /api/chat` with input validation), `server/agent.js` (stub), `public/index.html`, `public/styles.css`, `public/app.js`. Updated `.env.example` (PORT) and the README Run section. Express is the only dependency.
- **Checks performed:** `npm install` completed. `npm start` hit `EADDRINUSE` because another process already held port 3000 on this machine; I did not kill it. The retry on another port was cancelled, so the server start, `/api/chat` and the chat UI were not run end to end.
- **Result:** Partial (code written, runtime not verified)
- **Decision or lesson:** `docs/spec.md` does not exist in the repo, so the design/tasks specs were not generated and the skeleton follows the prompt and steering files only. Need the frozen requirements before writing `design.md` and `tasks.md`. On Windows PowerShell, use `npm.cmd` because script execution is disabled.

### 2026-11-29 — Two-theme UI restyle (Field Ops / Outbreak)
- **Goal:** Restyle the UI with a theme per mode. Styling and theme switching only.
- **What I asked Kiro to do:** Field Ops (General): charcoal, orange accent, monospace headings, CSS topographic pattern. Outbreak (Apocalypse): near-black, toxic green and blood red, scanlines, flickering title, biohazard symbol. Shared urgency badge colors with text labels, hover and focus-visible states, reduced-motion support, phone layout. System fonts only.
- **Kiro feature used:** Agent (Autopilot).
- **What changed:** Rewrote `public/styles.css` using CSS variables per theme. `public/app.js`: mode toggle sets `theme-field-ops` or `theme-outbreak` on `<body>` and saves the mode in localStorage key `sg-mode`, restored on load. `public/index.html`: body theme class and biohazard symbol in the title. No agent logic, features or dependencies changed.
- **Checks performed:** `node --check public/app.js` passed. Not opened in a browser: theme switching, persistence on reload, phone layout and reduced-motion behavior are untested.
- **Result:** Partial (styling written, visual check pending)
- **Decision or lesson:** Urgency badge classes (critical, high, moderate, low) exist in CSS but nothing applies them yet. The stub agent returns `"medium"`, which needs mapping to Moderate when the badge is wired up.

### 2026-11-29 — Agent F01-F03 (assessment, urgency, action plan)
- **Goal:** Structured agent response with Critical/High/Moderate/Low urgency and a do/next/prepare/avoid plan, with safety pre-check, AI adapter, and rule-based fallback.
- **What I asked Kiro to do:** Write `specs/survival-guardian-agent/` (requirements, design, 3 tasks) from `docs/specs.md`, then implement them and test with sample inputs.
- **Kiro feature used:** Spec files + Agent (Autopilot).
- **What changed:** New `server/precheck.js`, `server/ai.js` (provider-neutral, env-configured, built-in fetch), `server/fallback.js`; rewrote `server/agent.js`; `public/app.js`, `index.html`, `styles.css` render badge, reason, origin note and plan sections with loading and error states; `.env.example` lists AI_* names.
- **Checks performed:** Ran the server on port 3456 (3000 is taken). Via `/api/chat`: not breathing, severe bleeding, fire, drowning gave Critical from the pre-check. Earthquake, snakebite, flood gave High; no water gave Moderate; preparedness gave Low; zombie outbreak (Apocalypse) gave High, all from the fallback. Empty message returned HTTP 400. Against a local mock AI endpoint: valid JSON (fenced, lowercase urgency) was accepted as `origin: ai` and invented sources were dropped; junk output and HTTP 500 fell back; pre-check still won when the AI was failing. Not tested: a real AI provider, and the UI in a browser (only `node --check`).
- **Result:** Partial (server verified, UI rendering unverified)
- **Decision or lesson:** `sources` stays empty until the knowledge base exists. Fallback and pre-check output is labelled in the UI so it is never presented as an AI assessment. Pre-check is keyword-only and has no negation handling or self-harm coverage.

### 2026-11-29 — Inventory Manager (F04)
- **Goal:** Add, view and remove inventory items (name, quantity) in localStorage, sent with every chat request.
- **What I asked Kiro to do:** Write `specs/survival-guardian-inventory/` (requirements, design, 2 tasks) and implement it with empty state and invalid-input handling.
- **Kiro feature used:** Spec files + Agent (Autopilot).
- **What changed:** New `public/inventory.js` (logic) and `server/inventory.js` (server-side sanitising, max 50 items). `server/index.js` sanitises inventory. `public/app.js`, `index.html`, `styles.css`: inventory form, list, remove buttons, empty state, inline errors; chat sends inventory.
- **Checks performed:** 27 Node logic checks passed. 23 headless Edge checks against the running app passed: empty state, blank/zero/decimal/too-long input rejected and not saved, duplicate names merge, persists and removal persists after reload, HTML in names shown as text, inventory reached the agent (mock AI echoed it), empty inventory sent as "none recorded", corrupt storage shows empty state, no overflow at 375px, no JS errors.
- **Result:** Pass
- **Decision or lesson:** Edit and categories from Feature 5 are not built yet. The rule-based fallback does not use inventory; only the AI prompt does.

### 2026-12-02 — Drop inventory from General mode requests (token saving)
- **Goal:** Use the fewest tokens in General survival mode by not sending or prompting with inventory.
- **What I asked Kiro to do:** Remove inventory from general mode in a way that uses the minimum tokens.
- **Kiro feature used:** Agent (Autopilot).
- **What changed:** `public/app.js`: the request sends `inventory` only when the mode is apocalypse, otherwise `[]`. `server/agent.js`: `runAgent` clears inventory unless the mode is apocalypse, and the `Inventory:` line is left out of the AI user prompt in General mode. The inventory tab and stat cards are unchanged.
- **Checks performed:** None run. No server start, no request to `/api/chat`, no browser check.
- **Result:** Partial (code changed, not verified)
- **Decision or lesson:** `SYSTEM_PROMPT` still says "consider the user's inventory" and mentions the inventory as data; left as is to avoid touching the prompt. Hiding the inventory UI in General mode was not requested and is not done. This entry was written after the change, not during it.

### 2026-12-02 — Apocalypse Mode (F07) verification and close-out
- **Goal:** Finish `specs/survival-guardian-apocalypse/tasks.md` (tasks 1 and 2).
- **What I asked Kiro to do:** Complete the open Apocalypse tasks, then say what is left.
- **Kiro feature used:** Agent (Autopilot).
- **What changed:** The Apocalypse code was already in place (prompt, fiction label, pre-check note, fallback entries, banner, Exit button, theme). I changed only `public/index.html`: the inventory panel note now says inventory is used in Apocalypse Mode only (it said "shared by both modes", which became wrong after the token-saving change). Ticked both tasks in `tasks.md`.
- **Checks performed:** 28 Node checks on the agent (fallback and a mock AI endpoint, demo scenario steps 3 and 6, pre-check, labelling, prompt contents). 39 headless Edge checks on the running app (demo flow steps 2-8, banner, theme, Exit, mode switch, inventory payload per mode, 375px width, no JS errors). All passed. No real AI provider was used. The test scripts were temporary and are not in the repo.
- **Result:** Pass
- **Decision or lesson:** F07.6 says a mode switch starts a new session. The app keeps one session per mode instead, so chats never mix and nothing is lost on a switch. Also confirmed the earlier General-mode inventory change: General requests carry no inventory and the AI prompt has no inventory line. In this terminal, command output was unreliable, so results were written to a file and read back.

### 2026-12-02 — Hide inventory UI in General mode
- **Goal:** Remove the inventory from General mode in the UI too. The earlier change only stopped sending it.
- **What I asked Kiro to do:** User reported the inventory was still visible in General mode.
- **Kiro feature used:** Agent (Autopilot).
- **What changed:** `public/app.js` (`setTheme`) hides the Inventory tab and its stat card unless the mode is Apocalypse, and leaves the inventory view if it was open. `public/tabs.js`: arrow keys skip hidden tabs. `public/index.html`: id on the stat card. `public/base.css`: `.stats.no-inv` grid so the remaining cards fill the row (2 columns on phones).
- **Checks performed:** 15 headless Edge checks passed: tab and stat card hidden in General, shown in Apocalypse, inventory view closes on switch to General, ArrowRight skips the hidden tab, still hidden after reload, no overflow and 2 stat columns at 375px, no JS errors.
- **Result:** Pass
- **Decision or lesson:** The first request was read narrowly as token saving (the payload). I should have said that the visible UI was unchanged and asked. Saved inventory stays in localStorage and returns in Apocalypse Mode.

### 2026-12-02 — v2 multi-agent plan (specs only)
- **Goal:** Turn `docs/specs/specs.md` and `docs/specs/design.md` into requirements, design and tasks, and list conflicts with the code and steering.
- **What I asked Kiro to do:** Read the new docs with the code, `specs/` and `.kiro/steering/`, list conflicts (design.md wins on build order and inventory categories), update the specs, write no app code until approval.
- **Kiro feature used:** Agent (Autopilot), spec files.
- **What changed:** New `specs/survival-guardian-multiagent/` with `requirements.md`, `design.md` (27 conflicts and 9 decisions) and `tasks.md` (6 steps in design.md order). No app code and no steering files changed.
- **Checks performed:** One check of the current pre-check: "isn’t breathing" and "can’t breathe" with curly apostrophes do not match. No heatstroke rule and no weapon guard exist. Nothing else run.
- **Result:** Partial (draft waiting for approval)
- **Decision or lesson:** The project folder has no git repository and no `tests/` folder. Steering points to `docs/spec.md`, which does not exist.

### 2026-12-03 — v2 Step 1: pre-check fix, heat stroke, weapon guard, tests, deploy prep
- **Goal:** Fix the pre-check first, with tests. Add the heat-stroke rule and the weapon-request guard. Prepare deployment to Render. Stop after Step 1.
- **What I asked Kiro to do:** Approved the v2 plan with answers D1-D9. Step 1: pre-check tests for straight and curly apostrophes, "not breathing", "stopped breathing", "can't/cant breathe"; heat-stroke rule; weapon guard; init git (check `.env` and `node_modules` are ignored and no secrets); Render steps; steering updates; stop and show results.
- **Kiro feature used:** Agent (Autopilot), spec files, steering files.
- **What changed:** New `server/text.js` (normalises curly apostrophes, odd spaces, zero-width characters), `server/emergency.js` (configurable contact, default Rescue 1122, Punjab, Pakistan), `server/guard.js` (weapon and combat guard, no model call). `server/precheck.js` now normalises input, matches more "not breathing" forms and has a heat-stroke rule (steps follow CDC first-aid guidance; no KB source link yet). `server/agent.js` runs the guard and pre-check before any AI call and cleans the text the fallback sees. `server/index.js` loads `.env` when present and has `GET /api/health`. `package.json` has `npm test`. New `tests/` (precheck, guard, fallback, inventory, agent with a local mock AI endpoint). `.env.example` has the emergency variables. Steering files updated (D7). New `docs/DEPLOY.md`. README refreshed. Specs: requirements, design (section 2.4 decisions, section 3.5 model plan from specs.md section 14) and tasks updated.
- **Checks performed:** `npm test`: 103 tests, 103 pass. One of my own tests failed on the first run because the test was wrong (a rename that really does clash). I fixed the test, not the app. Baseline check against the first commit: the old pre-check missed "isn’t breathing", "can’t breathe", "hasn’t been breathing", and both heat-stroke inputs. Live API check on a local server with no AI key: curly-apostrophe breathing and heat stroke gave Critical from the pre-check, the gun question gave a refusal in both modes, an ordinary message gave the fallback, an empty message gave 400, `/api/health` gave 200. Secret scan of the project files found nothing. `.env`, `.env.local` and `node_modules` are ignored and not staged. Not tested: the deployed site (it does not exist yet), a real AI provider, the browser UI after these changes (no UI file changed).
- **Result:** Partial (code and tests pass; deploy waits for your GitHub repo and Render account)
- **Decision or lesson:** The guard is keyword based. A phrasing it misses goes on to the normal agent, and the A7 reviewer (Step 2) is the second line of defence. The `.env` loader needs Node 20.12 or newer, so on Render set `NODE_VERSION` to 22. The folder you named `docs/spec/` is really `docs/specs/`, and the steering files use the real path. The heat-stroke steps are not yet linked to a source in the app (Step 3).
- **Commits:** baseline `3b80a92` (2026-12-03 09:43 +05:00), Step 1 `d0cb966` (2026-12-03 12:58 +05:00). The secret scan of changed files found two false positives (a dummy test key and a variable restore in `tests/agent.test.js`). Nothing was pushed: there is no remote yet.

### 2026-12-03 - Connect to GitHub, keep earlier history, trim docs
- **Goal:** Put the project on the existing GitHub repo without losing the earlier version, and clean up docs.
- **What I asked Kiro to do:** Keep the necessary parts of the earlier version, update the README, delete the competition checklist and the other organizer doc, and say what to change in the steering rules.
- **Kiro feature used:** Agent (Autopilot).
- **What changed:** Added `origin` (https://github.com/ashpokkk/Kiro). The remote `main` held 4 commits from 2026-11-29 with the first skeleton. I merged them with the "ours" strategy: the history is kept and the files are exactly the current ones. The only file the old version had that the current one lacks is `public/styles.css`. Nothing loads it any more (`index.html` uses `base.css` and the two theme files), so it is not restored; it stays in the history. The old version had stopped tracking `.gitignore` and `.env.example`. They stay tracked here. Deleted `docs/COMPETITION_CHECKLIST.md` and `docs/QUESTIONS_FOR_ORGANIZERS.md` (recoverable from git history). README: repository line, architecture list, inventory note, specs pointer. Two spec lines that named the checklist were reworded.
- **Checks performed:** The merge left the tree identical to the previous commit. The old remote history was scanned: no secret patterns. Before the commit: `npm test` 103 of 103 pass, no secret patterns in changed files, `.env.example` is the only env file tracked, `node_modules` not tracked.
- **Result:** Partial (not pushed yet at the time of this entry)
- **Decision or lesson:** Not force-pushing keeps the old commits. The checklist items that still matter (hook and MCP, architecture and AWS write-up, demo rehearsal) are in task 6.4 of the multi-agent plan.

### 2026-12-03 - Steering aligned with kiroween.md, MIT licence, Node 20.12+
- **Goal:** Make the steering files agree with the Kiroween rules, add the licence the submission needs, fix the Node version, and push to GitHub.
- **What I asked Kiro to do:** Update all files in `.kiro/steering/` to agree with `kiroween.md` without repeating it; fix every reference to a missing `spec.md`; add an MIT LICENSE (2026, Ayesha Eman Nasr); set Node to 20.12+ in `package.json`, README and `tech.md`; run tests, check the staged files, commit and push without force.
- **Kiro features used:** Agent (Autopilot) for the edits and checks; steering files, including `kiroween.md` (inclusion: always), which set the rules for this session. Specs were read, not changed. No hooks or MCP servers were used.
- **What changed:** Rewrote `product.md` (pillars Recon, Supplies, Intel; feature table checked against the code; multi-agent, RAG and map planned after submission), `tech.md` (stack as built, tests, Render target), `structure.md` (real folder tree), `security.md` (existing rules kept, plus pre-check-first, no weapon guidance, no diagnosis, staged-file check), `dev-rules.md` (small changes, tests before commit, DEVLOG per session, never backdate, ask before features). No steering file mentions `spec.md` any more. Added `LICENSE` (MIT). Node `>=20.12` in `package.json` and the root entry of `package-lock.json`; README, `tech.md` and `docs/DEPLOY.md` say 20.12 or newer. README has a License section. `kiroween.md` itself was added by the owner and is committed in this push.
- **Checks performed:** `npm test`: 103 of 103 tests pass. Staged files checked: no `.env` file and no `node_modules`; `.kiro/steering/` including `kiroween.md` is staged. Not tested: the deployed site (not created yet).
- **Result:** Pass (code and docs). The push result is recorded in the next entry.
- **Decision or lesson:** Old DEVLOG lines and the multi-agent conflict log still name `docs/spec.md`. They describe the past and are left unchanged, because history is not rewritten.


### 2026-12-03 - Pushed to GitHub; rate limiting and input size limit on the chat endpoint
- **Goal:** Record the push, then protect the AI endpoint before it goes public: rate limits and a body size limit, with tests, plus Render steps.
- **What I asked Kiro to do:** Commit and push to origin main without force. Then add rate limiting and an input size limit on the AI endpoint, with tests, give the Render deployment steps, and ask before the next push.
- **Kiro features used:** Agent (Autopilot); steering files (`kiroween.md`, `security.md`, `tech.md`) for the rules. No hooks or MCP servers.
- **What changed:** Pushed `8b3ea7a` to https://github.com/ashpokkk/Kiro as a normal fast-forward from `01899c4` (no force). New `server/app.js` builds the Express app (routes moved from `index.js`, which now only loads `.env` and starts it). New `server/ratelimit.js`: in-memory fixed-window limiter, bounded memory. `POST /api/chat`: JSON body limit 64 KB (413 with a JSON error), broken JSON gives 400 JSON, message limit 2000 characters kept. Rate limits 10 per visitor IP and 60 site-wide per minute by default, configurable, then 429 with `Retry-After`. Over the limit, pre-check and weapon-guard replies are still sent. A visitor already over its own limit does not use up the site-wide budget. `TRUST_PROXY` sets the proxy hop count (1 on Render). `server/agent.js` exposes `safetyReply` (same safety checks, no AI call). New tests `tests/ratelimit.test.js` and `tests/server.test.js` (HTTP, AI off). `.env.example`, `docs/DEPLOY.md`, README and steering (`tech.md`, `security.md`, `structure.md`, `product.md`) updated.
- **Checks performed:** `npm test`: 119 of 119 pass (16 new). A real `npm start` on port 3461 served `/api/health` and the page. Not tested: the limits on Render itself (not deployed), and how many proxy hops Render uses. I could not confirm that from Render's docs, so `docs/DEPLOY.md` has a check for it.
- **Result:** Pass (local). Committed locally, not pushed: waiting for approval.
- **Decision or lesson:** Counts live in memory, so they reset when the free instance sleeps or restarts. That is acceptable for one small instance and needs no store. The chat UI already shows the server's error text, so a 429 reads "too many requests, please wait N seconds" with the emergency-services line. No UI change was needed.


### 2026-12-03 - Cinematic Apocalypse UI: visual supplies, recon scan, atmosphere
- **Goal:** Make the interface feel like a survival computer without breaking any feature, faking data, or adding game-style health metrics.
- **What I asked Kiro to do:** A cinematic UI and motion pass: keep the Outbreak identity; real item visuals in the inventory; scene-style animations; a discreet fiction notice; a compulsory map; no health, stamina, hunger or thirst bars in a real-world app.
- **Kiro features used:** Agent (Autopilot); steering files (`kiroween.md`, `product.md`, `security.md`) for the scope and honesty rules. No hooks or MCP servers.
- **What changed:** New `public/item-art.js`: 23 drawn, lit SVG objects (water bottle, can, ration pack, first-aid kit, medicine, bandage, flashlight, battery, rope, knife, wrench, radio, phone, tent, bedroll, jacket, boots, lighter, compass, map, backpack, bicycle, crate), chosen from the item's actual name with a fallback per category. `public/inventory-ui.js` rewritten as an equipment grid: "+" slots open the add form, items drop into their slot, merged quantities count up with a "+N" marker, removal plays an exit animation, and an inspect panel tilts the object under the pointer and handles quantity, edit and remove. The data layer (`inventory.js`) is unchanged. New `public/scan.js`: while an assessment runs, the situation panel shows the real steps and then the real threat count and urgency. New `public/motion.css`: fog, screen wipe, Critical alert light, header sensor sweep and refined glitch, compact fiction notice. `app.js`: scan, staggered threat lines, "Emergency steps: do this now" on Critical, HUD clock from the device. `tabs.js` fires a tab event. Favicon added. Steering and README updated.
- **Checks performed:** `npm test`: 158 of 158 pass (35 new item-art tests). Headless Edge: 59 of 59 checks pass, with screenshots reviewed at 1366x900 and 375x812. The checks cover: art per item; add, merge (2 -> 5) and NEW marker; inspect, + and edit; remove animation; keyboard arrows; persistence and payload; scan during a real request and result after; Critical alert; General unchanged; no overflow at 375px; reduced motion (no fog motion, instant removal); no console errors. The first browser run showed the red vignette covering most of a phone screen and a favicon 404; both were fixed and re-tested.
- **Result:** Partial. The map is not built and waits for a decision.
- **Decision or lesson:** No 3D library: the app has no build step, and CSS perspective with lit SVG gives depth at no download cost. The radar shows only that work is in progress and never places threats, because no threat has a location. No firearm picture was drawn. No health or stamina meters, as the owner asked.


### 2026-12-04 - Map screen (General and Apocalypse); kiroween.md updated
- **Goal:** Add the compulsory map in a basic, honest form before submission.
- **What I asked Kiro to do:** Update `kiroween.md` to allow the map. Keep the map to the necessary things. Add the map to General mode without threat markers. Do not add inventory to General mode.
- **Kiro features used:** Agent (Autopilot); steering files (`kiroween.md` updated by the owner's approval, `security.md`, `tech.md`). No hooks or MCP servers.
- **What changed:** `kiroween.md`: a basic map is approved before submission, with its scope written down. Added Leaflet 1.9.4 (BSD-2-Clause, pinned, 0 vulnerabilities), served by the app from `/vendor/leaflet`. New `public/map-store.js` (marker rules and session storage; General cannot hold threat markers, Apocalypse threats are always simulated), `public/map-ui.js` (map, "Locate me", placing, detail panel, status change, remove, list, legend) and `public/map.css` (dark tiles per theme, marker shapes and severity colors, drop-in and detection ring, Apocalypse radar sweep and grid). New MAP tab in both modes. `app.js` fires `sg:mode` and `sg:result` so the map can offer the last assessment's threats as labels. The inventory stays hidden in General mode. README and steering updated.
- **Checks performed:** `npm test`: 164 of 164 pass (6 new map-store tests). Headless Edge map checks: 44 of 44 pass. They cover: tiles and attribution, zoom; General kinds without threats; placing by click and from the keyboard; location allowed and shown but not stored; permission refused, with the map still working; Apocalypse kinds and SIMULATED labels; threat labels from a real assessment; critical marker; mark cleared; remove; session persistence and mode separation; Enter on a focused marker; long names inside the panel; no overflow at 375px; reduced motion; labels never rendered as HTML; no console errors. The earlier UI checks: 59 of 59 still pass. First runs failed 4 checks: 3 were test mistakes, and 1 was a real bug (Enter on a marker did nothing), fixed with a keydown handler. A long-name overflow was seen in a screenshot and fixed.
- **Result:** Pass
- **Decision or lesson:** The app has no location data for threats, so it never places one itself. You place them, and in Apocalypse mode they are labelled simulated. No routes, place search or live feeds (planned after submission). The map's starting view is Lahore, to match the default emergency region. It is not presented as the user's position.


### 2026-12-04 - Map: example labels for each marker type
- **Goal:** Make placing markers quicker with ready examples such as hospitals, police stations and clinics.
- **What I asked Kiro to do:** Add example markers, for example hospitals, police stations or clinics as safe places, and other examples for different scenarios.
- **Kiro features used:** Agent (Autopilot); steering (`kiroween.md` map scope, `security.md`). No hooks or MCP servers.
- **What changed:** `public/map-store.js` has example labels per mode and marker type. General: safe places (Hospital, Clinic, Police station, Fire station, Pharmacy, Rescue 1122 station, Community shelter, Higher ground), meeting points and notes; no threat examples. Apocalypse: threats with a suggested severity (Infected horde: Critical, Hostile survivors: High, Blocked road: Low...), safe places and objectives. Threats from the last assessment are listed first. `map-ui.js` shows them as chips: picking one fills the label (and severity), then the user taps the map. `map.css` styles the chips.
- **Checks performed:** `npm test`: 166 of 166 pass (2 new: examples exist for every type, none in General threats, none about weapons). Headless Edge map checks: 52 of 52 pass (examples fill the label and severity, place correctly, clear after placing; assessment threats first). Screenshot reviewed.
- **Result:** Pass
- **Decision or lesson:** Examples do not place markers automatically. The app has no list of real hospital or police locations, and made-up positions could mislead someone in a real emergency. The base map already shows real hospitals and clinics, so users can mark them where they are.


### 2026-12-04 - Real-time 3D item inspection (Three.js)
- **Goal:** Make key survival equipment feel physical: real 3D objects you can turn, not just drawings.
- **What I asked Kiro to do:** Investigate Three.js, React Three Fiber, Drei, Framer Motion, GLTF models and post-processing for this stack, then add 3D now, without wasting credits.
- **Kiro features used:** Agent (Autopilot); steering (`kiroween.md` for the deadline and the art and licence rule, `tech.md`). No hooks or MCP servers.
- **What changed:** React Three Fiber, Drei and Framer Motion were not used: they need React and a build step, which would mean rebuilding the frontend a day before the deadline. Added Three.js 0.187.0 (MIT, pinned, 0 vulnerabilities), served from `/vendor/three` with an import map. New `public/item3d.js`: 3D models built from shapes in code (no downloaded art) for water bottle (clear plastic), can, first-aid kit, flashlight (glowing lens), battery and rope; studio reflections, soft shadow, theme rim light. It loads only when such an item is inspected; one renderer is reused; it draws only during the arrival (drop, bounce, turn) and while the user drags (with gentle inertia) or presses the arrow keys. Other items, no WebGL, or a failed load keep the SVG drawing. Reduced motion skips the arrival. `inventory-ui.js` hands the stage to the 3D view; `motion.css` adds the canvas and a "Drag to turn" hint; `server/app.js` serves the Three.js files.
- **Checks performed:** `npm test`: 166 of 166 pass. Headless Edge with WebGL 2 (SwiftShader): 15 of 15 3D checks (3D for all 6 models, canvas present, drawing hidden under 3D, stage focusable, drag, one renderer reused, no 3D and drawing shown for an item without a model, quantity still works with 3D, no console errors). Earlier UI checks: 59 of 59 still pass. Screenshots reviewed. The rope looked like a flat disc, so it was given a thinner, darker strand and a view from above. The first run failed because `require.resolve("three/package.json")` is blocked by the package's exports; fixed by resolving from the main file.
- **Result:** Pass
- **Decision or lesson:** Three.js 0.187 has no minified build, so the first 3D view downloads about 2.1 MB once (cached after). It is never loaded for users who do not open a 3D item. GLB models were skipped so no third-party art needs licence checks before the deadline.


### 2026-12-04 - Chat-managed inventory, equipment slots, map links to assessments
- **Goal:** One inventory that both the Supplies screen and the chat use, game-style equipment slots, and a map tied to real assessment data.
- **What I asked Kiro to do:** A game-quality pass: manage supplies by natural conversation with confirmed results; one authoritative inventory kept in sync live; recognisable visuals per item (including a crowbar); stackables stack and tools get their own slots; a tactical map using real data, with routes only if routing exists; test it all.
- **Kiro features used:** Agent (Autopilot); steering (`kiroween.md`, `security.md`, `product.md`). No hooks or MCP servers.
- **What changed:** New `public/inventory-intent.js` (rule-based understanding of inventory requests, shared by server and browser) and `server/inventory-tool.js` (answers questions from the inventory the browser sends, returns changes as operations; no AI call). `server/agent.js` routes inventory requests to the tool after the safety checks, in Apocalypse Mode only (General has no inventory, as decided). `public/inventory-ui.js` gains `apply()`: chat changes go into the same localStorage store as the Supplies screen, the grid updates and animates at once, and the chat reports only what really happened, including refusals ("You only have 2") and a warning if saving failed. `app.js` shows those confirmed results without touching the assessment panels. `inventory.js`: tools (crowbar, knife, flashlight, radio, tent...) get one slot each; consumables stack. Supplies is split into Equipment and Supplies sections; tools have no +/- buttons. Crowbar added to the drawn art and the 3D models. Map: "Detected in last assessment" list with Place buttons, and a straight-line distance and direction to the selected marker (labelled "not a route") while your location is shown. "What's in my inventory?" added to the Apocalypse quick updates.
- **Checks performed:** `npm test`: 193 of 193 pass (27 new: parser cases, scenario messages that must not be read as commands, name matching, server tool answers, Apocalypse-only, emergency first, slots vs stacks, stacking onto stored names). Headless Edge, chat inventory: 26 of 26 pass (query from stored data; "three more" 2 -> 5 in store and tile without reload; crowbar art in Equipment; 2 more crowbars = 3 slots with one name; use 4 -> 2; over-use refused; missing item refused; item query; panels untouched; stat card in sync; scenario still assessed; persisted after reload; General does not answer; map detected list, Place, straight line). UI 61 of 61, map 52 of 52, 3D 15 of 15. Problems found and fixed during the runs: names were saved in lowercase; "crowbars" made a second name; loose names did not stack. Test-only fixes: a rate limit hit by the test's many messages, two expectations.
- **Result:** Pass
- **Decision or lesson:** The inventory stays in the browser because the server keeps no user data (D3). The server tool reads the copy sent with the message, and the browser applies the change and confirms it. Route-finding needs an external routing service, which is out of scope before submission, so the map shows only a straight line and says so. No weapons were added.


### 2026-12-04 — Map: real nearby place search (Overpass API)

- **Goal:** Clicking Hospital, Clinic, Police Station or Fire Station on the map finds real places near the user and drops markers, instead of just filling in a label.
- **What I asked Kiro to do:** Fix the existing map category buttons so they actually search OpenStreetMap near the user's location and show results on the map.
- **Kiro feature used:** Agent (Autopilot).
- **What changed:** `server/app.js`: added `/api/nearby` proxy route so the browser never calls Overpass directly (avoids CORS). `public/map-ui.js`: category preset buttons trigger `findAndMark()` — gets location, calls `/api/nearby`, drops green safe-place markers for the nearest results, flies the map to fit them. Clicking a found marker saves it as a permanent user marker. `public/map.css`: `.sgm-found` blue marker style.
- **Checks performed:** Syntax checks passed. Existing 193 tests still pass. Tested in browser: Hospital and Clinic buttons show real places on the map in Lahore.
- **Result:** Pass
- **Decision or lesson:** Overpass public servers are unreliable at peak times (502, XML capacity pages). The proxy adds a second server fallback. Safe house, Rooftop refuge and Survivor camp have no public data and remain manual-only.


### 2026-12-04 — Survivor Status tab (hydration, nutrition, medication)

- **Goal:** Add a Survivor Status tab with hydration tracking, calorie intake logging, medication scheduling, chatbot integration, and reminder notifications.
- **What I asked Kiro to do:** Implement the full Survivor Status system following the same dual-environment pattern as inventory.js.
- **Kiro feature used:** Agent (Autopilot).
- **What changed:** New `public/status.js` (pure logic, browser + Node), `public/status-ui.js` (UI, localStorage persistence), `public/status.css` (dark card design matching the reference screenshot), `server/status-tool.js` (chat parsing for water/meal/medication statements and queries). `server/agent.js`: status tool wired in after inventory tool. `server/app.js`: status payload sanitized and passed to agent. `public/app.js`: status payload sent with every chat request; `origin: "status"` and `origin: "map"` replies handled. `public/index.html`: Status tab added (fifth tab), dark card layout with HTML entities for all emoji (encoding-safe). Three cards: Hydration (progress bar, log, target), Nutrition (calories, profile for Mifflin-St Jeor estimate), Medication (schedule, dose tracking, overdue reminders).
- **Checks performed:** Syntax checks passed. All 193 existing tests still pass. Tested: "I drank 500 ml", "I ate a granola bar", "I've had 250 calories", "I took my aspirin" all route to the status tool and update the UI.
- **Result:** Pass
- **Decision or lesson:** Profile data (age, height, weight) is stored in localStorage only, never sent to the server. The calorie estimate uses the Mifflin-St Jeor formula and is labelled as guidance only.


### 2026-12-04 — Chatbot integration with Inventory, Map and Status

- **Goal:** Make the chatbot work as a natural-language interface to all three features — reading and writing real data, not generating advice when a data lookup was asked for.
- **What I asked Kiro to do:** Inspect why "What's in my inventory?" and "How much water have I had?" fall through to the fallback, then fix it.
- **Kiro feature used:** Agent (Autopilot).
- **What changed:** `public/app.js`: inventory payload now sent in both modes (was apocalypse-only). `server/agent.js`: inventory always used (not gated on mode). `server/status-tool.js`: added query handlers for hydration ("how much water have I had?"), nutrition ("how many calories today?") and medication ("when is my next dose?", "have I missed any doses?"). New `server/map-tool.js`: answers map questions ("find nearby hospitals", "what markers do I have?") by reading the markers payload or directing to the Map tab. `server/app.js`: markers sanitized and passed to agent; `origin: "map"` handled. `public/app.js`: markers payload read from sessionStorage and sent with each chat request.
- **Checks performed:** Syntax clean. All tests pass. Verified: inventory queries work in General mode; calorie and hydration queries return actual numbers; "find nearby hospitals" returns a useful response.
- **Result:** Pass
- **Decision or lesson:** Map marker data lives in sessionStorage (tab-scoped), so the chatbot can only see markers placed in the current tab. This is consistent with how the map itself works.


### 2026-12-04 — Map search reliability: circuit breaker, cache, dedup

- **Goal:** Stop the map breaking on Overpass 502 / XML / timeouts. Degrade gracefully with cached results instead of showing errors.
- **What I asked Kiro to do:** Implement provider abstraction, in-memory cache, circuit breaker, dedup, stale fallback, and bounded timeouts. Do not redesign the UI.
- **Kiro feature used:** Agent (Autopilot).
- **What changed:** New `server/nearby.js`: replaces the inline Overpass code in `app.js`. Features: 20 s per-request timeout with explicit timer, circuit breaker (90 s skip after failure), three-server rotation with exponential backoff, non-JSON rejection before JSON.parse, in-memory cache (10 min fresh / 1 hr stale, ~5 km grid cells, 200-entry LRU cap), in-flight dedup (same search key waits for existing promise), background refresh when stale cache is served. `server/app.js`: `/api/nearby` route now delegates to `nearby.search()`; dead Geoapify code removed. `public/map-ui.js`: shows "cached — may be outdated" notice when stale results are served.
- **Checks performed:** Syntax clean. 17 existing tests pass. Tested: search returns results on first click; second click returns instantly from cache; server log shows circuit breaker skipping a downed server.
- **Result:** Pass
- **Decision or lesson:** Cache is in-process memory, so it resets on server restart. That is acceptable — results are fresh within 10 minutes of a restart. The circuit breaker prevents hammering a struggling server.


### 2026-12-04 — Map search: maps.mail.ru primary server, corrected OSM tags

- **Goal:** Fix 406 errors from Overpass and correctly map the four searchable category buttons.
- **What I asked Kiro to do:** Use maps.mail.ru as the first Overpass server (confirmed working). Set User-Agent to include contact email. Use exactly amenity=hospital, amenity=clinic, amenity=police, amenity=fire_station. Show name:en when available. Keep safe house / rooftop / survivor camp as manual-only.
- **Kiro feature used:** Agent (Autopilot).
- **What changed:** `server/nearby.js`: server order now maps.mail.ru → overpass-api.de → kumi.systems; User-Agent includes contact email; OSM_TAGS simplified to the four confirmed tags; normaliser uses `name:en` falling back to `name`. `public/map-ui.js`: NEARBY_TYPES maps Hospital→hospital, Clinic→clinic, Police Station→police, Fire Station→fire_station; Safe House / Survivor Camp / Rooftop Refuge have no entry and remain manual-only (label-set only).
- **Checks performed:** Syntax clean. All tests pass. maps.mail.ru confirmed working via curl before this change.
- **Result:** Pass
- **Decision or lesson:** Overpass servers require a contact email in the User-Agent for `Accept: application/json` to be honoured. Without it some servers return 406 or fall back to XML at HTTP 200.

### 2026-12-04 — Nearby search: more categories, marker placement fix
- **Goal:** Cover more survival-relevant place types and fix found markers landing in the wrong place.
- **What I asked Kiro to do:** Restore the pharmacy, water source, fuel station and supermarket search categories, and fix the nearby-marker longitude bug.
- **Kiro feature used:** Agent (Autopilot). No hooks or MCP servers.
- **What changed:** `public/map-ui.js`: `NEARBY_TYPES` grew to 8 entries (hospital, clinic, police, fire station, pharmacy, water source, fuel station, supermarket/"supply cache"), and marker placement reads `lng` from the `/api/nearby` response correctly.
- **Checks performed:** All existing tests pass; browser check showed real results for the new categories.
- **Result:** Pass
- **Decision or lesson:** This entry was written retrospectively from the commits (`1989fdc`, `543c235`), not during the session.

### 2026-12-05 — Multi-agent system, RAG, authoritative server store
- **Goal:** Move the chat from a single agent to a supervised multi-agent system with a knowledge retrieval layer and one authoritative server-side record store shared by the UI and the chatbot.
- **What I asked Kiro to do:** Build the multi-agent plan from `specs/survival-guardian-multiagent/`: supervisor routing, medical and survival-planning specialists, knowledge retrieval, server-side app records, situation memory and usage tracking, with tests.
- **Kiro feature used:** Agent (Autopilot); spec files. No hooks or MCP servers.
- **What changed:** New `server/supervisor.js` (owns the conversation turn; content-based routing, never round-robin; at most 2 LLM tasks per turn, specialists in parallel when needed), `server/specialists.js` (medical and survival-planning specialist prompts plus the shared reply cap), `server/situation.js` (situation memory per mode), `server/store.js` and `server/appdata.js` (one authoritative server store: `data/store/app-<clientId>.json`, git-ignored, revision-checked writes with 409 on stale state, one-time idempotent migration of browser data), `server/usage.js` (AI usage tracking), `public/appsync.js` (client ID, server load, migration, debounced sync). `server/agent.js` rebuilt around the supervisor; `server/ai.js`, `server/knowledge.js` and `data/knowledge-base.json` expanded (retrieval over the curated base, sources attached); `server/app.js` gains `/api/app/:clientId` routes. Inventory, status and map markers now sync through the store. New tests: `appapi`, `appdata`, `store`, `supervisor`, `usage`, `situation`, expanded `knowledge` and `agent`. Documented in `docs/APP-RECORDS.md`. `.env.example` updated.
- **Checks performed:** `npm test` passing with the new test files (no real AI provider; local mock only). Safety pre-check and weapon guard still run before the supervisor.
- **Result:** Pass (local). Real AI provider round-trip and deployed behaviour not re-verified in this entry.
- **Decision or lesson:** This entry was written retrospectively from the commit (`51c0e81`), not during the session. Simulated Apocalypse markers stay in a separate array, never merged with real records.

### 2026-12-05 — Kiro specs under `.kiro/specs/`, 3D model data file
- **What changed:** Commit `32c2e7d`: Kiro spec files (requirements, design, tasks per feature group, including the multi-agent plan) added under `.kiro/specs/` alongside the existing `specs/`; new `public/item3d-models.js` (3D model data) with `tests/item-assets.test.js`; README refresh.
- **Decision or lesson:** Retrospective entry from the commit.

### 2026-12-05 — 3D item models, nearby search changes
- **What changed:** Commit `370c37f`: `public/item3d.js` refactored to use `item3d-models.js`, `public/item-art.js` gained more drawn items, `server/nearby.js` reworked (server order, timeouts), inventory tweaks, item-art tests extended.
- **Decision or lesson:** Retrospective entry from the commit.

### 2026-12-05 — Multi-agent instructions
- **What changed:** Commit `9962c3c`: new `multiagent/multiagent.md` (580 lines) documenting how the multi-agent system works.
- **Decision or lesson:** Retrospective entry from the commit.

### 2026-12-14 — Step 1 feature merge: call button, shared safety core, trigger fixes
- **Goal:** Land the step 1 feature set on top of the multi-agent/RAG/server-store build without losing any of that later work: an always-visible emergency call button, one safety rule set shared by the browser and the server, and the trigger fixes that came with it.
- **What I asked Kiro to do:** Move the step 1 files from the staging folder into `public/`, `server/` and `tests/` (tests renamed to `*.test.js`), show diffs of `public/app.js`, `public/index.html`, `server/precheck.js` and `server/text.js` before replacing them, merge instead of overwrite, check the script load order and the on-device pre-check, run the tests, delete leftover root copies, and make one commit.
- **Kiro feature used:** Agent (Autopilot). No hooks or MCP servers.
- **What changed:** New `public/safety-core.js` (one rule module for the browser and Node: text normalisation including Urdu keyboard variants, the life-threat rules in English, Roman Urdu and Urdu, the call-first wording and the structured pre-check reply), `public/regions.js` (emergency number per region; only Punjab/Rescue 1122 is listed so nothing is guessed), `public/call-button.js` and `public/call-bar.css` (always-visible one-tap dial button). `public/index.html` loads `regions.js`, `safety-core.js` and `call-button.js` before `app.js` and links `call-bar.css`. `public/app.js` runs the on-device pre-check (`window.SGSafety.precheck`) before any network call, shows the instant Critical reply, then asks the server in the background (8 s budget) and only a newer safety reply may replace what is on screen. `server/precheck.js` and `server/text.js` now delegate to the shared core, so the server and the browser cannot drift apart. The shared rules add a separate "collapsed/unresponsive" rule and keep "can't breathe" on the choking steps instead of a CPR prompt. New tests `tests/regions.test.js` and `tests/safety-core.test.js` (renamed from the step's `*_test.js` files) pin the browser/server rule identity, the trigger list including Roman Urdu and Urdu, and the region defaults. Nothing about the nearby search, multi-agent orchestration, RAG retrieval or the server record store was touched: the app.js and index.html diffs were purely additive against the current versions.
- **Checks performed:** Diffs of the four replaced files were generated and reviewed before copying (both were additive on the live versions). Load order verified in `index.html`. The full suite passed: 311 tests across the 20 files in `tests/`, zero failures, no test expectation changed to get there. No leftover step files remained in the project root. One environment hazard was noted and avoided: an accidental empty git repository exists at the user profile root, so every git command ran with `git -C` on the project path.
- **Result:** Pass. Committed as `f72f78d` ("Step 1: call button, shared safety core, trigger fixes"). The documentation edits (README, DEVLOG) were still uncommitted at that point and are finalised in the following docs pass.
- **Decision or lesson:** The on-device pre-check is intentionally duplicated execution of one rule file, not a second rule set; keeping the module UMD-style (window global in the browser, `require` on the server) is what makes that safe. The Roman Urdu and Urdu trigger phrases are still a first draft that needs a native-speaker review, and the heat-stroke steps are still not linked to a knowledge-base source.

### 2026-12-14 — Critical-session floor (follow-up downgrade bug)
- **Goal:** Fix the reported bug: after the pre-check returned Critical, answering "NOT yet" to "Have you been able to contact emergency services?" let the AI reply with Moderate and drop the call-now line.
- **What I asked Kiro to do:** Investigate and report first (does every follow-up send the full conversation, where the Apocalypse prompt declares fiction), then enforce in code: a Critical session can never be lowered by an AI response in either mode, the call-first line stays first while Critical, pending-call answers never count as an improvement, every follow-up sends the full conversation context, tests for each rule, and one commit.
- **Kiro feature used:** Agent (Autopilot). No hooks or MCP servers.
- **What changed:** Investigation first. The follow-up path was: the browser posts message, mode, sessionId, history (assistant entries are digests of urgency + assessment + the first plan steps) and previousUrgency; with a sessionId the server replaces that history with the situation record's last six turns, whose assistant entries carried only "urgency + the first 180 characters of the assessment", so the AI never saw the current plan or the question it was being asked. The Apocalypse fiction declaration lives in the specialist system prompt (`APOCALYPSE_RULES` in `server/specialists.js`), with code-side labels in `agent.js` (`labelFiction`), `fallback.js` and the safety core. The bug itself was that `withUrgencyChange` only narrated changes; nothing clamped them. Fixes in `server/agent.js`: a Critical-session floor computed from three signals (previousUrgency, a "Critical." assistant digest in the browser history, and a Critical assistant turn in the server-side situation record), enforced by `enforceCriticalFloor` on every finished reply including the fallback (urgency forced to Critical, `callFirstText()` kept first in plan.do with near-duplicate call lines removed, an honest "not lowered" change line); `pendingCallAnswer` detects "not yet / no / haven't / no one has called" while Critical and returns a deterministic Critical safety reply with zero AI calls, on both the normal path and the rate-limited `safetyReply` path; the situation reply digest now carries the urgency, the assessment, the top plan steps and the open questions within its cap, so the next prompt contains the question the user is answering. `server/situation.js`: `recentTurns` returns the full stored conversation (last 12 turns) instead of 6. `public/app.js`: the browser digest also includes the open questions it sends back as context. New `tests/critical-floor.test.js`: nine tests covering each rule (no AI downgrade in either mode and via each floor signal, fiction label preserved, fresh sessions still reassess freely, call-now first on every Critical update, pending-call answers keep Critical with zero AI calls, the same words in a fresh session go to the AI normally, the fallback path is also floored, and the follow-up prompt verifiably contains the earlier emergency turn, its plan steps and the emergency-services question).
- **Checks performed:** `node --check` on every modified file. Full suite: 320 tests across all 21 files in `tests/`, zero failures, no existing expectation changed. One new test failed on the first run because the situation digest's 400-character cap cut the question off before it reached the prompt; the digest segment sizes were rebalanced and it passes. The suite runs in batches because `agent.test.js` and `situation.test.js` set conflicting module-level environments when combined in one process; that is pre-existing behaviour, unchanged here.
- **Result:** Pass. Committed as `bdd7db3` ("Critical session floor: keep urgency and call-first line, full follow-up context"), staging only `server/agent.js`, `server/situation.js`, `public/app.js` and `tests/critical-floor.test.js`.
- **Decision or lesson:** Prompt rules were not enough for an urgency floor; the clamp had to run on the finished reply object, after the supervisor and fallback, which is also why the rate-limited safety path needed its own wiring. The floor is deliberately session-scoped: a new session (fresh history, fresh previousUrgency, fresh situation record) starts from scratch, so the fix does not freeze ordinary reassessment. Docs updated in the same pass: README features F14/F15, the pre-check and floor sections, the architecture and tests lists, a demo step for the "not yet" answer, and these two DEVLOG entries, folded into the already-pending documentation edits rather than overwriting them.

