// Parses chat messages that relate to hydration, nutrition or medication status.
// Returns { origin: "status", ops: [...] } or null.
// Never invents health data; only records what the user explicitly states.
"use strict";

const MAX_ML   = 5000;
const MAX_KCAL = 9999;

// Water volume patterns: "500 ml", "half a litre", "2 glasses", "a cup"
const WATER_RE = /\b(?:drank?|drunk|had|consumed?|drank?|drunk|drink|drunk|took|taken|finished?)\b[^.]*?\b(\d+(?:\.\d+)?)\s*(ml|milliliter|millilitre|liter|litre|l\b|glass(?:es)?|cup(?:s)?|bottle(?:s)?)\b/i;
// Also catch simple "drank water" without a number — ask for clarification instead
const WATER_VAGUE_RE = /\b(?:drank?|drunk|had|consumed?|drink|drank)\b[^.]*water/i;

// Food patterns: "ate a granola bar", "had lunch", "ate rice"
const FOOD_RE = /\b(?:ate|eaten|had|consumed?|just ate|just had)\b\s+(?:an?\s+)?([a-zA-Z][a-zA-Z0-9 '\-]{2,40}?)(?:\s+for\s+(?:breakfast|lunch|dinner|supper|snack)|[.!?]|$)/i;
const FOOD_TRIGGER_RE = /\b(?:ate|eaten|just ate|just had|had lunch|had breakfast|had dinner|had a snack|had a meal|consumed a meal|i'?ve had [a-z]|i have had [a-z])\b/i;

// Standalone calorie statement: "I've had 250 calories today", "250 kcal so far"
const KCAL_ONLY_RE = /\b(?:i'?ve had|i have had|had|consumed?|eaten?|intake(?:d)?)\b[^.]*?(\d{2,4})\s*(?:kcal|calories?|cal\b)/i;
const KCAL_STANDALONE_RE = /^[^.]*?(\d{2,4})\s*(?:kcal|calories?|cal\b)[^.]*$/i;

// Calorie mentions: "about 300 calories", "500 kcal"
const KCAL_RE = /\b(\d{2,4})\s*(?:kcal|calories?|cal\b)/i;

// Medication taken: "took my aspirin", "took 2 ibuprofen"
const MED_TAKEN_RE = /\b(?:took|taken|just took|already took|had my)\b[^.]*?(?:my\s+)?(?:(\d+)\s+)?([a-zA-Z][a-zA-Z0-9 '\-]{1,50}?)\b(?:\s+tablet|\s+pill|\s+dose|\s+capsule|\s+mg)?/i;
const MED_TRIGGER_RE = /\b(?:took|taken|just took|already took|had my (?:medication|meds|pills|tablets|medicine))\b/i;

function parseMl(value, unit) {
  const v = parseFloat(value);
  if (!isFinite(v) || v <= 0) return null;
  const u = (unit || "").toLowerCase();
  if (u.startsWith("l") && !u.startsWith("ml")) return Math.round(v * 1000);   // litres
  if (u === "glass" || u === "glasses") return Math.round(v * 240);
  if (u === "cup"   || u === "cups")    return Math.round(v * 240);
  if (u === "bottle" || u === "bottles") return Math.round(v * 500);
  return Math.round(v); // ml
}

// Very rough kcal estimates for common foods when the user doesn't specify.
const KCAL_ESTIMATES = {
  "granola bar":    190,
  "protein bar":    200,
  "banana":          90,
  "apple":           80,
  "orange":          60,
  "bread":          80,  // per slice
  "rice":           200, // per cup cooked
  "egg":            70,
  "chicken":        165,
  "biscuit":        50,
  "cracker":        30,
  "nuts":           170,
  "water":          0,
  "coffee":         5,
  "tea":            2,
  "milk":           150,
  "juice":          110,
  "lunch":          600,
  "dinner":         700,
  "breakfast":      400,
  "snack":          200,
  "meal":           500,
};

function estimateKcal(label) {
  const l = label.toLowerCase();
  for (const [key, val] of Object.entries(KCAL_ESTIMATES)) {
    if (l.includes(key)) return val;
  }
  return null;
}

// Main entry point.
// message: normalized string; status: payload from SGStatusUI.getPayload().
// Returns { origin:"status", ops:[], note } or null.
function statusTool(message, status) {
  if (!message || typeof message !== "string") return null;

  // ── Status queries (read, not write) ──────────────────────────────────────
  const q = message.toLowerCase();

  // Water query
  if (/how (much|many) water|water (intake|today|consumed|drunk|left|remaining|target)|hydration (status|today|level)/.test(q)) {
    if (!status || !status.hydration) return { origin: "status", ops: [], answer: "No hydration data recorded yet. Log some water in the Status tab or tell me how much you drank." };
    const { consumedMl, targetMl } = status.hydration;
    const remaining = Math.max(0, targetMl - consumedMl);
    const pct = Math.round((consumedMl / targetMl) * 100);
    return { origin: "status", ops: [], answer: "Hydration today: " + (consumedMl >= 1000 ? (consumedMl/1000).toFixed(1)+"L" : consumedMl+"ml") + " of " + (targetMl >= 1000 ? (targetMl/1000).toFixed(1)+"L" : targetMl+"ml") + " target (" + pct + "%). " + (remaining > 0 ? (remaining >= 1000 ? (remaining/1000).toFixed(1)+"L" : remaining+"ml") + " remaining." : "Target reached!") };
  }

  // Calories / food query
  if (/how (much|many) (calori|kcal)|calori(e|es) (today|consumed|eaten|intake)|what.*(eaten|eat|food) today|food (today|log|intake)/.test(q)) {
    if (!status || !status.nutrition) return { origin: "status", ops: [], answer: "No nutrition data recorded yet. Log a meal in the Status tab or tell me what you ate." };
    const { consumedKcal, targetKcal } = status.nutrition;
    const base = "Calories today: " + consumedKcal + " kcal";
    const target = targetKcal ? " of " + targetKcal + " kcal target (" + Math.round((consumedKcal/targetKcal)*100) + "%)." : ". Set your profile in Status to see your daily target.";
    return { origin: "status", ops: [], answer: base + target };
  }

  // Medication query
  if (/(?:next|upcoming|when).*(dose|medication|meds?|pill|tablet)|miss(ed)? .*(dose|medication|meds?)|medication (status|today|schedule|taken)/.test(q)) {
    if (!status || !Array.isArray(status.medications) || !status.medications.length) {
      return { origin: "status", ops: [], answer: "No medications are recorded. Add them in the Status tab to track doses." };
    }
    const taken   = status.medications.filter((m) => m.taken);
    const overdue = status.medications.filter((m) => m.overdue && !m.taken);
    const upcoming= status.medications.filter((m) => !m.taken && !m.overdue);
    const lines   = [];
    if (taken.length)   lines.push("Taken today: " + taken.map((m) => m.name + " at " + m.time).join(", ") + ".");
    if (overdue.length) lines.push("Overdue: " + overdue.map((m) => m.name + " (" + m.time + ")").join(", ") + ".");
    if (upcoming.length) lines.push("Upcoming: " + upcoming.map((m) => m.name + " at " + m.time).join(", ") + ".");
    if (!lines.length) lines.push("All doses are accounted for today.");
    return { origin: "status", ops: [], answer: lines.join(" ") };
  }

  const ops = [];
  const notes = [];

  // ── Water ──────────────────────────────────────────────────────────────────
  const waterMatch = WATER_RE.exec(message);
  if (waterMatch) {
    const ml = parseMl(waterMatch[1], waterMatch[2]);
    if (ml && ml >= 1 && ml <= MAX_ML) {
      ops.push({ kind: "water", ml });
      notes.push("Logged " + ml + " ml of water.");
    }
  } else if (WATER_VAGUE_RE.test(message)) {
    // Mentioned drinking water but no quantity
    return {
      origin: "status",
      ops: [],
      answer: "How much water did you drink? Please tell me the amount in ml, glasses, or litres and I'll log it.",
    };
  }

  // ── Standalone calorie count ("I've had 250 calories today") ─────────────
  const kcalOnlyMatch = KCAL_ONLY_RE.exec(message) || KCAL_STANDALONE_RE.exec(message);
  if (kcalOnlyMatch && !FOOD_TRIGGER_RE.test(message.replace(/\d+\s*(kcal|calories?|cal\b)/i, ""))) {
    const kcal = parseInt(kcalOnlyMatch[1], 10);
    if (kcal >= 1 && kcal <= MAX_KCAL) {
      ops.push({ kind: "meal", label: "Logged intake", kcal });
      notes.push("Logged " + kcal + " kcal.");
      // Don't fall through to food block
      return { origin: "status", ops, answer: notes.join(" ") };
    }
  }

  // ── Food / meals ───────────────────────────────────────────────────────────
  if (FOOD_TRIGGER_RE.test(message)) {
    // Try to extract explicit kcal first
    const kcalMatch = KCAL_RE.exec(message);
    if (kcalMatch) {
      const kcal = parseInt(kcalMatch[1], 10);
      if (kcal >= 1 && kcal <= MAX_KCAL) {
        // Try to get the food label
        const foodMatch = FOOD_RE.exec(message);
        const label = foodMatch ? foodMatch[1].trim() : "meal";
        ops.push({ kind: "meal", label, kcal });
        notes.push("Logged " + label + " (" + kcal + " kcal).");
      }
    } else {
      // No explicit kcal — try to estimate from food name
      const foodMatch = FOOD_RE.exec(message);
      if (foodMatch) {
        const label = foodMatch[1].trim();
        const estimated = estimateKcal(label);
        if (estimated !== null && label.toLowerCase() !== "water") {
          ops.push({ kind: "meal", label, kcal: estimated });
          notes.push("Logged " + label + " (~" + estimated + " kcal estimated). You can tell me the exact amount if you know it.");
        } else if (estimated === null) {
          return {
            origin: "status",
            ops: [],
            answer: "I noted you ate " + label + ". How many calories was that roughly? I'll log it once I have a number.",
          };
        }
      }
    }
  }

  // ── Medication taken ───────────────────────────────────────────────────────
  if (MED_TRIGGER_RE.test(message)) {
    const medMatch = MED_TAKEN_RE.exec(message);
    if (medMatch) {
      const mentioned = (medMatch[2] || "").toLowerCase().trim()
        .replace(/\b(my|the|a|an|some)\b/g, "").trim();

      if (mentioned && mentioned.length > 1) {
        // Try to match against a known recorded medication first
        const matched = status && Array.isArray(status.medications)
          ? status.medications.find((m) =>
              mentioned.includes(m.name.toLowerCase()) ||
              m.name.toLowerCase().includes(mentioned))
          : null;

        if (matched && !matched.taken) {
          ops.push({ kind: "dose", medId: matched.medId || matched.name, medName: matched.name });
          notes.push("Marked " + matched.name + " as taken.");
        } else if (matched && matched.taken) {
          return { origin: "status", ops: [], answer: matched.name + " is already marked as taken today." };
        } else {
          // No recorded medication found — acknowledge it without inventing health data
          return {
            origin: "status",
            ops: [],
            answer: "Noted that you took " + mentioned + ". To track this properly, add it to your medication schedule in the Status tab first, then I can mark doses as taken.",
          };
        }
      }
    }
  }

  if (ops.length === 0 && notes.length === 0) return null;

  return {
    origin: "status",
    ops,
    answer: notes.join(" "),
  };
}

module.exports = { statusTool };
