// Store layer: atomic writes, corruption recovery, invalid names, expiry sweep.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { createStore } = require("../server/store");

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "sg-store-"));
}

test("write then read returns the record", async () => {
  const dir = tmpDir();
  const s = createStore(dir);
  await s.write("rec1", { hello: "world" });
  const out = await s.read("rec1");
  assert.equal(out.hello, "world");
});

test("reading a missing record returns null", async () => {
  const s = createStore(tmpDir());
  assert.equal(await s.read("nope"), null);
});

test("a corrupt record is quarantined and read returns null", async () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, "bad.json"), "{not json");
  const s = createStore(dir);
  assert.equal(await s.read("bad"), null);
  // The bad file was moved aside, and a fresh write works.
  const left = fs.readdirSync(dir).filter((f) => f.startsWith("bad.json.corrupt-"));
  assert.equal(left.length, 1);
  await s.write("bad", { ok: true });
  assert.deepEqual(await s.read("bad"), { ok: true });
});

test("invalid record names are rejected", async () => {
  const s = createStore(tmpDir());
  await assert.rejects(() => s.read("../etc/passwd"));
  await assert.rejects(() => s.write("x".repeat(200), {}));
});

test("updates to the same record serialize: no lost writes", async () => {
  const dir = tmpDir();
  const s = createStore(dir);
  await s.write("counter", { n: 0 });
  const bumps = [];
  for (let i = 0; i < 10; i++) {
    bumps.push(
      s.update("counter", (cur) => ({ n: (cur ? cur.n : 0) + 1 }))
    );
  }
  await Promise.all(bumps);
  const out = await s.read("counter");
  assert.equal(out.n, 10);
});

test("sweep removes expired records and keeps the rest", async () => {
  const dir = tmpDir();
  const s = createStore(dir, { now: () => 1000 });
  await s.write("keep", { a: 1 });
  await s.write("gone", { expiresAt: 500 });
  const s2 = createStore(dir, { now: () => 2000 });
  await s2.sweep();
  assert.notEqual(await s2.read("keep"), null);
  assert.equal(await s2.read("gone"), null);
});
