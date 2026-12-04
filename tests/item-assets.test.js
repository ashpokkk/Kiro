// The asset system: every listed item resolves to its own key, each key has a drawing,
// food stacks while tools and weapons get one slot each, and categories infer correctly.
const test = require("node:test");
const assert = require("node:assert/strict");
const Art = require("../public/item-art");
const Inv = require("../public/inventory");

const LISTED = {
  gun: "Gun", knife: "Knife", hammer: "Hammer", pole: "Metal pole",
  chips: "Chips", granola: "Granola bar", cookie: "Cookie", ration: "Ration packet", crowbar: "Crowbar",
};

test("each listed item gets its own distinct asset key", () => {
  const keys = Object.entries(LISTED).map(([key, name]) => {
    const got = Art.keyFor(name, Inv.inferCategory(name));
    assert.equal(got, key, name);
    return got;
  });
  assert.equal(new Set(keys).size, keys.length, "no two listed items share a model");
});

test("each listed key has its own drawing and label", () => {
  for (const key of Object.keys(LISTED)) {
    assert.ok(Art.KEYS.includes(key), key);
    assert.ok(Art.LABELS[key], key);
    assert.match(Art.svg(key), new RegExp('class="ia-svg ia-' + key + '"'));
  }
  const bodies = Object.keys(LISTED).map((k) => Art.svg(k).replace(/ia-[a-z-]+"/, "").replace(/aria-label="[^"]+"/, ""));
  assert.equal(new Set(bodies).size, bodies.length, "every drawing is different");
});

test("food stacks; tools and weapons take one slot each", () => {
  for (const food of ["Chips", "Granola bar", "Cookie", "Ration packet"]) {
    assert.equal(Inv.isUnique(food), false, food);
    let items = Inv.add([], food, 2, "");
    items = Inv.add(items, food, 3, "");
    assert.equal(items.length, 1, food);
    assert.equal(items[0].quantity, 5, food);
    assert.equal(items[0].category, "Food", food);
  }
  for (const tool of ["Gun", "Knife", "Hammer", "Metal pole", "Crowbar"]) {
    assert.equal(Inv.isUnique(tool), true, tool);
    const items = Inv.add([], tool, 2, "");
    assert.equal(items.length, 2, tool);
    assert.ok(items.every((i) => i.quantity === 1 && i.category === "Tools and equipment"), tool);
  }
});

test("unmapped items fall back to a picture for their category", () => {
  assert.equal(Art.keyFor("Zzqx", "Food"), "ration");
  assert.equal(Art.keyFor("Zzqx", "Tools and equipment"), "tool");
  assert.equal(Art.keyFor("Zzqx", "Other resources"), "crate");
  assert.equal(Art.keyFor("Zzqx", "Medical supplies"), "first-aid");
});
