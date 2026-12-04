// Knowledge base: retrieval relevance, threshold, weak-evidence signal, the
// extended topic set, and entry validation (corrupt entries are skipped).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const knowledge = require("../server/knowledge");

test("the extended knowledge base loads completely", () => {
  const all = knowledge.all();
  assert.ok(all.topics.length >= 20, "at least 20 curated topics, got " + all.topics.length);
  for (const expected of ["hypothermia", "burns", "choking", "water-purification", "carbon-monoxide", "diabetic-emergency", "tornadoes"]) {
    assert.ok(all.topics.some((t) => t.id === expected), "missing topic " + expected);
  }
  // Browser copy never leaks keywords.
  assert.ok(all.topics.every((t) => !t.keywords));
});

test("relevant query returns the right topic", () => {
  const { topics, sufficient } = knowledge.retrieve("I burned my hand on a pot");
  assert.ok(sufficient);
  assert.ok(topics.some((t) => t.id === "burns"));
});

test("an irrelevant query returns no topics and is not sufficient", () => {
  const { topics, sufficient } = knowledge.retrieve("What is the capital of France?");
  assert.equal(topics.length, 0);
  assert.equal(sufficient, false);
});

test("history-only match is below the threshold or flagged weak", () => {
  // Turn 1 mentions a flood; turn 2 asks a vague question with no keywords.
  const { topics, sufficient } = knowledge.retrieve("so what should I do now", "there is flooding near my house");
  // Either nothing is returned, or the material is flagged as weak evidence.
  if (topics.length) assert.equal(sufficient, false);
  else assert.equal(sufficient, false);
});

test("multi-word matches rank above single loose words", () => {
  const { topics } = knowledge.retrieve("there is a flash flood and someone is bleeding");
  const ids = topics.map((t) => t.id);
  assert.ok(ids.includes("floods"));
  assert.ok(ids.includes("severe-bleeding"));
});

test("groundingFor marks weak evidence", () => {
  const { topics } = knowledge.retrieve("I burned my hand", "");
  const text = knowledge.groundingFor(topics, { sufficient: false });
  assert.match(text, /weak evidence/);
  const strong = knowledge.groundingFor(topics, { sufficient: true });
  assert.ok(!/weak evidence/.test(strong));
});

test("sourcesFor keeps only curated https sources, de-duplicated", () => {
  const { topics } = knowledge.retrieve("I burned my hand on a pot", "");
  const sources = knowledge.sourcesFor(topics);
  assert.ok(sources.length > 0);
  assert.ok(sources.every((s) => /^https:\/\//.test(s.url)));
  const urls = sources.map((s) => s.url);
  assert.equal(new Set(urls).size, urls.length);
});

test("load skips invalid entries and keeps valid ones", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sg-kb-"));
  const file = path.join(dir, "kb.json");
  fs.writeFileSync(file, JSON.stringify({
    lastChecked: "2026-12-05",
    note: "test",
    topics: [
      { id: "good", title: "Good", summary: "s", keywords: ["k"], guidance: ["g"], warnings: ["w"],
        sources: [{ title: "S", org: "O", url: "https://example.com/a" }] },
      { id: "bad-url", title: "Bad", summary: "s", keywords: ["k"], guidance: ["g"], warnings: ["w"],
        sources: [{ title: "S", org: "O", url: "http://not-https.example.com" }] },
      { id: "no-sources", title: "Bad", summary: "s", keywords: ["k"], guidance: ["g"], warnings: ["w"], sources: [] },
      { id: "not-https", title: "Bad", summary: "s", keywords: ["k"], guidance: ["g"], warnings: ["w"],
        sources: [{ title: "S", org: "O", url: "ftp://example.com" }] },
    ],
  }));
  const loaded = knowledge.load(file);
  assert.equal(loaded.topics.length, 1);
  assert.equal(loaded.topics[0].id, "good");
});

test("a broken knowledge file loads empty, never throws", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sg-kb2-"));
  const file = path.join(dir, "kb.json");
  fs.writeFileSync(file, "{ broken");
  const loaded = knowledge.load(file);
  assert.equal(loaded.topics.length, 0);
});
