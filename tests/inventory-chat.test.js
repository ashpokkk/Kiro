// Chat inventory: the parser, the server tool, and runAgent routing (no AI call).
const test = require("node:test");
const assert = require("node:assert/strict");
const { parse, match } = require("../public/inventory-intent");
const { inventoryTool } = require("../server/inventory-tool");
const Inv = require("../public/inventory");

delete process.env.AI_API_KEY;
const { runAgent } = require("../server/agent");

const stock = [
  { name: "Water bottles", quantity: 5, category: "Drinking water" },
  { name: "AA batteries", quantity: 4, category: "Tools and equipment" },
  { name: "Flashlight", quantity: 1, category: "Tools and equipment" },
  { name: "Canned beans", quantity: 3, category: "Food" },
];

const CASES = [
  ["What's in my inventory?", { kind: "list" }],
  ["what do I have", { kind: "list" }],
  ["List my supplies", { kind: "list" }],
  ["How many water bottles do I have?", { kind: "item", name: "water bottles" }],
  ["Do I have a flashlight?", { kind: "item", name: "flashlight" }],
  ["I found a crowbar. Add it.", { kind: "ops", ops: [{ op: "add", name: "Crowbar", quantity: 1 }] }],
  ["I found a crowbar, add it", { kind: "ops", ops: [{ op: "add", name: "Crowbar", quantity: 1 }] }],
  ["I found a first-aid kit", { kind: "ops", ops: [{ op: "add", name: "First-aid kit", quantity: 1 }] }],
  ["I have three more water bottles.", { kind: "ops", ops: [{ op: "add", name: "Water bottles", quantity: 3 }] }],
  ["Add 2 cans of tuna to my inventory", { kind: "ops", ops: [{ op: "add", name: "Cans of tuna", quantity: 2 }] }],
  ["Add 4 AA batteries", { kind: "ops", ops: [{ op: "add", name: "AA batteries", quantity: 4 }] }],
  ["I used two batteries.", { kind: "ops", ops: [{ op: "use", name: "Batteries", quantity: 2 }] }],
  ["I ate a can of beans", { kind: "ops", ops: [{ op: "use", name: "Can of beans", quantity: 1 }] }],
  ["Remove my flashlight.", { kind: "ops", ops: [{ op: "remove", name: "Flashlight", quantity: null, explicit: true }] }],
  ["I lost my flashlight", { kind: "ops", ops: [{ op: "remove", name: "Flashlight", quantity: 1 }] }],
];
for (const [msg, want] of CASES) {
  test("parse " + JSON.stringify(msg), () => {
    assert.deepEqual(parse(msg, stock), want);
  });
}

// Scenario messages must not be taken as inventory commands.
const NOT_INVENTORY = [
  "There has been a zombie outbreak. I am alone inside an office building.",
  "I used the stairs to get to the roof",
  "I have two more survivors with me",
  "Remove the debris from the door",
  "The main exit is blocked",
  "I lost my way in the dark",
];
for (const msg of NOT_INVENTORY) {
  test("not inventory: " + JSON.stringify(msg), () => {
    assert.equal(parse(msg, stock), null);
  });
}

test("match finds stored items by loose names", () => {
  assert.equal(match(stock, "batteries").name, "AA batteries");
  assert.equal(match(stock, "water bottle").name, "Water bottles");
  assert.equal(match(stock, "can of beans").name, "Canned beans");
  assert.equal(match(stock, "torch"), null);
});

test("server tool answers from the real inventory and resolves names", () => {
  const list = inventoryTool("What's in my inventory?", stock, "apocalypse");
  assert.equal(list.origin, "inventory");
  assert.match(list.answer, /4 items \(13 in total\): Water bottles \u00d75, AA batteries \u00d74, Flashlight \u00d71, Canned beans \u00d73/);
  assert.match(inventoryTool("How many water bottles do I have?", stock, "apocalypse").answer, /Water bottles \u00d75/);
  assert.match(inventoryTool("What's in my inventory?", [], "apocalypse").answer, /empty/);
  const used = inventoryTool("I used two batteries", stock, "apocalypse");
  assert.deepEqual(used.ops, [{ op: "use", name: "AA batteries", quantity: 2, found: true }]);
  assert.equal(inventoryTool("Remove my rope", stock, "apocalypse").ops[0].found, false);
});

test("adds reuse the stored name so loose names stack, but unrelated items stay separate", () => {
  assert.equal(inventoryTool("Add 1 water bottle", stock, "apocalypse").ops[0].name, "Water bottles");
  assert.equal(inventoryTool("Add 2 flashlights", stock, "apocalypse").ops[0].name, "Flashlight");
  assert.equal(inventoryTool("Add 2 bottles of juice", stock, "apocalypse").ops[0].name, "Bottles of juice");
});

test("inventory queries and ops work in both modes from the one shared store", () => {
  // General mode reads the same records (list, item) and applies add/use ops.
  assert.equal(inventoryTool("What's in my inventory?", stock, "general").origin, "inventory");
  assert.match(inventoryTool("How many water bottles do I have?", stock, "general").answer, /Water bottles \u00d75/);
  const used = inventoryTool("I used two batteries", stock, "general");
  assert.deepEqual(used.ops, [{ op: "use", name: "AA batteries", quantity: 2, found: true }]);
});

test("runAgent: inventory request gets an inventory reply; emergencies still come first", async () => {
  const r = await runAgent({ message: "What's in my inventory?", mode: "apocalypse", inventory: stock, history: [] });
  assert.equal(r.origin, "inventory");
  const e = await runAgent({ message: "My friend isn\u2019t breathing, add a first aid kit", mode: "apocalypse", inventory: stock, history: [] });
  assert.equal(e.origin, "safety-precheck");
  const s = await runAgent({ message: "There has been a zombie outbreak. I am alone in an office.", mode: "apocalypse", inventory: stock, history: [] });
  assert.equal(s.origin, "fallback");
});

test("tools get one slot each; consumables stack", () => {
  let items = Inv.add([], "Crowbar", 2, "");
  assert.equal(items.length, 2);
  assert.ok(items.every((i) => i.quantity === 1));
  items = Inv.add(items, "Crowbar", 1, "");
  assert.equal(items.length, 3);
  items = Inv.add(items, "Water bottles", 2, "");
  items = Inv.add(items, "Water bottles", 3, "");
  assert.equal(items.filter((i) => i.name === "Water bottles").length, 1);
  assert.equal(items.find((i) => i.name === "Water bottles").quantity, 5);
  assert.equal(Inv.isUnique("AA batteries"), false);
  assert.equal(Inv.isUnique("Rope"), false);
  assert.equal(Inv.isUnique("Flashlight"), true);
  assert.equal(Inv.add([], "Knife", 999, "").length, Inv.MAX_UNIQUE_ADD);
});
