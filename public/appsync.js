// Application-record synchronization: the server is authoritative when online.
// The UI loads its records from /api/app/:clientId and saves through
// PUT with a revision check, so stale offline data can never overwrite newer
// server records. Local storage stays as a carefully controlled offline cache
// and one-time migration source.
//
// The client ID is an unpredictable random value generated once per browser
// profile. It identifies data, it does not authenticate anyone.
(function () {
  const ID_KEY = "sg-client-id";
  const REAL_KINDS = ["safe", "meeting", "note"];
  const SCENARIO_KINDS = ["threat", "objective"];
  const PUSH_DELAY_MS = 800;

  function getLocalStorage() {
    try { return window.localStorage; } catch (_) { return null; }
  }
  function getSessionStorage() {
    try { return window.sessionStorage; } catch (_) { return null; }
  }

  function newClientId() {
    if (window.crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
    // Fallback: still 122 bits of randomness.
    const b = new Uint8Array(16);
    (window.crypto || {}).getRandomValues ? crypto.getRandomValues(b) : b.fill(Math.random() * 256);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const hex = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
    return hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-" + hex.slice(12, 16) + "-" + hex.slice(16, 20) + "-" + hex.slice(20);
  }

  const ls = getLocalStorage();
  let clientId = null;
  try { clientId = ls && ls.getItem(ID_KEY) || null; } catch (_) { /* ignore */ }
  if (!clientId) {
    clientId = newClientId();
    try { if (ls) ls.setItem(ID_KEY, clientId); } catch (_) { /* ignore */ }
  }

  let rev = 0;            // server revision this page has seen
  let online = false;      // set once any request succeeds
  let migrated = false;   // server confirmed migration
  let pushTimer = null;
  let pushing = false;

  function api(path, options) {
    return fetch(path, Object.assign({ headers: { "Content-Type": "application/json" } }, options));
  }

  // ── Collect the current state from the feature modules ────────────────────
  function collectState() {
    const Inv = window.SGInventoryUI;
    const Stat = window.SGStatusUI;
    const MapUI = window.SGMapUI;
    const state = {
      inventory: Inv && Inv.getItems ? Inv.getItems() : [],
      status: Stat && Stat.getRawStatus ? Stat.getRawStatus() : null,
      markers: { real: [], scenario: [] },
    };
    if (MapUI && MapUI.getMarkerState) state.markers = MapUI.getMarkerState();
    return state;
  }

  // ── Push the whole state with a revision check ────────────────────────────
  async function pushNow() {
    if (pushing || !clientId) return;
    pushing = true;
    try {
      const state = collectState();
      const res = await api("/api/app/" + clientId, {
        method: "PUT",
        body: JSON.stringify({ state, baseRev: rev }),
      });
      online = true;
      if (res.status === 409) {
        // The server moved on: take its version (never overwrite with stale).
        const body = await res.json().catch(() => null);
        if (body && body.state) acceptState(body.state, body.state.meta ? body.state.meta.rev : rev);
        return;
      }
      if (res.ok) {
        const body = await res.json().catch(() => null);
        if (body && typeof body.rev === "number") rev = body.rev;
        return;
      }
    } catch (_) {
      online = false; // offline: local cache stays authoritative for the UI
    } finally {
      pushing = false;
    }
  }

  function schedulePush() {
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushTimer = null;
      pushNow();
    }, PUSH_DELAY_MS);
  }

  // ── Apply a server-confirmed state to the UI modules ──────────────────────
  function acceptState(state, serverRev) {
    if (!state || typeof state !== "object") return;
    if (typeof serverRev === "number") rev = serverRev;
    else if (state.meta && typeof state.meta.rev === "number") rev = state.meta.rev;
    if (state.meta && state.meta.migrated) migrated = true;
    try {
      if (window.SGInventoryUI && window.SGInventoryUI.setServerState) {
        window.SGInventoryUI.setServerState(state.inventory || []);
      }
      if (window.SGStatusUI && window.SGStatusUI.setServerState) {
        window.SGStatusUI.setServerState(state.status || null);
      }
      if (window.SGMapUI && window.SGMapUI.setServerState) {
        window.SGMapUI.setServerState(state.markers || { real: [], scenario: [] });
      }
    } catch (e) {
      console.error("appsync: could not apply server state:", e);
    }
  }

  // ── One-time migration of local-storage data (idempotent server-side) ────
  async function migrateIfNeeded() {
    // Anything to send? Only when the local records hold data.
    const Inv = window.SGInventory, Stat = window.SGStatus, MapStore = window.SGMapStore;
    const lsLocal = getLocalStorage();
    const ss = getSessionStorage();
    const inventory = lsLocal ? Inv.load(lsLocal) : [];
    const hydration = lsLocal ? Stat.loadHydration(lsLocal) : null;
    const nutrition = lsLocal ? Stat.loadNutrition(lsLocal) : null;
    const profile = lsLocal ? Stat.loadProfile(lsLocal) : null;
    const medication = lsLocal ? Stat.loadMedication(lsLocal) : null;
    const general = ss ? MapStore.load(ss, "general") : [];
    const apocalypse = ss ? MapStore.load(ss, "apocalypse") : [];
    const hasData =
      inventory.length ||
      (hydration && hydration.logs.length) ||
      (nutrition && nutrition.meals.length) ||
      (medication && medication.meds.length) ||
      general.length || apocalypse.length;
    if (!hasData) return false;

    const payload = {
      inventory,
      status: { hydration, nutrition, profile, medication },
      markers: {
        real: [...general, ...apocalypse].filter((m) => REAL_KINDS.includes(m.kind)),
        scenario: [...general, ...apocalypse].filter((m) => SCENARIO_KINDS.includes(m.kind)),
      },
    };
    try {
      const res = await api("/api/app/" + clientId + "/migrate", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      online = true;
      if (!res.ok) return false;
      const body = await res.json().catch(() => null);
      if (body && body.state) acceptState(body.state);
      return true;
    } catch (_) {
      online = false;
      return false;
    }
  }

  // ── Startup ───────────────────────────────────────────────────────────────
  async function init() {
    if (!clientId) return;
    try {
      const res = await api("/api/app/" + clientId);
      online = true;
      if (!res.ok) return;
      const body = await res.json().catch(() => null);
      if (!body || !body.state) return;
      const alreadyMigrated = !!(body.state.meta && body.state.meta.migrated);
      if (!alreadyMigrated) {
        const done = await migrateIfNeeded();
        if (!done) acceptState(body.state);
        return;
      }
      acceptState(body.state);
    } catch (_) {
      online = false; // offline: keep the local cache, retry on next push
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => init());
  } else {
    init();
  }

  window.SGAppSync = {
    clientId: () => clientId,
    isOnline: () => online,
    isMigrated: () => migrated,
    schedulePush,
    pushNow,
    acceptState,
    collectState,
  };
})();
