// Follow-ups to the Critical-session floor: the pending-call branch answers only the
// emergency-services question (English, Roman Urdu, Urdu), the "Situation resolved" marker
// is the only thing that clears the floor, follow-up context travels as structured fields,
// and AI medical steps must be grounded in a retrieved, sourced passage.
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

// Keep test records out of the real store.
process.env.STORE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "sg-followup-"));

const { runAgent } = require("../server/agent");

const AI_ENV = ["AI_API_KEY", "AI_MODEL", "AI_BASE_URL", "AI_TIMEOUT_MS"];
let server;
let calls = 0;
let lastUser = "";
const saved = {};

// Mutable so the grounding tests can supply their own plan steps.
let aiReply = {
  urgency: "Moderate",
  urgencyReason: "mock",
  assessment: "Mock AI assessment.",
  threats: [],
  questions: [],
  changes: [],
  plan: { do: ["Mock step"], next: [], prepare: [], avoid: [] },
};

test.before(async () => {
  server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      calls += 1;
      try {
        lastUser = JSON.parse(body).messages[1].content;
      } catch (_) {
        lastUser = "";
      }
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(aiReply) } }] }));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  for (const k of AI_ENV) saved[k] = process.env[k];
  process.env.AI_API_KEY = "test-key-not-real";
  process.env.AI_MODEL = "mock-model";
  process.env.AI_BASE_URL = "http://127.0.0.1:" + server.address().port;
});

