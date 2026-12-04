// Usage tracking, budget limits and graceful degradation. The mock AI
// reports token usage; the budget gate must skip the LLM and still answer.
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const STORE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "sg-usage-"));
process.env.STORE_DIR = STORE_DIR;

const usage = require("../server/usage");
const ai = require("../server/ai");

const REPLY = { urgency: "Moderate", urgencyReason: "mock", assessment: "Mock.", threats: [], questions: [], changes: [], plan: { do: ["Step"], next: [], prepare: [], avoid: [] } };

function mockAi(usageBlock) {
  return http.createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({
        choices: [{ message: { content: JSON.stringify(REPLY) } }],
        ...(usageBlock ? { usage: usageBlock } : {}),
      }));
    });
  });
}

const start = (s) => new Promise((r) => s.listen(0, "127.0.0.1", r));

test("a provider call with a usage block is recorded", async (t) => {
  const server = mockAi({ prompt_tokens: 120, completion_tokens: 30 });
  await start(server);
  t.after(() => server.close());

  const saved = {};
  for (const k of ["AI_API_KEY", "AI_MODEL", "AI_BASE_URL"]) { saved[k] = process.env[k]; process.env[k] = undefined; }
  t.after(() => { for (const k of Object.keys(saved)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });
  process.env.AI_API_KEY = "k";
  process.env.AI_MODEL = "mock-usage";
  process.env.AI_BASE_URL = "http://127.0.0.1:" + server.address().port;
  delete process.env.DAILY_MAX_TOKENS;

  const before = await usage.today();
  const out = await ai.complete({ system: "s", user: "u" });
  assert.equal(out.usage.promptTokens, 120);
  assert.equal(out.usage.completionTokens, 30);

  // The record is written asynchronously; give it a moment.
  await new Promise((r) => setTimeout(r, 150));
  const after = await usage.today();
  assert.equal(after.apiCalls, before.apiCalls + 1);
  assert.equal(after.promptTokens, before.promptTokens + 120);
  assert.equal(after.completionTokens, before.completionTokens + 30);
});

test("overBudget is false without a limit and true after the tokens pile up", async () => {
  delete process.env.DAILY_MAX_TOKENS;
  assert.equal(await usage.overBudget(), false);

  const before = await usage.today();
  process.env.DAILY_MAX_TOKENS = String(before.promptTokens + before.completionTokens + 100);
  assert.equal(await usage.overBudget(), false);
  process.env.DAILY_MAX_TOKENS = String(before.promptTokens + before.completionTokens - 10);
  assert.equal(await usage.overBudget(), true);
  delete process.env.DAILY_MAX_TOKENS;
});

test("a budget-exhausted turn skips the AI and returns labelled fallback", async (t) => {
  const server = mockAi();
  await start(server);
  t.after(() => server.close());
  const saved = {};
  for (const k of ["AI_API_KEY", "AI_MODEL", "AI_BASE_URL", "DAILY_MAX_TOKENS"]) { saved[k] = process.env[k]; process.env[k] = undefined; }
  t.after(() => { for (const k of Object.keys(saved)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });
  process.env.AI_API_KEY = "k";
  process.env.AI_MODEL = "mock";
  process.env.AI_BASE_URL = "http://127.0.0.1:" + server.address().port;

  const { runAgent } = require("../server/agent");
  const todayNow = await usage.today();
  process.env.DAILY_MAX_TOKENS = String(todayNow.promptTokens + todayNow.completionTokens - 5);

  const r = await runAgent({ message: "There is flooding near my house", mode: "general", history: [] });
  assert.equal(r.origin, "fallback");
  assert.match(r.assessment, /budget reached/);
  assert.equal(r.urgency, "High"); // essential guidance still present
  delete process.env.DAILY_MAX_TOKENS;
});

test("budget degradation never disables safety replies", async (t) => {
  const server = mockAi();
  await start(server);
  t.after(() => server.close());
  process.env.AI_BASE_URL = "http://127.0.0.1:" + server.address().port;
  process.env.AI_API_KEY = "k";
  process.env.AI_MODEL = "mock";
  const todayNow = await usage.today();
  process.env.DAILY_MAX_TOKENS = "1";

  const { runAgent } = require("../server/agent");
  const r = await runAgent({ message: "My friend isn't breathing", mode: "general", history: [] });
  assert.equal(r.origin, "safety-precheck");
  assert.equal(r.urgency, "Critical");
  assert.ok(!/budget/.test(r.assessment));
  delete process.env.DAILY_MAX_TOKENS;
});

test("the usage endpoint reports aggregates", async (t) => {
  const { createApp } = require("../server/app");
  delete process.env.AI_API_KEY;
  const server = createApp({ limits: { perClientMax: 1000, globalMax: 1000, windowMs: 60000 } }).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  t.after(() => server.close());
  const res = await fetch("http://127.0.0.1:" + server.address().port + "/api/usage");
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(typeof body.apiCalls === "number");
  assert.ok(typeof body.promptTokens === "number");
  assert.ok("budgetTokens" in body);
  // No message content anywhere in the aggregate.
  assert.ok(!JSON.stringify(body).includes("flooding"));
});
