// Authoritative application records: inventory, survivor status and map
// markers, stored per client. One record file per client, shared by the UI and
// the chatbot. Real records are shared across both conversation modes; only
// clearly simulated scenario markers (threats, objectives) are kept in a
// separate array and never mixed into real records.
//
// Conflict strategy: every accepted write bumps a revision counter (rev). A
// full-state update must carry the rev it was based on; if the server has
// advanced past it, the write is rejected with the current state so the client
// can reload. Stale offline data can never silently overwrite newer records.
//
// Migration from the browser's local storage is idempotent: it runs once per
// client (meta.migrated) and merges by item name/category and marker id, so
// re-posting the same local data duplicates nothing.
//
// Security: the client ID is an unpredictable random value, NOT
// authentication. Anyone who obtains it can read and write that client's
// records. Single-user deployments only; see the security notes in the docs.

"use strict";

const crypto = require("crypto");
const { defaultStore } = require("./store");
const SGInventory = require("../public/inventory");
const SGStatus = require("../public/status");
const SGMapStore = require("../public/map-store");

// Unpredictable client identifiers (UUID v4 shape).
const CLIENT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isValidClientId = (id) => typeof id === "string" && CLIENT_ID_RE.test(id);

const REAL_KINDS = ["safe", "meeting", "note"];
const SCENARIO_KINDS = ["threat", "objective"];

const store = defaultStore();
const recordName = (clientId) => "app-" + clientId.toLowerCase();

function emptyState() {
  return {
    inventory: [],
    status: {
      hydration: SGStatus.defaultHydration(),
      nutrition: SGStatus.defaultNutrition(),
      profile: SGStatus.defaultProfile(),
      medication: SGStatus.defaultMedication(),
    },
    markers: { real: [], scenario: [] },
    meta: { rev: 0, updatedAt: "", migrated: false },
  };
}

// A fake Web-Storage so the shared validators in public/status.js can run in
// Node unchanged: they read one key per load call.
function storageWith(raw) {
  return { getItem: () => (raw === undefined || raw === null ? null : JSON.stringify(raw)) };
}

function sanitizeInventory(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw) {
    if (out.length >= 50) break;
    if (!item || typeof item.name !== "string") continue;
    const v = SGInventory.validate(item.name, String(item.quantity), "");
    if (!v.ok) continue;
    out.push({
      id: typeof item.id === "string" && item.id.length <= 40 ? item.id : newId(),
      name: v.name,
      quantity: v.quantity,
      category: v.category,
    });
  }
  // Deduplicate ids so two items never share one.
  const seen = new Set();
  return out.filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true)));
}

function sanitizeStatus(raw) {
  if (!raw || typeof raw !== "object") return emptyState().status;
  const s = raw;
  return {
    hydration: SGStatus.loadHydration(storageWith(s.hydration)),
    nutrition: SGStatus.loadNutrition(storageWith(s.nutrition)),
    profile: SGStatus.loadProfile(storageWith(s.profile)),
    medication: SGStatus.loadMedication(storageWith(s.medication)),
  };
}

// Markers: real (safe/meeting/note) and scenario (threat/objective) lists,
// validated like map-store does, kept apart.
function sanitizeMarkers(raw) {
  const lists = { real: [], scenario: [] };
  if (!raw || typeof raw !== "object") return lists;

  const clean = (list, allowed, scenario) => {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const m of list) {
      if (out.length >= SGMapStore.MAX_MARKERS) break;
      if (!m || !allowed.includes(m.kind)) continue;
      const lat = Number(m.lat);
      const lng = Number(m.lng);
      if (!(Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180)) continue;
      const marker = {
        id: typeof m.id === "string" && m.id ? m.id.slice(0, 40) : newId(),
        kind: m.kind,
        label: String(m.label || "").replace(/\s+/g, " ").trim().slice(0, 60) || SGMapStore.KIND_NAMES[m.kind],
        lat: Math.round(lat * 1e5) / 1e5,
        lng: Math.round(lng * 1e5) / 1e5,
        placedAt: typeof m.placedAt === "string" ? m.placedAt.slice(0, 40) : "",
      };
      if (scenario) marker.simulated = true;
      if (m.kind === "threat") {
        marker.severity = SGMapStore.SEVERITIES.includes(m.severity) ? m.severity : "Moderate";
        marker.status = SGMapStore.STATUSES.includes(m.status) ? m.status : "Active";
        marker.simulated = true;
      }
      out.push(marker);
    }
    return out;
  };

  if (Array.isArray(raw.real)) lists.real = clean(raw.real, REAL_KINDS, false);
  if (Array.isArray(raw.scenario)) lists.scenario = clean(raw.scenario, SCENARIO_KINDS, true);
  return lists;
}

