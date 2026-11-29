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
