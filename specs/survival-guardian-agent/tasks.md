# Tasks: Survival Guardian Agent (F01-F03)

- [x] 1. Server agent: `precheck.js`, `ai.js`, `fallback.js`, `agent.js` returning the structured shape. Env vars in `.env.example`. Test: sample inputs through `/api/chat` give Critical pre-check, fallback with no key, and fallback when the AI call fails.
- [x] 2. UI: render urgency badge, reason, origin note, and the four plan sections from the response. Loading and error states. (Code written and syntax-checked. Not exercised in a browser.)
- [x] 3. Run the app with sample inputs (critical, earthquake, snakebite, low, apocalypse, invalid input, forced AI failure) and record results in `DEVLOG.md`.
