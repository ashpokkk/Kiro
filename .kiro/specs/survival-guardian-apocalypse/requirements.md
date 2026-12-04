# Requirements: Apocalypse Mode (F07)

Source of truth: `docs/specs.md`, "Feature 7: Apocalypse Mode" and the demo scenario in section 10. Not restated or changed here.

| ID    | Requirement |
|-------|-------------|
| F07.1 | The user can enter and exit Apocalypse Mode. A visible banner says it is fiction and has an Exit button. |
| F07.2 | In Apocalypse Mode the agent assesses location, threats, exits, supplies, shelter options, and communication, then gives a practical plan. |
| F07.3 | Every Apocalypse reply is labelled as fiction. Fictional threats are never presented as real facts. |
| F07.4 | The user can send updates and the plan changes (blocked exit, other survivors, supplies). |
| F07.5 | A real-emergency message (for example "not breathing") still triggers the safety pre-check, which says to follow it if the emergency is real. |
| F07.6 | Switching mode starts a new session. Real and fictional guidance never share a session. |
| F07.7 | The rule-based fallback has Apocalypse content (outbreak, building, shelter, scarcity, isolation, other survivors, blocked exit), so the mode works with no AI credentials. |
| F07.8 | Knowledge-base sources shown in this mode are labelled as real-world references that are not about the fiction. |

## Out of scope
Game state, scores, or persistence of fictional sessions.
