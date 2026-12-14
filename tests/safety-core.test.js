const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../public/safety-core");
const { precheck } = require("../server/precheck");
const emergency = require("../server/emergency");
const { normalizeText } = require("../server/text");

test("server and browser share one rule set", () => {
  assert.equal(normalizeText, core.normalizeText);
  for (const msg of ["he isn't breathing", "my friend collapsed", "There is a fire in the kitchen"]) {
    assert.deepEqual(precheck(msg, "general"), core.precheck(msg, "general", emergency.emergencyContact()));
  }
});

test("call-first wording is identical in the browser core and the server", () => {
  assert.equal(core.callFirstText("Rescue 1122, Punjab, Pakistan"), emergency.callFirstText());
  assert.equal(core.callFirstText(""), "Call your local emergency number now, or ask someone nearby to. Do not wait for this app.");
});

test("\"can't breathe\" is choking / difficulty breathing, not a CPR prompt", () => {
  for (const msg of ["I can't breathe", "he can\u2019t breathe", "she cannot breathe"]) {
    assert.deepEqual(core.ruleIds(msg), ["choking"], msg);
    const r = core.precheck(msg, "general", "");
    assert.ok(!r.plan.do.join(" ").includes("CPR"), msg);
  }
});

test("\"isn't breathing\" still triggers the not-breathing rule", () => {
  assert.deepEqual(core.ruleIds("my friend isn't breathing"), ["not-breathing"]);
});

const ENGLISH_COLLAPSED = [
  "my friend collapsed",
  "he fainted",
  "she is fainting",
  "she is not responding",
  "he isn't responding to me",
  "he won't wake up",
  "I can't wake my dad",
  "he fell unconscious",
];
for (const msg of ENGLISH_COLLAPSED) {
  test("collapsed rule matches: " + JSON.stringify(msg), () => {
    assert.ok(core.ruleIds(msg).includes("collapsed") || core.ruleIds(msg).includes("not-breathing"), msg);
    const r = core.precheck(msg, "general", "Rescue 1122, Punjab, Pakistan");
    assert.equal(r.urgency, "Critical");
    assert.match(r.plan.do[0], /^Call your local emergency number now/);
  });
}

// Roman Urdu and Urdu (first draft list: a native speaker must review it).
const LOCAL = [
  ["mera dost behosh ho gaya", "not-breathing"],
  ["uski saans band ho gayi", "not-breathing"],
  ["saans nahi le raha", "not-breathing"],
  ["wo bay hosh hai", "not-breathing"],
  ["وہ بے ہوش ہے", "not-breathing"],
  ["اس کی سانس بند ہو گئی", "not-breathing"],
  ["saans nahi aa raha", "choking"],
  ["saans lene mein mushkil", "choking"],
  ["سانس نہیں آ رہا", "choking"],
  ["hosh nahi aa raha", "collapsed"],
  ["jawab nahi de raha", "collapsed"],
  ["ہوش میں نہیں", "collapsed"],
  ["khoon beh raha hai", "severe-bleeding"],
  ["bohat khoon nikal gaya", "severe-bleeding"],
  ["aag lag gayi", "fire"],
  ["گھر میں آگ لگ گئی", "fire"],
  ["bacha doob raha hai", "drowning"],
  ["dil ka daura", "heart-attack"],
  ["seene mein dard", "heart-attack"],
  ["سینے میں درد", "heart-attack"],
  ["bijli ka jhatka laga", "electrocution-poison"],
  ["اسے کرنٹ لگ گیا", "electrocution-poison"],
  ["loo lag gayi", "heat-stroke"],
];
for (const [msg, id] of LOCAL) {
  test("Roman Urdu / Urdu: " + JSON.stringify(msg) + " -> " + id, () => {
    assert.ok(core.ruleIds(msg).includes(id), msg + " gave " + core.ruleIds(msg).join(","));
  });
}

test("Urdu keyboard variants are normalised (Arabic yeh, kaf, heh and diacritics)", () => {
  assert.equal(core.normalizeText("بيهوش"), core.normalizeText("بیہوش"));
  assert.deepEqual(core.ruleIds("بيهوش"), ["not-breathing"]);
  assert.deepEqual(core.ruleIds("سَانس بند"), ["not-breathing"]);
});

const NO_MATCH = [
  "the app is responding fine",
  "mera dost kal aaya tha",
  "mujhe bhook lagi hai",
  "aaj mausam acha hai",
  "پانی چاہیے",
  "I can breathe fine",
];
for (const msg of NO_MATCH) {
  test("no match: " + JSON.stringify(msg), () => {
    assert.equal(core.precheck(msg, "general", ""), null);
  });
}
