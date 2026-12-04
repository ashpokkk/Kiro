// Lightweight map query tool for chat.
// Answers questions about nearby places and saved markers without an AI call.
// Real place searches are handled client-side via /api/nearby; this tool tells
// the user how to trigger them or answers from the markers payload.
"use strict";

// Place types the user can search for
const SEARCHABLE = {
  hospital:        ["hospital", "hospitals"],
  clinic:          ["clinic", "clinics", "doctor", "doctors", "medical centre"],
  "fire station":  ["fire station", "fire stations", "fire brigade", "fire department"],
  rooftop:         ["rooftop", "roof", "elevated position", "high ground"],
};

// Patterns for map-related questions
const NEARBY_RE   = /\b(near(?:by)?|around|close|closest|nearest|find|search|show|where.*(is|are))\b.*\b(hospital|clinic|doctor|fire station|rooftop|safe place|safe zone|shelter|police)\b/i;
const MARKERS_RE  = /\b(my|saved|placed|added|marked)\b.*(marker|place|location|safe|threat|objective)/i;
const THREATS_RE  = /\b(threat|danger|hazard|infected|zombie)\b.*(mark|map|placed|show)/i;

function mapTool(message, markers) {
  if (!message || typeof message !== "string") return null;
  const m = message.toLowerCase();

  // Nearby place search
  if (NEARBY_RE.test(message)) {
    // Identify which type
    let type = null;
    let label = null;
    for (const [key, aliases] of Object.entries(SEARCHABLE)) {
      if (aliases.some((a) => m.includes(a))) { type = key; label = key; break; }
    }
    if (!label && /safe|shelter/.test(m)) {
      return {
        origin: "map", ops: [],
        answer: "To find safe places near you, go to the Map tab, select 'Safe Place', and click one of the category buttons (Hospital, Clinic, Fire Station, Rooftop Refuge). They search OpenStreetMap for real places near your location.",
      };
    }
    if (!label && /police/.test(m)) { type = "police station"; label = "police station"; }
    if (label) {
      return {
        origin: "map", ops: [],
        answer: "To find a " + label + " near you: go to the Map tab, select 'Safe Place', then click the '" +
          label.charAt(0).toUpperCase() + label.slice(1) + "' button. It will locate you and show real places from OpenStreetMap within 5–20 km." +
          " Alternatively, I can answer questions about your saved markers if you describe what you are looking for.",
      };
    }
  }

  // Saved markers query
  if (MARKERS_RE.test(message) || THREATS_RE.test(message)) {
    if (!markers || !Array.isArray(markers.user) || !markers.user.length) {
      return {
        origin: "map", ops: [],
        answer: "You have no saved markers yet. Go to the Map tab to place markers for safe places, meeting points, objectives, or (in Apocalypse Mode) simulated threats.",
      };
    }
    const safeMarkers    = markers.user.filter((mk) => mk.kind === "safe" || mk.kind === "meeting");
    const threatMarkers  = markers.user.filter((mk) => mk.kind === "threat");
    const objectiveMarkers = markers.user.filter((mk) => mk.kind === "objective");
    const lines = [];
    if (safeMarkers.length)    lines.push("Safe places and meeting points: " + safeMarkers.map((mk) => mk.label).join(", ") + ".");
    if (threatMarkers.length)  lines.push("Simulated threats (not real): " + threatMarkers.map((mk) => mk.label + " (" + mk.severity + ")").join(", ") + ".");
    if (objectiveMarkers.length) lines.push("Objectives: " + objectiveMarkers.map((mk) => mk.label).join(", ") + ".");
    return { origin: "map", ops: [], answer: lines.join(" ") || "No relevant markers found." };
  }

  return null;
}

module.exports = { mapTool, NEARBY_RE, MARKERS_RE };
