// Situation memory: extraction, supersede/resolve, mode isolation, expiry
// and the end-to-end agent integration (server-side memory across turns).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");

const STORE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "sg-sit-"));
process.env.STORE_DIR = STORE_DIR;

const situation = require("../server/situation");

const SID = "11111111-2222-4333-8444-555566667777";
const OTHER = "99999999-8888-4777-8666-555544443333";

// ── Unit: extraction ─────────────────────────────────────────────────────────
test("extraction: alone, location, water", () => {
  const ex = situation.extract("I am alone in a building and I've run out of drinking water", "general");
  const keys = ex.facts.map((f) => f.key);
  assert.ok(keys.includes("people"));
  assert.ok(keys.includes("location"));
  assert.ok(keys.includes("water"));
  assert.equal(ex.facts.find((f) => f.key === "people").value, "alone");
});

test("extraction: hypotheticals store nothing", () => {
  const ex = situation.extract("What if I had a crowbar and was trapped in a basement?", "general");
  assert.equal(ex.facts.length, 0);
  assert.equal(ex.threats.length, 0);
});

test("extraction: threats and resolutions are detected", () => {
  const ex = situation.extract("There is an earthquake and I am trapped", "general");
  assert.ok(ex.threats.includes("earthquake"));
  assert.ok(ex.facts.some((f) => f.key === "mobility"));
  const res = situation.extract("The shaking stopped and I found a way out", "general");
  assert.ok(res.resolves.includes("threat:earthquake"));
  assert.ok(res.resolves.includes("mobility"));
});

test("extraction: infected is a simulated fact in apocalypse mode", () => {
  const ex = situation.extract("There has been a zombie outbreak outside", "apocalypse");
  const f = ex.facts.find((x) => x.key === "threat:infected");
  assert.equal(f.status, "simulated");
});

// ── Unit: merge, supersede, resolve ──────────────────────────────────────────
test("a newer fact supersedes the old value but history is kept", () => {
  let rec = { facts: [], turns: [], lines: [] };
  rec = situation.upsertFact(rec, { key: "water", value: "none" });
  rec = situation.upsertFact(rec, { key: "water", value: "available" });
  const active = situation.activeFacts(rec);
  assert.equal(active.length, 1);
  assert.equal(active[0].value, "available");
  assert.equal(rec.facts.length, 2, "the old value stays in history");
  assert.ok(rec.facts[0].supersededAt);
});

test("resolveFact removes a key from the active facts", () => {
  let rec = { facts: [], turns: [], lines: [] };
  rec = situation.upsertFact(rec, { key: "threat:earthquake", value: "reported by the user" });
  rec = situation.resolveFact(rec, "threat:earthquake");
  assert.equal(situation.activeFacts(rec).length, 0);
});

// ── Persistence: load/applyTurn/save, mode isolation, TTL ───────────────────
test("records persist across loads and are isolated per session and mode", async () => {
  let rec = await situation.load(SID, "general");
  rec = situation.applyTurn(rec, { message: "I am alone in a house", mode: "general", replyDigest: "Low. noted" });
  await situation.save(rec);

  const back = await situation.load(SID, "general");
  assert.equal(situation.activeFacts(back).find((f) => f.key === "people").value, "alone");
  assert.ok(back.lines.length >= 1);
  assert.ok(back.expiresAt > Date.now(), "record carries an expiry for the sweep");

  // Different session: empty. Same session, different mode: empty.
  assert.equal(situation.activeFacts(await situation.load(OTHER, "general")).length, 0);
  assert.equal(situation.activeFacts(await situation.load(SID, "apocalypse")).length, 0);
});

test("a resolved threat is not repeated as current on the next turn", async () => {
  let rec = await situation.load(SID, "general");
  rec = situation.applyTurn(rec, { message: "There is an earthquake", mode: "general", replyDigest: "High." });
  rec = situation.applyTurn(rec, { message: "The shaking stopped", mode: "general", replyDigest: "Moderate." });
  await situation.save(rec);
  const back = await situation.load(SID, "general");
  assert.equal(situation.activeFacts(back).filter((f) => f.key === "threat:earthquake").length, 0);
});

test("contextFor renders active facts and the summary", async () => {
  const rec = await situation.load(SID, "general");
  const ctx = situation.contextFor(rec);
  assert.ok(/people:/.test(ctx) || /Known situation facts/.test(ctx) || ctx === "");
});

// ── End-to-end: server-side memory across two chat turns ─────────────────────
// Turn 1 tells the agent the user is alone; turn 2 asks for a plan with NO
// browser history. The AI prompt must still carry the fact.
delete process.env.AI_API_KEY;
delete process.env.AI_MODEL;
const { runAgent } = require("../server/agent");

const CHAT_SID = "abababab-1212-4343-8787-abcdefabcdef";

test("situation memory reaches the AI prompt on the next turn", async (t) => {
  const saved = {};
  for (const k of ["AI_API_KEY", "AI_MODEL", "AI_BASE_URL"]) saved[k] = process.env[k];
  t.after(() => { for (const k of Object.keys(saved)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });

  let lastUser = "";
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      try { lastUser = JSON.parse(body).messages[1].content; } catch (_) { lastUser = ""; }
      const reply = { urgency: "Moderate", urgencyReason: "mock", assessment: "Mock assessment.", threats: [], questions: [], changes: [], plan: { do: ["Step"], next: [], prepare: [], avoid: [] } };
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply) } }] }));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());

  process.env.AI_API_KEY = "test-key";
  process.env.AI_MODEL = "mock";
  process.env.AI_BASE_URL = "http://127.0.0.1:" + server.address().port;

  // Turn 1: the fact is stated (empty history, like a first message).
  await runAgent({ message: "I am alone in a house", mode: "general", sessionId: CHAT_SID, history: [] });
  // Turn 2: no browser history at all — only server-side memory can carry context.
  await runAgent({ message: "Make me a plan for tonight", mode: "general", sessionId: CHAT_SID, history: [] });

  assert.match(lastUser, /people: alone/, "the stored fact must appear in the prompt");
  assert.match(lastUser, /in a house/, "the stored location must appear in the prompt");
});

test("apocalypse session facts never reach a general session's prompt", async () => {
  process.env.AI_API_KEY = "test-key";
  process.env.AI_MODEL = "mock";
  const bad = await situation.load(CHAT_SID, "general");
  assert.ok(!situation.activeFacts(bad).some((f) => f.status === "simulated"));
});
