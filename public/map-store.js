// Map markers: validation and session storage. No DOM.
// Markers are placed by the user. Each mode has its own list. They live in sessionStorage,
// so they disappear when the browser tab closes, as do coordinates.
// General Survival has no threat markers. Apocalypse threat markers are always simulated.
// Browser: window.SGMapStore. Node (tests): module.exports.
(function (root) {
  const KEY = (mode) => "sg-map-" + mode;
  const MAX_MARKERS = 40;
  const MAX_LABEL = 60;

  const KINDS = {
    general: ["safe", "meeting", "note"],
    apocalypse: ["threat", "safe", "objective", "meeting", "note"],
  };
  const KIND_NAMES = {
    safe: "Safe place",
    meeting: "Meeting point",
    note: "Note",
    threat: "Threat (simulated)",
    objective: "Objective",
  };
  const SEVERITIES = ["Low", "Moderate", "High", "Critical"];
  const STATUSES = ["Active", "Cleared"];

  // Example labels per mode and marker type. They only fill in the label; the user still
  // chooses where the marker goes. Threat examples carry a suggested severity.
  // General Survival has no threat examples, because it has no threat markers.
  const PRESETS = {
    general: {
      safe: ["Hospital", "Clinic", "Police station", "Fire station", "Pharmacy", "Rescue 1122 station", "Community shelter", "Higher ground"],
      meeting: ["Family meeting point", "Open ground", "Park entrance", "School gate", "Mosque or community centre", "Relative's home"],
      note: ["Water source", "Blocked road", "Flooded area", "Damaged building", "Downed power line", "Phone signal here"],
    },
    apocalypse: {
      threat: [
        ["Infected horde", "Critical"],
        ["Lone infected", "Moderate"],
        ["Hostile survivors", "High"],
        ["Looters", "High"],
        ["Fire spreading", "High"],
        ["Contaminated water", "Moderate"],
        ["Collapsed building", "Moderate"],
        ["Blocked road", "Low"],
      ],
      safe: ["Hospital", "Clinic", "Police station", "Fire station", "Safe house", "Rooftop refuge", "Survivor camp"],
      objective: ["Water source", "Supply cache", "Pharmacy", "Fuel station", "Radio tower", "Extraction point", "Scout position"],
      meeting: ["Family meeting point", "Survivor rally point", "Open ground", "School gate", "Rendezvous point"],
      note: ["Water source", "Blocked road", "Flooded area", "Damaged building", "Radio signal here", "Scavenged house"],
    },
  };

  // [{ label, severity? }] for one mode and marker type.
  function presetsFor(mode, kind) {
    const list = (PRESETS[mode] && PRESETS[mode][kind]) || [];
    return list.map((p) => (Array.isArray(p) ? { label: p[0], severity: p[1] } : { label: p }));
  }

  const cleanLabel = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, MAX_LABEL);
  const validMode = (m) => m === "general" || m === "apocalypse";
  const validCoord = (lat, lng) =>
    Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

  // Returns { ok: true, marker } or { ok: false, error }.
  function create(mode, input) {
    if (!validMode(mode)) return { ok: false, error: "Unknown mode." };
    const kind = input && input.kind;
    if (!KINDS[mode].includes(kind)) {
      return { ok: false, error: mode === "general" ? "Choose a safe place, meeting point or note." : "Choose a marker type." };
    }
    const lat = Number(input.lat);
    const lng = Number(input.lng);
    if (!validCoord(lat, lng)) return { ok: false, error: "That position is not on the map." };
    const label = cleanLabel(input.label) || KIND_NAMES[kind];
    const marker = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      kind,
      label,
      lat: Math.round(lat * 1e5) / 1e5,
      lng: Math.round(lng * 1e5) / 1e5,
      placedAt: new Date().toISOString(),
    };
    if (kind === "threat") {
      marker.severity = SEVERITIES.includes(input.severity) ? input.severity : "Moderate";
      marker.status = "Active";
      marker.simulated = true;
    }
    return { ok: true, marker };
  }

  function add(list, marker) {
    if (list.length >= MAX_MARKERS) return { ok: false, error: "You can place up to " + MAX_MARKERS + " markers." };
    return { ok: true, list: [...list, marker] };
  }

  const remove = (list, id) => list.filter((m) => m.id !== id);

  function setStatus(list, id, status) {
    if (!STATUSES.includes(status)) return list;
    return list.map((m) => (m.id === id && m.kind === "threat" ? { ...m, status } : m));
  }

  // Keeps only well-formed markers that are allowed in this mode.
  function sanitize(mode, raw) {
    if (!validMode(mode) || !Array.isArray(raw)) return [];
    const out = [];
    for (const m of raw) {
      if (out.length >= MAX_MARKERS) break;
      if (!m || typeof m.id !== "string" || !KINDS[mode].includes(m.kind)) continue;
      const lat = Number(m.lat);
      const lng = Number(m.lng);
      if (!validCoord(lat, lng)) continue;
      const clean = { id: m.id.slice(0, 40), kind: m.kind, label: cleanLabel(m.label) || KIND_NAMES[m.kind], lat, lng, placedAt: typeof m.placedAt === "string" ? m.placedAt.slice(0, 40) : "" };
      if (m.kind === "threat") {
        clean.severity = SEVERITIES.includes(m.severity) ? m.severity : "Moderate";
        clean.status = STATUSES.includes(m.status) ? m.status : "Active";
        clean.simulated = true;
      }
      out.push(clean);
    }
    return out;
  }

  function load(storage, mode) {
    try {
      return sanitize(mode, JSON.parse(storage.getItem(KEY(mode)) || "[]"));
    } catch (_) {
      return [];
    }
  }

  function save(storage, mode, list) {
    try {
      storage.setItem(KEY(mode), JSON.stringify(list));
      return true;
    } catch (_) {
      return false;
    }
  }

  const api = { KINDS, KIND_NAMES, SEVERITIES, STATUSES, MAX_MARKERS, presetsFor, create, add, remove, setStatus, sanitize, load, save };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SGMapStore = api;
})(typeof window !== "undefined" ? window : this);
