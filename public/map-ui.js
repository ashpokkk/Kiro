// Map screen: Leaflet with OpenStreetMap tiles, your location on request, and markers you
// place yourself. Logic and storage are in map-store.js.
// General Survival: safe places, meeting points, notes. No threat markers.
// Apocalypse: simulated threat markers (severity, status), safe places, objectives.
// The app has no location data for threats, so the map never places one by itself.
// Must load before app.js: it listens for the "sg:mode" and "sg:result" events app.js fires.
(function () {
  const { el } = window.SGDom;
  const Store = window.SGMapStore;
  const mapEl      = document.getElementById("map");
  const kindsEl    = document.getElementById("map-kinds");
  const sevWrap    = document.getElementById("map-sev-wrap");
  const presetsEl  = document.getElementById("map-presets");
  const sevEl      = document.getElementById("map-severity");
  const labelEl    = document.getElementById("map-label");
  const threatList = document.getElementById("map-threat-options");
  const statusEl   = document.getElementById("map-status");
  const detailEl   = document.getElementById("map-detail");
  const legendEl   = document.getElementById("map-legend");
  const listEl     = document.getElementById("map-list");
  const locateBtn  = document.getElementById("map-locate");
  const centerBtn  = document.getElementById("map-place-center");
  const fitBtn     = document.getElementById("map-fit");
  const detectedEl    = document.getElementById("map-detected");
  const detectedTitle = document.getElementById("map-detected-title");

  let you       = null;   // { lat, lng } while shown; never stored
  let lineLayer = null;

  // Starting view: Lahore. Only a default, not your position.
  const START = { center: [31.5204, 74.3587], zoom: 12 };
  const reduced = () =>
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function getStore() { try { return window.sessionStorage; } catch (_) { return null; } }
  const store = getStore();

  let mode       = "general";
  let map        = null;
  let layer      = null;      // user markers
  let youLayer   = null;      // your location
  let foundLayer = null;      // nearby search results (not saved)
  let kind       = null;
  let selectedId = null;
  let freshId    = null;

  const markers = {
    general:    store ? Store.load(store, "general")    : [],
    apocalypse: store ? Store.load(store, "apocalypse") : [],
  };
  const threatsByMode = { general: [], apocalypse: [] };
  const leafletById   = new Map();

  // Which preset labels trigger a real-world nearby search (must match /api/nearby types).
  // Key = label lowercase, value = type param sent to the server.
  const NEARBY_TYPES = {
    "hospital":       "hospital",
    "clinic":         "clinic",
    "police station": "police",
    "fire station":   "fire_station",
    "pharmacy":       "pharmacy",
    "water source":   "water_source",
    "fuel station":   "fuel_station",
    "supply cache":   "supermarket",
  };

  const LEGEND = {
    general: [
      ["you",     "Your location (when you allow it)"],
      ["found",   "Nearby place (from OpenStreetMap)"],
      ["safe",    "Safe place"],
      ["meeting", "Meeting point"],
      ["note",    "Note"],
    ],
    apocalypse: [
      ["you",               "Your location (when you allow it)"],
      ["found",             "Nearby place (from OpenStreetMap)"],
      ["threat sev-low",      "Threat: low (simulated)"],
      ["threat sev-moderate", "Threat: moderate (simulated)"],
      ["threat sev-high",     "Threat: high (simulated)"],
      ["threat sev-critical", "Threat: critical (simulated)"],
      ["threat is-cleared",   "Threat cleared"],
      ["safe",      "Safe zone"],
      ["objective", "Objective"],
    ],
  };

  function say(text) { statusEl.textContent = text; }
  function save() {
    if (store) Store.save(store, mode, markers[mode]);
    // The server is authoritative when reachable; push with a revision check.
    if (window.SGAppSync) window.SGAppSync.schedulePush();
  }

  // ── Marker icons ──────────────────────────────────────────────────────────
  function markerClass(m) {
    let c = "sgm sgm-" + m.kind;
    if (m.kind === "threat") {
      c += " sev-" + m.severity.toLowerCase();
      if (m.status === "Cleared") c += " is-cleared";
    }
    if (m.id === selectedId) c += " is-selected";
    if (m.id === freshId)    c += " is-fresh";
    return c;
  }
  function icon(m) {
    return L.divIcon({
      className: "sgm-wrap",
      html: `<span class="${markerClass(m)}"><span class="sgm-ring"></span><span class="sgm-pin"></span></span>`,
      iconSize: [30, 30], iconAnchor: [15, 15],
    });
  }
  function foundIcon() {
    return L.divIcon({
      className: "sgm-wrap",
      html: '<span class="sgm sgm-found"><span class="sgm-ring"></span><span class="sgm-pin"></span></span>',
      iconSize: [30, 30], iconAnchor: [15, 15],
    });
  }
  function describe(m) {
    return m.kind === "threat"
      ? `${m.label}, ${m.severity} threat, ${m.status.toLowerCase()}, simulated`
      : `${Store.KIND_NAMES[m.kind]}: ${m.label}`;
  }

  // ── Draw user markers ─────────────────────────────────────────────────────
  function drawMarkers() {
    if (!map) return;
    layer.clearLayers();
    leafletById.clear();
    markers[mode].forEach((m) => {
      const lm = L.marker([m.lat, m.lng],
        { icon: icon(m), title: describe(m), keyboard: true, riseOnHover: true });
      lm.bindTooltip(el("span", "", m.label), { direction: "top", offset: [0, -14] });
      lm.on("click", () => select(m.id, false));
      lm.addTo(layer);
      const node = lm.getElement();
      if (node) {
        node.setAttribute("role", "button");
        node.setAttribute("aria-label", describe(m));
        node.addEventListener("keydown", (e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          L.DomEvent.stopPropagation(e);
          select(m.id, false);
          const again = leafletById.get(m.id);
          if (again && again.getElement()) again.getElement().focus();
        });
      }
      leafletById.set(m.id, lm);
    });
    freshId = null;
  }

  // ── Side panel ────────────────────────────────────────────────────────────
  function renderList() {
    const list = markers[mode];
    if (!list.length) {
      listEl.replaceChildren(el("li", "placeholder",
        mode === "apocalypse"
          ? "No markers yet. Choose a type, then tap the map."
          : "No places yet. Choose a type, then tap the map."));
      return;
    }
    listEl.replaceChildren(...list.map((m) => {
      const li  = el("li");
      const b   = el("button", "map-item" + (m.id === selectedId ? " is-selected" : ""));
      b.type    = "button";
      const dot = el("span", markerClass(m) + " sgm-mini");
      dot.setAttribute("aria-hidden", "true");
      const txt = el("span", "map-item-text");
      txt.append(
        el("strong", "", m.label),
        el("small", "", m.kind === "threat"
          ? `${m.severity} · ${m.status}` : Store.KIND_NAMES[m.kind]));
      b.append(dot, txt);
      b.addEventListener("click", () => select(m.id, true));
      li.appendChild(b);
      return li;
    }));
  }

  function renderDetail() {
    const m = markers[mode].find((x) => x.id === selectedId);
    if (!m) {
      detailEl.replaceChildren(el("p", "placeholder", "Select a marker to see its details."));
      return;
    }
    const rows = [
      ["Type", Store.KIND_NAMES[m.kind]],
      ...(m.kind === "threat" ? [["Severity", m.severity], ["Status", m.status]] : []),
      ["Position", `${m.lat.toFixed(5)}, ${m.lng.toFixed(5)}`],
      ["Placed", m.placedAt
        ? new Date(m.placedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        : "Unknown"],
      ["Source", m.kind === "threat"
        ? "Placed by you. Simulated: part of the fiction"
        : m.fromOSM ? "Found via OpenStreetMap" : "Placed by you"],
      ...(you ? [["From you", distanceText(you, m) + " (straight line, not a route)"]] : []),
    ];
    const dl = el("dl", "map-facts");
    rows.forEach(([k, v]) => dl.append(el("dt", "", k), el("dd", "", v)));
    const parts   = [el("h3", "map-d-name", m.label), dl];
    const actions = el("div", "map-d-actions");
    if (m.kind === "threat") {
      const next   = m.status === "Active" ? "Cleared" : "Active";
      const toggle = el("button", "secondary-btn",
        m.status === "Active" ? "Mark cleared" : "Mark active");
      toggle.type = "button";
      toggle.addEventListener("click", () => {
        markers[mode] = Store.setStatus(markers[mode], m.id, next);
        save(); say(`${m.label}: ${next.toLowerCase()}`); refresh();
        const node = leafletById.get(m.id);
        const pin  = node && node.getElement() && node.getElement().querySelector(".sgm");
        if (pin) pin.classList.add("is-changed");
      });
      actions.appendChild(toggle);
    }
    const centre = el("button", "secondary-btn", "Centre map");
    centre.type  = "button";
    centre.addEventListener("click", () =>
      map && map.flyTo([m.lat, m.lng], Math.max(map.getZoom(), 15), { duration: reduced() ? 0 : 0.8 }));
    const del  = el("button", "secondary-btn inv-danger", "Remove");
    del.type   = "button";
    del.addEventListener("click", () => {
      markers[mode] = Store.remove(markers[mode], m.id);
      selectedId    = null;
      save(); say("Removed: " + m.label); refresh();
    });
    actions.append(centre, del);
    parts.push(actions);
    detailEl.replaceChildren(...parts);
  }

  function renderLegend() {
    legendEl.replaceChildren(...LEGEND[mode].map(([cls, text]) => {
      const li  = el("li");
      const dot = el("span",
        "sgm sgm-mini sgm-" + cls.split(" ")[0] + " " + cls.split(" ").slice(1).join(" "));
      dot.setAttribute("aria-hidden", "true");
      li.append(dot, el("span", "", text));
      return li;
    }));
  }

  function renderKinds() {
    const kinds = Store.KINDS[mode];
    if (!kinds.includes(kind)) kind = kinds[0];
    kindsEl.replaceChildren(...kinds.map((k) => {
      const b = el("button", "chip" + (k === kind ? " active" : ""), Store.KIND_NAMES[k]);
      b.type  = "button";
      b.setAttribute("aria-pressed", String(k === kind));
      b.addEventListener("click", () => { kind = k; renderKinds(); });
      return b;
    }));
    renderPresets();
    sevWrap.hidden     = kind !== "threat";
    labelEl.placeholder = kind === "threat"
      ? "What is it? (pick from the last assessment or type)"
      : "Label (optional)";
    labelEl.setAttribute("list", kind === "threat" ? "map-threat-options" : "");
  }

  function renderPresets() {
    const fromAssessment = mode === "apocalypse" && kind === "threat"
      ? threatsByMode.apocalypse.map((t) => ({ label: t, fromAssessment: true }))
      : [];
    const items = [...fromAssessment, ...Store.presetsFor(mode, kind)];
    const seen  = new Set();
    const chips = [];
    items.forEach((p) => {
      const pkey = p.label.toLowerCase();
      if (seen.has(pkey)) return;
      seen.add(pkey);
      const isNearby = !!NEARBY_TYPES[pkey];
      const b = el("button",
        "map-preset" + (p.fromAssessment ? " is-assessed" : "") + (isNearby ? " is-nearby" : ""),
        p.label);
      b.type  = "button";
      b.title = p.fromAssessment ? "From your last assessment"
        : isNearby ? "Click to find nearest " + p.label + " and mark it as a safe place"
        : p.severity ? "Suggested severity: " + p.severity
        : "Example label";
      b.addEventListener("click", () => {
        labelEl.value = p.label;
        if (p.severity) sevEl.value = p.severity;
        presetsEl.querySelectorAll(".map-preset")
          .forEach((x) => x.classList.toggle("active", x === b));
        if (isNearby) {
          findAndMark(NEARBY_TYPES[pkey], p.label);
        } else {
          say("Label set: " + p.label +
            (p.severity ? " (" + p.severity + ")" : "") +
            ". Now tap the map, or use Place at map centre.");
        }
      });
      chips.push(b);
    });
    presetsEl.replaceChildren(...chips);
    presetsEl.hidden = chips.length === 0;
  }

  function renderThreatOptions() {
    threatList.replaceChildren(...threatsByMode.apocalypse.map((t) => {
      const o = el("option"); o.value = t; return o;
    }));
  }

  function distanceText(a, b) {
    const d = L.latLng(a.lat, a.lng).distanceTo(L.latLng(b.lat, b.lng));
    const y = Math.sin(((b.lng - a.lng) * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180);
    const x = Math.cos((a.lat * Math.PI) / 180) * Math.sin((b.lat * Math.PI) / 180) -
      Math.sin((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) *
      Math.cos(((b.lng - a.lng) * Math.PI) / 180);
    const deg = (Math.atan2(y, x) * 180) / Math.PI;
    const dir = ["N","NE","E","SE","S","SW","W","NW"][Math.round(((deg+360)%360)/45)%8];
    return (d < 1000 ? Math.round(d) + " m" : (d/1000).toFixed(1) + " km") + " " + dir;
  }

  function drawLine() {
    if (!map) return;
    if (lineLayer) { lineLayer.remove(); lineLayer = null; }
    const m = markers[mode].find((x) => x.id === selectedId);
    if (!you || !m) return;
    lineLayer = L.polyline([[you.lat, you.lng], [m.lat, m.lng]],
      { className: "map-line", interactive: false, dashArray: "6 8" }).addTo(map);
  }

  function renderDetected() {
    const list = mode === "apocalypse" ? threatsByMode.apocalypse : [];
    detectedTitle.hidden = detectedEl.hidden = list.length === 0;
    detectedEl.replaceChildren(...list.map((t) => {
      const li     = el("li", "map-detected-row");
      const placed = markers.apocalypse.some(
        (m) => m.kind === "threat" && m.label.toLowerCase() === t.toLowerCase());
      li.appendChild(el("span", "map-detected-name", t));
      const b    = el("button", "secondary-btn", placed ? "Placed" : "Place");
      b.type     = "button";
      b.disabled = placed;
      b.addEventListener("click", () => {
        kind = "threat"; renderKinds(); labelEl.value = t;
        say("Ready to place: " + t + ". Tap the map, or use Place at map centre.");
      });
      li.appendChild(b);
      return li;
    }));
  }

  function refresh() {
    drawMarkers(); renderList(); renderDetail(); renderDetected(); drawLine();
  }

  function select(id, pan) {
    selectedId = id; refresh();
    const m = markers[mode].find((x) => x.id === id);
    if (pan && m && map) map.panTo([m.lat, m.lng], { animate: !reduced() });
  }

  // ── Place a user marker ───────────────────────────────────────────────────
  function place(latlng, overrideLabel, overrideKind, extraFields) {
    const useKind  = overrideKind  || kind;
    const useLabel = overrideLabel !== undefined ? overrideLabel : labelEl.value;
    const result = Store.create(mode, {
      kind: useKind, lat: latlng.lat, lng: latlng.lng,
      label: useLabel, severity: sevEl.value,
    });
    if (!result.ok) return say(result.error);
    const added = Store.add(markers[mode], result.marker);
    if (!added.ok) return say(added.error);
    const m = Object.assign(result.marker, extraFields || {});
    markers[mode] = [...markers[mode].slice(0, -0), ...added.list.slice(-1).map(() => m)];
    // Rebuild properly: added.list already has the marker, just apply extra fields to last
    markers[mode] = added.list.map((x) => x.id === result.marker.id ? m : x);
    freshId    = m.id;
    selectedId = m.id;
    if (!overrideLabel && overrideLabel !== "") labelEl.value = "";
    renderPresets();
    save();
    say("Marked as safe: " + m.label);
    refresh();
    return m;
  }

  // ── Get user location ─────────────────────────────────────────────────────
  function getPosition() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject({ code: 0, noGeo: true });
      navigator.geolocation.getCurrentPosition(
        resolve, reject,
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
    });
  }

  function locationError(err) {
    if (err && err.noGeo)  return "This browser cannot share your location. Move the map by hand and tap to place markers.";
    if (err && err.code === 1) return "Location access was denied. Move the map to your area and tap to place a marker.";
    return "Your location is not available right now. The map still works without it.";
  }

  function showYou(pos, fly) {
    const { latitude: lat, longitude: lng, accuracy } = pos.coords;
    you = { lat, lng };
    youLayer.clearLayers();
    L.circle([lat, lng], {
      radius: Math.min(accuracy, 2000), className: "you-accuracy", interactive: false,
    }).addTo(youLayer);
    L.marker([lat, lng], {
      icon: L.divIcon({
        className: "sgm-wrap",
        html: '<span class="sgm sgm-you"><span class="sgm-ring"></span><span class="sgm-pin"></span></span>',
        iconSize: [30, 30], iconAnchor: [15, 15],
      }),
      title: "Your location", keyboard: false,
    }).addTo(youLayer);
    if (fly) map.flyTo([lat, lng], 15, { duration: reduced() ? 0 : 1.2 });
    renderDetail(); drawLine();
    return accuracy;
  }

  locateBtn.addEventListener("click", () => {
    say("Asking for your location...");
    locateBtn.disabled = true;
    getPosition().then(
      (pos) => {
        locateBtn.disabled = false;
        const acc = showYou(pos, true);
        say("Showing your location (accurate to about " + Math.round(acc) + " m). Not saved.");
      },
      (err) => { locateBtn.disabled = false; say(locationError(err)); },
    );
  });

  // ── Find nearest place and drop a safe-place marker ───────────────────────
  // This is what happens when the user clicks Hospital / Clinic / Fire station / Rooftop.
  async function findAndMark(type, label) {
    // Make sure the map is initialised first
    init();
    if (!map) return;

    // If location was pre-fetched when the tab opened, skip the wait
    if (!you) {
      say("Getting your location...");
      try {
        const pos = await getPosition();
        showYou(pos, false);
      } catch (err) {
        say(locationError(err));
        return;
      }
    }
    const { lat, lng } = you;

    say("Searching for nearby " + label + "...");

    // Try 5 km first, then 20 km
    const radii = [5000, 20000];
    let elements = [];
    let usedRadius = 0;

    for (const r of radii) {
      usedRadius = r;
      try {
        const url = `/api/nearby?type=${encodeURIComponent(type)}&lat=${lat}&lng=${lng}&radius=${r}`;
        const resp = await fetch(url, { signal: AbortSignal.timeout(60000) });
        if (!resp.ok) throw new Error("server error " + resp.status);
        const data = await resp.json();
        elements = Array.isArray(data.elements) ? data.elements : [];
        // Show stale/cached notice if applicable
        if (elements.length && data.stale) {
          say("Showing cached results (providers unavailable). These may be outdated. Click again to retry.");
        }
      } catch (e) {
        say("Could not search right now: " + e.message + ". You can still place a marker by tapping the map.");
        return;
      }
      if (elements.length) break;
    }

    if (!elements.length) {
      // No results — fly to user's location and let them place manually
      map.flyTo([lat, lng], 15, { duration: reduced() ? 0 : 1 });
      say("No " + label + " found within " + (usedRadius / 1000) + " km in OpenStreetMap. " +
        "You can place one yourself by tapping the map.");
      return;
    }

    // Pick the nearest result
    const pts = elements.map((e) => ({
      tags: e.tags || {},
      lat:  e.lat  != null ? e.lat  : (e.center && e.center.lat),
      lng:  e.lng != null ? e.lng : (e.lon != null ? e.lon : (e.center && (e.center.lng ?? e.center.lon))),
    })).filter((p) => p.lat != null && p.lng != null);

    pts.forEach((p) => {
      p.dist = Math.sqrt(Math.pow(p.lat - lat, 2) + Math.pow(p.lng - lng, 2));
    });
    pts.sort((a, b) => a.dist - b.dist);

    // Drop safe-place markers for the nearest results (closest 5)
    const toMark = pts.slice(0, 5);
    foundLayer.clearLayers();

    toMark.forEach((p, i) => {
      const name = p.tags.name || p.tags["name:en"] || label + (i > 0 ? " " + (i + 1) : "");
      // Show a found-icon on the map (not a saved user marker yet)
      const lm = L.marker([p.lat, p.lng], {
        icon: L.divIcon({
        className: "sgm-wrap",
        html: '<span class="sgm sgm-safe"><span class="sgm-ring"></span><span class="sgm-pin"></span></span>',
        iconSize: [30, 30], iconAnchor: [15, 15],
      }),
        title: name,
        keyboard: true,
        riseOnHover: true,
      });
      lm.bindTooltip(el("span", "", name), { direction: "top", offset: [0, -14] });

      // Clicking the found marker saves it as a real safe-place user marker
      lm.on("click", () => {
        // Only save if not already in list
        const alreadySaved = markers[mode].some(
          (m) => m.kind === "safe" && Math.abs(m.lat - p.lat) < 0.0001 && Math.abs(m.lng - p.lng) < 0.0001);
        if (alreadySaved) { say(name + " is already in your markers."); return; }

        const savedKind = Store.KINDS[mode].includes("safe") ? "safe" : Store.KINDS[mode][0];
        const result = Store.create(mode, {
          kind: savedKind, lat: p.lat, lng: p.lng, label: name,
        });
        if (!result.ok) { say(result.error); return; }
        const added = Store.add(markers[mode], result.marker);
        if (!added.ok) { say(added.error); return; }
        const m = Object.assign(result.marker, { fromOSM: true });
        markers[mode] = added.list.map((x) => x.id === result.marker.id ? m : x);
        freshId    = m.id;
        selectedId = m.id;
        save();
        say("Saved as safe place: " + name + ". It now appears in your markers list.");
        refresh();
      });

      lm.addTo(foundLayer);
    });

    // Fly to the nearest one
    const nearest = toMark[0];
    const nearestName = nearest.tags.name || nearest.tags["name:en"] || label;
    map.flyTo([nearest.lat, nearest.lng], 16, { duration: reduced() ? 0 : 1.2 });

    say("Found " + toMark.length + " " + label + (toMark.length > 1 ? " locations" : "") +
      " near you. Nearest: " + nearestName + ". " +
      "Click a blue marker to save it as a safe place.");
  }

  centerBtn.addEventListener("click", () => map && place(map.getCenter()));

  fitBtn.addEventListener("click", () => {
    if (!map) return;
    const pts = markers[mode].map((m) => [m.lat, m.lng]);
    if (foundLayer) foundLayer.eachLayer((lm) => {
      const ll = lm.getLatLng(); pts.push([ll.lat, ll.lng]);
    });
    if (!pts.length) { say("There are no markers to show yet."); return; }
    map.flyToBounds(L.latLngBounds(pts).pad(0.3),
      { maxZoom: 16, duration: reduced() ? 0 : 0.8 });
  });

  // ── Map initialisation ────────────────────────────────────────────────────
  function init() {
    if (map) return;
    if (!window.L) { say("The map could not load. Reload the page to try again."); return; }

    map = L.map(mapEl, { zoomControl: true, attributionControl: true, zoomSnap: 0.5 })
      .setView(START.center, START.zoom);
    map.attributionControl.setPrefix(
      '<a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet</a>');

    const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" ' +
        'target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    }).addTo(map);
    let warned = false;
    tiles.on("tileerror", () => {
      if (warned) return; warned = true;
      say("Some map tiles could not load. Check your connection. Markers still work.");
    });

    youLayer   = L.layerGroup().addTo(map);
    foundLayer = L.layerGroup().addTo(map);
    layer      = L.layerGroup().addTo(map); // user markers on top

    map.on("click", (e) => place(e.latlng));

    const list = markers[mode];
    if (list.length)
      map.fitBounds(L.latLngBounds(list.map((m) => [m.lat, m.lng])).pad(0.3), { maxZoom: 16 });

    refresh();
  }

  function applyMode(next) {
    mode = next; selectedId = null;
    if (foundLayer) foundLayer.clearLayers();
    if (youLayer)   youLayer.clearLayers();
    you = null;
    renderKinds(); renderLegend(); refresh(); say("");
  }

  document.addEventListener("sg:mode",
    (e) => applyMode(e.detail === "apocalypse" ? "apocalypse" : "general"));

  document.addEventListener("sg:result", (e) => {
    const d = e.detail || {};
    if (d.mode !== "apocalypse") return;
    threatsByMode.apocalypse = Array.isArray(d.threats) ? d.threats.slice(0, 8) : [];
    renderThreatOptions();
    if (mode === "apocalypse") renderPresets();
    renderDetected();
  });

  document.addEventListener("sg:tab", (e) => {
    if (e.detail !== "map") return;
    init();
    if (map) setTimeout(() => map.invalidateSize(), 50);
    // Pre-fetch location silently so it's ready when the user clicks a category
    if (!you && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => { if (!you) showYou(pos, false); },
        () => { /* denied or unavailable — ignore, user can still click Locate me */ },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
      );
    }
  });

  renderKinds();
  renderLegend();
  renderList();
  renderDetail();

  // ── Sync API for the authoritative server store ────────────────────────────
  // Real markers (safe, meeting, note) are shared user data; scenario markers
  // (threat, objective) are Apocalypse-Mode simulation state, kept apart.
  const REAL_KINDS = ["safe", "meeting", "note"];

  function getMarkerState() {
    const real = [...markers.general, ...markers.apocalypse.filter((m) => REAL_KINDS.includes(m.kind))];
    const seen = new Set();
    const realDedup = real.filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)));
    const scenario = markers.apocalypse.filter((m) => !REAL_KINDS.includes(m.kind));
    return { real: realDedup, scenario };
  }

  function setServerState(m) {
    if (!m || typeof m !== "object") return;
    const real = Array.isArray(m.real) ? m.real : [];
    const scenario = Array.isArray(m.scenario) ? m.scenario : [];
    markers.general = Store.sanitize("general", real);
    markers.apocalypse = Store.sanitize("apocalypse", [...scenario, ...real]);
    if (store) {
      Store.save(store, "general", markers.general);
      Store.save(store, "apocalypse", markers.apocalypse);
    }
    renderList(); renderDetail();
    if (map) drawMarkers();
    say("");
  }

  window.SGMapUI = {
    getLocation: () => (you ? { lat: you.lat, lng: you.lng } : null),
    getMarkerState,
    setServerState,
  };
})();
