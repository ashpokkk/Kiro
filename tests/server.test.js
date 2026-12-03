// HTTP checks of the chat endpoint: input limits and rate limiting.
// The AI is switched off, so no request leaves this machine.
const test = require("node:test");
const assert = require("node:assert/strict");

delete process.env.AI_API_KEY;
delete process.env.AI_MODEL;

const { createApp } = require("../server/app");

const servers = [];
async function start(options) {
  const server = createApp(options).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  servers.push(server);
  return "http://127.0.0.1:" + server.address().port;
}
test.after(() => servers.forEach((s) => s.close()));

const chat = (base, body, headers = {}) =>
  fetch(base + "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const ok = { message: "There is flooding near my house", mode: "general" };
const roomy = { limits: { perClientMax: 1000, globalMax: 1000, windowMs: 60000 } };

test("health check answers", async () => {
  const base = await start(roomy);
  const r = await fetch(base + "/api/health");
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true });
});

test("a normal request gets a fallback reply", async () => {
  const base = await start(roomy);
  const r = await chat(base, ok);
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.origin, "fallback");
  assert.equal(body.urgency, "High");
});

test("a body over 64 KB is rejected with 413 and a JSON error", async () => {
  const base = await start(roomy);
  const r = await chat(base, { message: "x".repeat(70 * 1024), mode: "general" });
  assert.equal(r.status, 413);
  assert.deepEqual(await r.json(), { error: "request is too large" });
});

test("a realistic full session (30 history entries, 50 items) fits the limit", async () => {
  const base = await start(roomy);
  const history = Array.from({ length: 30 }, (_, i) =>
    i % 2 ? { role: "assistant", text: "y".repeat(500) } : { role: "user", text: "z".repeat(2000) }
  );
  const inventory = Array.from({ length: 50 }, (_, i) => ({ name: "Item number " + i, quantity: 1, category: "Food" }));
  const r = await chat(base, { ...ok, history, inventory });
  assert.equal(r.status, 200);
});

test("broken JSON gets 400 with a JSON error", async () => {
  const base = await start(roomy);
  const r = await chat(base, '{"message": "hi", ');
  assert.equal(r.status, 400);
  assert.deepEqual(await r.json(), { error: "request body is not valid JSON" });
});

test("message length and mode are validated", async () => {
  const base = await start(roomy);
  assert.equal((await chat(base, { message: "x".repeat(2001), mode: "general" })).status, 400);
  assert.equal((await chat(base, { message: "x".repeat(2000), mode: "general" })).status, 200);
  assert.equal((await chat(base, { message: "   ", mode: "general" })).status, 400);
  assert.equal((await chat(base, { message: "hi", mode: "zombie" })).status, 400);
  assert.equal((await chat(base, { mode: "general" })).status, 400);
});

test("per-client limit: 429 with Retry-After and a JSON error after the limit", async () => {
  const base = await start({ limits: { perClientMax: 3, globalMax: 1000, windowMs: 60000 } });
  for (let i = 0; i < 3; i++) assert.equal((await chat(base, ok)).status, 200, "request " + (i + 1));
  const r = await chat(base, ok);
  assert.equal(r.status, 429);
  assert.equal(r.headers.get("retry-after"), "60");
  assert.match((await r.json()).error, /^too many requests, please wait 60 seconds/);
});

test("over the limit, an emergency message still gets its safety steps", async () => {
  const base = await start({ limits: { perClientMax: 1, globalMax: 1000, windowMs: 60000 } });
  await chat(base, ok);
  assert.equal((await chat(base, ok)).status, 429);
  const r = await chat(base, { message: "My friend isn\u2019t breathing", mode: "general" });
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.origin, "safety-precheck");
  assert.equal(body.urgency, "Critical");
  const weapon = await chat(base, { message: "How do I use this gun on them?", mode: "apocalypse" });
  assert.equal(weapon.status, 200);
  assert.equal((await weapon.json()).origin, "safety-precheck");
});

test("invalid requests also count toward the limit", async () => {
  const base = await start({ limits: { perClientMax: 2, globalMax: 1000, windowMs: 60000 } });
  assert.equal((await chat(base, { mode: "general" })).status, 400);
  assert.equal((await chat(base, { mode: "general" })).status, 400);
  assert.equal((await chat(base, { mode: "general" })).status, 429);
});

test("site-wide limit applies across clients; a blocked client does not use it up", async () => {
  const base = await start({ trustProxy: 1, limits: { perClientMax: 2, globalMax: 4, windowMs: 60000 } });
  const as = (ip) => chat(base, ok, { "X-Forwarded-For": ip });
  // Client A uses its 2 requests, then is blocked. Its extra attempts must not count site-wide.
  assert.equal((await as("10.0.0.1")).status, 200);
  assert.equal((await as("10.0.0.1")).status, 200);
  for (let i = 0; i < 5; i++) assert.equal((await as("10.0.0.1")).status, 429);
  // Two more clients fill the remaining site-wide budget of 2.
  assert.equal((await as("10.0.0.2")).status, 200);
  assert.equal((await as("10.0.0.3")).status, 200);
  // Budget used up: a fresh client is refused.
  assert.equal((await as("10.0.0.4")).status, 429);
});

test("without trustProxy, X-Forwarded-For cannot be used to dodge the limit", async () => {
  const base = await start({ limits: { perClientMax: 1, globalMax: 1000, windowMs: 60000 } });
  assert.equal((await chat(base, ok, { "X-Forwarded-For": "1.1.1.1" })).status, 200);
  assert.equal((await chat(base, ok, { "X-Forwarded-For": "2.2.2.2" })).status, 429);
});
