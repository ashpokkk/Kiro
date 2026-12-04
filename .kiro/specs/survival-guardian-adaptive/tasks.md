# Tasks: Adaptive Agent (F05)

- [x] 1. Server: `session.js` (sanitise history and previousUrgency), `topics.js` (data), `fallback.js` (session-aware, inventory-aware), `agent.js` (history in prompt, threats, changes, urgency change line), `index.js` (accept new fields). Tested: 39 fallback checks (multi-turn, raise/lower, inventory notes, caps) and 20 checks against a mock AI endpoint (history, previous urgency and inventory reach the prompt; fenced JSON; HTTP 500 and junk fall back; pre-check wins without an AI call).
- [x] 2. UI: situation panel, session state in `app.js`, dynamic send button label, New session button, reset on mode switch. Tested in headless Edge: 54 checks (multi-message session, request body carries history, reset, late reply ignored after reset, error keeps the user message in context, mode switch resets, no JS errors).

Note: history limit is 30 entries (15 exchanges). User text up to 2000 chars, assistant digest up to 500 chars per entry.
