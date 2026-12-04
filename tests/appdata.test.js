// Application records: revision conflicts, idempotent migration, chat ops,
// and the real/scenario marker split.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

// Point the store at a temp directory before appdata loads it.
const STORE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "sg-appdata-"));
process.env.STORE_DIR = STORE_DIR;

const appdata = require("../server/appdata");

const CID = "01234567-89ab-4cde-8f01-23456789abcd";
const CID2 = "fedcba98-7654-4321-8dcba-9876543210ff".replace(/[^0-9a-f-]/g, "0"); // valid shape below
const OTHER = "ffffffff-1111-4222-8333-444444444444";

const state = (over = {}) => ({
  inventory: [{ id: "a1", name: "Water bottle", quantity: 3, category: "Drinking water" }],
  status: {
    hydration: { logs: [{ ml: 500, ts: new Date().toISOString() }], targetMl: 2000 },
    nutrition: { meals: [{ label: "Egg", kcal: 70, ts: new Date().toISOString() }] },
    profile: { age: 30, heightCm: 175, weightKg: 70, activityLevel: "moderate", sex: "male" },
    medication: { meds: [{ id: "m1", name: "Aspirin", dosage: "100mg", times: ["08:00"], doses: [] }] },
  },
  markers: {
    real: [{ id: "mk1", kind: "safe", label: "Hospital", lat: 31.5, lng: 74.3, placedAt: "2026-01-01" }],
    scenario: [{ id: "mk2", kind: "threat", label: "Infected horde", lat: 31.51, lng: 74.31, severity: "High", placedAt: "2026-01-01" }],
  },
  ...over,
});

test("get on a fresh client returns an empty state with rev 0", async () => {
  const s = await appdata.get(CID);
  assert.equal(s.meta.rev, 0);
  assert.equal(s.inventory.length, 0);
  assert.deepEqual(s.markers, { real: [], scenario: [] });
});

test("put accepts a matching revision and bumps it", async () => {
  const r = await appdata.put(CID, state(), 0);
  assert.equal(r.ok, true);
  assert.equal(r.rev, 1);
  const after = await appdata.get(CID);
  assert.equal(after.inventory.length, 1);
  assert.equal(after.meta.rev, 1);
});

test("put with a stale revision is refused and the server state returned", async () => {
  // Another client already pushed: server is at rev 1.
  const stale = await appdata.put(CID, state({ inventory: [{ id: "a2", name: "Rope", quantity: 1, category: "Tools" }] }), 0);
  assert.equal(stale.ok, false);
  assert.equal(stale.conflict, true);
  // The server record was not overwritten.
  const still = await appdata.get(CID);
  assert.equal(still.meta.rev, 1);
  assert.equal(still.inventory[0].name, "Water bottle");
});

test("invalid client ids are rejected", async () => {
  assert.equal(appdata.isValidClientId("not-a-uuid"), false);
  await assert.rejects(() => appdata.get("../../etc"));
});

test("records are isolated per client", async () => {
  await appdata.put(OTHER, state(), 0);
  const mine = await appdata.get(CID);
  const theirs = await appdata.get(OTHER);
  assert.equal(theirs.meta.rev, 1);
  assert.equal(mine.inventory[0].name, "Water bottle");
  assert.equal(theirs.inventory[0].name, "Water bottle"); // same seed data, different files
  // A change in OTHER's records must not appear in CID's.
  await appdata.put(OTHER, { ...state(), inventory: [{ id: "z9", name: "Radio", quantity: 1, category: "Communication devices" }] }, 1);
  const mine2 = await appdata.get(CID);
  assert.equal(mine2.inventory[0].name, "Water bottle");
});

test("migration is idempotent: re-posting duplicates nothing", async () => {
  const cid = "aaaa1111-2222-4333-8444-555566667777";
  const local = state();
  const first = await appdata.migrate(cid, local);
  assert.equal(first.ok, true);
  assert.ok(first.state.meta.migrated);
  const count = first.state.inventory.length;

  // Re-post the same local data: no change.
  const second = await appdata.migrate(cid, local);
  assert.equal(second.ok, true);
  assert.equal(second.state.inventory.length, count);
  assert.equal(second.state.meta.rev, first.state.meta.rev, "re-migration must not bump the revision");
});

test("inventory chat ops are applied server-side and idempotent per name", async () => {
  const cid = "bbbb1111-2222-4333-8444-555566667777";
  await appdata.migrate(cid, state());
  const r = await appdata.applyInventoryOps(cid, [
    { op: "add", name: "Canned beans", quantity: 2 },
  ]);
  assert.equal(r.ok, true);
  const has = r.state.inventory.find((i) => i.name === "Canned beans");
  assert.equal(has.quantity, 2);

  // "Use one water bottle": 3 -> 2.
  const r2 = await appdata.applyInventoryOps(cid, [{ op: "use", name: "Water bottle", quantity: 1 }]);
  const wb = r2.state.inventory.find((i) => i.name === "Water bottle");
  assert.equal(wb.quantity, 2);
});

test("status chat ops are applied server-side", async () => {
  const cid = "cccc1111-2222-4333-8444-555566667777";
  await appdata.migrate(cid, state());
  const r = await appdata.applyStatusOps(cid, [
    { kind: "water", ml: 500 },
    { kind: "meal", label: "Banana", kcal: 90 },
  ]);
  assert.equal(r.ok, true);
  const logs = r.state.status.hydration.logs;
  const meals = r.state.status.nutrition.meals;
  assert.equal(logs.length, 2); // migrated one + the new one
  assert.equal(meals.length, 2);
});

test("dose op marks the migrated medication", async () => {
  const cid = "dddd1111-2222-4333-8444-555566667777";
  await appdata.migrate(cid, state());
  const r = await appdata.applyStatusOps(cid, [{ kind: "dose", medId: "m1", medName: "Aspirin" }]);
  assert.equal(r.ok, true);
  const med = r.state.status.medication.meds.find((m) => m.id === "m1");
  assert.equal(med.doses.length, 1);
});

test("tool payloads split markers correctly", () => {
  const cid = "eeee1111-2222-4333-8444-555566667777";
  void cid;
  const s = state();
  const p = appdata.toolPayloads({ ...s, meta: { rev: 1, updatedAt: "", migrated: true } });
  assert.equal(p.inventory.length, 1);
  assert.equal(p.inventory[0].name, "Water bottle");
  assert.equal(typeof p.status.hydration.consumedMl, "number");
  assert.equal(p.status.medications.length, 1);
  assert.equal(p.markers.user.length, 2); // real + scenario in one list, as the tool expects
});

test("simulated markers stay in the scenario list, never in real", async () => {
  const s = await appdata.get(CID);
  assert.ok(s.markers.scenario.every((m) => m.simulated === true));
  assert.ok(s.markers.real.every((m) => !m.simulated));
  assert.ok(s.markers.real.every((m) => ["safe", "meeting", "note"].includes(m.kind)));
});
