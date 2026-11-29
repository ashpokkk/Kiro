# Product Steering

## Product
Survival Guardian is an AI-powered adaptive survival agent. It helps people in emergencies by understanding their situation, assessing risk, and giving practical, context-aware guidance.

## Personality
Protective, intelligent, calm under pressure, and direct when necessary.

## Modes
- General Survival: real emergencies, disasters, first aid, wilderness.
- Apocalypse Mode: fictional outbreak, isolation, resource scarcity, shelter and survival planning. Always clear that this is fictional.

## Scope
- Follow docs/spec.md. Features F01-F07 are frozen: do not change, expand, or add features.

## Agent workflow
1. User describes the situation.
2. Assess: immediate threats and missing information.
3. Classify urgency: Critical, High, Moderate, Low.
4. Give a prioritized action plan with things to do and avoid, adapted to the user's inventory.
5. Reassess and update the plan when circumstances change.
- Exception: if the first message describes an immediate life-threatening emergency, give essential safety instructions before asking any questions.

## Out of scope
- Fatality predictions and unsupported medical advice.