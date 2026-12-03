const test = require("node:test");
const assert = require("node:assert/strict");
const Inv = require("../public/inventory");
const { sanitizeInventory } = require("../server/inventory");

const memoryStorage = (initial) => {
  const data = new Map(initial ? Object.entries(initial) : []);
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)) };
};

test("validate rejects blank, long names and bad quantities", () => {
  assert.equal(Inv.validate("", 1, "").ok, false);
  assert.equal(Inv.validate("x".repeat(51), 1, "").ok, false);
  for (const q of ["0", "-1", "1.5", "abc", "", "10000"]) assert.equal(Inv.validate("Rope", q, "").ok, false, q);
  assert.equal(Inv.validate("Rope", "3", "").ok, true);
});

test("validate guesses a category and rejects an unknown one", () => {
  assert.equal(Inv.validate("First aid kit", 1, "").category, "Medical supplies");
  assert.equal(Inv.validate("Mystery", 1, "").category, "Other resources");
  assert.equal(Inv.validate("Rope", 1, "Nonsense").ok, false);
});

test("add merges the same name and category, caps the quantity", () => {
  let items = Inv.add([], "Water bottles", 2, "Drinking water");
  items = Inv.add(items, "water BOTTLES", 3, "Drinking water");
  assert.equal(items.length, 1);
  assert.equal(items[0].quantity, 5);
  items = Inv.add(items, "Water bottles", 99999, "Drinking water");
  assert.equal(items[0].quantity, Inv.MAX_QTY);
});

test("changeQuantity stays within 1..max, remove deletes", () => {
  let items = Inv.add([], "Rope", 1, "Tools and equipment");
  const id = items[0].id;
  assert.equal(Inv.changeQuantity(items, id, -1)[0].quantity, 1);
  assert.equal(Inv.changeQuantity(items, id, 1)[0].quantity, 2);
  assert.deepEqual(Inv.remove(items, id), []);
});

test("update replaces an item and refuses a clash", () => {
  let items = Inv.add([], "Rope", 1, "Tools and equipment");
  items = Inv.add(items, "Tent", 1, "Shelter");
  const [rope, tent] = items;
  assert.equal(Inv.update(items, rope.id, "Rope", 4, "Tools and equipment").ok, true);
  assert.equal(Inv.update(items, tent.id, "Tarp", 2, "Shelter").ok, true); // rename, no clash
  assert.equal(Inv.update(items, tent.id, "Rope", 1, "Tools and equipment").ok, false); // clashes with the rope
  assert.equal(Inv.update(items, rope.id, "Tent", 1, "Shelter").ok, false); // clashes with the tent
  assert.equal(Inv.update(items, "missing", "Rope", 1, "").ok, false);
});

test("save and load round-trip, corrupt data gives an empty list", () => {
  const storage = memoryStorage();
  const items = Inv.add([], "Water bottles", 2, "Drinking water");
  assert.equal(Inv.save(storage, items), true);
  assert.deepEqual(Inv.load(storage), items);
  assert.deepEqual(Inv.load(memoryStorage({ [Inv.KEY]: "{not json" })), []);
  assert.deepEqual(Inv.load(memoryStorage({ [Inv.KEY]: '{"a":1}' })), []);
});

test("load keeps old items without a category and drops invalid ones", () => {
  const stored = JSON.stringify([
    { id: "a1", name: "Flashlight", quantity: 1 },
    { id: "a2", name: "", quantity: 1 },
    { name: "No id", quantity: 1 },
    { id: "a3", name: "Rope", quantity: 0 },
  ]);
  const items = Inv.load(memoryStorage({ [Inv.KEY]: stored }));
  assert.equal(items.length, 1);
  assert.equal(items[0].name, "Flashlight");
  assert.ok(Inv.CATEGORIES.includes(items[0].category));
});

test("storage that throws is handled", () => {
  const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("full"); } };
  assert.deepEqual(Inv.load(broken), []);
  assert.equal(Inv.save(broken, []), false);
});

test("server sanitizeInventory limits size and drops bad entries", () => {
  assert.deepEqual(sanitizeInventory("nope"), []);
  const many = Array.from({ length: 80 }, (_, i) => ({ name: "Item " + i, quantity: 1 }));
  assert.equal(sanitizeInventory(many).length, 50);
  const out = sanitizeInventory([
    { name: "Rope", quantity: 2, category: "Tools and equipment" },
    { name: "", quantity: 1 },
    { name: "Bad qty", quantity: 1.5 },
    { name: 5, quantity: 1 },
    null,
  ]);
  assert.deepEqual(out, [{ name: "Rope", quantity: 2, category: "Tools and equipment" }]);
});
