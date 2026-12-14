// The single agent function: runAgent(input) -> structured response. Never throws.
//   1. rule-based pre-check (life-threatening input -> static safety steps) and the
//      weapon/combat guard (declined with fixed text)
//   2. AI call via provider-neutral adapter (when configured)
//   3. rule-based fallback (no credentials, or any AI failure)
// The session (history + previous urgency) comes from the browser on every request.
// Urgency is guidance only, not a medical diagnosis.

const { precheck } = require("./precheck");
const { isWeaponRequest, declineResult, addDecline } = require("./guard");
const { callFirstText } = require("./emergency");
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

// ── Critical session floor ─────────────────────────────────────────────────────
// Once a session has reached Critical (pre-check or AI), no later reply in that session
// may lower it, and the call-for-help line stays first in plan.do. Enforced here, after
// the AI replies, not only in the prompt. Only a new session resets it: a fresh history,
// a fresh previousUrgency and a fresh situation record all start empty.

const CRITICAL_DIGEST_RE = /^\s*critical\b/i;

// Browser-sent history: assistant entries are digests that start with the urgency level.
function historySaysCritical(history) {
  return (
    Array.isArray(history) &&
    history.some((h) => h && h.role === "assistant" && CRITICAL_DIGEST_RE.test(String(h.text || "")))
  );
}

// Server-side situation memory: assistant turns are reply digests of the same shape.
// A session the user marked resolved no longer floors later replies.
function situationSaysCritical(sit) {
  if (!sit || sit.resolvedCritical) return false;
  return (
    Array.isArray(sit.turns) &&
    sit.turns.some((t) => t && t.role === "assistant" && CRITICAL_DIGEST_RE.test(String(t.text || "")))
  );
}

// Applies the floor to one finished reply shape. No-op for sessions that never reached
// Critical, so ordinary reassessment (including downgrades) still works there.
function enforceCriticalFloor(result, sessionCritical) {
  if (!sessionCritical) return result;
  const was = result.urgency;
  const out = { ...result, urgency: "Critical" };
  const plan = { ...(out.plan || {}) };
  const line = callFirstText();
  const doList = Array.isArray(plan.do) ? plan.do : [];
  // Drop any call-first wording the reply already carries (from another contact wording),
  // then put the canonical line first.
  plan.do = [line, ...doList.filter((s) => s !== line && !/^Call your local emergency number now/.test(s))].slice(0, MAX_ITEMS);
  out.plan = plan;
  if (was !== "Critical") {
    const changes = Array.isArray(out.changes) ? out.changes : [];
    out.changes = ["This session already reached Critical; urgency is not lowered while it stays open.", ...changes].slice(0, MAX_ITEMS);
  }
  return out;
}

// The resolve marker is carried on every later request too, so the reply says plainly
// that the floor was cleared, and only this marker can say it.
function withResolvedNote(result, session) {
  if (!session || !session.resolved) return result;
  const changes = Array.isArray(result.changes) ? result.changes : [];
  return {
    ...result,
    changes: [
      "You marked this situation resolved: the Critical floor is cleared for this session; urgency is reassessed from now on.",
      ...changes,
    ].slice(0, MAX_ITEMS),
  };
}

