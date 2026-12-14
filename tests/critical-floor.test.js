// Critical-session floor: once a session reaches Critical (pre-check or AI), no later
// reply may lower it, the call-for-help line stays first, a pending-call answer ("not
// yet") keeps the emergency standing, and every follow-up carries the full conversation.
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

// Keep test records out of the real store.
process.env.STORE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "sg-critfloor-"));

const { runAgent } = require("../server/agent");

const AI_ENV = ["AI_API_KEY", "AI_MODEL", "AI_BASE_URL", "AI_TIMEOUT_MS"];
let server;
let calls = 0;
let lastUser = "";
const saved = {};

// The mock model always answers Moderate with a plan that has no call-for-help line:
// exactly the regression that lowered a Critical session to Moderate.
const AI_REPLY = {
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
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(AI_REPLY) } }] }));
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

// Rule 1: a Critical session is never lowered by an AI reply (previousUrgency carries it).
test("AI Moderate cannot lower a session that is already Critical", async () => {
  calls = 0;
  const r = await run("How do I keep him warm while we wait?", "general", {
    previousUrgency: "Critical",
    history: CRITICAL_HISTORY,
  });
  assert.equal(r.origin, "ai");
  assert.equal(r.urgency, "Critical", "the floor must keep Critical");
  assert.match(String(r.changes[0]), /Urgency unchanged: Critical/, "the change line must not narrate a downgrade");
  assert.equal(calls, 1);
});

// Rule 1 (browser history path): the assistant digest alone marks the session Critical.
test("a Critical assistant digest in the history alone holds the floor", async () => {
  const r = await run("He seems calmer now", "general", { history: CRITICAL_HISTORY });
  assert.equal(r.origin, "ai");
  assert.equal(r.urgency, "Critical");
});

// Rule 1 in Apocalypse Mode: the floor holds and the fiction label stays.
test("Apocalypse Mode: the floor holds and the reply is still labelled fiction", async () => {
  const r = await run("The horde moved on, what now?", "apocalypse", {
    previousUrgency: "Critical",
    history: CRITICAL_HISTORY,
  });
  assert.equal(r.urgency, "Critical");
  assert.match(r.assessment, /\[Fictional Apocalypse Mode scenario\]/);
});

// Rule 1 reset: a new session reassesses freely, including a Moderate AI answer.
test("a fresh session is not floored: Moderate passes through with its own plan", async () => {
  calls = 0;
  const r = await run("How do I purify river water?");
  assert.equal(r.origin, "ai");
  assert.equal(r.urgency, "Moderate");
  assert.deepEqual(r.plan.do, ["Mock step"]);
  assert.ok(!/^Call your local emergency number now/.test(r.plan.do[0] || ""));
  assert.equal(calls, 1);
});

// Rule 2: the call-for-help line is first in plan.do on every update while Critical.
test("while Critical, every reply keeps the call-now line first in plan.do", async () => {
  const cases = [
    { previousUrgency: "Critical", history: CRITICAL_HISTORY },
    { history: CRITICAL_HISTORY }, // history-only signal
    { previousUrgency: "Critical", history: [] }, // urgency-only signal
  ];
  for (const extra of cases) {
    const r = await run("He is shivering badly", "general", extra);
    assert.equal(r.urgency, "Critical");
    assert.match(r.plan.do[0], /^Call your local emergency number now/);
    assert.equal(new Set(r.plan.do).size, r.plan.do.length, "no duplicated call-now line");
  }
});

// Rule 3: pending-call answers never downgrade and make no AI call.
test("\"not yet\" style answers keep the emergency standing, with no AI call", async () => {
  for (const msg of ["not yet", "no", "haven't", "NOT yet", "we haven't called them", "no one has called"]) {
    calls = 0;
    const r = await run(msg, "general", { previousUrgency: "Critical", history: CRITICAL_HISTORY });
    assert.equal(r.origin, "safety-precheck", msg);
    assert.equal(r.urgency, "Critical", msg);
    assert.match(r.plan.do[0], /^Call your local emergency number now/, msg);
    assert.match(r.assessment, /ongoing|do not wait for this app/, msg);
    assert.equal(calls, 0, "no AI call for " + JSON.stringify(msg));
  }
});

// Rule 3 scope: the same words in a fresh session are just a normal message.
test("in a fresh session \"not yet\" goes to the AI, not to a safety reply", async () => {
  calls = 0;
  const r = await run("not yet");
  assert.equal(calls, 1);
  assert.equal(r.origin, "ai");
  assert.equal(r.urgency, "Moderate");
});

// Rule 1 on the fallback path (AI off): the floor holds there too.
test("with the AI off, the fallback cannot lower a Critical session either", async () => {
  const keep = process.env.AI_API_KEY;
  delete process.env.AI_API_KEY;
  try {
    const r = await run("The water is rising again", "general", {
      previousUrgency: "Critical",
      history: CRITICAL_HISTORY,
    });
    assert.equal(r.origin, "fallback");
    assert.equal(r.urgency, "Critical");
    assert.match(r.plan.do[0], /^Call your local emergency number now/);
  } finally {
    process.env.AI_API_KEY = keep;
  }
});

// Rule 4: a follow-up prompt carries the full earlier conversation: the emergency turn,
// the assistant's urgency, its plan steps and its open question.
const CONTEXT_SID = "1a2b3c4d-1111-4222-8333-445566778899";

test("a follow-up prompt carries the earlier emergency turn, plan and question", async () => {
  await runAgent({ message: "My friend isn't breathing", mode: "general", sessionId: CONTEXT_SID, history: [], inventory: [] });
  calls = 0;
  const r = await runAgent({
    message: "He is coughing blood now",
    mode: "general",
    sessionId: CONTEXT_SID,
    previousUrgency: "Critical",
    history: [],
    inventory: [],
  });
  assert.equal(calls, 1, "the follow-up must reach the AI");
  assert.match(lastUser, /Previous urgency: Critical/);
  assert.match(lastUser, /isn.t breathing/, "the earlier user turn must be in the prompt");
  assert.match(lastUser, /Current plan: Call your local emergency number now/, "the earlier plan steps must be in the prompt");
  assert.match(lastUser, /Open questions: Have you been able to contact local emergency services\?/, "the asked question must be in the prompt");
  assert.equal(r.urgency, "Critical", "the floor also applies across the situation record");
});
