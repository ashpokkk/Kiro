# Survival Guardian

An AI-powered adaptive survival agent that assesses an emergency, classifies its urgency, and gives a prioritized do/avoid action plan. Built with Kiro for Kirothon Season 2.

## Project
- **Name:** Survival Guardian
- **Problem:** People in emergencies need calm, structured, context-aware guidance fast. Survival Guardian assesses the situation, classifies urgency (Critical, High, Moderate, Low), and gives a prioritized plan adapted to the supplies the user has.
- **Target users:** People facing real emergencies, disasters, first-aid or wilderness situations (General Survival mode), and players or writers working through fictional outbreak scenarios (Apocalypse mode).
- **Team:** Ayesha (solo)
- **Track/pass:** Student
- **Event:** AWS Community Day Lahore, Kirothon Season 2

## Features
| ID | Feature | Status |
|---|---|---|
| F01 | Situation Assessment | Done |
| F02 | Urgency Engine (Critical / High / Moderate / Low) | Done |
| F03 | Survival Action Plan (do / avoid) | Done |
| F04 | Inventory Manager (localStorage) | Done |
| F05 | Adaptive Agent (reassessment) | Not built |
| F06 | Knowledge Base with sources | Not built |
| F07 | Apocalypse Mode | Partial: themed UI and mode toggle only |

Urgency levels are guidance, not medical diagnoses. In a real emergency, contact your local emergency services.

## How it works
1. A rule-based pre-check catches life-threatening input (for example "not breathing") and returns static safety instructions before any AI call.
2. Otherwise the agent returns structured JSON: `urgency`, `assessment`, `questions`, `plan.do`, `plan.avoid`, `sources`.
3. The AI call goes through a provider-neutral adapter configured by environment variables. If there are no credentials or the call fails, a rule-based fallback still returns an urgency level and a plan.
4. The UI renders the urgency badge and the do/avoid panels, and sends the user's inventory with each request.

## Run
Requires Node 18+.
```
npm install
npm start
```
Open http://localhost:3000 (set `PORT` to change). Copy `.env.example` to `.env` to configure an AI provider. With no credentials, the app runs on the rule-based fallback.

Tests: not added yet.

## Architecture
```
public/         HTML, CSS, JS frontend (chat, urgency badge, plan, inventory, two themes)
server/
  index.js      Express server and routes
  agent.js      agent function returning structured JSON
  precheck.js   life-threatening keyword pre-check
  fallback.js   rule-based fallback when AI is unavailable
  ai.js         provider-neutral AI adapter (env-configured)
specs/          Kiro specs (requirements, design, tasks)
.kiro/steering/ product, tech, structure, security and dev rules
```

## Built with Kiro
- **Steering:** product, tech, structure, security, and development rules in `.kiro/steering/`.
- **Specs:** requirements, design, and tasks per feature group in `specs/`.
- **Hooks and MCP:** not used in this build.
- Progress is logged in `DEVLOG.md`.

## AWS usage
Kiro, an AWS product, was the development environment. No AWS runtime service is used in this MVP. The AI adapter is provider-neutral, so an AWS model service can be configured through environment variables.

## Demo
1. Switch between General Survival and Apocalypse mode and show the two themes.
2. Send "my friend isn't breathing" and show the pre-check safety instructions.
3. Send "I twisted my ankle on a hike" and show the urgency badge and do/avoid plan.
4. Add supplies in the Inventory panel, reload to show they persist, then send another message.
