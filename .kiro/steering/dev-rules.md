# Survival Guardian: Development Rules

Priorities until submission: see `kiroween.md`. They override the multi-agent plan.

## Sources of truth
- Current product and status: `product.md`. Stack: `tech.md`.
- v1 spec (built features): `docs/specs.md`. Post-submission plan: `docs/specs/specs.md`, `docs/specs/design.md` and `specs/survival-guardian-multiagent/`. Do not start that plan before the Kiroween submission.
- If requirements are unclear, ask before assuming.

## How to change things
- Ask before adding a feature. That includes anything marked Planned in `product.md`.
- Make small, focused changes. Inspect the relevant files first. Do not rewrite working code.
- Keep the stack and architecture in `tech.md`. No new dependency without asking.
- One task at a time. Do not start the next until the current one runs and is tested.
- A feature is done only when it works at runtime. Test the real user interaction, both modes, desktop and phone width.
- No decorative buttons, dead controls or fake data. Include loading, empty and error states.

## Before every commit
- Run `npm test`. Commit only when it passes.
- Check that no secret, `.env` file or `node_modules` is staged.
- Never force-push or rewrite history.

## DEVLOG
- Log every session in `DEVLOG.md` as it happens, including which Kiro features were used.
- Use the real date. Never backdate, and never edit past entries to change what happened.
- Record what was not tested or not finished.

## Safety
- Follow `security.md`. Never weaken the pre-check or the weapon guard.
- Never fabricate medical or emergency information. Keep real guidance and Apocalypse fiction clearly apart.

## Reporting
- After each task, report the files changed and how to test, in at most 3 lines.
- Say clearly what is incomplete or not verified.
