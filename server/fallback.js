// Rule-based fallback used when the AI is not configured or fails.
// General, conventional safety guidance only. No diagnosis, dosing, or invented facts.
// Output is labelled origin "fallback" so the UI never presents it as an AI assessment.
//
// It reads the whole session (earlier user messages + the new one), so updates adjust
// the plan instead of starting over. Guidance data lives in topics.js.

const { ENTRIES, RESOLVED_RE, GENERIC_HIGH, GENERIC_MODERATE } = require("./topics");

const LEVELS = ["Low", "Moderate", "High", "Critical"];
const rank = (u) => LEVELS.indexOf(u);
const PLAN_KEYS = ["do", "next", "prepare", "avoid"];
const MAX_LIST = 8;
const MAX_QUESTIONS = 3;

const uniq = (arr) => [...new Set(arr)];
const cap = (arr, n = MAX_LIST) => uniq(arr).slice(0, n);

// Entries can override parts of themselves in Apocalypse Mode.
function forMode(entry, mode) {
  if (mode !== "apocalypse" || !entry.fiction) return entry;
  const f = entry.fiction;
  return {
    ...entry,
    threats: f.threats || entry.threats,
    change: f.change || entry.change,
    plan: { ...entry.plan, ...(f.plan || {}) },
  };
}

const names = (inventory, category) =>
  inventory.filter((i) => i.category === category).map((i) => i.name + " x" + i.quantity);

// Short notes that tie the plan to what the user recorded in the inventory.
function inventoryNotes(inventory, tags) {
  const notes = { do: [], prepare: [] };
  if (!Array.isArray(inventory) || inventory.length === 0) return notes;

  if (tags.has("water")) {
    const water = names(inventory, "Drinking water");
    notes.prepare.push(
      water.length
        ? "Drinking water on hand: " + water.join(", ") + ". Ration it and drink small amounts regularly."
        : "No drinking water is recorded in your inventory, so finding a safe source is a priority."
    );
  }
  if (tags.has("injury")) {
    const medical = names(inventory, "Medical supplies");
    notes.prepare.push(
      medical.length
        ? "Medical supplies on hand: " + medical.join(", ") + ". Keep them within reach and use them only as you have been trained."
        : "No medical supplies are recorded in your inventory."
    );
  }
  if (tags.has("trapped")) {
    const comms = names(inventory, "Communication devices");
    notes.prepare.push(
      comms.length
        ? "Communication devices on hand: " + comms.join(", ") + ". Use them to call for help or signal."
        : "No communication device is recorded, so signal by sound or light if you can do it safely."
    );
  }
  if (tags.has("supplies")) {
    const all = inventory.slice(0, 6).map((i) => i.name + " x" + i.quantity);
    notes.prepare.push(
      "Supplies recorded: " + all.join(", ") + (inventory.length > 6 ? ", and more" : "") + ". Keep the essentials together in one bag."
    );
  }
  return notes;
}

const GENERIC_REASON = {
  High: "Your message mentions an injury or being trapped, which needs urgent attention.",
  Moderate: "Your message suggests a situation that needs preparation or monitoring.",
  Low: "No immediate danger was detected in your message.",
};

function genericPlan(urgency, mode) {
  if (mode === "apocalypse") {
    return {
      do:
        urgency === "High"
          ? ["Get out of sight and away from the nearest threat, quietly.", "Find a room you can close off, with a second way out."]
          : ["Stay quiet and check where the exits, water, and hiding places are.", "Take stock of what you are carrying."],
      next: ["Tell me where you are, what threats you see, and what supplies you have so the plan can be refined."],
      prepare: ["Gather water, a light source, and anything you can use to defend or signal."],
      avoid: ["Do not make noise or light you do not need.", "Do not split up from other survivors without a plan."],
    };
  }
  return {
    do:
      urgency === "High"
        ? ["Move away from immediate danger if you can do so safely.", "Call local emergency services if anyone is seriously hurt."]
        : ["Move to a safe, stable place.", "Take a moment to note what you have and what you need."],
    next: ["Tell me what changed or what you can see so the plan can be refined."],
    prepare: ["Gather water, a light source, a phone and charger, and a first-aid kit."],
    avoid: ["Do not take risks you do not need to take.", "Do not separate from others without a plan."],
  };
}

