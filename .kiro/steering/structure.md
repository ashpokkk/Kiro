# Repository Structure Steering

```text
project/
├── .kiro/
│   └── steering/
├── specs/                         one folder per feature group
│   ├── survival-guardian-agent/        F01-F03
│   ├── survival-guardian-inventory/    F04
│   ├── survival-guardian-adaptive/     F05
│   ├── survival-guardian-knowledge-base/  F06
│   ├── survival-guardian-apocalypse/   F07
│   └── survival-guardian-multiagent/   v2 plan (requirements, design, tasks)
├── server/            Express server, agent entry point, pre-check, weapon guard, fallback
│   ├── agents/        (v2) orchestrator and specialist agents
│   ├── tools/         (v2) search_kb, inventory, weather, places, threats, contacts
│   ├── state/         (v2) situation state schema and validation
│   └── rag/           (v2) knowledge ingest and search
├── public/            plain HTML, CSS, and JS frontend
├── kb/                (v2, Step 3) knowledge files with front matter and verified sources
├── data/
│   └── knowledge-base.json   curated guidance, retired after Step 3
├── tests/             node --test files
├── docs/
│   ├── specs/         specs.md and design.md: the current v2 spec and design
│   ├── specs.md       v1 spec (F01-F07), history
│   └── DEPLOY.md      Render deployment steps
├── .env.example
├── .gitignore
├── DEVLOG.md
└── README.md
```

## Conventions
- Keep feature specifications in `specs/<feature-name>/`.
- Keep files small, with one responsibility per file.
- Keep automated tests in `tests/`. Name them `*.test.js`.
- Update README when setup or user-facing behavior changes.
- Add a line to DEVLOG.md after each completed task.
- Do not store credentials or build artifacts in Git.
- Do not create empty folders without a purpose. The folders marked (v2) are created when their step starts.
