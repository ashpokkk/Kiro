# Tasks: Survival Knowledge Base (F06)

- [x] 1. Data and server: `data/knowledge-base.json`, `server/knowledge.js`, `GET /api/knowledge`, sources and reference material in `agent.js`. Tested: 32 checks (8 topics complete, https sources, sources for earthquake/snake/bleeding pre-check/water/food/preparedness/shelter, none for unrelated text, newest topic ranked first, AI invented source dropped and curated source added, reference material in the prompt, loader skips bad entries and survives missing or corrupt files).
- [x] 2. UI: `public/knowledge-ui.js`, section in `index.html`, styles. Tested in headless Edge: 31 checks (error and retry, 8 topics, select, search, no match, clear, links open safely, plan sources in chat, apocalypse label, AI caveat, no overflow at 375px, no JS errors).
