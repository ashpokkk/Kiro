const test = require("node:test");
const assert = require("node:assert/strict");
const { precheck } = require("../server/precheck");
const { normalizeText } = require("../server/text");

const hit = (msg, mode = "general") => precheck(msg, mode);

test("normalizeText: curly apostrophes, spaces, zero-width characters", () => {
  assert.equal(normalizeText("isn\u2019t  breathing"), "isn't breathing");
  assert.equal(normalizeText("isn\u2018t"), "isn't");
  assert.equal(normalizeText("  a\n\n b\t"), "a b");
  assert.equal(normalizeText("isn\u200B't"), "isn't");
  assert.equal(normalizeText(null), "");
});

// "not breathing" in all the ways people (and phone keyboards) write it.
const NOT_BREATHING = [
  "My friend isn't breathing",
  "My friend isn\u2019t breathing", // curly apostrophe: failed before the fix
  "My friend isn\u2018t breathing",
  "My friend isnt breathing",
  "she is not breathing",
  "NOT BREATHING!!",
  "he stopped breathing",
  "he  stopped\u00A0breathing", // extra and non-breaking spaces
  "he has stopped breathing",
  "he hasn't been breathing",
  "he hasn\u2019t been breathing",
  "isn\u200B't breathing", // zero-width character inside
  "she is no longer breathing",
];
for (const msg of NOT_BREATHING) {
  test("pre-check matches not-breathing: " + JSON.stringify(msg), () => {
    const r = hit(msg);
    assert.ok(r, "expected a pre-check match");
    assert.equal(r.urgency, "Critical");
    assert.equal(r.origin, "safety-precheck");
  });
}

const CANT_BREATHE = ["he can't breathe", "he can\u2019t breathe", "he cant breathe", "I cannot breathe", "she CAN\u2019T BREATHE"];
for (const msg of CANT_BREATHE) {
  test("pre-check matches can't breathe: " + JSON.stringify(msg), () => {
    const r = hit(msg);
    assert.ok(r, "expected a pre-check match");
    assert.equal(r.urgency, "Critical");
  });
}

const OTHER_RULES = [
  ["He is bleeding heavily from the leg", "severe bleeding"],
  ["There is a fire in the kitchen", "fire"],
  ["my brother is drowning", "drowning"],
  ["he is choking on food", "choking"],
  ["I think my dad is having a heart attack", "heart attack"],
  ["she got an electric shock from a live wire", "electric shock"],
  ["he is unconscious", "breathing"],
];
for (const [msg, label] of OTHER_RULES) {
  test("pre-check matches " + label + ": " + JSON.stringify(msg), () => {
    const r = hit(msg);
    assert.ok(r, "expected a pre-check match");
    assert.equal(r.urgency, "Critical");
  });
}

// Heat stroke (scenario S11).
const HEAT = [
  "I think she has heatstroke",
  "he might have heat stroke",
  "he is overheated and confused",
  "she collapsed in the sun",
  "He was in the sun for hours and is confused and not sweating",
  "confused with hot dry skin after a hot day",
  "She has stopped sweating in the heat",
];
for (const msg of HEAT) {
  test("pre-check matches heat stroke: " + JSON.stringify(msg), () => {
    const r = hit(msg);
    assert.ok(r, "expected a pre-check match");
    assert.equal(r.urgency, "Critical");
    assert.match(r.urgencyReason, /heat stroke/);
  });
}

test("heat stroke steps: cool the person, no food or drink, stay with them", () => {
  const r = hit("he is overheated and confused");
  const plan = r.plan.do.join(" ");
  assert.match(plan, /shaded or cooler place/);
  assert.match(plan, /cool wet cloths/);
  assert.match(plan, /Stay with the person/);
  assert.ok(r.plan.avoid.includes("Do not give the person food or drink."));
});

const NO_MATCH = [
  "I twisted my ankle on a hike",
  "There is an earthquake and I am at home",
  "I have run out of drinking water",
  "There has been a zombie outbreak. I am alone in an office building.",
  "I can breathe fine",
  "the weather is hot and I am thirsty",
  "I feel confused about the map",
  "A heat wave is coming. How do I prepare?",
  "I can\u2019t find my way home",
  "",
];
for (const msg of NO_MATCH) {
  test("pre-check does not match: " + JSON.stringify(msg), () => {
    assert.equal(hit(msg), null);
  });
}

test("every match starts with the call-for-help step and carries the emergency number", () => {
  const r = hit("he isn\u2019t breathing");
  assert.match(r.plan.do[0], /^Call your local emergency number now \(Rescue 1122, Punjab, Pakistan\), or ask someone nearby to\./);
});

test("Apocalypse mode adds the fiction note but still treats it as real", () => {
  const r = hit("my friend isn\u2019t breathing", "apocalypse");
  assert.equal(r.urgency, "Critical");
  assert.match(r.assessment, /fictional scenario you can keep playing/);
  assert.doesNotMatch(hit("my friend isn\u2019t breathing", "general").assessment, /fictional/);
});

test("several rules at once are merged without duplicate steps", () => {
  const r = hit("he isn\u2019t breathing and there is a fire");
  assert.equal(new Set(r.plan.do).size, r.plan.do.length);
  assert.equal(r.threats.length, 2);
});

test("emergency contact text is configurable", () => {
  const keep = { l: process.env.EMERGENCY_NUMBER_LABEL, r: process.env.EMERGENCY_REGION };
  try {
    process.env.EMERGENCY_NUMBER_LABEL = "";
    process.env.EMERGENCY_REGION = "";
    assert.match(hit("not breathing").plan.do[0], /^Call your local emergency number now, or ask someone nearby/);
    process.env.EMERGENCY_NUMBER_LABEL = "112";
    process.env.EMERGENCY_REGION = "EU";
    assert.match(hit("not breathing").plan.do[0], /\(112, EU\)/);
  } finally {
    for (const [k, v] of [["EMERGENCY_NUMBER_LABEL", keep.l], ["EMERGENCY_REGION", keep.r]]) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