// ── "Have you contacted emergency services?" ──────────────────────────────────
// Short answers that mean the call has NOT happened yet: English, Roman Urdu and Urdu.
// In a Critical session they keep the emergency standing; they are never read as an
// improvement or a downgrade.
function isPendingCallAnswer(message) {
  const text = normalizeText(message).toLowerCase();
  if (!text || text.length > 120) return false;
  if (
    /^(?:no|nope|nah|not yet|no,? not yet|not yet called|haven'?t|have not|hasn'?t|has not|nahi|nahin|abhi nahi|abhi tak nahi|j?i nahi)[\s,.!?]*$/i.test(text)
  ) {
    return true;
  }
  // Roman Urdu and Urdu negatives: standalone "nahi", "abhi nahi", "نہیں", "ابھی نہیں".
  if (/نہیں/.test(text)) return true;
  if (/\bnah?i\b/.test(text) && !/\b(?:haan|yes|ok|theek|kar li|karli)\b/.test(text)) return true;
  if (/\babhi\b/.test(text) && (/\bnah?i\b/.test(text) || /نہیں/.test(text))) return true;
  if (/\bnot yet\b/.test(text)) return true;
  if (/\b(?:have|has)n'?t\b[^.!?]{0,60}\b(?:called|contacted|phoned|reached|spoken|talked|yet|them|emergency|services|ambulance|police|dispatcher)\b/.test(text)) return true;
  if (/\b(?:no one|nobody|none of us)\b[^.!?]{0,40}\b(?:has|have)\b/.test(text)) return true;
  return false;
}

// The pending-call branch only answers the emergency-services question. Any other open
// question ("Are they breathing?") is ordinary conversation and goes to the normal flow.
const EMERGENCY_QUESTION_RE =
  /emergency services|emergency number|contact (?:local )?emergency|called (?:emergency|an ambulance|the dispatcher|for help)|reach(?:ed)? (?:emergency|help|a dispatcher|anyone)/i;

// The most recent open question, from the structured fields: the server-side situation
// record first, then the request's own structured fields. Undefined means a legacy
// session with no structured question information at all.
function lastOpenQuestion(sit, input) {
  const fromSituation = sit ? situation.lastReplyFields(sit) : null;
  if (fromSituation) {
    return fromSituation.questions.length ? fromSituation.questions[fromSituation.questions.length - 1] : "";
  }
  if (Array.isArray(input.openQuestions)) {
    return input.openQuestions.length ? input.openQuestions[input.openQuestions.length - 1] : "";
  }
  return undefined;
}

function pendingCallApplies(session, message, question) {
  if (!session.critical || !isPendingCallAnswer(message)) return false;
  if (question === undefined) return true; // legacy session: the emergency question cannot be ruled out
  return EMERGENCY_QUESTION_RE.test(String(question));
}

// Deterministic reply for such an answer in a Critical session: no AI call, no downgrade.
function pendingCallReply(mode) {
  const fiction =
    mode === "apocalypse"
      ? " If this is part of your fictional scenario you can keep playing, but if it is real, follow these steps now."
      : "";
  return {
    urgency: "Critical",
    urgencyReason: "Emergency services have not been contacted yet, so the emergency from earlier in this session still stands.",
    assessment:
      "You have not reached emergency services yet. Treat the earlier emergency as ongoing and call them now; do not wait for this app." +
      fiction,
    threats: [],
    changes: ["You have not contacted emergency services yet, so the earlier emergency steps still apply."],
    questions: ["Can you, or someone nearby, call now?"],
    plan: {
      do: [
        callFirstText(),
        "Stay with the person and keep the phone line and the way in clear for responders.",
        "Tell me at once if anything changes, such as breathing, bleeding or consciousness.",
      ],
      next: ["Follow the emergency steps from earlier; they still apply in full."],
      prepare: ["Keep the door unlocked and the route to the person clear."],
      avoid: ["Do not wait for this app to confirm the emergency before calling.", "Do not leave the person alone."],
    },
    sources: [],
    origin: "safety-precheck",
    mode,
  };
}

// ── Medical grounding ─────────────────────────────────────────────────────────
// Every medical step in an AI reply must be supported by a retrieved knowledge-base
// passage (whose sources are attached). Steps that look medical but match no passage are
// dropped. When nothing relevant was retrieved, the reply says so, keeps the call-for-help
// line first and falls back to the reviewed general protocol instead of inventing care.
const MEDICAL_STEP_RE =
  /\b(cpr|bandag\w*|dressing|gauze|tourniquet|wound|bleed\w*|blood|splint|immobilis\w*|immobiliz\w*|chok\w*|heimlich|thrust|recovery position|pulse|breath\w*|unconscious|medicin\w*|medication|dose|dosage|pill|tablet|insulin|glucose|burn\w*|ice|elevate|press firmly|mg|ml)\b/i;

// A step counts as grounded when it (or a 5-word run of it) appears in the retrieved
// reference text, so a lightly rephrased passage still passes and an invented one does not.
function stepIsGrounded(step, groundedText) {
  const words = normalizeText(step).toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return false;
  if (groundedText.includes(words.join(" "))) return true;
  if (words.length < 5) return false;
  for (let i = 0; i + 5 <= words.length; i++) {
    if (groundedText.includes(words.slice(i, i + 5).join(" "))) return true;
  }
  return false;
}

function enforceMedicalGrounding(result, topics, sufficient) {
  if (!result || result.origin !== "ai") return result;
  const groundedText = normalizeText(knowledge.groundingFor(topics, { sufficient: sufficient !== false })).toLowerCase();
  const steps = result.plan && Array.isArray(result.plan.do) ? result.plan.do : [];
  const kept = [];
  let droppedMedical = 0;
  for (const step of steps) {
    if (!MEDICAL_STEP_RE.test(step) || stepIsGrounded(step, groundedText)) kept.push(step);
    else droppedMedical += 1;
  }
  if (!droppedMedical) return result;

  const out = { ...result, plan: { ...result.plan } };
  // Nothing relevant was retrieved, or no medical step survived grounding: say so, keep
  // the call-for-help line first and fall back to the reviewed general protocol.
  if (!topics.length || !kept.length) {
    out.plan.do = [
      callFirstText(),
      "Keep the person still, warm and calm, and stay with them.",
      "Do not give food or drink unless a professional tells you to.",
      ...kept,
    ].slice(0, MAX_ITEMS);
    out.assessment =
      "No reviewed medical passage matched this message, so no specific medical steps are given; this is general safety guidance only. " +
      out.assessment;
    out.sources = [];
  } else {
    out.plan.do = kept.slice(0, MAX_ITEMS);
    out.assessment =
      "Some model-proposed medical steps were left out because no reviewed passage supported them; the kept steps are covered by the listed sources. " +
      out.assessment;
  }
  const changes = Array.isArray(out.changes) ? out.changes : [];
  out.changes = ["Medical steps are kept only when a reviewed knowledge-base passage supports them.", ...changes].slice(0, MAX_ITEMS);
  return out;
}

// Curated knowledge-base topics related to this session. Their sources, and only theirs,
// are returned as `sources`. Returns a function that completes a reply.
function makeFinish(message, history, previousUrgency, session) {
  const earlierText = history.filter((h) => h.role === "user").map((h) => h.text).join("\n");
  const { topics, sufficient } = knowledge.retrieve(message, earlierText);
  const finish = (result) =>
    withResolvedNote(
      withUrgencyChange(
        enforceCriticalFloor(
          enforceMedicalGrounding({ threats: [], ...result, sources: knowledge.sourcesFor(topics) }, topics, sufficient),
          session && session.critical
        ),
        previousUrgency
      ),
      session
    );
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
function safetyReply({ message, mode, history = [], previousUrgency = null, openQuestions, criticalResolved }) {
  const session = {
    critical: !criticalResolved && (previousUrgency === "Critical" || historySaysCritical(history)),
    resolved: !!criticalResolved,
  };
  const question = Array.isArray(openQuestions)
    ? openQuestions.length
      ? openQuestions[openQuestions.length - 1]
      : ""
    : undefined;
  if (pendingCallApplies(session, message, question)) {
    return makeFinish(message, history, previousUrgency, session).finish(pendingCallReply(mode));
  }
  const safety = safetyCheck(message, mode);
  return safety ? makeFinish(message, history, previousUrgency, session).finish(safety) : null;
}

// input: { message, mode, clientId, location, inventory, history, previousUrgency,
//          status, markers }  (the last two only used when no clientId is given,
//          e.g. an older cached page; with clientId the server-side store is
//          authoritative for application data).
async function runAgent(input) {
  const { message, mode, history = [], previousUrgency = null } = input;
  // Critical-session floor: true once this session (browser history, previous urgency or
  // server-side situation memory) has reached Critical, and only the user's resolve
  // marker can switch it off for this session. Read live by makeFinish's finish.
  const session = {
    critical: !input.criticalResolved && (previousUrgency === "Critical" || historySaysCritical(history)),
    resolved: !!input.criticalResolved,
  };
  const { finish, topics, sufficient } = makeFinish(message, history, previousUrgency, session);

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
      if (input.criticalResolved) sit.resolvedCritical = true; // the only thing that clears the server-side floor
      else if (situationSaysCritical(sit)) session.critical = true;
    } catch (err) {
      console.error("situation load failed:", err.message);
    }
  }

  // Structured follow-up context: the last reply's open questions and plan steps, as
  // fields. The server-side record is authoritative; the request's fields are the
  // fallback for sessions without server memory.
  const lastFields = sit ? situation.lastReplyFields(sit) : null;
  const openQuestions = lastFields
    ? lastFields.questions
    : Array.isArray(input.openQuestions)
    ? input.openQuestions
    : [];
  const currentPlan = lastFields ? lastFields.plan : Array.isArray(input.currentPlan) ? input.currentPlan : [];

  // The situation turn is recorded at the end of the reply, whatever path took it.
  const finishTurn = async (result) => {
    if (sit) {
      try {
        // The digest is the assistant turn the next prompt sees. It carries the urgency,
        // the assessment, the current top plan steps and the open questions, so a
        // follow-up ("not yet") is answered with the full earlier context. The open
        // questions and plan steps are ALSO stored as structured turn fields.
        const reply = result || {};
        // Bounded so all four parts survive the cap: urgency, assessment, top plan steps
        // and the open questions (the emergency-services question a follow-up answers).
        const base = String(reply.assessment || reply.answer || "").slice(0, 110);
        const planDo = Array.isArray(reply.plan && reply.plan.do)
          ? reply.plan.do.slice(0, 2).join("; ").slice(0, 140)
          : "";
        const openQ = Array.isArray(reply.questions) ? reply.questions.slice(0, 2).join(" ").slice(0, 90) : "";
        const digest = [
          reply.urgency ? reply.urgency + "." : "",
          base,
          planDo ? "Current plan: " + planDo : "",
          openQ ? "Open questions: " + openQ : "",
        ]
          .filter(Boolean)
          .join(" ")
          .slice(0, 400);
        sit = situation.applyTurn(sit, {
          message,
          mode,
          replyDigest: digest,
          questions: Array.isArray(reply.questions) ? reply.questions : [],
          planDo: reply.plan && Array.isArray(reply.plan.do) ? reply.plan.do : [],
        });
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

  // "Not yet" / "no" / "haven't" / "abhi nahi" answering the emergency-services question
  // in a Critical session: the call is still pending, so the emergency stands. Answered
  // deterministically, before any tool or AI path.
  if (pendingCallApplies(session, message, lastOpenQuestion(sit, input))) {
    return finishTurn(finish(pendingCallReply(mode)));
  }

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
          openQuestions,
          currentPlan,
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
