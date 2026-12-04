// HTTP checks for the application-record routes and the chat integration
// with the authoritative store. The AI is switched off; no request leaves
// this machine. Uses a temp STORE_DIR so the test never touches real records.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const STORE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "sg-appapi-"));
process.env.STORE_DIR = STORE_DIR;

delete process.env.AI_API_KEY;
delete process.env.AI_MODEL;

const { createApp } = require("../server/app");

const CID = "12345678-4abc-4def-8a90-1234567890ab";
const CID2 = "22345678-4abc-4def-8a90-1234567890ab";
const CID3 = "32345678-4abc-4def-8a90-1234567890ab";
const CID4 = "42345678-4abc-4def-8a90-1234567890ab";

const servers = [];
async function start() {
  const server = createApp({ limits: { perClientMax: 1000, globalMax: 1000, windowMs: 60000 } }).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  servers.push(server);
  return "http://127.0.0.1:" + server.address().port;
}
test.after(() => servers.forEach((s) => s.close()));

const j = (r) => r.json();

test("an invalid client id is refused", async () => {
  const base = await start();
  const r = await fetch(base + "/api/app/not-a-uuid");
  assert.equal(r.status, 400);
});

test("GET returns an empty state for a fresh client", async () => {
  const base = await start();
  const r = await fetch(base + "/api/app/" + CID);
  assert.equal(r.status, 200);
  const body = await j(r);
  assert.equal(body.ok, true);
  assert.equal(body.state.meta.rev, 0);
  assert.equal(body.state.inventory.length, 0);
});

test("PUT with revision check: accepted, then stale writes refused", async () => {
  const base = await start();
  const put = (body) =>
    fetch(base + "/api/app/" + CID, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  const state1 = {
    inventory: [{ id: "a1", name: "Water bottle", quantity: 3, category: "Drinking water" }],
    status: { hydration: { logs: [], targetMl: 2000 }, nutrition: { meals: [] }, profile: {}, medication: { meds: [] } },
    markers: { real: [], scenario: [] },
  };
  let r = await put({ state: state1, baseRev: 0 });
  assert.equal(r.status, 200);
  assert.equal((await j(r)).rev, 1);

  // Same baseRev again: the server has moved on, so this is a conflict.
  r = await put({ state: state1, baseRev: 0 });
  assert.equal(r.status, 409);
  const body = await j(r);
  assert.equal(body.conflict, true);
  assert.equal(body.state.meta.rev, 1);

  // Correct revision: accepted.
  r = await put({ state: state1, baseRev: 1 });
  assert.equal(r.status, 200);
  assert.equal((await j(r)).rev, 2);
});

test("migration is idempotent over HTTP", async () => {
  const base = await start();
  const post = (body) =>
    fetch(base + "/api/app/" + CID4 + "/migrate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const local = {
    inventory: [{ id: "b1", name: "Rope", quantity: 1, category: "Tools" }],
    status: { hydration: { logs: [], targetMl: 2000 }, nutrition: { meals: [] }, profile: {}, medication: { meds: [] } },
    markers: {
      real: [{ id: "mk1", kind: "safe", label: "Home", lat: 31.5, lng: 74.35 }],
      scenario: [{ id: "mk2", kind: "threat", label: "Horde", lat: 31.51, lng: 74.36, severity: "High" }],
    },
  };
  let r = await post(local);
  assert.equal(r.status, 200);
  let body = await j(r);
  assert.equal(body.state.inventory.length, 1);
  assert.equal(body.state.markers.real.length, 1);
  assert.equal(body.state.markers.scenario.length, 1);

  // Re-post: no duplicates.
  r = await post(local);
  body = await j(r);
  assert.equal(body.state.inventory.length, 1);
});

test("chat reads inventory from the authoritative store and returns appState after ops", async () => {
  const base = await start();
  // Seed the store through migration.
  await fetch(base + "/api/app/" + CID2 + "/migrate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      inventory: [{ id: "b1", name: "Water bottle", quantity: 5, category: "Drinking water" }],
      status: { hydration: { logs: [], targetMl: 2000 }, nutrition: { meals: [] }, profile: {}, medication: { meds: [] } },
      markers: { real: [], scenario: [] },
    }),
  });

  // A read-only inventory question: answered from the store, no AI call.
  let r = await fetch(base + "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "What's in my inventory?", mode: "general", clientId: CID2 }),
  });
  assert.equal(r.status, 200);
  let body = await j(r);
  assert.equal(body.origin, "inventory");
  assert.match(body.answer, /Water bottle/);
  assert.equal(body.appState, undefined); // read-only: no ops, no state change

  // A write op: applied server-side, appState returned.
  r = await fetch(base + "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "I used two water bottles", mode: "general", clientId: CID2 }),
  });
  assert.equal(r.status, 200);
  body = await j(r);
  assert.equal(body.origin, "inventory");
  assert.ok(Array.isArray(body.ops) && body.ops.length > 0);
  assert.ok(body.appState, "server-confirmed state must come back");
  const wb = body.appState.inventory.find((i) => i.name === "Water bottle");
  assert.equal(wb.quantity, 3, "5 - 2 from the store, not the request");

  // The store itself shows the change (authoritative).
  const rec = await (await fetch(base + "/api/app/" + CID2)).json();
  assert.equal(rec.state.inventory.find((i) => i.name === "Water bottle").quantity, 3);
});

test("a hypothetical does not modify the store", async () => {
  const base = await start();
  await fetch(base + "/api/app/" + CID3 + "/migrate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      inventory: [{ id: "b1", name: "Water bottle", quantity: 5, category: "Drinking water" }],
      status: { hydration: { logs: [], targetMl: 2000 }, nutrition: { meals: [] }, profile: {}, medication: { meds: [] } },
      markers: { real: [], scenario: [] },
    }),
  });
  const r = await fetch(base + "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "What if I had a crowbar?", mode: "general", clientId: CID3 }),
  });
  const body = await j(r);
  assert.equal(body.appState, undefined);
  const rec = await (await fetch(base + "/api/app/" + CID3)).json();
  assert.equal(rec.state.inventory.length, 1, "no crowbar was created");
});
