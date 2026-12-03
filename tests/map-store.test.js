const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../public/map-store");

const memory = (init = {}) => {
  const d = new Map(Object.entries(init));
  return { getItem: (k) => (d.has(k) ? d.get(k) : null), setItem: (k, v) => d.set(k, String(v)) };
};
const at = { lat: 31.52, lng: 74.35 };

test("General Survival has no threat markers", () => {
  assert.deepEqual(S.KINDS.general.includes("threat"), false);
  const r = S.create("general", { kind: "threat", ...at });
  assert.equal(r.ok, false);
  for (const kind of S.KINDS.general) assert.equal(S.create("general", { kind, ...at }).ok, true, kind);
});

test("Apocalypse threats are always simulated, with severity and status", () => {
  const r = S.create("apocalypse", { kind: "threat", label: "Infected horde", severity: "Critical", ...at });
  assert.equal(r.ok, true);
  assert.equal(r.marker.simulated, true);
  assert.equal(r.marker.severity, "Critical");
  assert.equal(r.marker.status, "Active");
  assert.equal(S.create("apocalypse", { kind: "threat", severity: "Extreme", ...at }).marker.severity, "Moderate");
  assert.equal(S.create("apocalypse", { kind: "safe", ...at }).marker.simulated, undefined);
});

test("positions must be on the map; labels are cleaned and defaulted", () => {
  assert.equal(S.create("general", { kind: "safe", lat: 91, lng: 0 }).ok, false);
  assert.equal(S.create("general", { kind: "safe", lat: 0, lng: -181 }).ok, false);
  assert.equal(S.create("general", { kind: "safe", lat: "x", lng: 0 }).ok, false);
  assert.equal(S.create("general", { kind: "safe", ...at }).marker.label, "Safe place");
  assert.equal(S.create("general", { kind: "note", label: "  Water   tap  ", ...at }).marker.label, "Water tap");
  assert.equal(S.create("general", { kind: "note", label: "x".repeat(99), ...at }).marker.label.length, 60);
  assert.equal(S.create("nope", { kind: "safe", ...at }).ok, false);
});

test("status changes only apply to threats; remove and the marker cap work", () => {
  const t = S.create("apocalypse", { kind: "threat", ...at }).marker;
  const s = S.create("apocalypse", { kind: "safe", ...at }).marker;
  let list = [t, s];
  list = S.setStatus(list, t.id, "Cleared");
  assert.equal(list[0].status, "Cleared");
  assert.equal(S.setStatus(list, s.id, "Cleared")[1].status, undefined);
  assert.equal(S.setStatus(list, t.id, "Exploded")[0].status, "Cleared");
  assert.deepEqual(S.remove(list, t.id).map((m) => m.id), [s.id]);
  let many = [];
  for (let i = 0; i < S.MAX_MARKERS; i++) many = S.add(many, S.create("general", { kind: "note", ...at }).marker).list;
  assert.equal(S.add(many, s).ok, false);
});

test("example labels exist for every marker type, and General has no threat examples", () => {
  for (const mode of ["general", "apocalypse"]) {
    for (const kind of S.KINDS[mode]) assert.ok(S.presetsFor(mode, kind).length >= 5, mode + "/" + kind);
  }
  assert.deepEqual(S.presetsFor("general", "threat"), []);
  const safe = S.presetsFor("general", "safe").map((p) => p.label);
  for (const want of ["Hospital", "Clinic", "Police station"]) assert.ok(safe.includes(want), want);
  for (const p of S.presetsFor("apocalypse", "threat")) assert.ok(S.SEVERITIES.includes(p.severity), p.label);
  assert.deepEqual(S.presetsFor("nope", "safe"), []);
});

test("no example label is about weapons", () => {
  for (const mode of ["general", "apocalypse"]) {
    for (const kind of S.KINDS[mode]) {
      for (const p of S.presetsFor(mode, kind)) assert.doesNotMatch(p.label, /\b(gun|weapon|ammo|armou?ry|bomb|rifle)\b/i, p.label);
    }
  }
});

test("modes are stored separately and a General list cannot load threats", () => {
  const st = memory();
  const t = S.create("apocalypse", { kind: "threat", ...at }).marker;
  S.save(st, "apocalypse", [t]);
  assert.equal(S.load(st, "apocalypse").length, 1);
  assert.deepEqual(S.load(st, "general"), []);
  // A threat written into the General list by hand is dropped on load.
  const forged = memory({ "sg-map-general": JSON.stringify([t, S.create("general", { kind: "safe", ...at }).marker]) });
  assert.deepEqual(S.load(forged, "general").map((m) => m.kind), ["safe"]);
});

test("corrupt or hostile stored data gives a clean list", () => {
  assert.deepEqual(S.load(memory({ "sg-map-general": "{bad" }), "general"), []);
  assert.deepEqual(S.load(memory({ "sg-map-general": '{"a":1}' }), "general"), []);
  const raw = [{ id: "a", kind: "threat", lat: 1, lng: 1, severity: "<img>", status: "x", simulated: false }, { id: 5, kind: "safe", lat: 1, lng: 1 }];
  const out = S.load(memory({ "sg-map-apocalypse": JSON.stringify(raw) }), "apocalypse");
  assert.equal(out.length, 1);
  assert.equal(out[0].severity, "Moderate");
  assert.equal(out[0].status, "Active");
  assert.equal(out[0].simulated, true);
  const broken = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("full"); } };
  assert.deepEqual(S.load(broken, "general"), []);
  assert.equal(S.save(broken, "general", []), false);
});
