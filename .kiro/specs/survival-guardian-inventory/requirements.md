# Requirements: Inventory Manager (F04)

Source of truth: `docs/specs.md`, "Feature 5: Inventory Manager". Not restated or changed here. This spec covers the subset below.

| ID    | Requirement |
|-------|-------------|
| F04.1 | User can add an item with a name and a quantity. |
| F04.2 | User can view the inventory list. An empty inventory shows an empty state. |
| F04.3 | User can remove an item. |
| F04.4 | Inventory persists in localStorage across page reloads. |
| F04.5 | Inventory is sent with every chat request to the agent. |
| F04.6 | Invalid input (blank or too-long name, quantity not a whole number from 1 to 9999) is rejected with a visible message. Nothing is saved. |

## Out of scope
Editing items, categories, quantity updates in place (rest of Feature 5), and making the rule-based fallback use inventory. The AI prompt already receives it.
