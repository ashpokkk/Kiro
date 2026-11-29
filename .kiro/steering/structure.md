# Repository Structure Steering

```text
project/
├── .kiro/
│   └── steering/
├── specs/
│   └── survival-guardian/
│       ├── requirements.md
│       ├── design.md
│       └── tasks.md
├── server/            Express server, agent function, rule-based pre-check, fallback
├── public/            plain HTML, CSS, and JS frontend
├── data/
│   └── knowledge-base.json   curated guidance with source references
├── tests/             small tests for core logic only
├── docs/              spec.md and project docs
├── .env.example
├── .gitignore
├── DEVLOG.md
└── README.md
```

## Conventions
- Keep feature specifications in `specs/<feature-name>/`.
- Keep files small, with one responsibility per file.
- Keep automated tests in `tests/`, limited to core logic (pre-check, fallback, inventory).
- Update README when setup or user-facing behavior changes.
- Add a line to DEVLOG.md after each completed task.
- Do not store credentials or build artifacts in Git.
- Do not create empty folders without a purpose.