// Per-turn cost observability and budget control. One record per calendar
// day (UTC), persisted in the store so a restart does not reset the budget.
// Records aggregate numbers only: no message text, no user content, no keys.
//
// Graceful degradation: when the daily token budget (DAILY_MAX_TOKENS, 0 or
// unset = unlimited) is exhausted, the agent skips optional LLM work and uses
// the rule-based fallback. Safety replies and deterministic tools never use
// the AI and are never disabled by the budget.

"use strict";

const { defaultStore } = require("./store");

const store = defaultStore();
const MAX_TURN_LOG = 200;

// Whole-day key, stable across the process.
function dayKey(t = new Date()) {
  return t.toISOString().slice(0, 10);
}
const recordName = (day) => "usage-" + day;

function envMaxTokens() {
  const n = Number(process.env.DAILY_MAX_TOKENS);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

async function emptyDay(day) {
  return { day, apiCalls: 0, promptTokens: 0, completionTokens: 0, turns: 0, turnLog: [] };
}

// ── Recording ────────────────────────────────────────────────────────────────
// Called by the AI adapter for every provider call. Safe when the reply
// carries no usage block (some OpenAI-compatible endpoints omit it).
async function recordApiUsage({ model, promptTokens = 0, completionTokens = 0, latencyMs = 0, ok = true }) {
  const day = dayKey();
  try {
    await store.update(recordName(day), async (current) => {
      const rec = current || (await emptyDay(day));
      return {
        ...rec,
        apiCalls: rec.apiCalls + 1,
        promptTokens: rec.promptTokens + (Number(promptTokens) || 0),
        completionTokens: rec.completionTokens + (Number(completionTokens) || 0),
        expiresAt: Date.now() + 8 * 24 * 60 * 60 * 1000,
        model: typeof model === "string" ? model.slice(0, 60) : rec.model || "",
        lastLatencyMs: Number(latencyMs) || 0,
        lastOk: !!ok,
      };
    });
  } catch (e) {
    console.error("usage record failed:", e.message);
  }
  // Structured log line for developers; no user content.
  console.log(
    JSON.stringify({
      kind: "ai-call", model: model || "", promptTokens: Number(promptTokens) || 0,
      completionTokens: Number(completionTokens) || 0, latencyMs: Number(latencyMs) || 0, ok: !!ok,
    })
  );
}

// Called once per chat turn with what produced the reply.
async function logTurn({ origin, tasks = 0, latencyMs = 0, budgetLimited = false }) {
  const day = dayKey();
  try {
    await store.update(recordName(day), async (current) => {
      const rec = current || (await emptyDay(day));
      return {
        ...rec,
        turns: rec.turns + 1,
        turnLog: [...(rec.turnLog || []), { origin, tasks, latencyMs, budgetLimited, ts: new Date().toISOString() }].slice(-MAX_TURN_LOG),
        expiresAt: Date.now() + 8 * 24 * 60 * 60 * 1000,
      };
    });
  } catch (e) {
    console.error("usage turn log failed:", e.message);
  }
}

// ── Reading ──────────────────────────────────────────────────────────────────
async function today() {
  const day = dayKey();
  const rec = await store.read(recordName(day));
  return {
    day,
    apiCalls: (rec && rec.apiCalls) || 0,
    promptTokens: (rec && rec.promptTokens) || 0,
    completionTokens: (rec && rec.completionTokens) || 0,
    turns: (rec && rec.turns) || 0,
    budgetTokens: envMaxTokens(),
  };
}

// True when the daily token budget is exhausted (unlimited when unset).
async function overBudget() {
  const max = envMaxTokens();
  if (!max) return false;
  const t = await today();
  return t.promptTokens + t.completionTokens >= max;
}

module.exports = { recordApiUsage, logTurn, today, overBudget, dayKey };
