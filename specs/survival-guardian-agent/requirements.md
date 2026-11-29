# Requirements: Survival Guardian Agent (F01-F03)

Source of truth: `docs/specs.md`, Features 1-3. Not restated or changed here.

| ID  | Feature (docs/specs.md)            | Acceptance for this spec |
|-----|------------------------------------|--------------------------|
| F01 | Situation Assessment Engine        | User submits a situation in chat. Response has an assessment and only relevant follow-up questions. Critical input gets safety guidance before questions. |
| F02 | Urgency Classification             | Every response has one of Critical, High, Moderate, Low, plus a short reason. UI states it is guidance, not a medical diagnosis. |
| F03 | Prioritized Survival Action Plan   | Response has a plan shown as Do this now, Next steps, Prepare, Avoid, in priority order. |

## Also required by this spec
- Rule-based pre-check for immediate life-threatening input returns static safety instructions first.
- AI provider is configured by env vars. No credentials or any failure uses a rule-based fallback.
- Fallback and pre-check output is labelled as such in the UI. It is never shown as an AI assessment.
- UI shows loading and error states.

## Out of scope
Session memory (F04), inventory UI (F05), knowledge base (F06), Apocalypse-specific AI behavior beyond a mode flag (F07).
