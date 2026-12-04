# Design: Apocalypse Mode (F07)

## Pieces
- UI (`public/app.js`, `index.html`, `styles.css`): the mode toggle, the Outbreak theme, a `#fiction-banner` with an Exit button, an Apocalypse empty state and input placeholder. `switchMode()` resets the session.
- Pre-check (`server/precheck.js`): runs in both modes. In Apocalypse Mode the assessment adds: "If this is part of your fictional scenario you can keep playing, but if it is real, follow these steps now."
- AI (`server/agent.js`): `APOCALYPSE_PROMPT` is appended to the system prompt in this mode. It asks for location, threats, exits, supplies (from the inventory), shelter, and communication, and says fiction must never be presented as fact. `labelFiction()` prefixes `[Fictional Apocalypse Mode scenario]` to any AI assessment that does not already say "fiction".
- Fallback (`server/topics.js`, `fallback.js`): entries marked `only: "apocalypse"` (building, shelter, scarcity, isolation) and `fiction` overrides for shared entries (blocked exit, other people, injured person). Assessments are prefixed with the fiction label.
- Sources: see the knowledge-base spec.

## Assumptions
- Outbreak words in General mode still produce a fiction-labelled reply, because the fiction label is safer than treating a zombie story as a real event.
- The pre-check treats a real-sounding emergency as real in both modes. A false alarm in the fiction costs one extra line of text.
