// Per-session, per-mode situation memory: confirmed/user-reported facts with
// provenance, a compact rolling summary, and recent turns. Completely separate
// from the authoritative application records (appdata.js): situation state is
// AI reasoning context only and never feeds inventory, status or marker data.
//
// Storage: one JSON record per (sessionId, mode), written atomically by
// store.js, with a TTL (default 7 days) so old sessions expire.
//
// Fact provenance model:
//   value     what is believed
//   status    "user_reported" | "resolved" (superseded values keep history)
//   source    "user message"
//   key       stable topic (people, location, injury, threat:<id>, water, ...)
//   ts        when recorded
// Rules enforced here:
//   - Only user-stated facts are stored; hypotheticals ("what if...") never are.
//   - A newer fact for the same key supersedes the old value; history is kept.
//   - A resolution ("the shaking stopped") marks the matching threat resolved,
//     and resolved threats are not repeated as current.
//   - Records are mode-scoped: an apocalypse fact can never appear in a general
//     record, and nothing here is ever written to application records.

"use strict";

const { defaultStore } = require("./store");

const SESSION_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isValidSessionId = (id) => typeof id === "string" && SESSION_ID_RE.test(id);

const TTL_DAYS = Number(process.env.SITUATION_TTL_DAYS) > 0 ? Number(process.env.SITUATION_TTL_DAYS) : 7;
const TTL_MS = TTL_DAYS * 24 * 60 * 60 * 1000;

const MAX_FACTS = 50;
const MAX_TURNS = 12;
const MAX_SUMMARY_LINES = 12;

const store = defaultStore();
const recordName = (sessionId, mode) => "sit-" + sessionId.toLowerCase() + "-" + mode;

function emptyRecord(sessionId, mode) {
  return {
    sessionId,
    mode,
    facts: [],   // [{ id, key, value, status, source, ts, supersededAt? }]
    turns: [],   // [{ role, text, questions?, plan? }] recent turns, oldest first
    lines: [],   // one short line per turn, for the compact summary
    resolvedCritical: false, // set when the user marks the situation resolved
    createdAt: new Date().toISOString(),
  };
}

// ── Load / save ──────────────────────────────────────────────────────────────
async function load(sessionId, mode) {
  if (!isValidSessionId(sessionId)) throw new Error("invalid session id");
  if (mode !== "general" && mode !== "apocalypse") throw new Error("invalid mode");
  const raw = await store.read(recordName(sessionId, mode));
  if (!raw || !Array.isArray(raw.facts)) return emptyRecord(sessionId, mode);
  return {
    sessionId: raw.sessionId || sessionId,
    mode,
    facts: raw.facts.slice(-MAX_FACTS),
    turns: Array.isArray(raw.turns) ? raw.turns.slice(-MAX_TURNS) : [],
    lines: Array.isArray(raw.lines) ? raw.lines.slice(-MAX_SUMMARY_LINES) : [],
    resolvedCritical: !!raw.resolvedCritical,
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : new Date().toISOString(),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : "",
    expiresAt: Number(raw.expiresAt) || 0,
  };
}

async function save(record) {
  const next = {
    ...record,
    facts: record.facts.slice(-MAX_FACTS),
    turns: record.turns.slice(-MAX_TURNS),
    lines: record.lines.slice(-MAX_SUMMARY_LINES),
    updatedAt: new Date().toISOString(),
    expiresAt: Date.now() + TTL_MS,
  };
  await store.write(recordName(record.sessionId, record.mode), next);
  return next;
}

// ── Fact merge ───────────────────────────────────────────────────────────────
function newId() {
  return Math.random().toString(36).slice(2, 10);
}

// Adds or supersedes a fact. Existing active facts with the same key are kept
// in history with supersededAt; only the newest stays active.
function upsertFact(record, { key, value, status = "user_reported", note = "" }) {
  if (!key || !value) return record;
  const now = new Date().toISOString();
  const facts = record.facts.map((f) =>
    f.key === key && !f.supersededAt ? { ...f, supersededAt: now } : f
  );
  facts.push({ id: newId(), key, value, status, source: "user message", ts: now, note });
  return { ...record, facts: facts.slice(-MAX_FACTS) };
}

// Marks every active fact for a key resolved (kept in history, not current).
function resolveFact(record, key) {
  const now = new Date().toISOString();
  return {
    ...record,
    facts: record.facts.map((f) => (f.key === key && !f.supersededAt ? { ...f, resolvedAt: now } : f)),
  };
}

