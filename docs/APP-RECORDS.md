# Application records (authoritative server store)

## What changed
Inventory, Survivor Status (hydration, nutrition, profile, medication) and map
markers now live in one authoritative server-side store, shared by the UI and
the chatbot. Previously every record lived only in the browser's localStorage
or sessionStorage.

- Store files: `data/store/app-<clientId>.json` (override the directory with
  `STORE_DIR`). Git-ignored; never commit record files.
- One file per client. Real records (inventory, status, safe/meeting/note
  markers) are shared across both conversation modes. Simulated Apocalypse
  markers (threat, objective) are kept in a separate `markers.scenario` array,
  always flagged `simulated: true`, and never merged into real records.
- Conversation history and (from Phase 2) situation memory stay per mode and
  separate from these application records.

## API
- `GET /api/app/:clientId` — the client's full state (creates an empty one).
- `PUT /api/app/:clientId` — full-state update. Body `{ state, baseRev }`.
  The revision must match the server's; a stale write gets `409` with the
  current state, so offline changes can never silently overwrite newer server
  records.
- `POST /api/app/:clientId/migrate` — one-time, idempotent merge of the
  browser's local-storage data. Re-posting duplicates nothing.

## Client behaviour
- `public/appsync.js` generates one unpredictable client ID per browser
  profile, loads records from the server at start-up, migrates local data once,
  and pushes debounced full-state updates with the revision check.
- localStorage/sessionStorage remain as the offline cache and fallback when
  the server is unreachable. On reconnect the server state wins.
- Chat-initiated inventory/status changes are applied server-side first; the
  response carries `appState`, which the browser applies as the confirmed
  state.

## Map
All map operations stay in `server/map-tool.js` and `server/nearby.js`. Chat
nearby searches call the same `nearby.search()` used by `/api/nearby`, so the
map UI and the chatbot return identical results. `status-tool.js` contains no
map functionality.

## Security limitations (important)
The client ID is an identifier, not authentication. Anyone who obtains another
client's ID can read and write that client's records over HTTP. This
architecture is for a single-user / trusted deployment only and must not be
presented as production-secure for multiple users. Real user accounts with
server-side authorization are required before any multi-user exposure.

## Store guarantees
- Atomic writes (temp file + fsync + rename), serialized per record.
- Corrupt JSON is quarantined aside and the record restarts empty; the bad
  file is kept for inspection.
- Records with an `expiresAt` in the past are swept at start-up (application
  records carry none; this exists for future session-scoped state).
- Every incoming state is deeply re-validated server-side (same validators
  the browser uses), regardless of what the client claims.