test.after(() => {
  server.close();
  for (const k of AI_ENV) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

const run = (message, mode = "general", extra = {}) =>
  runAgent({ message, mode, inventory: [], history: [], ...extra });

const CRITICAL_HISTORY = [
  { role: "user", text: "My friend isn't breathing" },
  { role: "assistant", text: "Critical. This looks like a real emergency. Actions: Call your local emergency number now (Rescue 1122, Punjab, Pakistan), or ask someone nearby to." },
];
const EMERGENCY_Q = "Have you been able to contact local emergency services?";
const BREATHING_Q = "Are they breathing?";
const GROUNDED_STEP = "Cover the wound with sterile gauze or a clean cloth and press firmly with your hand.";

const withAiPlan = (doSteps) => {
  const keep = aiReply;
  aiReply = { ...keep, plan: { ...keep.plan, do: doSteps } };
  return () => {
    aiReply = keep;
  };
};

// ── Rule: the pending-call branch answers only the emergency-services question ──
test("\"no\" answering a non-emergency question goes to the normal flow", async () => {
  calls = 0;
  const r = await run("no", "general", {
    previousUrgency: "Critical",
    history: CRITICAL_HISTORY,
    openQuestions: [BREATHING_Q],
  });
  assert.equal(calls, 1, "the message must reach the AI");
  assert.equal(r.origin, "ai");
  assert.equal(r.urgency, "Critical", "the session floor itself still holds");
  assert.match(r.plan.do[0], /^Call your local emergency number now/);
});

for (const msg of ["no", "not yet", "abhi nahi", "nahi", "\u0646\u06C1\u06CC\u06BA", "\u0627\u0628\u06BE\u06CC \u0646\u06C1\u06CC\u06BA"]) {
  test("pending answer keeps the emergency standing (no AI call): " + JSON.stringify(msg), async () => {
    calls = 0;
    const r = await run(msg, "general", {
      previousUrgency: "Critical",
      history: CRITICAL_HISTORY,
      openQuestions: [EMERGENCY_Q],
    });
    assert.equal(calls, 0);
    assert.equal(r.origin, "safety-precheck");
    assert.equal(r.urgency, "Critical");
    assert.match(r.plan.do[0], /^Call your local emergency number now/);
    assert.match(r.assessment, /ongoing|do not wait for this app/);
  });
}

test("a legacy session with no structured question still gets the pending-call branch", async () => {
  calls = 0;
  const r = await run("no", "general", { previousUrgency: "Critical", history: CRITICAL_HISTORY });
  assert.equal(calls, 0);
  assert.equal(r.origin, "safety-precheck");
  assert.equal(r.urgency, "Critical");
});

// ── Rule: only the resolve marker clears the floor ────────────────────────────
test("the resolve marker clears the floor and the reply says so", async () => {
  calls = 0;
  const r = await run("The danger has passed and everyone is safe now", "general", {
    previousUrgency: "Critical",
    history: CRITICAL_HISTORY,
    openQuestions: [EMERGENCY_Q],
    criticalResolved: true,
  });
  assert.equal(calls, 1);
  assert.equal(r.origin, "ai");
  assert.equal(r.urgency, "Moderate", "the AI level is allowed to stand once resolved");
  assert.match(String(r.changes[0]), /marked this situation resolved/, "the reply must state the floor was cleared");
});

test("the same message WITHOUT the marker does not clear the floor", async () => {
  const r = await run("The danger has passed and everyone is safe now", "general", {
    previousUrgency: "Critical",
    history: CRITICAL_HISTORY,
    openQuestions: [EMERGENCY_Q],
  });
  assert.equal(r.urgency, "Critical");
  assert.match(r.plan.do[0], /^Call your local emergency number now/);
});

const SID_FLOOR = "2b2b2b2b-1212-4343-8787-abcdefabcdef";
const SID_RESOLVED = "3c3c3c3c-1212-4343-8787-abcdefabcdef";

test("the situation record floors a follow-up and structured context reaches the prompt", async () => {
  await runAgent({ message: "My friend isn't breathing", mode: "general", sessionId: SID_FLOOR, history: [], inventory: [] });
  calls = 0;
  const r = await runAgent({
    message: "What should we do about our supplies now?",
    mode: "general",
    sessionId: SID_FLOOR,
    previousUrgency: "Critical",
    history: [],
    inventory: [],
  });
  assert.equal(calls, 1);
  assert.equal(r.urgency, "Critical", "the server-side record keeps the floor");
  assert.match(lastUser, /Previous urgency: Critical/);
  assert.match(lastUser, /Open questions from the last reply:/, "the open questions travel as their own prompt field");
  assert.match(lastUser, /Have you been able to contact local emergency services\?/);
  assert.match(lastUser, /Current plan steps:/, "the plan steps travel as their own prompt field");
});

test("the resolve marker clears the server-side floor and it stays cleared", async () => {
  await runAgent({ message: "My friend isn't breathing", mode: "general", sessionId: SID_RESOLVED, history: [], inventory: [] });
  const resolved = await runAgent({
    message: "The situation is resolved: everyone is safe",
    mode: "general",
    sessionId: SID_RESOLVED,
    previousUrgency: "Critical",
    history: [],
    inventory: [],
    criticalResolved: true,
  });
  assert.equal(resolved.urgency, "Moderate");
  const later = await runAgent({
    message: "What should we plan for tonight?",
    mode: "general",
    sessionId: SID_RESOLVED,
    previousUrgency: "Moderate",
    history: [],
    inventory: [],
  });
  assert.equal(later.urgency, "Moderate", "a later turn without the marker stays unfloored");
});

// ── Rule: AI medical steps must be grounded in a retrieved, sourced passage ────
test("a grounded medical step is kept and carries its source", async () => {
  const restore = withAiPlan([
    GROUNDED_STEP,
    "Give the person 500 mg of paracetamol for the pain.",
  ]);
  try {
    const r = await run("He has a deep wound on his arm and I need first aid", "general");
    assert.equal(r.origin, "ai");
    assert.ok(r.plan.do.includes(GROUNDED_STEP), "the passage-backed step must stay");
    assert.ok(!r.plan.do.join(" ").includes("paracetamol"), "the unsupported dosing step must be dropped");
    assert.match(r.assessment, /left out because no reviewed passage supported them/);
    assert.ok(Array.isArray(r.sources) && r.sources.length > 0, "the kept medical step must show a source");
    assert.ok(r.sources.some((s) => /Stop the Bleed|Mayo Clinic/.test(s.title + " " + s.org)));
  } finally {
    restore();
  }
});

test("with nothing retrieved the reply says so, keeps the call line first and uses the reviewed protocol", async () => {
  const restore = withAiPlan([
    "Immobilize the arm with a improvised splint.",
    "Take two tablets of ibuprofen every four hours.",
    "Move to a warm room and keep everyone together.",
  ]);
  try {
    const r = await run("What should we do tonight?", "general");
    assert.equal(r.origin, "ai");
    assert.match(r.assessment, /No reviewed medical passage matched this message/);
    assert.match(r.plan.do[0], /^Call your local emergency number now/);
    assert.ok(r.plan.do.some((s) => /Keep the person still, warm and calm/.test(s)), "the reviewed protocol steps stand in");
    assert.ok(r.plan.do.some((s) => /warm room/.test(s)), "a non-medical step is still kept");
    assert.ok(!r.plan.do.join(" ").includes("ibuprofen"), "no ungrounded medical step survives");
    assert.deepEqual(r.sources, []);
  } finally {
    restore();
  }
});

test("an ungrounded medical step is dropped even when a topic was retrieved", async () => {
  const restore = withAiPlan(["Give the person 500 mg of paracetamol for the pain."]);
  try {
    const r = await run("He has a deep wound on his arm and I need first aid", "general");
    assert.ok(!r.plan.do.join(" ").includes("paracetamol"));
    assert.match(r.assessment, /No reviewed medical passage matched this message/);
    assert.match(r.plan.do[0], /^Call your local emergency number now/);
  } finally {
    restore();
  }
});
