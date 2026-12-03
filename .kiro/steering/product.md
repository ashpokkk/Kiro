# Product Steering

## Product
Survival Guardian is an AI-powered adaptive survival agent. It helps people in emergencies by understanding their situation, assessing risk, and giving practical, context-aware guidance.

## Personality
Protective, intelligent, calm under pressure, and direct when necessary.

## Modes
- General Survival: real emergencies, disasters, first aid, wilderness.
- Apocalypse Mode: fictional outbreak, isolation, resource scarcity, shelter and survival planning. Always clear that this is fictional.

## Scope
- Follow `docs/specs/specs.md` (v2 multi-agent spec) and `docs/specs/design.md`. Build in the order of `docs/specs/design.md` section 8, using `specs/survival-guardian-multiagent/`.
- Features F01-F07 (`docs/specs.md`, v1) are built and kept. That file is history, not the current plan.
- Do not add features outside these documents without asking. Out of scope: diagnosis, dosing, weapon or combat help, missions, health bars, battery meter, settings.

## Agent workflow
1. User describes the situation.
2. Assess: immediate threats and missing information.
3. Classify urgency: Critical, High, Moderate, Low.
4. Give a prioritized action plan with things to do and avoid, adapted to the user's inventory.
5. Reassess and update the plan when circumstances change.
- Exception: if the first message describes an immediate life-threatening emergency, give essential safety instructions before asking any questions.

## Out of scope
- Fatality predictions and unsupported medical advice.