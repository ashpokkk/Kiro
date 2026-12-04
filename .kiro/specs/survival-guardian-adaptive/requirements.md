# Requirements: Adaptive Agent (F05)

Source of truth: `docs/specs.md`, "Feature 4: Adaptive Survival Companion", plus the Situation Workspace in section 5. Not restated or changed here.

| ID    | Requirement |
|-------|-------------|
| F05.1 | The agent keeps the relevant context of the current session. A follow-up message is assessed together with earlier messages. |
| F05.2 | The user can send updates ("the exit is blocked", "I found a first-aid kit") without starting a new assessment. |
| F05.3 | Each reply reassesses urgency. The response says when urgency changed and from what. |
| F05.4 | Each reply lists what changed in the plan because of the update. |
| F05.5 | Each reply lists identified threats and the missing information (questions). |
| F05.6 | The UI shows a situation panel: summary, threats, missing information, what changed, message count. |
| F05.7 | The user can start a new session. Switching mode also starts a new session so real and fictional guidance are never mixed. |
| F05.8 | Safety pre-check still runs on every message, and still wins over the AI. |
| F05.9 | The rule-based fallback also uses session context, so the feature works with no AI credentials. |
| F05.10 | The rule-based fallback uses the inventory (closes the gap noted in the agent spec). |

## Out of scope
Server-side session storage or accounts. The session lives in the browser tab and is lost on reload.