// input: { message, mode, history: [{role,text}], inventory: [{name,quantity,category}] }
function fallbackAssess({ message, mode, history = [], inventory = [] }) {
  const isUpdate = history.length > 0;
  const priorUserText = history.filter((h) => h.role === "user").map((h) => h.text);
  const fullText = [...priorUserText, message].join("\n");

  const byUrgency = (a, b) => rank(b.urgency) - rank(a.urgency);
  const matched = ENTRIES.filter((e) => !e.only || e.only === mode)
    .map((e) => forMode(e, mode))
    .filter((e) => e.re.test(fullText));
  const fresh = matched.filter((e) => e.re.test(message)).sort(byUrgency);
  const stale = matched.filter((e) => !fresh.includes(e)).sort(byUrgency);
  const ordered = [...fresh, ...stale];
  const serious = ordered.filter((e) => rank(e.urgency) >= 1);

  // Urgency: the highest level any signal in the session sets, lowered one level if the
  // latest message says the danger has passed and reports nothing new.
  let urgency = "Low";
  if (GENERIC_HIGH.test(fullText)) urgency = "High";
  else if (GENERIC_MODERATE.test(fullText)) urgency = "Moderate";
  ordered.forEach((e) => {
    if (rank(e.urgency) > rank(urgency)) urgency = e.urgency;
  });

  // "New" means not already known from earlier messages. Mentioning a known danger again,
  // for example "the shaking stopped", is not new danger.
  const priorText = priorUserText.join("\n");
  const freshNew = fresh.filter((e) => !e.re.test(priorText));
  const newDanger =
    freshNew.some((e) => rank(e.urgency) >= 1) ||
    (GENERIC_HIGH.test(message) && !GENERIC_HIGH.test(priorText)) ||
    (GENERIC_MODERATE.test(message) && !GENERIC_MODERATE.test(priorText));
  const lowered = isUpdate && RESOLVED_RE.test(message) && !newDanger && rank(urgency) > 0;
  const topReason = [...ordered].sort(byUrgency)[0];
  const reasonUrgency = urgency;
  if (lowered) urgency = LEVELS[rank(urgency) - 1];

  let urgencyReason;
  if (lowered) {
    urgencyReason = "You reported that the danger has passed, so urgency was lowered one level. Stay alert for new hazards.";
  } else if (topReason && rank(topReason.urgency) === rank(reasonUrgency)) {
    urgencyReason = topReason.reason;
  } else {
    urgencyReason = GENERIC_REASON[urgency];
  }

  const fictional = mode === "apocalypse" || ordered.some((e) => e.fictional);
  const prefix = fictional ? "[Fictional Apocalypse Mode scenario] " : "";

  // Plan: new information first, earlier information after it.
  const tags = new Set(ordered.flatMap((e) => e.tags || []));
  const notes = inventoryNotes(inventory, tags);
  // A section no matching entry fills is taken from the generic plan, so it is never empty.
  const generic = genericPlan(urgency, mode);
  const plan = {};
  PLAN_KEYS.forEach((key) => {
    const own = ordered.flatMap((e) => e.plan[key] || []);
    const base = own.length ? own : generic[key];
    // Notes about the user's own inventory go first, so the list cap never drops them.
    plan[key] = cap(key === "prepare" ? [...notes.prepare, ...base] : base);
  });

  const assessmentParts = (serious.length ? serious : ordered).slice(0, 2).map((e) => e.assessment);
  const assessment =
    prefix +
    (assessmentParts.length
      ? assessmentParts.join(" ")
      : "Basic rule-based guidance, because detailed assessment is unavailable. Give more detail for better advice.");

  const threats = cap(ordered.flatMap((e) => e.threats || []));

  let questions = cap(
    (isUpdate ? fresh : ordered).flatMap((e) => e.questions || []),
    MAX_QUESTIONS
  );
  if (questions.length === 0) {
    questions = isUpdate
      ? ["Has anything else changed, such as new threats, injuries, or supplies?"]
      : ["Where are you and is anyone hurt?", "What supplies do you have with you?"];
  }

  // What changed: only meaningful for an update.
  const changes = [];
  if (isUpdate) {
    freshNew.forEach((e) => e.change && changes.push(e.change));
    if (lowered) changes.push("You reported that the danger has passed: urgency was lowered one level.");
    if (changes.length === 0) {
      changes.push("No new danger was found in your update, so the plan is unchanged. Add detail for a more specific revision.");
    }
  }

  return {
    urgency,
    urgencyReason,
    assessment,
    threats,
    questions,
    changes: cap(changes),
    plan,
    sources: [],
    origin: "fallback",
    mode,
  };
}

module.exports = { fallbackAssess, LEVELS };
