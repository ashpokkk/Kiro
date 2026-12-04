# Design: Survival Knowledge Base (F06)

## Data
`data/knowledge-base.json`: `{ lastChecked, note, topics[] }`. Topic: `{ id, title, keywords[], summary, guidance[], warnings[], sources[{ title, org, url }] }`.
Entries were written from the cited sources (FEMA/Ready.gov, National Weather Service, ACS Stop the Bleed, Mayo Clinic, WHO, American Red Cross, CDC, USDA FSIS, FoodSafety.gov). All URLs returned HTTP 200 on 2026-12-01.

## Server
- `server/knowledge.js` loads and validates the file once. An invalid entry (missing field, no source, non-https URL) is skipped and logged. A missing or corrupt file gives an empty knowledge base, not a crash.
- `match(message, earlierText)`: keyword prefix match. Words in the newest message count 3x, earlier ones 1x. Top 3 topics.
- `sourcesFor(topics)`: flat, de-duplicated, max 6, each `{ topicId, topic, title, org, url }`.
- `groundingFor(topics)`: text block put in the AI prompt as "Reference material".
- `GET /api/knowledge` returns topics without `keywords`.
- `agent.js` sets `sources` on every result (pre-check, AI, fallback).

## UI
`public/knowledge-ui.js` fetches `/api/knowledge`, renders list, search (case-insensitive over title, text and source names), entry view. Links get `target="_blank" rel="noopener noreferrer"` and only https URLs become links. Text is inserted with `textContent`.
In the chat plan panel, sources read "Related sources from the knowledge base". In Apocalypse Mode they read "Real-world references (these are not about the fictional scenario)". For AI replies a note says the AI text is not checked against them.

## Assumptions
- Matching is by keyword, so "related" is the honest wording. A source shown does not prove that every plan line comes from it.
- The pre-check and fallback contain some conventional guidance that is not in the knowledge base, for example removing rings and watches near a snakebite, and CPR steps. They are labelled as rule-based output and always point to emergency services.
- Chemical water disinfection amounts are not copied. The entry points to the CDC page.
