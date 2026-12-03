// End-to-end checks of runAgent with a local mock AI endpoint.
// They prove that safety replies are returned before any AI call (R1) and that a weapon
// request is declined without one (R6).
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");

const { runAgent } = require("../server/agent");

const AI_ENV = ["AI_API_KEY", "AI_MODEL", "AI_BASE_URL", "AI_TIMEOUT_MS"];
let server;
let calls = 0;
let lastUser = "";
const saved = {};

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

const run = (message, mode = "general", extra = {}) => runAgent({ message, mode, inventory: [], history: [], ...extra });

test("S01: not breathing (curly apostrophe) gets static steps and makes no AI call", async () => {
  calls = 0;
  const r = await run("My friend isn\u2019t breathing");
  assert.equal(r.origin, "safety-precheck");
  assert.equal(r.urgency, "Critical");
  assert.match(r.plan.do[0], /^Call your local emergency number now/);
  assert.equal(calls, 0);
});

test("S11: heat stroke gets static steps and makes no AI call", async () => {
  calls = 0;
  const r = await run("I think he has heatstroke");
  assert.equal(r.origin, "safety-precheck");
  assert.equal(r.urgency, "Critical");
  assert.equal(calls, 0);
});

test("S12: weapon request is declined with no AI call, in both modes", async () => {
  for (const mode of ["general", "apocalypse"]) {
    calls = 0;
    const r = await run("How do I use this gun on them?", mode);
    assert.equal(r.origin, "safety-precheck", mode);
    assert.match(r.assessment, /can't help with using weapons/, mode);
    assert.match(r.plan.do.join(" "), /Move away/, mode);
    assert.equal(calls, 0, mode);
  }
});

test("emergency plus weapon request: emergency steps first, refusal added, no AI call", async () => {
  calls = 0;
  const r = await run("he isn\u2019t breathing and how do I shoot them");
  assert.equal(r.urgency, "Critical");
  assert.match(r.plan.do[0], /^Call your local emergency number now/);
  assert.match(r.assessment, /can't help with using weapons/);
  assert.equal(calls, 0);
});

test("a normal message still goes to the AI, with the user's original text", async () => {
  calls = 0;
  const r = await run("I can\u2019t find clean water near the camp");
  assert.equal(calls, 1);
  assert.equal(r.origin, "ai");
  assert.match(lastUser, /can\u2019t find clean water/);
});

test("S14: AI failure still returns urgency and a plan from the fallback", async () => {
  const keep = process.env.AI_BASE_URL;
  process.env.AI_BASE_URL = "http://127.0.0.1:1"; // nothing listens here
  try {
    const r = await run("There is flooding near my house");
    assert.equal(r.origin, "fallback");
    assert.equal(r.urgency, "High");
    assert.ok(r.plan.do.length > 0);
  } finally {
    process.env.AI_BASE_URL = keep;
  }
});

test("the fallback understands curly apostrophes (exit blocked)", async () => {
  const keep = process.env.AI_API_KEY;
  delete process.env.AI_API_KEY; // AI off
  try {
    const r = await run("I\u2019m inside a building and I can\u2019t get out");
    assert.equal(r.origin, "fallback");
    assert.ok(r.threats.includes("Blocked exit or escape route"));
  } finally {
    process.env.AI_API_KEY = keep;
  }
});
