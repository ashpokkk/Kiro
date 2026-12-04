// Lightweight map query tool for chat.
// Answers questions about nearby places and saved markers. Real place searches
// reuse the same nearby.search() the map UI's /api/nearby route uses, so chat
// and map always return the same results. Saved markers come from the shared
// application store. No map functionality lives in status-tool.js.
"use strict";

const nearby = require("./nearby");

// Place types the user can search for. Keys match nearby.KNOWN_TYPES, so the
// same Overpass query the map runs is reused unchanged.
const SEARCHABLE = {
  hospital:       ["hospital", "hospitals", "emergency room", "er"],
  clinic:         ["clinic", "clinics", "doctor", "doctors", "medical centre", "medical center"],
  police:         ["police station", "police", "police stations"],
  fire_station:   ["fire station", "fire stations", "fire brigade", "fire department"],
  pharmacy:       ["pharmacy", "pharmacies", "chemist", "drug store"],
  water_source:   ["water source", "drinking water", "water well", "spring"],
  fuel_station:   ["fuel station", "petrol station", "gas station", "fuel"],
  supermarket:    ["supermarket", "grocery store", "convenience store", "food shop", "grocery"],
};

const NEARBY_RE   = /\b(near(?:by)?|around|close(?:st)?|nearest|find|search|show|where.*(is|are)|is there)\b[^.]*\b(hospital|clinics?|doctor|fire station|police|pharmacy|water source|drinking water|fuel|petrol|gas station|supermarket|grocery|shelter|safe place|safe zone)\b/i;
const MARKERS_RE  = /\b(my|saved|placed|added|marked)\b.*(marker|place|location|safe|threat|objective)/i;
const THREATS_RE  = /\b(threat|danger|hazard|infected|zombie)\b.*(mark|map|placed|show)/i;

function detectType(text) {
  const m = text.toLowerCase();
  for (const [type, aliases] of Object.entries(SEARCHABLE)) {
    if (aliases.some((a) => m.includes(a))) return type;
  }
  return null;
}

// Real nearby search: same service, same cache, same circuit breaker as the
// map. Returns a chat answer from the real provider data, or an honest
// unavailable message. Never invents a place.
async function nearbyAnswer(type, label, location) {
  if (!location || !Number.isFinite(location.lat) || !Number.isFinite(location.lng)) {
    return "I can search for real " + label + "s near you, but I need your location first. Press \u201cLocate me\u201d on the Map tab, then ask me again.";
  }
  const lat = Math.max(-90, Math.min(90, Number(location.lat)));
  const lng = Math.max(-180, Math.min(180, Number(location.lng)));
  const radius = Math.min(Math.max(Number(location.radius) || 10000, 500), 20000);
  try {
    const result = await nearby.search(type, lat, lng, radius);
    if (result.stale) nearby.backgroundRefresh(type, lat, lng, radius).catch(() => {});
    const places = (result.elements || [])
      .filter((p) => p.tags && (p.tags.name || p.tags["name:en"]))
      .slice(0, 5)
      .map((p) => p.tags["name:en"] || p.tags.name);
    if (!places.length) {
      return "No " + label + "s were found within " + Math.round(radius / 1000) + " km of you in OpenStreetMap data" + (result.cached ? " (cached results; the map may find more)" : "") + ". This is provider data, not a guarantee of what is open or safe.";
    }
    const list = places.map((n, i) => (i + 1) + ". " + n).join(" ");
    return "Nearest " + label + "s from OpenStreetMap within " + Math.round(radius / 1000) + " km: " + list + ". These are real places from map data; being listed does not mean they are open, reachable, or safe." + (result.stale ? " (Cached results: the provider was unavailable just now.)" : "");
  } catch (e) {
    return "I could not reach the place-search service just now, so I have no " + label + " results. The Map tab may still have cached results. I will not guess locations.";
  }
}

// message: normalized string; markers: { real: [], scenario: [] } from the
// application store; location: { lat, lng, radius? } or null.
// Returns a map-tool reply, or null when the message is not a map query.
async function mapTool(message, markers, location) {
  if (!message || typeof message !== "string") return null;
  const m = message.toLowerCase();

  // Nearby place search
  if (NEARBY_RE.test(message)) {
    const type = detectType(message);
    if (type) {
      const label = type.replace(/_/g, " ");
      const answer = await nearbyAnswer(type, label, location);
      return { origin: "map", ops: [], answer };
    }
    if (/safe|shelter/.test(m)) {
      return {
        origin: "map", ops: [],
        answer: "Tell me what kind of place you need (hospital, clinic, pharmacy, water source, fuel, supermarket) and I can search for real ones near you, or use the Map tab: select a place type and press a category button to search OpenStreetMap.",
      };
    }
  }

  // Saved markers query
  if (MARKERS_RE.test(message) || THREATS_RE.test(message)) {
    const real = (markers && Array.isArray(markers.real)) ? markers.real : [];
    const scenario = (markers && Array.isArray(markers.scenario)) ? markers.scenario : [];
    if (!real.length && !scenario.length) {
      return {
        origin: "map", ops: [],
        answer: "You have no saved markers yet. Go to the Map tab to place markers for safe places, meeting points or notes; in Apocalypse Mode you can also place simulated threats and objectives.",
      };
    }
    const lines = [];
    if (real.length) {
      const safe = real.filter((mk) => mk.kind === "safe" || mk.kind === "meeting");
      const notes = real.filter((mk) => mk.kind === "note");
      if (safe.length) lines.push("Your saved places: " + safe.map((mk) => mk.label + " (" + mk.kind + ")").join(", ") + ".");
      if (notes.length) lines.push("Your notes on the map: " + notes.map((mk) => mk.label).join(", ") + ".");
    }
    if (scenario.length) {
      const threats = scenario.filter((mk) => mk.kind === "threat");
      const objectives = scenario.filter((mk) => mk.kind === "objective");
      if (threats.length) lines.push("Simulated threats (fiction, not real): " + threats.map((mk) => mk.label + " (" + (mk.severity || "unknown") + ")").join(", ") + ".");
      if (objectives.length) lines.push("Scenario objectives: " + objectives.map((mk) => mk.label).join(", ") + ".");
    }
    return { origin: "map", ops: [], answer: lines.join(" ") || "No relevant markers found." };
  }

  return null;
}

module.exports = { mapTool, NEARBY_RE, MARKERS_RE };
