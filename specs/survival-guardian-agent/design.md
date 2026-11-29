# Design: Survival Guardian Agent (F01-F03)

## Flow
`POST /api/chat {message, mode, inventory}` -> `runAgent()`:
1. **Pre-check** (`server/precheck.js`): regex rules for life-threatening input. On match, return static safety instructions. No AI call. `origin: "safety-precheck"`.
2. **AI adapter** (`server/ai.js`): if configured, call the model, parse and validate JSON. `origin: "ai"`.
3. **Fallback** (`server/fallback.js`): used when AI is not configured, errors, times out, or returns invalid JSON. `origin: "fallback"`.

`runAgent()` never throws.

## Response shape
```json
{
  "urgency": "Critical | High | Moderate | Low",
  "urgencyReason": "short explanation",
  "assessment": "string",
  "questions": ["string"],
  "plan": { "do": [], "next": [], "prepare": [], "avoid": [] },
  "sources": [],
  "origin": "safety-precheck | ai | fallback",
  "mode": "general | apocalypse"
}
```

## Env vars (names only, in `.env.example`)
`AI_PROVIDER` (only `openai-compatible` implemented), `AI_API_KEY`, `AI_MODEL`, `AI_BASE_URL`, `AI_TIMEOUT_MS`. Uses Node's built-in `fetch`, no new dependency. The key is never logged.

## UI
`public/app.js` posts to `/api/chat`. The urgency panel shows a labelled badge, the reason, and an origin note. The plan panel shows the four sections. Chat shows the assessment and questions. Loading and error states cover chat and panels. All text is inserted with `textContent`.

## Assumptions
- F01-F03 map to Features 1-3 in `docs/specs.md`.
- Plan keeps `do` and `avoid` as requested and adds `next` and `prepare` so F03's four sections exist.
- `sources` is always `[]` until the knowledge base (F06) exists. AI-supplied sources are discarded to avoid invented citations. The UI says no sources are available yet.
- Pre-check runs in both modes, because a real emergency overrides the fiction.
- Pre-check is keyword based and has no negation handling ("no fire" still matches). That errs toward safety.
- Pre-check does not cover self-harm, which needs separate handling.
- Single-message requests. No session history yet (F04). Inventory is passed through to the AI prompt only. The fallback ignores it.
- Fallback guidance is conventional general safety advice (drop/cover/hold, move to higher ground, immobilise a snakebite limb). It has no medical dosing or diagnosis.
