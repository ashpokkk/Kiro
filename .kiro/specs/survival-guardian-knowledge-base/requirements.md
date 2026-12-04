# Requirements: Survival Knowledge Base (F06)

Source of truth: `docs/specs.md`, "Feature 6: Survival Knowledge Base". Not restated or changed here.

| ID    | Requirement |
|-------|-------------|
| F06.1 | A curated file `data/knowledge-base.json` holds the 8 initial topics: earthquakes, floods, severe bleeding, snakebites, water safety, food safety, basic emergency preparedness, shelter and personal safety. |
| F06.2 | Each entry has a title, short explanation, practical guidance, important warnings, and at least one source with organisation and https URL. |
| F06.3 | The UI lists topics, filters them with a search box, and shows one entry at a time with its sources as links. It has loading, error (with retry), and no-match states. |
| F06.4 | Agent replies carry `sources` taken only from knowledge-base entries related to the session. AI-supplied sources are discarded. |
| F06.5 | The AI prompt includes the related entries as reference material. |
| F06.6 | The UI says when no curated source matches, and that AI-written text is not checked against the sources. |
| F06.7 | No dosing, diagnoses, or unsourced medical claims in entries. |

## Out of scope
Retrieval pipelines, embeddings, or editing entries in the UI.
