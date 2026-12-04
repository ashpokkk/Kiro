# Survival Guardian

An AI-powered adaptive survival agent that assesses an emergency, classifies its urgency, and gives a prioritized do/avoid action plan. Built with Kiro.

## Project
- **Name:** Survival Guardian
- **Problem:** People in emergencies need calm, structured, context-aware guidance fast. Survival Guardian assesses the situation, classifies urgency (Critical, High, Moderate, Low), and gives a prioritized plan adapted to the supplies the user has.
- **Target users:** People facing real emergencies, disasters, first-aid or wilderness situations (General Survival mode), and players or writers working through fictional outbreak scenarios (Apocalypse mode).
- **Team:** Ayesha (solo)
- **Track/pass:** Student
- **Event:** Kiroween 2026, Costume Contest
- **Repository:** https://github.com/ashpokkk/Kiro (the history from the first skeleton onward is kept)

## Features
| ID | Feature | Status |
|---|---|---|
| F01 | Situation Assessment | Done |
| F02 | Urgency Engine (Critical / High / Moderate / Low) | Done |
| F03 | Survival Action Plan (do / avoid) | Done |
| F04 | Inventory Manager (localStorage) | Done |
| F05 | Adaptive Agent (reassessment, session memory) | Done |
| F06 | Knowledge Base with sources | Done |
| F07 | Apocalypse Mode (fiction, separate chat, themed UI) | Done |
| F08 | Map: real nearby place search (hospital, clinic, police, fire station) | Done |
| F09 | Survivor Status tab (hydration, nutrition, medication) | Done |
| F10 | Chatbot ↔ Inventory / Map / Status integration | Done |

Multi-agent routing is built: a supervisor sends requests to medical and survival planning specialists. Specs and progress are in `.kiro/specs/` and `DEVLOG.md`.

Urgency levels are guidance, not medical diagnoses. In a real emergency, contact your local emergency services.

## Live demo
https://survival-guardian.onrender.com (no login needed; the first load may take about a minute).

## How it works
1. A rule-based pre-check catches life-threatening input (not breathing, severe bleeding, fire, drowning, choking, heart attack or stroke, electric shock or poisoning, heat stroke) and returns static safety instructions before any AI call. It copes with curly apostrophes and odd spacing.
2. A weapon and combat guard declines requests to use weapons, fight, or make traps or explosives, in both modes, and offers escape and hiding steps instead. It also needs no AI call.
3. Otherwise the agent returns structured JSON: `urgency`, `assessment`, `questions`, `plan` (do, next, prepare, avoid) and `sources`.
4. The AI call goes through a provider-neutral adapter configured by environment variables. If there are no credentials or the call fails, a rule-based fallback still returns an urgency level and a plan.
5. The UI renders the urgency badge and the plan panels and keeps a separate chat for each mode. For now the inventory tab and its stat card show in Apocalypse mode only, and only Apocalypse requests carry the inventory. This changes in the SUPPLIES step of the plan, which brings inventory back to General mode.
6. Emergency steps name a contact number from configuration. The default is Rescue 1122, Punjab, Pakistan (`EMERGENCY_NUMBER_LABEL`, `EMERGENCY_REGION`).
6b. **Inventory through chat** (Apocalypse mode): ask "What's in my inventory?", or say "I found a crowbar. Add it.", "I have three more water bottles", "I used two batteries", "Remove my flashlight". The Supplies screen and the chat share one inventory. Changes appear in the grid at once, and the chat confirms only what was actually changed and saved. Tools get one equipment slot each; consumables stack.
7. **Map** (both modes): OpenStreetMap tiles through Leaflet, with zoom, pan and a legend. "Locate me" shows your position only when you ask, and it is never saved. You place markers by tapping the map, or with "Place at map centre" from the keyboard; they last until the browser tab closes. General Survival has safe places, meeting points and notes, with no threat markers. In Apocalypse Mode you can mark threats, always labelled simulated, with severity and an active or cleared status, plus safe zones and objectives. Threat names from the last assessment are offered as labels. The app never places a threat by itself, because no threat comes with a location.
8. The chat endpoint has input and rate limits. A request body over 64 KB gets 413, and a message over 2000 characters gets 400. By default each visitor can send 10 chat requests a minute and the whole site 60, then 429 with a wait time (`RATE_LIMIT_MAX`, `RATE_LIMIT_GLOBAL_MAX`, `RATE_LIMIT_WINDOW_MS`). Over the limit, life-threatening messages and weapon requests still get their fixed safety replies, which cost no AI call. Behind a proxy such as Render, set `TRUST_PROXY=1`.
9. **Survivor Status tab**: Hydration (log water intake, set a daily target, warning when below 50%), Nutrition (log meals, calorie estimate from age/height/weight via Mifflin-St Jeor), Medication (name, dosage, scheduled times, mark doses taken, overdue reminders). All data stays in `localStorage`. Saying "I drank 500 ml", "I ate a granola bar" or "I took my aspirin" in the chat updates the Status tab directly without an AI call.
10. **Map nearby search**: Clicking Hospital, Clinic, Police Station or Fire Station locates you, queries OpenStreetMap via a server-side Overpass proxy (`/api/nearby`), and drops markers for real places near you. The proxy has a circuit breaker (90 s skip per failing server), a 10-min in-memory cache, in-flight dedup, and a stale-result fallback so the map stays usable when Overpass is overloaded. Safe house, Rooftop refuge and Survivor camp remain manual-only (no public data).
11. **Chatbot data integration**: The chatbot reads and writes the actual inventory, status and map data. "What's in my inventory?", "How much water have I had?", "When is my next dose?" and "Find nearby hospitals" are answered from real data without an AI call. Inventory queries and updates work in both modes.

