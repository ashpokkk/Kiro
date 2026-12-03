# Product Steering

Deadline, category, judging and submission rules: see `kiroween.md`. It overrides any roadmap below.

## Product
Survival Guardian is a survival companion. You describe your situation, it classifies urgency, gives a prioritized plan, and revises the plan as you add updates.

Personality: calm, protective and direct. Short instructions first, explanation after.

## Modes
- **General Survival:** real emergencies, disasters, first aid, outdoors. Real guidance only, with sources where the knowledge base has them.
- **Apocalypse:** a fictional outbreak scenario. Always labelled as fiction. Real emergencies typed here still get the real safety steps.
- Each mode keeps its own chat. Switching mode never mixes them.

## Pillars
| Pillar | Meaning | Current state |
|---|---|---|
| Recon | Threats and situation: chat, urgency, threats, plan | Built. Tab named "Recon" in Apocalypse, "Assess" in General |
| Supplies | Inventory the plan uses | Built. Tab named "Supplies"; shown in Apocalypse only for now |
| Intel | Guidance and sources | Built. Tab named "Intel" in Apocalypse, "Knowledge" in General |

## Feature status (checked against the code)
| Feature | Status |
|---|---|
| Situation assessment, urgency (Critical/High/Moderate/Low) with reason, plan (do, next, prepare, avoid) | Done |
| Safety pre-check before any AI call (breathing, bleeding, fire, drowning, choking, heart attack or stroke, shock or poisoning, heat stroke) | Done |
| Weapon and combat request guard, both modes | Done |
| Configurable emergency contact (default Rescue 1122, Punjab, Pakistan) | Done |
| AI adapter (OpenAI-compatible) with rule-based fallback | Done |
| Session memory and reassessment ("what changed") | Done |
| Inventory: add, edit, remove, quantity, categories, persists | Done, Apocalypse mode only for now |
| Knowledge base: 8 sourced topics, search, sources on replies | Done |
| Apocalypse mode: fiction labels, banner, Exit, Outbreak theme | Done |
| Input size limit and rate limiting on the chat endpoint (safety replies never blocked) | Done |
| Inventory through chat (Apocalypse): ask what you have, add, use, remove; one store shared with the Supplies screen, confirmed results, live update | Done |
| Equipment slots (one per tool) and stacked supplies; crowbar art and 3D model | Done |
| Map: threats from the last assessment listed for placing; straight-line distance to a marker (not a route) | Done |
| Tests (`npm test`) | Done |
| Deployment to Render | Planned (steps in `docs/DEPLOY.md`, not live yet) |
| Supplies as a visual equipment grid: a drawn object per item, "+" slots, inspect panel with tilt, animated add, quantity and removal | Done (Apocalypse mode) |
| Apocalypse atmosphere: fog, compact fiction notice, HUD clock, recon scan during assessment, screen wipe, Critical alert light | Done |
| Remaining HUD items (device frame, quick slots, Nearby Threat / Emergency Alert boxes) | Planned. Ask before starting |
| Map (both modes): OpenStreetMap, zoom and pan, legend, "locate me" with permission and never stored, markers you place (session only). General: safe places, meeting points, notes, no threats. Apocalypse: simulated threat markers with severity and status, safe zones, objectives; threat labels offered from the last assessment | Done |
| Routes, nearby-place search, live feeds on the map | Planned after submission |
| Multi-agent orchestration, RAG over `kb/` files, map and live feeds | Planned after the Kiroween submission (`specs/survival-guardian-multiagent/`) |

Only claim what this table marks Done.

## Out of scope
Diagnosis, dosing, fatality or survival predictions, weapon or combat help, missions, health or stamina bars, battery meter, settings screen.
