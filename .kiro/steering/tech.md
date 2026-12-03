# Technical Steering

## Stack
- Frontend: plain HTML, CSS, and JavaScript. No React and no build step.
- Backend: Node.js (18+) with Express.
- Storage: browser localStorage for inventory and app state. No database. Session state also stays in the browser. The server validates it against a schema on every request and keeps no session store. Each mode has its own state. Location is never persisted.
- AI/model: provider, model and credentials come from environment variables only, per agent when needed (`AI_PROVIDER_<AGENT>`, `AI_MODEL_<AGENT>`). If there are no credentials or a call fails, use the rule-based fallback.
- AWS service(s): Amazon Bedrock only if credentials are available. Otherwise none.
- Hosting: Render free web service (`npm install`, `npm start`). Environment variables are set in the Render dashboard. Free instances sleep after 15 minutes without traffic, and files written at runtime are lost.

## Architecture rules
- `runAgent(input)` in `server/agent.js` is the single entry point and returns structured JSON: urgency (Critical/High/Moderate/Low), assessment, questions, plan.do, plan.next, plan.prepare, plan.avoid, sources. From v2, an orchestrator and specialist agents run behind it (`docs/specs/specs.md`).
- Safety checks run before any AI call: the rule-based pre-check for life-threatening input (static instructions) and the weapon and combat guard (declined with fixed text).
- Model calls per turn follow `docs/specs/specs.md` section 14: at most 4 calls, at most 2 specialists, rule-based routing first, a single combined call as fallback, then the rule-based fallback.
- Knowledge base: a curated JSON file with source references until Step 3 of the v2 plan. From Step 3: `kb/*/*.md` files with front matter and keyword (BM25) search behind `search_kb`. Sources shown to the user come only from retrieved documents.
- Run with one command (`npm start`), documented in the README.

## Engineering rules
- Keep modules small and responsibilities clear.
- Validate inputs at system boundaries.
- Handle loading, empty, success, and error states in the UI.
- Tests use `node --test` (`npm test`) and never call a real AI provider. Cover core logic: pre-check, weapon guard, fallback, inventory, and from v2 the state schema, orchestration, search and scenarios S01-S15 with a mocked provider.
- Keep configuration in environment variables.
- Never hard-code credentials or commit `.env`.
- Explain non-obvious decisions in code comments or docs.
- Do not add dependencies without a clear need.

## Quality gates
- App starts using documented commands.
- Core user journey works end to end.
- `npm test` passes.
- No secrets are committed.
- README setup steps work on a clean machine.
