// The single agent function: runAgent(input) -> structured response. Never throws.
//   1. rule-based pre-check (life-threatening input -> static safety steps) and the
//      weapon/combat guard (declined with fixed text)
//   2. AI call via provider-neutral adapter (when configured)
//   3. rule-based fallback (no credentials, or any AI failure)
// The session (history + previous urgency) comes from the browser on every request.
// Urgency is guidance only, not a medical diagnosis.

const { precheck } = require("./precheck");
const { isWeaponRequest, declineResult, addDecline } = require("./guard");
const { normalizeText } = require("./text");
const { inventoryTool } = require("./inventory-tool");
const { statusTool } = require("./status-tool");
const { mapTool } = require("./map-tool");
const { fallbackAssess, LEVELS } = require("./fallback");
const { MAX_ITEMS } = require("./specialists"); // shared reply-list cap (8), owned by the reply-shaping module
const appdata = require("./appdata");
const situation = require("./situation");
const { orchestrate } = require("./supervisor");
const usage = require("./usage");
const ai = require("./ai");
const knowledge = require("./knowledge");

const FICTION_LABEL = "[Fictional Apocalypse Mode scenario] ";

// In Apocalypse Mode every AI assessment is labelled as fiction, whatever the model wrote.
function labelFiction(result) {
  if (result.mode !== "apocalypse" || result.origin !== "ai") return result;
  if (/fiction/i.test(result.assessment)) return result;
  return { ...result, assessment: FICTION_LABEL + result.assessment };
}

// Adds the deterministic urgency line to "changes" when the session has a previous level.
// It is computed here, not by the model, so it is always correct.
function withUrgencyChange(result, previousUrgency) {
  const changes = Array.isArray(result.changes) ? result.changes : [];
  if (previousUrgency && LEVELS.includes(previousUrgency)) {
    const was = LEVELS.indexOf(previousUrgency);
    const now = LEVELS.indexOf(result.urgency);
    const line =
      now > was
        ? "Urgency raised from " + previousUrgency + " to " + result.urgency + "."
        : now < was
        ? "Urgency lowered from " + previousUrgency + " to " + result.urgency + "."
        : "Urgency unchanged: " + result.urgency + ".";
    return { ...result, changes: [line, ...changes].slice(0, MAX_ITEMS) };
  }
  return { ...result, changes };
}

// Curated knowledge-base topics related to this session. Their sources, and only theirs,
// are returned as `sources`. Returns a function that completes a reply.
function makeFinish(message, history, previousUrgency) {
  const earlierText = history.filter((h) => h.role === "user").map((h) => h.text).join("\n");
  const { topics, sufficient } = knowledge.retrieve(message, earlierText);
  const finish = (result) =>
    withUrgencyChange({ threats: [], ...result, sources: knowledge.sourcesFor(topics) }, previousUrgency);
  return { finish, topics, sufficient };
}

// Safety checks run before any AI call. A weapon or combat request is declined with fixed
// text (R6). If the message is also a life-threatening emergency, the emergency steps
// come first and the refusal is added to them. Returns null when nothing matched.
function safetyCheck(message, mode) {
  try {
    const weapon = isWeaponRequest(message);
    const safety = precheck(message, mode);
    if (safety) return weapon ? addDecline(safety) : safety;
    if (weapon) return declineResult(mode);
  } catch (err) {
    console.error("safety check error:", err.message);
  }
  return null;
}

// Safety reply only, with no AI call and no fallback. Used when a client is over the rate
// limit, so an emergency message still gets its instructions. Returns null if no match.
function safetyReply({ message, mode, history = [], previousUrgency = null }) {
  const safety = safetyCheck(message, mode);
  return safety ? makeFinish(message, history, previousUrgency).finish(safety) : null;
}

