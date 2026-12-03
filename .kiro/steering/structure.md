# Repository Structure Steering

Current tree (`node_modules/` and `.git/` left out):

```text
.
├── .kiro/steering/      kiroween, product, tech, structure, security, dev-rules
├── data/
│   └── knowledge-base.json   curated guidance with sources
├── docs/
│   ├── DEPLOY.md        Render deployment steps
│   ├── specs.md         v1 product spec (F01-F07), history
│   └── specs/
│       ├── specs.md     v2 multi-agent spec (planned after submission)
│       └── design.md    v2 design (planned after submission)
├── public/              index.html, app.js, tabs.js, gauge.js, dom.js, scan.js,
│                        inventory.js, inventory-ui.js, item-art.js, item3d.js, knowledge-ui.js,
│                        map-store.js, map-ui.js, base.css, theme-general.css,
│                        theme-outbreak.css, motion.css, map.css
├── server/              index.js (start), app.js (routes, limits), ratelimit.js,
│                        agent.js, precheck.js, guard.js, text.js, emergency.js,
│                        fallback.js, topics.js, knowledge.js, session.js,
│                        inventory.js, ai.js
├── specs/               Kiro specs, one folder per feature group:
│                        survival-guardian-agent, -inventory, -adaptive,
│                        -knowledge-base, -apocalypse, -multiagent (planned)
├── tests/               agent, fallback, guard, inventory, item-art, map-store,
│                        precheck, ratelimit, server (*.test.js)
├── .env.example         variable names only
├── .gitignore
├── DEVLOG.md
├── LICENSE              MIT
├── README.md
├── package.json
└── package-lock.json
```

## Conventions
- Feature specs live in `specs/<feature-name>/` (requirements, design, tasks).
- One responsibility per file. Keep files small.
- Tests live in `tests/` and are named `*.test.js`.
- `.kiro/` stays at the repo root and is never gitignored (see `kiroween.md`).
- Update README when setup or user-facing behavior changes.
- Do not create empty folders. Folders for the multi-agent plan (`server/agents/`, `kb/`, ...) are created only when that work starts after submission.
