# Design: Inventory Manager (F04)

## Components
- `public/inventory.js`: small logic module with no DOM access: `load`, `save`, `validate`, `add`, `remove`. Exposed as `window.SGInventory` and via `module.exports` so it can be tested in Node.
- `public/app.js`: renders the inventory panel, handles the form and remove buttons, and sends the inventory in every `/api/chat` body.
- `server/inventory.js`: `sanitizeInventory()` is applied in `server/index.js` before the agent runs. The client is not trusted.

## Data
localStorage key `sg-inventory`: JSON array of `{ id, name, quantity }`.
- `name`: trimmed, whitespace collapsed, 1-50 chars.
- `quantity`: integer 1-9999.
- Sent to the server as `[{ name, quantity }]` (no `id`).
- Server keeps at most 50 items and silently drops malformed entries.

## UI states
- Empty: "No items yet. Add what you have with you."
- Invalid input: inline message under the form (`role="alert"`). The form keeps the user's input.
- Corrupt or unavailable storage: load returns `[]`. If saving fails the UI says the inventory will not persist after reload.
- Remove buttons have an `aria-label` that names the item.

## Assumptions
- Adding an item whose name already exists (case-insensitive) adds the quantity to the existing item, capped at 9999.
- Items are shown in the order they were added.
- Quantity is unit-less. The user puts units in the name (for example "water bottles").
- F04 is the Inventory Manager (Feature 5 in `docs/specs.md`), following the project's own F-numbering.