// A whole incoming state object, or null when unusable.
function sanitizeState(raw) {
  if (!raw || typeof raw !== "object") return null;
  return {
    inventory: sanitizeInventory(raw.inventory),
    status: sanitizeStatus(raw.status),
    markers: sanitizeMarkers(raw.markers),
  };
}

function newId() {
  return crypto.randomBytes(6).toString("hex");
}

// ── Read ─────────────────────────────────────────────────────────────────────
async function get(clientId) {
  if (!isValidClientId(clientId)) throw badClientId();
  const record = await store.read(recordName(clientId));
  if (!record || !record.meta) return emptyState();
  return {
    inventory: sanitizeInventory(record.inventory),
    status: sanitizeStatus(record.status),
    markers: sanitizeMarkers(record.markers),
    meta: {
      rev: Number.isInteger(record.meta.rev) ? record.meta.rev : 0,
      updatedAt: typeof record.meta.updatedAt === "string" ? record.meta.updatedAt : "",
      migrated: !!record.meta.migrated,
    },
  };
}

// ── Full-state write with revision check ─────────────────────────────────────
// Returns { ok: true, rev, state } or { ok: false, conflict: true, state }.
async function put(clientId, incoming, baseRev) {
  if (!isValidClientId(clientId)) throw badClientId();
  const clean = sanitizeState(incoming);
  if (!clean) return { ok: false, error: "invalid state" };

  const outcome = { wrote: false, record: null };
  const result = await store.update(recordName(clientId), (current) => {
    const base = current && current.meta ? current : emptyState();
    const serverRev = Number.isInteger(base.meta.rev) ? base.meta.rev : 0;
    // First write (rev 0) always passes; after that the client must match rev.
    if (serverRev > 0 && Number(baseRev) !== serverRev) return current; // conflict: unchanged

    const next = {
      ...clean,
      meta: { rev: serverRev + 1, updatedAt: new Date().toISOString(), migrated: !!base.meta.migrated },
    };
    outcome.wrote = true;
    outcome.record = next;
    return next;
  });

  const state = sanitizeFromRecord(outcome.wrote ? outcome.record : result);
  if (outcome.wrote) return { ok: true, rev: state.meta.rev, state };
  return { ok: false, conflict: true, state };
}

function sanitizeFromRecord(record) {
  if (!record || !record.meta) return emptyState();
  return {
    inventory: sanitizeInventory(record.inventory),
    status: sanitizeStatus(record.status),
    markers: sanitizeMarkers(record.markers),
    meta: {
      rev: Number.isInteger(record.meta.rev) ? record.meta.rev : 0,
      updatedAt: typeof record.meta.updatedAt === "string" ? record.meta.updatedAt : "",
      migrated: !!record.meta.migrated,
    },
  };
}

// ── Idempotent migration from browser storage ────────────────────────────────
// Merges local inventory, status and markers into a fresh (or already
// migrated) record once. Re-running duplicates nothing: the migrated flag
// short-circuits, and the merge itself deduplicates by name/category and id.
async function migrate(clientId, local) {
  if (!isValidClientId(clientId)) throw badClientId();
  const localState = sanitizeState(local);
  if (!localState) return { ok: false, error: "invalid migration payload" };

  const result = await store.update(recordName(clientId), (current) => {
    const base = current && current.meta ? current : emptyState();
    if (base.meta.migrated) return base; // already done: idempotent no-op

    // Inventory: merge by name+category; quantities add for stacks, unique
    // tools are appended only when the name is new.
    const merged = [...base.inventory];
    for (const item of localState.inventory) {
      const existing = merged.find(
        (i) => i.name === item.name && i.category === item.category
      );
      if (existing) {
        if (!SGInventory.isUnique(item.name)) existing.quantity = Math.min(SGInventory.MAX_QTY, existing.quantity + item.quantity);
      } else {
        merged.push(item);
      }
    }

    // Status: the server starts empty, so local data wins unless a server
    // value is already set.
    const hydration = base.status.hydration.logs.length ? base.status.hydration : localState.status.hydration;
    const nutrition = base.status.nutrition.meals.length ? base.status.nutrition : localState.status.nutrition;
    const profile = base.status.profile.age ? base.status.profile : localState.status.profile;
    const medication = base.status.medication.meds.length ? base.status.medication : localState.status.medication;

    // Markers: merge by id, real and scenario kept apart.
    const real = [...base.markers.real];
    for (const m of localState.markers.real) if (!real.some((x) => x.id === m.id)) real.push(m);
    const scenario = [...base.markers.scenario];
    for (const m of localState.markers.scenario) if (!scenario.some((x) => x.id === m.id)) scenario.push(m);

    return {
      inventory: merged,
      status: { hydration, nutrition, profile, medication },
      markers: { real, scenario },
      meta: { rev: (Number.isInteger(base.meta.rev) ? base.meta.rev : 0) + 1, updatedAt: new Date().toISOString(), migrated: true },
    };
  });

  return { ok: true, state: sanitizeFromRecord(result) };
}

