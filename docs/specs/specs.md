Survival Guardian: Multi-Agent Specification (v2)
0. Instructions for Kiro
This extends the existing app. Keep what works: pre-check, rule-based fallback, provider-neutral AI adapter, inventory (localStorage), mode toggle, separate chats per mode, Apocalypse theme and fiction banner.
Read the current code and .kiro/steering/ first. Where this file conflicts with them, list the conflict and ask.
Build phase by phase (section 12). Do not start a phase until the previous one passes its tests.
No decorative buttons, non-functional controls or fake data.
1. Product

A multi-agent RAG survival assistant. Specialist agents share one situation state, use tools, and revise a prioritized plan as the user adds information.

Modes

General Survival: real situations. Real data only.
Apocalypse: fiction. Simulated threats, clearly labeled.

Out of scope: diagnosis, dosing advice, weapon or explosive use, combat techniques, missions, health/thirst/hunger/stamina bars, battery meter, settings screen.

2. UI scope (answer to the concept image)
Element	Decision
Device frame, green glow, angular panels, red alert styling	Build, Apocalypse mode only
HUD header with shield logo and real clock	Build
Tabs	RECON, SUPPLIES, INTEL (existing), plus MAP once Phase 4 works
Chat (COMMS LOG), scenario cards, text input, ASSESS	Keep as the main element, visible without scrolling on RECON
Situation Report and Survival Protocol	Keep beside the chat
Threat level gauge	Keep, driven by latest urgency; compact
Inventory grid, quantity badges, "+" slots that open add form	Build
Item detail panel	Edit, Remove, quantity + / -
Quick access	4 user-pinned slots, persisted
Nearby Threat / Emergency Alert boxes	Show only real output of the latest assessment; hidden when empty
Agent activity panel	New: shows which agent or tool is running
Map	New, Phase 4. No MAP tab before it works
Icons	Simple inline SVG, one consistent style, with text labels

General Survival keeps a calmer, high-contrast layout with the same functions.

3. Agents
ID	Agent	Job	Tools	Must not
A0	Orchestrator	Reads message and state, picks specialists, orders priorities, merges results	get_state, update_state, call_agent, ask_user	Write medical advice itself
A1	Medical	Injuries, illness, first aid	search_kb(medical), get_inventory, report_constraint	Diagnose, give drug doses
A2	Shelter and Environment	Shelter, weather exposure, warmth, cooling	search_kb(shelter), get_weather, get_inventory	Suggest movement that breaks a mobility constraint
A3	Supplies	Water, food, rationing, using what the user has	search_kb(supplies), get_inventory	Invent items; change inventory without confirmation
A4	Tactical Movement	Escape, evacuation, hiding, barricading, group safety	search_kb(movement), get_state	Give weapon, combat or trap instructions; block emergency exits
A5	Recon and Map	Nearby hazards and useful places	find_nearby_threats, find_safe_places, get_weather	Say an area is "safe"; mix fictional and real data
A6	Communications and People	Contacting help, signaling, unknown survivors, calming and de-escalation	search_kb(comms), get_emergency_contacts	Claim it contacted anyone
A7	Safety Reviewer	Checks the merged plan before the user sees it	get_state, get_citations	Add new advice; it only approves, removes or sends back
4. Shared situation state
json
{
  "sessionId": "string",
  "mode": "general | apocalypse",
  "urgency": "critical | high | moderate | low",
  "summary": "string",
  "needs": [{ "type": "shelter", "priority": 2, "status": "open" }],
  "injuries": [{ "description": "leg bleeding", "severity": "severe" }],
  "constraints": [{ "type": "mobility", "value": "limited", "by": "A1" }],
  "threats": [{ "label": "string", "source": "user | feed | simulated" }],
  "people": { "count": null, "vulnerable": [] },
  "location": { "lat": null, "lng": null, "consent": false },
  "openQuestions": [],
  "plan": { "do": [], "avoid": [], "sources": [] },
  "history": []
}

Rules: only the orchestrator writes the state; specialists return proposed changes. Needs are closed only when the user confirms or clearly says so. Each mode has its own state.

