// The Supervisor owns the conversation turn. Routing is content-based (what
// does this message actually need?), NEVER round-robin or availability-based.
// Priority is secondary: it orders the identified work, and critical
// life-safety work never queues behind routine work (the safety pre-check
// already returned before the Supervisor runs, so an emergency never waits on
// an LLM).
//
// Per turn the Supervisor runs at most MAX_TASKS LLM tasks (general, or one
// specialist, or both specialists in parallel when the message genuinely needs
// both), then validates and merges their structured replies into ONE coherent
// response. Deterministic app tools and the fallback run outside it.

"use strict";

const specialists = require("./specialists");
const { LEVELS } = require("./fallback");

const MAX_TASKS = 2;
const rank = (u) => LEVELS.indexOf(u);

// ── Content-based intent classification (rule-based, no LLM call) ────────────
// A message can need medical help, planning, both, or neither.
// Inflection-tolerant: stems match at word start, so "burned", "injuries",
// "bleeding" all count. Words that are prefixes of harmless words are listed
// with explicit endings.
const MEDICAL_RE = /\b(burn|scald|cut|wound|bleed|bandag|sprain|twist|broke|broken|fractur|fever|sick|nausea|dizz|bite|bitten|sting|allerg|headach|migrain|injur|hurt|pain(?!t)|blister|splinter|chok(e|ing)|unconscious|breath|pulse|faint|medicin|medication|first[- ]aid|dose|swollen)/i;

const PLANNING_RE = /\b(plan|planning|survive|survival|what should (i|we) do|prepare|shelter|ration|escape|get out|hide|hiding|where (should|can) (i|we) go|strategy|supplies|stock up|fortif|barricade|safe room|tonight|overnight|next move|evacuat|route|camp)\b/i;

// Topics by domain, so each specialist only sees its own reference material.
const MEDICAL_GROUPS = new Set(["First aid"]);

// classifies { medical, planning, priority }
function classify(message) {
  const medical = MEDICAL_RE.test(message);
  const planning = PLANNING_RE.test(message);
  // Priority scheduling: injuries are high; planning is normal; neither is
  // low. Critical emergencies never reach here (pre-check handled them).
  let priority = "low";
  if (medical) priority = "high";
  else if (planning) priority = "normal";
  return { medical, planning, priority };
}

// ── Prompt context builders ──────────────────────────────────────────────────
function inventoryText(inventory) {
  if (!Array.isArray(inventory) || inventory.length === 0) return "none recorded";
  return JSON.stringify(inventory.slice(0, 50)).slice(0, 2000);
}

function historyText(history) {
  if (!Array.isArray(history) || history.length === 0) return "none (this is the first message)";
  return JSON.stringify(history);
}

function listText(list) {
  if (!Array.isArray(list) || list.length === 0) return "none recorded";
  return list.map((s) => "- " + String(s)).join("\n");
}

function referenceFor(topics, { sufficient, medical }) {
  const filtered = topics.filter((t) =>
    medical ? MEDICAL_GROUPS.has(t.group || "") : true
  );
  const list = filtered.length ? filtered : topics;
  return specialistsGrounding(list, sufficient);
}

// grounding text (kept here to avoid a knowledge.js import cycle of concerns)
function specialistsGrounding(topics, sufficient) {
  const knowledge = require("./knowledge");
  return knowledge.groundingFor(topics, { sufficient: sufficient !== false });
}

// ── Deterministic synthesis ─────────────────────────────────────────────────
// Merges one or two validated specialist replies into one response. No third
// LLM call: the Supervisor composes, validates and de-duplicates itself.
const LABELS = { survival: "Survival planning", medical: "Medical information" };

function compose(replies, labels, mode) {
  const [first, second] = replies;
  if (!second) return first;

  // Urgency: the highest any specialist set, with that specialist's reason.
  const top = rank(first.urgency) >= rank(second.urgency) ? first : second;
  const merged = {
    urgency: top.urgency,
    urgencyReason: top.urgencyReason,
    assessment: [first, second]
      .map((r, i) => (labels[i] ? "[" + labels[i] + "] " : "") + r.assessment)
      .join(" "),
    threats: dedupe([...first.threats, ...second.threats]),
    questions: dedupe([...first.questions, ...second.questions]).slice(0, 3),
    changes: dedupe([...first.changes, ...second.changes]),
    plan: {
      do: dedupe([...first.plan.do, ...second.plan.do]),
      next: dedupe([...first.plan.next, ...second.plan.next]),
      prepare: dedupe([...first.plan.prepare, ...second.plan.prepare]),
      avoid: dedupe([...first.plan.avoid, ...second.plan.avoid]),
    },
    sources: [],
    origin: "ai",
    mode,
  };
  return merged;
}

function dedupe(list) {
  return [...new Set(list)].slice(0, 8);
}

// ── Orchestration ────────────────────────────────────────────────────────────
// ctx: { message, mode, previousUrgency, history, situation (record or null),
//        topics, sufficient, inventory }
// Returns a composed reply, or null when the AI is unusable (caller falls
// back to the rule-based path).
async function orchestrate(ctx) {
  const intents = classify(ctx.message);
  const { medical, planning } = intents;

  // Content-based selection: which LLM task(s) does this message need?
  // A specialist runs because its expertise is relevant, never because it is
  // available. No round-robin, no availability-based choice.
  const tasks = [];
  if (medical && planning) {
    tasks.push({ kind: "medical", label: "medical" }, { kind: "survival", label: "survival" });
  } else if (medical) {
    tasks.push({ kind: "medical", label: "medical" });
  } else if (planning) {
    tasks.push({ kind: "survival", label: "survival" });
  } else {
    tasks.push({ kind: "general", label: null });
  }
  tasks.length = Math.min(tasks.length, MAX_TASKS);

  const situationContext = ctx.situation ? require("./situation").contextFor(ctx.situation) : "";
  const historyStr = historyText(ctx.history);
  const invText = inventoryText(ctx.inventory);
  // Structured context from the last reply: its open questions and its plan steps,
  // sent to the specialists as their own fields, never parsed out of a digest.
  const questionsText = listText(ctx.openQuestions);
  const planText = listText(ctx.currentPlan);

  const run = async (task) => {
    const ref = referenceFor(ctx.topics, {
      sufficient: ctx.sufficient,
      medical: task.kind === "medical",
    });
    return specialists.runSpecialist(task.kind, {
      mode: ctx.mode,
      message: ctx.message,
      previousUrgency: ctx.previousUrgency,
      inventoryText: invText,
      situationContext,
      historyText: historyStr,
      openQuestionsText: questionsText,
      currentPlanText: planText,
      referenceMaterial: ref,
    });
  };

  // Independent tasks run in parallel; the AI adapter bounds time itself.
  const results = await Promise.all(
    tasks.map(async (task) => ({ task, reply: await run(task).catch(() => null) }))
  );

  const good = results.filter((r) => r.reply);
  if (!good.length) return null;

  // If one specialist failed, proceed with the other and note the gap
  // honestly instead of hiding it.
  const failed = results.length - good.length;
  const replies = good.map((r) => r.reply);
  const labels = good.map((r) => LABELS[r.label]);
  const composed = compose(replies, labels, ctx.mode);
  if (failed) {
    composed.assessment =
      composed.assessment + " (One area of your question could not be assessed just now; the answer covers the rest.)";
  }
  return composed;
}

module.exports = { orchestrate, classify, compose, MAX_TASKS };