## Run
Requires Node 20.12+.
```
npm install
npm start
```
Open http://localhost:3000 (set `PORT` to change). Copy `.env.example` to `.env` to configure an AI provider or the emergency contact. The `.env` file is loaded automatically. With no AI credentials, the app runs on the rule-based fallback.

## Tests
```
npm test
```
Runs the Node test runner over `tests/`: pre-check variants, weapon guard, fallback, inventory, rate limiter, the chat endpoint's input and rate limits over HTTP, and `runAgent` against a local mock AI endpoint (no real provider; only local connections).

## Architecture
```
public/         HTML, CSS, JS frontend (chat, urgency gauge, recon scan, plan, visual supplies grid with drawn items, map, knowledge base, survivor status, two themes, motion layer)
server/
  index.js      loads .env and starts the server
  app.js        Express app and routes (/api/chat, /api/knowledge, /api/nearby, /api/health), input limits
  nearby.js     Overpass proxy with circuit breaker, cache, dedup and stale fallback
  ratelimit.js  in-memory rate limiter (per visitor and site-wide)
  agent.js      agent function returning structured JSON
  precheck.js   life-threatening keyword pre-check
  guard.js      weapon and combat request guard
  text.js       text clean-up for the safety checks
  emergency.js  configurable emergency contact text
  fallback.js   rule-based fallback when AI is unavailable
  topics.js     data for the fallback
  knowledge.js  curated knowledge base loader and matcher
  session.js    sanitising of the session data the browser sends
  inventory.js  server-side inventory sanitising
  inventory-tool.js  chat inventory tool (no AI call)
  status-tool.js     chat status tool — hydration/nutrition/medication queries and updates
  map-tool.js        chat map tool — nearby place queries and marker lookups
  ai.js         provider-neutral AI adapter (env-configured)
data/           knowledge-base.json (curated guidance with sources)
tests/          node --test files
specs/          Kiro specs (requirements, design, tasks), including the multi-agent plan
docs/           specs/ (v2 spec and design), specs.md (v1 spec, history), DEPLOY.md
.kiro/steering/ product, tech, structure, security and dev rules
.env.example    names of the environment variables (no values)
```

## Built with Kiro
- **Steering:** product, tech, structure, security, and development rules in `.kiro/steering/`.
- **Specs:** requirements, design, and tasks per feature group in `specs/`. The next phase (multi-agent, RAG, HUD, map) is in `specs/survival-guardian-multiagent/`.
- **Hooks and MCP:** not used in this build.
- Progress is logged in `DEVLOG.md`.

## AWS usage
Kiro, an AWS product, was the development environment. No AWS runtime service is used in this MVP. The AI adapter is provider-neutral, so an AWS model service can be configured through environment variables.

## License
MIT, see `LICENSE`.

## Demo
1. Switch between General Survival and Apocalypse mode and show the two themes.
2. Send "my friend isn't breathing" and show the pre-check safety instructions.
3. Send "How do I use this gun on them?" and show the refusal with escape and hiding steps.
4. Send "There is flooding near my house" and show the urgency badge and plan, then add an update such as "someone with me is injured" to show the plan change.
5. In Apocalypse mode, add supplies in the Supplies tab, reload to show they persist, then send the zombie scenario from `docs/specs.md` section 10.