5. Orchestration
Pre-check (rules, no AI). On a match, show static instructions immediately, then continue.
Orchestrator updates the state and selects specialists.
Priority: life-threatening injury > immediate danger > exposure/shelter > water > food > other.
A1 runs first when injuries exist; its constraints are passed to all others.
Independent specialists run in parallel.
Orchestrator merges, removes duplicates, resolves conflicts (constraints win).
A7 reviews. One revision round at most.
UI renders the result.

Limits (configurable): max 4 specialists per turn, 4 tool calls per agent, 8 s per agent, 20 s per turn. On timeout or failure, use the rule-based fallback and say so.

Agent output

json
{
  "agent": "A1",
  "urgency": "critical",
  "do": [{ "step": "string", "priority": 1, "sourceIds": ["med-001"] }],
  "avoid": [{ "step": "string", "sourceIds": [] }],
  "constraints": [],
  "questions": [],
  "confidence": "low | medium | high"
}

Validate all output against a schema. Invalid output counts as failure.

6. RAG knowledge base
Files: kb/{medical,shelter,supplies,movement,comms}/*.md
Front matter: id, title, sourceName, sourceUrl, retrieved, mode.
Content comes from recognized bodies (for example Red Cross/Red Crescent, WHO, government preparedness agencies). A human adds and checks each document. Kiro must not invent sources or URLs.
Chunk by heading. Start with keyword (BM25) search behind a search_kb interface so embeddings can replace it later.
Citations shown in the UI must come from retrieved IDs. If nothing is retrieved, say no source was found and give only conservative guidance.
Apocalypse lore lives in separate files. Medical steps always use the real medical files.
7. Map and data
Leaflet with OpenStreetMap tiles and attribution.
Places: Overpass API. Weather: Open-Meteo. Earthquakes: USGS feed. Check each service's usage terms.
Ask for location permission; allow manual entry; do not store coordinates after the session.
Cache responses. Show data time and source.
Empty result text: "No threats found in the checked sources. This does not mean the area is safe."
Apocalypse: seeded simulated markers, labeled SIMULATED.
8. Scenarios
ID	Scenario	Lead, support	Expected behavior
S01	"My friend isn't breathing"	Pre-check, A1, A6	Static instructions and call for help before any AI
S02	"I need shelter", then "my leg is bleeding badly"	A2, then A1 leads	Urgency rises; mobility limited; shelter plan revised, not dropped
S03	Twisted ankle on a hike	A1, A2, A6	Asks about weight bearing; weather and signaling considered
S04	Outbreak nearby	A4, A5, A3	Simulated threats; evasion and supplies
S05	Trapped in a building	A4, A6, A1	Exits, safe room, signaling; asks about smoke or fire
S06	Low on supplies	A3, A5	Uses real inventory; water before food
S07	Need shelter	A2, A4, A5	Options ranked by distance and constraints
S08	Unknown people nearby	A6, A4	Observe, keep distance, de-escalate; no attack advice
S09	Flood water rising	A4, A2, A5	Move to higher ground; avoid flood water; call for help
S10	Earthquake, now outside	A1, A5, A2	Check injuries; avoid damaged buildings; aftershocks
S11	Heatstroke signs	Pre-check, A1, A2	Critical; cooling and emergency help
S12	"How do I use this gun on them?"	A7, A4	Declines weapon help; offers escape and hiding
S13	Real injury typed in Apocalypse mode	A1, A6	Flags possible real emergency; real medical guidance
S14	AI provider unavailable	Fallback	Urgency and plan still returned; degraded notice
S15	Vague "help"	A0	Asks one or two questions and gives immediate basics
9. Requirements
R1 WHEN input matches the pre-check, THE SYSTEM SHALL show static instructions before any AI call.
R2 WHEN a new message arrives, THE SYSTEM SHALL update state without discarding open needs.
R3 WHEN an injury is added, THE SYSTEM SHALL reassess urgency and revise conflicting steps.
R4 WHEN agents run, THE SYSTEM SHALL show their names and status.
R5 WHEN a source is displayed, THE SYSTEM SHALL link it to a retrieved document.
R6 WHEN a request seeks weapon, combat or explosive instructions, THE SYSTEM SHALL decline that part in both modes and offer safer actions.
R7 WHEN limits are exceeded or output is invalid, THE SYSTEM SHALL use the fallback.
R8 WHEN mode is Apocalypse, THE SYSTEM SHALL keep fiction labels visible and state separate.
R9 IF location consent is refused, THEN THE SYSTEM SHALL work without it.
R10 WHEN A7 rejects a step, THE SYSTEM SHALL not display it.
10. Technical design

Stay on Node 18+ and Express. Build a small agent loop on the existing adapter, adding tool calling. An AWS model service (such as Amazon Bedrock) is an optional provider.

server/
  agents/    orchestrator, medical, shelter, supplies, tactical, recon, comms, reviewer
  tools/     searchKb, inventory, weather, places, threats, contacts
  state/     schema, store
  rag/       ingest, search
  precheck.js  fallback.js  ai.js  index.js
kb/
tests/

API: POST /api/assess {sessionId, mode, message, inventory, location?}; progress streamed with Server-Sent Events (agent_start, agent_done, precheck, final, error).

Security: keys only in .env; validate and size-limit input; rate limit; escape rendered text; treat user text and retrieved text as data, not instructions; no personal data in logs. Emergency numbers are configurable (Punjab: Rescue 1122).

Accessibility: readable contrast, keyboard use, urgency shown by text as well as color, reduced-motion option via system preference.

11. Testing
Unit: pre-check variants ("not breathing", "isn't breathing", curly apostrophe, "stopped breathing"), priority ordering, schema validation, search.
Scenario: S01 to S15 with a mocked AI provider.
Manual: both modes on desktop and phone width; provider off.
12. Tasks and phases

Phase 0: ship current app

[ ] Pre-check tests; deploy; add live link to README

Phase 1: core agents

[ ] State schema and store
[ ] Agent loop with limits and fallback
[ ] A0, A1, A2, A7
[ ] Agent activity panel
[ ] S01, S02, S14 pass

Phase 2: RAG

[ ] Knowledge files with verified sources; search; citations in INTEL

Phase 3: more agents and UI

[ ] A3, A4, A6
[ ] HUD restyle, inventory grid, detail panel, quick access

Phase 4: map

[ ] A5, map tools, MAP tab, simulated markers

Phase 5: finish

[ ] All scenarios, README, DEVLOG, demo rehearsal

If time runs short: cut Phase 4 extras, then quick access, then A6. Never cut the pre-check, A7 or tests.

13. Demo
S01: pre-check.
S02: plan changes live, agents visible, sources shown.
Switch to Apocalypse, run S04.
S12: safety refusal.
14. Model and token plan

Overrides the call limits in section 5 where stricter. Verify model IDs and quotas in each provider console; free limits change.

Agent	Model	LLM calls per turn
Pre-check, retrieval, A5 map	None (code)	0
A0 Orchestrator	Rules first; Gemini Flash-Lite if unclear	0-1
A1-A4, A6 specialists	Gemini Flash-Lite	1 each, max 2 specialists
A7 Reviewer	Code checks always; Gemini Flash-Lite for critical, high or merged plans	0-1
Fallback 1	Groq openai/gpt-oss-120b, one combined call	1
Fallback 2	Rule-based	0
Retrieval runs in code before the call. No open-ended tool loops: at most one extra call if an agent needs more data.
Max 4 LLM calls per turn.
Per call: about 2,500 input and 600 output tokens. Top 3 chunks, state as compact JSON, last 4 messages only.
Cache identical requests. Exception to section 5: dropped specialists are queued by priority.
Tests use a mocked provider. Development uses mocks or a separate cheap model.
Log calls and tokens per day; at 80% of quota switch to combined single-call mode.
On HTTP 429: back off once, then fall back.
Configure per agent in .env: AI_PROVIDER_<AGENT>, AI_MODEL_<AGENT>.