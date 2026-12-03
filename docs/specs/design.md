# Survival Guardian: Design

Companion to `specs.md`. Agent IDs (A0-A7), state schema, limits and safety rules are defined there.

## 1. Goal
Feel like a survival companion: it remembers your situation, notices changes, follows up, and tells you the next thing to do.

## 2. Companion behavior
| Behavior | Design |
|---|---|
| Remembers | Shared state persists for the session; open needs stay visible |
| Leads with action | Every reply starts with "Do this now", one step, then the plan |
| Explains changes | "Your leg injury changed the plan: stay close, shelter here" |
| Follows up | In-app check-in timer: Critical 2 min, High 10 min, others off. User can stop it |
| Asks, briefly | At most two questions, after the first actions |
| Uses what you have | Plans name items from your inventory |
| Calm voice | Short sentences, no drama in General mode; radio-operator flavor in Apocalypse |
| Honest | Says what it doesn't know; never declares an area safe |

## 3. Three core pillars

### 3.1 RECON: threats and surroundings
- Agents: A5 (lead), A4, A2.
- Inputs: user descriptions, location (with consent), weather, earthquake feed, nearby places. Apocalypse adds seeded simulated threats.
- Screen: threat level gauge, threat list (label, source, time, distance if known), surroundings summary, map once available.
- Stage 1 (no map): threats extracted from what the user says. Stage 2: feeds and map.
- Labels: REPORTED (user), FEED (real data), SIMULATED (fiction).

### 3.2 SUPPLIES: inventory
- Agent: A3.
- Categories: water, food, medicine, tools, light and power, shelter and clothing, communication, weapons (Apocalypse only), other. Map these onto the app's existing 9 categories.
- Screen: icon grid, quantity badges, "+" slots, detail panel (Edit, Remove, quantity), 4 pinned quick slots.
- Intelligence: low-water and low-food warnings from quantities; "use 1" updates after user confirmation.
- Weapons: fictional inventory entries only. No usage, loading, repair or combat guidance, and agents don't plan around using them.
- Medicine: tracked by name and quantity. No dosing advice.

### 3.3 INTEL: guidance and awareness
- Agents: A1, A6, A2, checked by A7.
- Screen: current do/avoid protocol, questions, sources, searchable knowledge cards, emergency contacts.
- Works offline for bundled knowledge cards and static pre-check text once cached.

## 4. How the pillars connect
```
RECON (threats) ─┐
SUPPLIES (items) ├─> shared state ─> A0 ─> agents ─> A7 ─> plan
INTEL (guidance) ┘
```
Example: Recon reports rising water, Supplies shows 1 bottle, user reports a hurt ankle. Plan: move to the nearest higher ground the ankle allows, carry the water, call for help.

## 5. Layout
Desktop:
```
[ Header: logo | mode toggle | clock ]
[ RECON | SUPPLIES | INTEL ]
[ Chat + "Do this now"      ] [ Threat level        ]
[ Input + ASSESS            ] [ Situation report    ]
[ Agent activity            ] [ Survival protocol   ]
```
RECON holds the chat and threats. SUPPLIES holds inventory. INTEL holds protocol detail, sources and knowledge cards.
Phone: one column; "Do this now" and input stay visible; tabs at the bottom.

## 6. Visual system
- Apocalypse: dark background, neon green, red alerts, angular panels, scanlines (off with reduced motion).
- General: high contrast, larger text, no decorative effects.
- The fiction banner shrinks to one line after first view but stays visible, so chat appears without scrolling.

## 7. States
| State | Shown |
|---|---|
| Empty | Scenario cards and one-line prompt |
| Working | Names of active agents |
| Critical | Static instructions and emergency number pinned on top |
| Degraded | "AI unavailable, using basic guidance" |
| No threats | "No threats found in checked sources. This does not mean the area is safe." |

## 8. Build order
1. Deploy current app, add pre-check tests.
2. Shared state, core agents, Recon stage 1, "Do this now".
3. RAG for Intel.
4. Supplies redesign and remaining agents.
5. Recon stage 2: map and feeds.
6. Check-in timer and polish.
