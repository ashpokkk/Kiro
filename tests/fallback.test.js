const test = require("node:test");
const assert = require("node:assert/strict");
const { fallbackAssess } = require("../server/fallback");

const assess = (message, extra = {}) => fallbackAssess({ message, mode: "general", history: [], inventory: [], ...extra });

const LEVELS = ["Low", "Moderate", "High", "Critical"];

const SAMPLES = [
  ["There is an earthquake and I am on the third floor", "High"],
  ["There is flooding near my house", "High"],
  ["Someone was bitten by a snake", "High"],
  ["I have run out of drinking water", "Moderate"],
  ["I want to put together an emergency kit", "Low"],
];
for (const [message, urgency] of SAMPLES) {
  test("fallback urgency " + urgency + ": " + message, () => {
    const r = assess(message);
    assert.equal(r.urgency, urgency);
    assert.ok(LEVELS.includes(r.urgency));
    assert.ok(r.urgencyReason.length > 0);
    assert.equal(r.origin, "fallback");
  });
}

test("every plan section is filled and lists are capped", () => {
  const r = assess("There is an earthquake and I am on the third floor");
  for (const key of ["do", "next", "prepare", "avoid"]) {
    assert.ok(r.plan[key].length > 0, key);
    assert.ok(r.plan[key].length <= 8, key);
  }
  assert.ok(r.questions.length >= 1 && r.questions.length <= 3);
});

test("Apocalypse outbreak is labelled as fiction", () => {
  const r = assess("There has been a zombie outbreak. I am alone in an office.", { mode: "apocalypse" });
  assert.equal(r.urgency, "High");
  assert.match(r.assessment, /^\[Fictional Apocalypse Mode scenario\]/);
});

test("an update raises urgency and says what changed", () => {
  const first = assess("I have run out of drinking water");
  const history = [
    { role: "user", text: "I have run out of drinking water" },
    { role: "assistant", text: first.urgency + ". " + first.assessment },
  ];
  const second = assess("Someone with me is injured", { history });
  assert.equal(first.urgency, "Moderate");
  assert.equal(second.urgency, "High");
  assert.ok(second.changes.some((c) => /injured/i.test(c)));
  // Earlier information is kept: water is still in the threats or plan.
  assert.match(JSON.stringify(second), /water/i);
});

test("an update that says the danger passed lowers urgency one level", () => {
  const history = [
    { role: "user", text: "There is an earthquake" },
    { role: "assistant", text: "High. Possible earthquake." },
  ];
  const r = assess("The shaking stopped and we are safe now", { history });
  assert.equal(r.urgency, "Moderate");
  assert.ok(r.changes.some((c) => /lowered/.test(c)));
});

test("inventory notes use what the user recorded", () => {
  const inventory = [{ name: "Water bottles", quantity: 2, category: "Drinking water" }];
  const r = assess("I have run out of drinking water", { inventory });
  assert.ok(r.plan.prepare.some((p) => /Water bottles x2/.test(p)));
});

test("empty and unknown input still return a valid reply", () => {
  const r = assess("asdf qwer");
  assert.ok(LEVELS.includes(r.urgency));
  assert.ok(r.plan.do.length > 0);
});
