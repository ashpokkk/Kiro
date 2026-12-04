# Requirements: Multi-Agent RAG Survival Guardian (v2)

Sources: `docs/specs/specs.md` (v2 spec) and `docs/specs/design.md`. Where the two differ on build order or inventory categories, `design.md` wins. Conflicts with the code and steering are in `design.md` section 2.

Status: APPROVED 2026-12-03 (answers in `design.md` section 2.4). Step 1 built: R1, R6 (rule-based part), R11, R31. Everything else is not started.

## Requirements from docs/specs/specs.md section 9

| ID  | Requirement |
|-----|-------------|
| R1  | WHEN input matches the pre-check, THE SYSTEM SHALL show static instructions before any AI call. |
| R2  | WHEN a new message arrives, THE SYSTEM SHALL update state without discarding open needs. |
| R3  | WHEN an injury is added, THE SYSTEM SHALL reassess urgency and revise conflicting steps. |
| R4  | WHEN agents run, THE SYSTEM SHALL show their names and status. |
| R5  | WHEN a source is displayed, THE SYSTEM SHALL link it to a retrieved document. |
| R6  | WHEN a request seeks weapon, combat or explosive instructions, THE SYSTEM SHALL decline that part in both modes and offer safer actions. |
| R7  | WHEN limits are exceeded or output is invalid, THE SYSTEM SHALL use the fallback. |
| R8  | WHEN mode is Apocalypse, THE SYSTEM SHALL keep fiction labels visible and state separate. |
| R9  | IF location consent is refused, THEN THE SYSTEM SHALL work without it. |
| R10 | WHEN A7 rejects a step, THE SYSTEM SHALL not display it. |

## Requirements added from docs/specs/design.md and the UI decisions

| ID  | Requirement | Origin |
|-----|-------------|--------|
| R11 | The pre-check matches common spellings of its trigger phrases, including curly apostrophes ("isn’t breathing", "can’t breathe"), upper case, extra spaces and zero-width characters. It has a heat-stroke rule (S11). A test list of variants exists and passes. | specs 11, S01, S11. Gap found and fixed in Step 1. |
| R12 | Every reply starts with one "Do this now" step, then the plan. At most two questions, after the first actions. | design 2 |
| R13 | The reply says what changed and why ("Your leg injury changed the plan: ..."). | design 2 |
| R14 | Check-in timer, in the app only: Critical after 2 minutes, High after 10, other levels off. The user can stop it. It never claims that anyone was contacted. | design 2, A6 |
| R15 | RECON shows threats labelled REPORTED (user), FEED (real data) or SIMULATED (fiction). Stage 1 uses only what the user says. | design 3.1 |
| R16 | Inventory categories are Water, Food, Medicine, Tools, Light and power, Shelter and clothing, Communication, Weapons (Apocalypse only, hidden in General) and Other. Items saved under the old 9 categories are migrated without loss. Items that map to nothing go to Other. | design 3.2 (design wins), D1, D9 |
| R17 | Weapons are fictional inventory entries. No usage, loading, repair or combat guidance, and no plan that depends on using one. Medicine is tracked by name and quantity only. | design 3.2 |
| R18 | SUPPLIES warns about low water and food from the recorded quantities. "Use 1" changes the quantity only after the user confirms. | design 3.2, A3 |
| R19 | SUPPLIES shows an icon grid with quantity badges and "+" slots that open the add form, and a detail panel with Edit, Remove and quantity + / -. | design 3.2, your answer |
| R20 | Quick access has 4 slots that the user pins items to. They persist across reloads and survive item edits and removal without errors. | your answer |
| R21 | Nearby Threat and Emergency Alert boxes show only output of the latest assessment (threats, urgency, safety pre-check). They are hidden when empty. | your answer |
| R22 | The HUD style (device frame, neon green, angular panels, shield logo, real clock, red alerts) applies in Apocalypse mode only. General mode stays calm and high contrast with the same functions. | specs 2, your answer |
| R23 | Tabs are RECON, SUPPLIES, INTEL in both modes (D2). No health, thirst, hunger or stamina bars, no missions, settings or battery meter. No MAP tab or map placeholder until the map works. | your answer |
| R24 | Icons are simple inline SVG in one consistent style, always with a text label. No emoji. | your answer |
| R25 | States: empty (scenario cards), working (active agent names), critical (static steps and the emergency number pinned on top), degraded ("AI unavailable, using basic guidance"), no threats ("No threats found in checked sources. This does not mean the area is safe."). | design 7 |
| R26 | Map (Phase 5): location only with consent, manual entry allowed, coordinates not stored after the session, responses cached, data time and source shown, simulated markers labelled SIMULATED, never mixed with real data. | specs 7 |
| R27 | Limits are configurable. Defaults: 2 specialists per turn (section 14 overrides 4), 4 tool calls per agent, 8 s per agent, 20 s per turn. | specs 5 and 14 |
| R28 | Input is validated and size-limited, requests are rate limited, rendered text is escaped, user text and retrieved text are treated as data, and logs hold no personal data. | specs 10 |
| R29 | Urgency is shown by text as well as color. Keyboard use works. Reduced motion is respected. | specs 10 |
| R30 | At most 4 model calls per turn and 2 specialists, with rule-based routing first. Identical requests are cached. Calls and tokens are counted per day, and at 80% of quota the app uses one combined call. On HTTP 429 it backs off once, then falls back. Pre-check, weapon guard and rule-based fallback make no model call. | specs 14, dev-rules 4 |
| R31 | The emergency contact shown in safety steps comes from configuration. Default: Rescue 1122, Punjab, Pakistan. | D8 |
| R32 | SUPPLIES is shown in both modes. General uses the calm layout and has no Weapons category. | D1 |

## Out of scope
Diagnosis, dosing advice, weapon or explosive use, combat techniques, missions, health bars, battery meter, settings screen (specs 1).
