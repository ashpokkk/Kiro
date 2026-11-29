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