// input: { message, mode, clientId, location, inventory, history, previousUrgency,
//          status, markers }  (the last two only used when no clientId is given,
//          e.g. an older cached page; with clientId the server-side store is
//          authoritative for application data).
async function runAgent(input) {
  const { message, mode, history = [], previousUrgency = null } = input;
  const { finish, topics, sufficient } = makeFinish(message, history, previousUrgency);

  // Authoritative application data: when the request carries a valid client
  // ID, the store's records are the truth for inventory, status and markers.
  let app = null;
  let toolInventory = Array.isArray(input.inventory) ? input.inventory : [];
  let toolStatus = input.status || null;
  let toolMarkers = { real: [], scenario: [] };
  if (input.clientId && appdata.isValidClientId(input.clientId)) {
    try {
      app = await appdata.get(input.clientId);
      const payloads = appdata.toolPayloads(app);
      toolInventory = payloads.inventory;
      toolStatus = payloads.status;
      toolMarkers = { real: app.markers.real, scenario: app.markers.scenario };
    } catch (err) {
      console.error("appdata read failed; falling back to request data:", err.message);
      toolInventory = Array.isArray(input.inventory) ? input.inventory : [];
      toolStatus = input.status || null;
      toolMarkers = markersFromRequest(input.markers);
    }
  } else {
    toolMarkers = markersFromRequest(input.markers);
  }

  // Per-session, per-mode situation memory. Server-side, so follow-up turns
  // keep context even if the browser's copy is missing. Never mixed with the
  // application records above.
  let sit = null;
  let promptHistory = history; // browser-sent fallback
  if (input.sessionId && situation.isValidSessionId(input.sessionId)) {
    try {
      sit = await situation.load(input.sessionId, mode);
      if (sit.turns.length) promptHistory = situation.recentTurns(sit);
    } catch (err) {
      console.error("situation load failed:", err.message);
    }
  }

  // The situation turn is recorded at the end of the reply, whatever path took it.
  const finishTurn = async (result) => {
    if (sit) {
      try {
        const digest =
          (result && result.urgency ? result.urgency + ". " : "") +
          String((result && (result.assessment || result.answer)) || "").slice(0, 180);
        sit = situation.applyTurn(sit, { message, mode, replyDigest: digest });
        await situation.save(sit);
      } catch (err) {
        console.error("situation save failed:", err.message);
      }
    }
    return result;
  };
  // Legacy markers shape (from the request payload) → real/scenario split.
  function markersFromRequest(raw) {
    if (!raw || !Array.isArray(raw.user)) return { real: [], scenario: [] };
    const real = raw.user.filter((mk) => ["safe", "meeting", "note"].includes(mk.kind));
    const scenario = raw.user.filter((mk) => ["threat", "objective"].includes(mk.kind));
    return { real, scenario };
  }

  const safety = safetyCheck(message, mode);
  if (safety) return finishTurn(finish(safety));

  // Inventory requests ("what's in my inventory?", "I used two batteries") are handled by
  // the inventory tool, without an AI call. Emergencies above always come first.
  try {
    const inv = inventoryTool(normalizeText(message), toolInventory, mode);
    if (inv) {
      let appState = null;
      if (app && Array.isArray(inv.ops) && inv.ops.length) {
        try {
          const applied = await appdata.applyInventoryOps(input.clientId, inv.ops);
          appState = applied.state;
        } catch (err) {
          console.error("inventory op apply failed:", err.message);
        }
      }
      return finishTurn(appState ? { ...inv, appState } : inv);
    }
  } catch (err) {
    console.error("inventory tool error:", err.message);
  }

  // Status requests ("I drank 500 ml", "I ate a granola bar", "I took my aspirin",
  // "how much water have I had?") are handled by the status tool, without an AI call.
  try {
    const stat = statusTool(normalizeText(message), toolStatus);
    if (stat) {
      let appState = null;
      if (app && Array.isArray(stat.ops) && stat.ops.length) {
        try {
          const applied = await appdata.applyStatusOps(input.clientId, stat.ops);
          appState = applied.state;
        } catch (err) {
          console.error("status op apply failed:", err.message);
        }
      }
      return finishTurn(appState ? { ...stat, appState } : stat);
    }
  } catch (err) {
    console.error("status tool error:", err.message);
  }

  // Map queries ("find nearby hospitals", "what markers do I have?") answered
  // without AI, with real provider results when the user's location is known.
  try {
    const mapResult = await mapTool(normalizeText(message), toolMarkers, input.location || null);
    if (mapResult) return finishTurn(mapResult);
  } catch (err) {
    console.error("map tool error:", err.message);
  }

  if (ai.isConfigured()) {
    // Budget check first: when the daily token budget is exhausted, skip the
    // optional LLM work and degrade to the rule-based fallback. Safety
    // replies and deterministic tools above never use the AI, so essential
    // behaviour is untouched.
    let budgetLimited = false;
    try {
      budgetLimited = await usage.overBudget();
    } catch (err) {
      console.error("budget check failed (allowing the call):", err.message);
    }

    if (budgetLimited) {
      console.warn("daily AI budget reached; using rule-based fallback for this turn");
    } else {
      // The Supervisor routes content-first: one general call, one specialist,
      // or both in parallel when the message needs both. It validates and
      // composes one coherent reply, or returns null for the fallback.
      const startedTurn = Date.now();
      try {
        const composed = await orchestrate({
          message,
          mode,
          previousUrgency,
          history: promptHistory,
          situation: sit,
          topics,
          sufficient,
          inventory: toolInventory,
        });
        if (composed) {
          usage.logTurn({ origin: "ai", tasks: composed.tasks || 1, latencyMs: Date.now() - startedTurn }).catch(() => {});
          return finishTurn(finish(labelFiction(composed)));
        }
        console.error("no usable AI reply; using fallback");
      } catch (err) {
        console.error("AI call failed; using fallback:", err.message);
      }
    }
    if (budgetLimited) {
      const degraded = fallbackAssess({
        message: normalizeText(message),
        mode,
        history: promptHistory.map((h) => ({ ...h, text: normalizeText(h.text) })),
        inventory: toolInventory,
      });
      usage.logTurn({ origin: "fallback", tasks: 0, latencyMs: 0, budgetLimited: true }).catch(() => {});
      return finishTurn(finish({
        ...degraded,
        assessment: degraded.assessment + " (Daily AI budget reached: this is rule-based guidance.)",
      }));
    }
  }

  // The fallback matches keywords, so it gets the cleaned text (curly apostrophes etc.).
  // This last assembly is guarded: a bug in reply shaping must degrade to an
  // honest minimal reply, never a 500. The real stack is logged, not replaced.
  try {
    return finishTurn(
      finish(
        fallbackAssess({
          message: normalizeText(message),
          mode,
          history: promptHistory.map((h) => ({ ...h, text: normalizeText(h.text) })),
          inventory: toolInventory,
        })
      )
    );
  } catch (err) {
    console.error("reply assembly failed; returning minimal reply:", err.stack || err.message);
    return finishTurn({
      urgency: "Moderate",
      urgencyReason: "A reply could not be fully assembled; this is minimal guidance.",
      assessment: "I could not complete that assessment just now. If this is an emergency, contact your local emergency services. Try rephrasing, or start a new session.",
      threats: [], questions: [], changes: [],
      plan: { do: ["If anyone is seriously hurt, call your local emergency services now."], next: [], prepare: [], avoid: [] },
      sources: [], origin: "fallback", mode,
    });
  }
}

module.exports = { runAgent, safetyReply };
