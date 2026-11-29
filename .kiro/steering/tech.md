# Technical Steering

## Stack
- Frontend: plain HTML, CSS, and JavaScript. No React and no build step.
- Backend: Node.js with Express.
- Database/storage: browser localStorage for inventory and app state. No database.
- AI/model: one adapter function. Provider, model, and credentials come from environment variables only. If there are no credentials or the call fails, use the rule-based fallback.
- AWS service(s): Amazon Bedrock only if credentials are available. Otherwise none.

## Architecture rules
- One agent function returns structured JSON: urgency (Critical/High/Moderate/Low), assessment, questions, plan.do, plan.avoid, sources.
- A rule-based pre-check for immediate life-threatening input returns static safety instructions before any AI call.
- Knowledge base is a small curated JSON file with source references. No retrieval pipeline.
- Run with one command (`npm start`), documented in the README.

## Engineering rules
- Keep modules small and responsibilities clear.
- Validate inputs at system boundaries.
- Handle loading, empty, success, and error states in the UI.
- Add tests only for core logic (urgency pre-check, fallback, inventory) and keep them small.
- Keep configuration in environment variables.
- Never hard-code credentials or commit `.env`.
- Explain non-obvious decisions in code comments or docs.
- Do not add dependencies without a clear need.

## Quality gates
- App starts using documented commands.
- Core user journey works end to end.
- Tests pass.
- No secrets are committed.
- README setup steps work on a clean machine.