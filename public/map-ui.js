// Map screen: Leaflet with OpenStreetMap tiles, your location on request, and markers you
// place yourself. Logic and storage are in map-store.js.
// General Survival: safe places, meeting points, notes. No threat markers.
// Apocalypse: simulated threat markers (severity, status), safe places, objectives.
// The app has no location data for threats, so the map never places one by itself.
// Must load before app.js: it listens for the "sg:mode" and "sg:result" events app.js fires.
(function () {
  const { el } = window.SGDom;
  const Store = window.SGMapStore;
  const mapEl = document.getElementById("map");
  const kindsEl = document.getElementById("map-kinds");
  const sevWrap = document.getElementById("map-sev-wrap");
  const presetsEl = document.getElementById("map-presets");
  const sevEl = document.getElementById("map-severity");
  const labelEl = document.getElementById("map-label");
  const threatList = document.getElementById("map-threat-options");
  const statusEl = document.getElementById("map-status");
  const detailEl = document.getElementById("map-detail");
  const legendEl = document.getElementById("map-legend");
  const listEl = document.getElementById("map-list");
  const locateBtn = document.getElementById("map-locate");
  const centerBtn = document.getElementById("map-place-center");
  const fitBtn = document.getElementById("map-fit");
  const detectedEl = document.getElementById("map-detected");
  const detectedTitle = document.getElementById("map-detected-title");
  let you = null; // { lat, lng } while shown; never stored
  let lineLayer = null;

  // Starting view when there is no location and no marker yet: Lahore, matching the default
  // emergency contact region. It is only a starting view, not your position.
  const START = { center: [31.5204, 74.3587], zoom: 12 };
  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function getStore() {
    try { return window.sessionStorage; } catch (_) { return null; }
  }
  const store = getStore();

  let mode = "general";
  let map = null;
  let layer = null;
  let youLayer = null;
  let kind = null;
  let selectedId = null;
  let freshId = null;
  const markers = { general: store ? Store.load(store, "general") : [], apocalypse: store ? Store.load(store, "apocalypse") : [] };
  const threatsByMode = { general: [], apocalypse: [] };
  const leafletById = new Map();

  const LEGEND = {
    general: [["you", "Your location (when you allow it)"], ["safe", "Safe place"], ["meeting", "Meeting point"], ["note", "Note"]],
    apocalypse: [
      ["you", "Your location (when you allow it)"],
      ["threat sev-low", "Threat: low (simulated)"],
      ["threat sev-moderate", "Threat: moderate (simulated)"],
      ["threat sev-high", "Threat: high (simulated)"],
      ["threat sev-critical", "Threat: critical (simulated)"],
      ["threat is-cleared", "Threat cleared"],
      ["safe", "Safe zone"],
      ["objective", "Objective"],
    ],
  };

  function say(text) {
    statusEl.textContent = text;
  }

  function save() {
    if (store) Store.save(store, mode, markers[mode]);
  }

  // ---------- Markers on the map ----------
  function markerClass(m) {
    let c = "sgm sgm-" + m.kind;
    if (m.kind === "threat") c += " sev-" + m.severity.toLowerCase() + (m.status === "Cleared" ? " is-cleared" : "");
    if (m.id === selectedId) c += " is-selected";
    if (m.id === freshId) c += " is-fresh";
    return c;
  }

  // The icon markup is fixed. The label is never put into HTML.
  function icon(m) {
    return L.divIcon({
      className: "sgm-wrap",
      html: '<span class="' + markerClass(m) + '"><span class="sgm-ring"></span><span class="sgm-pin"></span></span>',
      iconSize: [30, 30],
      iconAnchor: [15, 15],
    });
  }

  function describe(m) {
    return m.kind === "threat"
      ? m.label + ", " + m.severity + " threat, " + m.status.toLowerCase() + ", simulated"
      : Store.KIND_NAMES[m.kind] + ": " + m.label;
  }

  function drawMarkers() {
    if (!map) return;
    layer.clearLayers();
    leafletById.clear();
    markers[mode].forEach((m) => {
      const lm = L.marker([m.lat, m.lng], { icon: icon(m), title: describe(m), keyboard: true, riseOnHover: true });
      const tip = el("span", "", m.label);
      lm.bindTooltip(tip, { direction: "top", offset: [0, -14] });
      lm.on("click", () => select(m.id, false));
      lm.addTo(layer);
      // Keyboard: a focused marker opens with Enter or Space, like a button.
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

  // ---------- Side panel ----------
  function renderList() {
    const list = markers[mode];
    if (!list.length) {
      listEl.replaceChildren(el("li", "placeholder", mode === "apocalypse" ? "No markers yet. Choose a type, then tap the map." : "No places yet. Choose a type, then tap the map."));
      return;
    }
    listEl.replaceChildren(
      ...list.map((m) => {
        const li = el("li");
        const b = el("button", "map-item" + (m.id === selectedId ? " is-selected" : ""));
        b.type = "button";
        const dot = el("span", markerClass(m) + " sgm-mini");
        dot.setAttribute("aria-hidden", "true");
        const txt = el("span", "map-item-text");
        txt.append(el("strong", "", m.label), el("small", "", m.kind === "threat" ? m.severity + " \u00b7 " + m.status : Store.KIND_NAMES[m.kind]));
        b.append(dot, txt);
        b.addEventListener("click", () => select(m.id, true));
        li.appendChild(b);
        return li;
      })
    );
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
      ["Position", m.lat.toFixed(5) + ", " + m.lng.toFixed(5)],
      ["Placed", m.placedAt ? new Date(m.placedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Unknown"],
      ["Source", m.kind === "threat" ? "Placed by you. Simulated: part of the fiction" : "Placed by you"],
      ...(you ? [["From you", distanceText(you, m) + " (straight line, not a route)"]] : []),
    ];
    const dl = el("dl", "map-facts");
    rows.forEach(([k, v]) => dl.append(el("dt", "", k), el("dd", "", v)));
    const parts = [el("h3", "map-d-name", m.label), dl];
    const actions = el("div", "map-d-actions");
    if (m.kind === "threat") {
      const next = m.status === "Active" ? "Cleared" : "Active";
      const toggle = el("button", "secondary-btn", m.status === "Active" ? "Mark cleared" : "Mark active");
      toggle.type = "button";
      toggle.addEventListener("click", () => {
        markers[mode] = Store.setStatus(markers[mode], m.id, next);
        save();
        say(m.label + ": " + next.toLowerCase());
        refresh();
        const node = leafletById.get(m.id);
        const pin = node && node.getElement() && node.getElement().querySelector(".sgm");
        if (pin) pin.classList.add("is-changed");
      });
      actions.appendChild(toggle);
    }
    const centre = el("button", "secondary-btn", "Centre map");
    centre.type = "button";
    centre.addEventListener("click", () => map && map.flyTo([m.lat, m.lng], Math.max(map.getZoom(), 15), { duration: reduced() ? 0 : 0.8 }));
    const del = el("button", "secondary-btn inv-danger", "Remove");
    del.type = "button";
    del.addEventListener("click", () => {
      markers[mode] = Store.remove(markers[mode], m.id);
      selectedId = null;
      save();
      say("Removed: " + m.label);
      refresh();
    });
    actions.append(centre, del);
    parts.push(actions);
    detailEl.replaceChildren(...parts);
  }

  function renderLegend() {
    legendEl.replaceChildren(
      ...LEGEND[mode].map(([cls, text]) => {
        const li = el("li");
        const dot = el("span", "sgm sgm-mini sgm-" + cls.split(" ")[0] + " " + cls.split(" ").slice(1).join(" "));
        dot.setAttribute("aria-hidden", "true");
        li.append(dot, el("span", "", text));
        return li;
      })
    );
  }

  function renderKinds() {
    const kinds = Store.KINDS[mode];
    if (!kinds.includes(kind)) kind = kinds[0];
    kindsEl.replaceChildren(
      ...kinds.map((k) => {
        const b = el("button", "chip" + (k === kind ? " active" : ""), Store.KIND_NAMES[k]);
        b.type = "button";
        b.setAttribute("aria-pressed", String(k === kind));
        b.addEventListener("click", () => {
          kind = k;
          renderKinds();
        });
        return b;
      })
    );
    renderPresets();
    sevWrap.hidden = kind !== "threat";
    labelEl.placeholder = kind === "threat" ? "What is it? (pick from the last assessment or type)" : "Label (optional)";
    labelEl.setAttribute("list", kind === "threat" ? "map-threat-options" : "");
  }

  // Example labels: picking one fills the label (and a suggested severity for threats).
  // Threats from the last assessment come first. The user then taps the map to place it.
  function renderPresets() {
    const fromAssessment = mode === "apocalypse" && kind === "threat" ? threatsByMode.apocalypse.map((t) => ({ label: t, fromAssessment: true })) : [];
    const items = [...fromAssessment, ...Store.presetsFor(mode, kind)];
    const seen = new Set();
    const chips = [];
    items.forEach((p) => {
      const key = p.label.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      const b = el("button", "map-preset" + (p.fromAssessment ? " is-assessed" : ""), p.label);
      b.type = "button";
      b.title = p.fromAssessment ? "From your last assessment" : p.severity ? "Suggested severity: " + p.severity : "Example label";
      b.addEventListener("click", () => {
        labelEl.value = p.label;
        if (p.severity) sevEl.value = p.severity;
        presetsEl.querySelectorAll(".map-preset").forEach((x) => x.classList.toggle("active", x === b));
        say("Label set: " + p.label + (p.severity ? " (" + p.severity + ")" : "") + ". Now tap the map where it is, or use Place at map centre.");
      });
      chips.push(b);
    });
    presetsEl.replaceChildren(...chips);
    presetsEl.hidden = chips.length === 0;
  }

  function renderThreatOptions() {
    threatList.replaceChildren(...threatsByMode.apocalypse.map((t) => { const o = el("option"); o.value = t; return o; }));
  }

  // Straight-line distance and compass direction from your location to a marker.
  function distanceText(a, b) {
    const d = L.latLng(a.lat, a.lng).distanceTo(L.latLng(b.lat, b.lng));
    const y = Math.sin(((b.lng - a.lng) * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180);
    const x = Math.cos((a.lat * Math.PI) / 180) * Math.sin((b.lat * Math.PI) / 180) -
      Math.sin((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.cos(((b.lng - a.lng) * Math.PI) / 180);
    const deg = (Math.atan2(y, x) * 180) / Math.PI;
    const dir = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(((deg + 360) % 360) / 45) % 8];
    return (d < 1000 ? Math.round(d) + " m" : (d / 1000).toFixed(1) + " km") + " " + dir;
  }

  // A dashed line from you to the selected marker, only while your location is shown.
  function drawLine() {
    if (!map) return;
    if (lineLayer) { lineLayer.remove(); lineLayer = null; }
    const m = markers[mode].find((x) => x.id === selectedId);
    if (!you || !m) return;
    lineLayer = L.polyline([[you.lat, you.lng], [m.lat, m.lng]], { className: "map-line", interactive: false, dashArray: "6 8" }).addTo(map);
  }

  // Threats named in the last Apocalypse assessment. They have no position, so they are
  // listed here; "Place" readies a marker with that name for you to put on the map.
  function renderDetected() {
    const list = mode === "apocalypse" ? threatsByMode.apocalypse : [];
    detectedTitle.hidden = detectedEl.hidden = list.length === 0;
    detectedEl.replaceChildren(
      ...list.map((t) => {
        const li = el("li", "map-detected-row");
        const placed = markers.apocalypse.some((m) => m.kind === "threat" && m.label.toLowerCase() === t.toLowerCase());
        li.appendChild(el("span", "map-detected-name", t));
        const b = el("button", "secondary-btn", placed ? "Placed" : "Place");
        b.type = "button";
        b.disabled = placed;
        b.addEventListener("click", () => {
          kind = "threat";
          renderKinds();
          labelEl.value = t;
          say("Ready to place: " + t + ". Tap the map where it is, or use Place at map centre.");
        });
        li.appendChild(b);
        return li;
      })
    );
  }

  function refresh() {
    drawMarkers();
    renderList();
    renderDetail();
    renderDetected();
    drawLine();
  }

  function select(id, pan) {
    selectedId = id;
    refresh();
    const m = markers[mode].find((x) => x.id === id);
    if (pan && m && map) map.panTo([m.lat, m.lng], { animate: !reduced() });
  }

  // ---------- Placing ----------
  function place(latlng) {
    const result = Store.create(mode, { kind, lat: latlng.lat, lng: latlng.lng, label: labelEl.value, severity: sevEl.value });
    if (!result.ok) return say(result.error);
    const added = Store.add(markers[mode], result.marker);
    if (!added.ok) return say(added.error);
    markers[mode] = added.list;
    freshId = result.marker.id;
    selectedId = result.marker.id;
    labelEl.value = "";
    renderPresets(); // clears the picked example
    save();
    say("Placed: " + describe(result.marker));
    refresh();
  }

  // ---------- Location (only when you ask, never stored) ----------
  locateBtn.addEventListener("click", () => {
    if (!navigator.geolocation) return say("This browser cannot share your location. You can still move the map and place markers.");
    say("Asking for your location...");
    locateBtn.disabled = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        locateBtn.disabled = false;
        const { latitude, longitude, accuracy } = pos.coords;
        you = { lat: latitude, lng: longitude };
        youLayer.clearLayers();
        L.circle([latitude, longitude], { radius: Math.min(accuracy, 2000), className: "you-accuracy", interactive: false }).addTo(youLayer);
        L.marker([latitude, longitude], {
          icon: L.divIcon({ className: "sgm-wrap", html: '<span class="sgm sgm-you"><span class="sgm-ring"></span><span class="sgm-pin"></span></span>', iconSize: [30, 30], iconAnchor: [15, 15] }),
          title: "Your location",
          keyboard: false,
        }).addTo(youLayer);
        map.flyTo([latitude, longitude], 15, { duration: reduced() ? 0 : 1.2 });
        say("Showing your location (accurate to about " + Math.round(accuracy) + " m). It is not saved.");
        renderDetail();
        drawLine();
      },
      (err) => {
        locateBtn.disabled = false;
        say(
          err.code === 1
            ? "Location permission was refused. The map still works: move it by hand and place markers."
            : "Your location is not available right now. The map still works without it."
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  });

  centerBtn.addEventListener("click", () => map && place(map.getCenter()));
  fitBtn.addEventListener("click", () => {
    const list = markers[mode];
    if (!map || !list.length) return say("There are no markers to show yet.");
    map.flyToBounds(L.latLngBounds(list.map((m) => [m.lat, m.lng])).pad(0.3), { maxZoom: 16, duration: reduced() ? 0 : 0.8 });
  });

  // ---------- Setup ----------
  function init() {
    if (map) return;
    if (!window.L) {
      say("The map could not load. Reload the page to try again.");
      return;
    }
    map = L.map(mapEl, { zoomControl: true, attributionControl: true, zoomSnap: 0.5 }).setView(START.center, START.zoom);
    map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet</a>');
    const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    }).addTo(map);
    let warned = false;
    tiles.on("tileerror", () => {
      if (warned) return;
      warned = true;
      say("Some map tiles could not load. Check the connection. Markers still work.");
    });
    youLayer = L.layerGroup().addTo(map);
    layer = L.layerGroup().addTo(map);
    map.on("click", (e) => place(e.latlng));
    const list = markers[mode];
    if (list.length) map.fitBounds(L.latLngBounds(list.map((m) => [m.lat, m.lng])).pad(0.3), { maxZoom: 16 });
    refresh();
  }

  function applyMode(next) {
    mode = next;
    selectedId = null;
    if (youLayer) youLayer.clearLayers(); // your location is not carried between modes
    you = null;
    renderKinds();
    renderLegend();
    refresh();
    say("");
  }

  document.addEventListener("sg:mode", (e) => applyMode(e.detail === "apocalypse" ? "apocalypse" : "general"));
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
  });

  renderKinds();
  renderLegend();
  renderList();
  renderDetail();
})();
