const test = require("node:test");
const assert = require("node:assert/strict");
const Art = require("../public/item-art");
const { CATEGORIES } = require("../public/inventory");

const CASES = [
  ["Water bottles", "Drinking water", "water"],
  ["2L water", "Other resources", "water"],
  ["Canteen", "", "water"],
  ["Canned beans", "Food", "can"],
  ["Tuna tins", "Food", "can"],
  ["Energy bars", "Food", "granola"],
  ["Granola bar", "Food", "granola"],
  ["Potato chips", "Food", "chips"],
  ["Chocolate chip cookies", "Food", "cookie"],
  ["Ration packet", "Food", "ration"],
  ["Pistol", "Tools and equipment", "gun"],
  ["Gun", "Other resources", "gun"],
  ["Claw hammer", "Tools and equipment", "hammer"],
  ["Metal pole", "Other resources", "pole"],
  ["Steel pipe", "Tools and equipment", "pole"],
  ["Hunting knife", "Tools and equipment", "knife"],
  ["MRE", "Food", "ration"],
  ["First-aid kit", "Medical supplies", "first-aid"],
  ["first aid kit", "Other resources", "first-aid"],
  ["Bandages", "Medical supplies", "bandage"],
  ["Painkillers", "Medical supplies", "medicine"],
  ["Medicine bottle", "Medical supplies", "medicine"],
  ["Water purification tablets", "Tools and equipment", "medicine"],
  ["Flashlight", "Tools and equipment", "flashlight"],
  ["Head lamp", "Tools and equipment", "flashlight"],
  ["AA batteries", "Tools and equipment", "battery"],
  ["Power bank", "Communication devices", "battery"],
  ["Cell phone", "Communication devices", "phone"],
  ["Paracord", "Tools and equipment", "rope"],
  ["Rope", "Tools and equipment", "rope"],
  ["Pocket knife", "Tools and equipment", "knife"],
  ["Walkie-talkie", "Communication devices", "radio"],
  ["Whistle", "Communication devices", "radio"],
  ["Tent", "Shelter", "tent"],
  ["Sleeping bag", "Shelter", "bedroll"],
  ["Rain jacket", "Clothing", "jacket"],
  ["Hiking boots", "Clothing", "boots"],
  ["Matches", "Tools and equipment", "lighter"],
  ["Lighter", "Tools and equipment", "lighter"],
  ["Compass", "Tools and equipment", "compass"],
  ["Paper map", "Tools and equipment", "map"],
  ["Backpack", "Tools and equipment", "backpack"],
  ["Duct tape", "Tools and equipment", "tool"],
  ["Multi-tool", "Tools and equipment", "tool"],
  ["Bicycle", "Transportation", "vehicle"],
];
for (const [name, category, key] of CASES) {
  test("art for " + JSON.stringify(name) + " is " + key, () => {
    assert.equal(Art.keyFor(name, category), key);
  });
}

test("unknown names fall back to their category, never to nothing", () => {
  for (const category of CATEGORIES) {
    const key = Art.keyFor("Zzqx thing", category);
    assert.ok(Art.KEYS.includes(key), category + " -> " + key);
    assert.equal(key, Art.CATEGORY_ART[category]);
  }
  assert.equal(Art.keyFor("Zzqx thing", "Not a category"), "crate");
  assert.equal(Art.keyFor(null, undefined), "crate");
});

test("every category has fallback art", () => {
  for (const category of CATEGORIES) assert.ok(Art.CATEGORY_ART[category], category);
});

test("every art key has a label and renders an accessible picture", () => {
  for (const key of Art.KEYS) {
    assert.ok(Art.LABELS[key], key);
    const svg = Art.svg(key);
    assert.match(svg, /^<svg class="ia-svg ia-[a-z-]+" viewBox="0 0 64 64" role="img" aria-label="[a-z -]+">/);
    assert.match(svg, /<\/svg>$/);
  }
});

test("an unknown key renders the crate, and user text can never reach the markup", () => {
  assert.match(Art.svg("<script>"), /ia-crate/);
  assert.doesNotMatch(Art.svg("<script>"), /script/);
  assert.match(Art.svg("__proto__"), /ia-crate/);
});
