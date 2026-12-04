// Supervisor: content-based routing (never round-robin), bounded parallel
// specialists, deterministic composition, honest partial-failure handling.
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const STORE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "sg-sup-"));
process.env.STORE_DIR = STORE_DIR;

const { classify, compose } = require("../server/supervisor");

// ── Routing classification ─────────────────────────────────────────────────────
test("routing: medical-only, planning-only, both, neither", () => {
  assert.deepEqual(classify("How do I treat a burn?"), { medical: true, planning: false, priority: "high" });
  assert.deepEqual(classify("What should we do tonight?"), { medical: false, planning: true, priority: "normal" });
  const both = classify("I burned my hand and we need a plan to get out of the building");
  assert.equal(both.medical, true);
  assert.equal(both.planning, true);
  assert.equal(both.priority, "high");
  assert.deepEqual(classify("hello there"), { medical: false, planning: false, priority: "low" });
});

test("routing is content-based: no keywords means no specialists", () => {
  const c = classify("Thanks, that helped");
  assert.equal(c.medical || c.planning, false);
});

// ── Composition ───────────────────────────────────────────────────────────────
const reply = (over) => ({
  urgency: "Moderate", urgencyReason: "r", assessment: "a", threats: ["t1"], questions: ["q1"],
  changes: [], plan: { do: ["d1"], next: [], prepare: [], avoid: ["a1"] }, sources: [], origin: "ai", mode: "general",
  ...over,
});

test("compose merges two specialists: highest urgency wins, lists merge and de-duplicate", () => {
  const merged = compose(
    [reply({ urgency: "High", assessment: "Handle the burn." }), reply({ urgency: "Moderate", assessment: "Stay warm." })],
    ["Medical information", "Survival planning"],
    "general"
  );
  assert.equal(merged.urgency, "High");
  assert.match(merged.assessment, /\[Medical information\] Handle the burn\./);
  assert.match(merged.assessment, /\[Survival planning\] Stay warm\./);
  assert.equal(merged.plan.do.length, 1); // d1 from both, de-duplicated
  assert.deepEqual(merged.threats, ["t1"]);
});

test("compose with one reply returns it unchanged", () => {
  const merged = compose([reply({ urgency: "Low" })], [null], "general");
  assert.equal(merged.urgency, "Low");
  assert.equal(merged.assessment, "a");
});

// ── Orchestration with a mock AI ─────────────────────────────────────────────
delete process.env.AI_API_KEY;
delete process.env.AI_MODEL;
const { orchestrate } = require("../server/supervisor");

const seen = [];
let replyFn = () => reply({});

function mockServer() {
  return http.createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      let system = "";
      let user = "";
      try {
        const parsed = JSON.parse(body);
        system = parsed.messages[0].content;
        user = parsed.messages[1].content;
      } catch (_) { /* ignore */ }
      seen.push({ system, user });
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(replyFn(system)) } }] }));
    });
  });
}

const ctxFor = (message) => ({
  message,
  mode: "general",
  previousUrgency: null,
  history: [],
  situation: null,
  topics: [],
  sufficient: false,
  inventory: [],
});

test("both intents: two specialists run in parallel with their own prompts", async (t) => {
  const server = mockServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  const saved = {};
  for (const k of ["AI_API_KEY", "AI_MODEL", "AI_BASE_URL"]) { saved[k] = process.env[k]; process.env[k] = undefined; }
  t.after(() => { for (const k of Object.keys(saved)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });
  process.env.AI_API_KEY = "k";
  process.env.AI_MODEL = "m";
  process.env.AI_BASE_URL = "http://127.0.0.1:" + server.address().port;

  seen.length = 0;
  replyFn = (system) =>
    /Medical Information specialist/.test(system)
      ? reply({ assessment: "Cool the burn with water.", urgency: "Moderate" })
      : reply({ assessment: "Move to a warm room and ration supplies.", urgency: "High" });

  const out = await orchestrate(ctxFor("I burned my hand and we need a plan to survive the night"));
  assert.equal(seen.length, 2, "exactly two AI calls, bounded");
  assert.ok(seen.some((s) => /Medical Information specialist/.test(s.system)));
  assert.ok(seen.some((s) => /Survival & Planning specialist/.test(s.system)));
  assert.equal(out.urgency, "High");
  assert.match(out.assessment, /Cool the burn with water\./);
  assert.match(out.assessment, /Move to a warm room/);
});

test("medical-only: one call, medical prompt", async (t) => {
  const server = mockServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  process.env.AI_BASE_URL = "http://127.0.0.1:" + server.address().port;
  process.env.AI_API_KEY = "k";
  process.env.AI_MODEL = "m";
  seen.length = 0;
  const out = await orchestrate(ctxFor("How do I treat a burn?"));
  assert.equal(seen.length, 1);
  assert.match(seen[0].system, /Medical Information specialist/);
  assert.equal(out.origin, "ai");
});

test("planning-only: one call, survival prompt", async (t) => {
  const server = mockServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  process.env.AI_BASE_URL = "http://127.0.0.1:" + server.address().port;
  seen.length = 0;
  await orchestrate(ctxFor("What should we do tonight?"));
  assert.equal(seen.length, 1);
  assert.match(seen[0].system, /Survival & Planning specialist/);
});

test("no intent: one general call", async (t) => {
  const server = mockServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  process.env.AI_BASE_URL = "http://127.0.0.1:" + server.address().port;
  seen.length = 0;
  replyFn = () => reply({}); // reset any fixture from an earlier test
  const out = await orchestrate(ctxFor("hello there"));
  assert.equal(seen.length, 1);
  assert.ok(!/specialist/.test(seen[0].system));
  assert.equal(out.urgency, "Moderate");
});

test("one specialist failing is disclosed, not hidden", async (t) => {
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      const system = (() => { try { return JSON.parse(body).messages[0].content; } catch (_) { return ""; } })();
      res.setHeader("Content-Type", "application/json");
      // The medical specialist returns garbage; the survival one works.
      const ok = !/Medical Information specialist/.test(system);
      res.end(JSON.stringify({
        choices: [{ message: { content: ok ? JSON.stringify(reply({ assessment: "Plan B." })) : "not json" } }],
      }));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  process.env.AI_BASE_URL = "http://127.0.0.1:" + server.address().port;
  const out = await orchestrate(ctxFor("I burned my hand and we need a plan to survive the night"));
  assert.match(out.assessment, /Plan B\./);
  assert.match(out.assessment, /could not be assessed just now/);
});

test("both specialists failing returns null for the fallback", async (t) => {
  const server = http.createServer((req, res) => {
    res.end(JSON.stringify({ choices: [{ message: { content: "garbage" } }] }));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  process.env.AI_BASE_URL = "http://127.0.0.1:" + server.address().port;
  const out = await orchestrate(ctxFor("I burned my hand and we need a plan"));
  assert.equal(out, null);
});
