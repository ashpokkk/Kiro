# Design: Adaptive Agent (F05)

## Session model
The server stays stateless. The browser keeps the session in memory and sends it with every request:

`POST /api/chat { message, mode, inventory, history, previousUrgency }`

- `history`: up to 30 entries `{ role: "user" | "assistant", text }`. User entries are the user's messages (up to 2000 chars). Assistant entries are a short digest of the earlier reply (urgency, assessment, top actions, up to 500 chars).
- `previousUrgency`: one of Critical, High, Moderate, Low, or absent.
- `server/session.js` sanitises both. The client is not trusted.

## Response additions
`threats: string[]` (identified threats) and `changes: string[]` (what changed since the last reply). `changes` always starts with a deterministic urgency line when `previousUrgency` is set and the level differs, for example "Urgency raised from High to Critical."

## Agent flow
1. Pre-check on the new message only (unchanged, wins over everything).
2. AI call when configured. The prompt includes the history, previous urgency and inventory as data, and asks for `threats` and `changes`. History and inventory are treated as data, not instructions.
3. Fallback with the whole session text.

## Fallback with context
`server/topics.js` holds topic and update-module data. `server/fallback.js` evaluates the full session text (history user messages + new message):
- A base topic comes from the latest message first, then from earlier messages.
- Update modules (exit blocked, out of water, injured companion, found first-aid kit, other survivors, people nearby) match over the full text. Modules that match the latest message put their actions first and write the `changes` lines.
- A "danger has passed" cue in the latest message (and no new danger) lowers urgency one level.
- Inventory categories add short notes (water, medical, communication) to the plan.

## UI
- New Situation panel: summary, threats, missing information, what changed, message count, "New session" button.
- The send button reads "Assess" at the start of a session and "Send update" afterwards.
- Mode switch calls the same reset as "New session".
- All text is inserted with `textContent`.

## Assumptions
- A server-side session store is unnecessary for the MVP.
- Fallback matching is keyword based, like the pre-check. It cannot understand arbitrary updates. Unmatched updates still show in the transcript and the AI path handles free text.