const activeFacts = (record) => record.facts.filter((f) => !f.supersededAt && !f.resolvedAt);

// ── Rule-based extraction (conservative, no LLM) ────────────────────────────
// Only clear user statements become facts. Hypotheticals never do.
const HYPOTHETICAL_RE = /^\s*(what if|suppose|hypothetically|imagine|if i had|if there were|let'?s say)\b/i;

const NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };

const RULES = [
  { key: "people", re: /\b(?:i'?m|i am)\s+(?:all\s+)?alone\b|\bby myself\b|\bno\s?one\s+(?:else\s+)?(?:is\s+)?with me\b/i, value: "alone" },
  { key: "people", re: /\b(?:with|and)\s+(the\s+)?(\d+|one|two|three|four|five|six|seven|eight)\s+(?:other\s+)?(?:survivors?|people|persons?|adults?|family members?)\b/i, value: null }, // count in match
  { key: "location", re: /\b(?:i'?m|i am|we'?re|we are)\b[^.]{0,30}?\b(?:inside|in|on|at)\s+(?:a|an|the|my)\s+([a-z][a-z ]{2,28}?)(?=[.,;!?]|\s+(?:and|but|because|with)\b|$)/i, value: null },
  { key: "injury", re: /\b(?:someone|i|he|she|my friend|we)\b[^.]*\b(bleeding|broken (?:arm|leg|ankle|rib)|burn(?:ed)?|snakebite|bitten by a snake|unconscious|not breathing|sprained|deep cut|hypothermi\w*|heat ?stroke|heart attack)\b/i, value: null },
  { key: "water", re: /\b(?:i'?ve |i have |we'?re )?(?:run )?out of (?:drinking )?water\b|\bno (?:clean )?water (?:left|at all)\b/i, value: "none" },
  { key: "water", re: /\bfound (?:a |some )?(?:clean )?water\b|\bhave (?:plenty of )?(?:clean )?water\b/i, value: "available" },
  { key: "food", re: /\b(?:run )?out of food\b|\bno food (?:left|at all)\b|\brunning low on food\b/i, value: "scarce" },
  { key: "mobility", re: /\b(?:i'?m |we'?re |my leg is )?trapped\b|\bcan'?t get out\b|\bexit is blocked\b|\bno way (?:out|to escape)\b/i, value: "trapped" },
];

const THREATS = [
  { id: "earthquake", re: /\b(earthquake|quake|tremor|aftershock)\b/i },
  { id: "flood", re: /\b(flood|flooding|flash flood|rising water)\b/i },
  { id: "fire", re: /\b(on fire|house fire|building fire|fire (?:is|has) (?:spreading|broken out)|there'?s a fire)\b/i },
  { id: "storm", re: /\b(storm|hurricane|typhoon|blizzard)\b/i },
  { id: "infected", re: /\b(zombies?|infected|outbreak|horde)\b/i },
  { id: "hostiles", re: /\b(looters?|hostile survivors?|attackers?|someone is shooting|gunshots?)\b/i },
];

const RESOLUTIONS = [
  { threat: "earthquake", re: /\b(?:shaking|tremor|quake) (?:has )?stopped\b|\baftershocks? (?:are )?over\b/i },
  { threat: "flood", re: /\b(?:water|flood) (?:has )?(?:receded|gone down|drained)\b/i },
  { threat: "fire", re: /\bfire (?:is )?out\b|\bput out the fire\b/i },
  { threat: "storm", re: /\bstorm (?:has )?passed\b/i },
  { threat: "infected", re: /\b(?:they'?re|zombies? (?:are )|infected (?:are )?)gone\b|\bno (?:more )?(?:zombies?|infected)\b/i },
  { threat: "hostiles", re: /\b(?:they'?re |the )?(?:looters?|attackers?) (?:are )?(?:gone|left)\b/i },
  { key: "mobility", re: /\b(?:i|we) (?:escaped|got out|am|are) (?:now )?out\b|\bexit is (?:now )?(?:clear|open|unblocked)\b|\bfound a way out\b/i },
  { key: "people", re: /\b(?:i'?m|i am)\s+(?:not |no longer )alone\b|\b(?:others|more people)\s+(?:are|joined)\s+with me\b/i },
];

// Extracts fact candidates from one user message. Returns { facts: [...], threats: [...], resolves: [...] }.
function extract(message, mode) {
  const text = String(message || "");
  const out = { facts: [], threats: [], resolves: [] };
  if (!text.trim()) return out;
  if (HYPOTHETICAL_RE.test(text)) return out; // hypothetical: nothing is stored

  for (const rule of RULES) {
    const m = text.match(rule.re);
    if (!m) continue;
    let value = rule.value;
    if (value === null) {
      if (rule.key === "people") {
        const n = m[2] && (NUM_WORDS[m[2].toLowerCase()] || parseInt(m[2], 10));
        value = "with " + (n || 1) + " others";
      } else {
        value = (m[1] || m[0]).trim();
      }
    }
    if (value) out.facts.push({ key: rule.key, value: String(value).slice(0, 120) });
  }

  for (const t of THREATS) {
    if (t.re.test(text)) {
      out.threats.push(t.id);
      // Fictional threats are simulation facts, only in apocalypse records.
      if (t.id === "infected") out.facts.push({ key: "threat:infected", value: "reported in the fictional scenario", status: mode === "apocalypse" ? "simulated" : "user_reported" });
      else out.facts.push({ key: "threat:" + t.id, value: "reported by the user" });
    }
  }

  for (const r of RESOLUTIONS) {
    if (r.re.test(text)) {
      if (r.threat) out.resolves.push("threat:" + r.threat);
      if (r.key) out.resolves.push(r.key);
    }
  }
  return out;
}

// ── Turn application ─────────────────────────────────────────────────────────
// Records the user message + reply digest, merges extracted facts, applies
// resolutions. The assistant turn also carries the reply's open questions and
// plan steps as structured fields, so later turns read them without parsing
// the digest string. Returns the updated record.
function applyTurn(record, { message, replyDigest, mode, questions = [], planDo = [] }) {
  let next = { ...record, turns: [...record.turns, { role: "user", text: String(message || "").slice(0, 2000) }] };
  if (replyDigest) {
    next.turns.push({
      role: "assistant",
      text: String(replyDigest).slice(0, 400),
      questions: (Array.isArray(questions) ? questions : []).slice(0, 3).map((q) => String(q).slice(0, 200)),
      plan: (Array.isArray(planDo) ? planDo : []).slice(0, 8).map((s) => String(s).slice(0, 200)),
    });
  }
  next.turns = next.turns.slice(-MAX_TURNS);

  const line = String(message || "").replace(/\s+/g, " ").trim().slice(0, 120);
  next = { ...next, lines: [...next.lines, line].slice(-MAX_SUMMARY_LINES) };

  const ex = extract(message, mode);
  for (const f of ex.facts) next = upsertFact(next, f);
  for (const key of ex.resolves) next = resolveFact(next, key);

  return next;
}

// ── Prompt context ───────────────────────────────────────────────────────────
// A compact, bounded block: active facts, then the rolling summary, then the
// most recent turns verbatim (for natural follow-ups).
function contextFor(record) {
  const facts = activeFacts(record);
  const parts = [];
  if (facts.length) {
    parts.push(
      "Known situation facts (from earlier in this conversation; treat as current unless the newest message changes them):\n" +
        facts.map((f) => "- " + f.key + ": " + f.value + " (" + f.status + ", " + f.ts.slice(0, 10) + ")").join("\n")
    );
  }
  if (record.lines.length > 1) {
    parts.push("Earlier in this session:\n" + record.lines.slice(0, -1).map((l) => "- " + l).join("\n"));
  }
  return parts.join("\n\n");
}

// Recent turns for the AI prompt. Server-side memory replaces the browser's
// copy when present; the browser's history is the fallback. The full stored
// conversation is sent, so a follow-up turn sees every earlier exchange.
function recentTurns(record) {
  return record.turns.slice(-MAX_TURNS).map((t) => ({ role: t.role, text: t.text }));
}

// Open questions and plan steps of the most recent assistant reply, as stored
// structured fields. Returns null when the newest assistant turn predates the
// structured fields (legacy digest-only session) or when there is none.
function lastReplyFields(record) {
  if (!record || !Array.isArray(record.turns)) return null;
  for (let i = record.turns.length - 1; i >= 0; i--) {
    const t = record.turns[i];
    if (t && t.role === "assistant") {
      if (!Array.isArray(t.questions)) return null; // legacy digest-only turn
      return {
        questions: t.questions.slice(0, 3),
        plan: Array.isArray(t.plan) ? t.plan.slice(0, 8) : [],
      };
    }
  }
  return null;
}

module.exports = {
  isValidSessionId,
  load,
  save,
  applyTurn,
  contextFor,
  recentTurns,
  lastReplyFields,
  activeFacts,
  extract,
  upsertFact,
  resolveFact,
  TTL_DAYS,
  _recordName: recordName,
};