// ── Chat ops, applied server-side ────────────────────────────────────────────
// The same deterministic functions the browser uses, so both sides agree.
const SGIntent = require("../public/inventory-intent");

async function applyInventoryOps(clientId, ops) {
  if (!isValidClientId(clientId)) throw badClientId();
  if (!Array.isArray(ops) || ops.length === 0) return { ok: false, error: "no ops" };

  const result = await store.update(recordName(clientId), (current) => {
    const base = current && current.meta ? current : emptyState();
    let items = base.inventory;
    const results = [];

    for (const o of ops.slice(0, 6)) {
      if (o.op === "add") {
        const v = SGInventory.validate(o.name, String(o.quantity || 1), "");
        if (!v.ok) { results.push({ ok: false, error: v.error }); continue; }
        items = SGInventory.add(items, v.name, v.quantity, v.category);
        results.push({ ok: true, name: v.name, quantity: v.quantity });
        continue;
      }
      const target = SGIntent.match(items, o.name) || items.find((i) => i.name === o.name);
      if (!target) { results.push({ ok: false, error: "no item " + o.name }); continue; }
      const n = o.quantity == null ? 1 : Math.floor(o.quantity);
      if (o.op === "remove") {
        items = SGInventory.remove(items, target.id);
        results.push({ ok: true, name: target.name, removed: true });
      } else if (o.op === "use") {
        if (n >= target.quantity) {
          items = SGInventory.remove(items, target.id);
          results.push({ ok: true, name: target.name, usedAll: true });
        } else {
          items = SGInventory.changeQuantity(items, target.id, -n);
          results.push({ ok: true, name: target.name, quantity: target.quantity - n });
        }
      }
    }

    return {
      ...base,
      inventory: items,
      meta: { ...base.meta, rev: (base.meta.rev || 0) + 1, updatedAt: new Date().toISOString() },
    };
  });

  return { ok: true, state: sanitizeFromRecord(result) };
}

async function applyStatusOps(clientId, ops) {
  if (!isValidClientId(clientId)) throw badClientId();
  if (!Array.isArray(ops) || ops.length === 0) return { ok: false, error: "no ops" };

  const result = await store.update(recordName(clientId), (current) => {
    const base = current && current.meta ? current : emptyState();
    let { hydration, nutrition, medication } = base.status;
    const results = [];

    for (const o of ops.slice(0, 6)) {
      if (o.kind === "water") {
        const r = SGStatus.addWater(hydration, o.ml);
        if (r.ok) { hydration = r.hydration; results.push({ ok: true, kind: "water", ml: o.ml }); }
        else results.push({ ok: false, error: r.error });
      } else if (o.kind === "meal") {
        const r = SGStatus.addMeal(nutrition, o.label, o.kcal);
        if (r.ok) { nutrition = r.nutrition; results.push({ ok: true, kind: "meal", label: o.label, kcal: o.kcal }); }
        else results.push({ ok: false, error: r.error });
      } else if (o.kind === "dose") {
        const r = SGStatus.recordDose(medication, o.medId, true);
        if (r.ok) { medication = r.medication; results.push({ ok: true, kind: "dose", medName: o.medName }); }
        else results.push({ ok: false, error: r.error });
      }
    }

    return {
      ...base,
      status: { ...base.status, hydration, nutrition, medication },
      meta: { ...base.meta, rev: (base.meta.rev || 0) + 1, updatedAt: new Date().toISOString() },
    };
  });

  return { ok: true, state: sanitizeFromRecord(result) };
}

// Payloads in the shapes the chat tools already understand.
function toolPayloads(state) {
  return {
    inventory: SGInventory.toPayload(state.inventory),
    status: SGStatus.toPayload(state.status.hydration, state.status.nutrition, state.status.profile, state.status.medication),
    markers: {
      user: [...state.markers.real, ...state.markers.scenario].map((m) => ({
        kind: m.kind, label: m.label, severity: m.severity || "", lat: m.lat, lng: m.lng,
      })),
    },
  };
}

function badClientId() {
  const e = new Error("invalid client id");
  e.code = "BAD_CLIENT";
  return e;
}

module.exports = {
  isValidClientId,
  get,
  put,
  migrate,
  applyInventoryOps,
  applyStatusOps,
  toolPayloads,
  emptyState,
  // for tests
  _internal: { sanitizeInventory, sanitizeMarkers, sanitizeStatus, recordName, store },
};
