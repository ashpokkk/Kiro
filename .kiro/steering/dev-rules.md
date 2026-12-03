# Survival Guardian — Core Development Rules

## 1. Project Specification
- Always follow `docs/specs/specs.md` and `docs/specs/design.md`. Where they differ, `design.md` wins on build order and inventory categories.
- Treat them as the source of truth for product requirements. `docs/specs.md` (v1) is history.
- The task list is `specs/survival-guardian-multiagent/tasks.md`. Do not start a step before the previous one passes its tests.
- Never remove or skip the pre-check or the weapon guard. Any change to them needs tests.
- Do not introduce features outside the specification without asking first.
- If requirements are unclear, ask before making assumptions.

## 2. Development Approach
- Inspect the existing codebase before making changes.
- Preserve the existing technology stack and architecture.
- Reuse existing components, functions, and dependencies.
- Do not rewrite working code unnecessarily.
- Implement one feature at a time.
- Do not start the next feature until the current one is tested.

## 3. Feature Completion
- A feature is complete only when it works at runtime.
- Never consider code generation alone as successful implementation.
- Test actual user interactions.
- Fix runtime errors before proceeding.
- Do not leave decorative buttons or non-functional controls.
- Include appropriate loading, empty, and error states.

## 4. AI Credit Efficiency
- Inspect relevant files before editing.
- Avoid repeatedly reading or rewriting unchanged files.
- Make focused, minimal changes.
- Avoid unnecessary dependencies and complex abstractions.
- Do not regenerate the entire application for a small change.
- Explain the proposed changes before implementing major architectural modifications.

## 5. Safety and Reliability
- Never fabricate medical or emergency information.
- Prioritize immediate safety in critical situations.
- Distinguish real-world emergency guidance from fictional Apocalypse Mode scenarios.
- Do not present AI-generated urgency classifications as medical diagnoses.
- Use reliable sources for survival knowledge.

## 6. Code Quality
- Write clean, readable, maintainable code.
- Use meaningful names.
- Handle errors gracefully.
- Never hardcode API keys or secrets.
- Validate user inputs.
- Keep existing functionality working.

## 7. Communication
- After each task, report the files changed and how to test, in at most 3 lines.
- Clearly identify anything incomplete or not verified.

## 8. Final Principle
Working functionality is more important than feature quantity.

Do not claim a feature is complete until it has been implemented, run, and tested successfully.