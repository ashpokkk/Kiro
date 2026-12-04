// Chat inventory tool. The inventory itself lives in the browser (one store, also used by
// the Supplies screen) and arrives with each request, already sanitised.
// Questions are answered from that data. Changes come back as operations; the browser
// applies them to the store and reports the real outcome, so nothing is claimed as done
// before it has happened. No AI call.
const { parse, match } = require("../public/inventory-intent");
const { MAX_QTY } = require("../public/inventory");

const MAX_OPS = 6;

const line = (i) => i.name + " \u00d7" + i.quantity;

function listAnswer(items) {
  if (!items.length) return "Your inventory is empty. Add supplies on the Supplies screen, or tell me, for example: add 2 water bottles.";
  const total = items.reduce((n, i) => n + i.quantity, 0);
  return "You have " + items.length + (items.length === 1 ? " item" : " items") + " (" + total + " in total): " + items.map(line).join(", ") + ".";
}

function itemAnswer(items, name) {
  const found = items.filter((i) => match([i], name));
  if (!found.length) return "There is no " + name + " in your inventory.";
  const total = found.reduce((n, i) => n + i.quantity, 0);
  return found.length > 1
    ? "You have " + total + " " + name + " (" + found.length + " separate items: " + found.map(line).join(", ") + ")."
    : "You have " + line(found[0]) + ".";
}

// Returns null when the message is not an inventory request.
function inventoryTool(message, items, mode) {
  // Inventory lives in Apocalypse Mode, but "I found X" / "I have X" / "add X" phrases
  // should work in General mode too so survivors can track supplies naturally.
  const intent = parse(message, items);
  if (!intent) return null;
  // Inventory reads and add/use/remove ops work in both modes; General mode
  // skips only apocalypse-lore phrasings the parser cannot classify.
  if (mode !== "apocalypse" && !["ops", "list", "item"].includes(intent.kind)) return null;
  if (mode !== "apocalypse" && intent.kind === "ops" &&
      !intent.ops.some((o) => ["add","use","remove"].includes(o.op))) return null;
  const base = { origin: "inventory", mode };
  if (intent.kind === "list") return { ...base, answer: listAnswer(items), ops: [] };
  if (intent.kind === "item") return { ...base, answer: itemAnswer(items, intent.name), ops: [] };
  const ops = intent.ops.slice(0, MAX_OPS).map((o) => {
    // Adds reuse the stored name when it is clearly the same item, so "water bottle" stacks
    // onto "Water bottles" and "crowbars" gets the same name as the existing "Crowbar".
    const target = o.op === "add" ? match(items, o.name, true) : match(items, o.name);
    return {
      op: o.op,
      name: (target ? target.name : o.name).slice(0, 50),
      quantity: o.quantity == null ? null : Math.min(MAX_QTY, Math.max(1, Math.floor(o.quantity))),
      found: o.op === "add" ? true : !!target,
      // (for adds, `target` only renames to the stored item; a new item is fine too)
    };
  });
  return { ...base, answer: "", ops };
}

module.exports = { inventoryTool, listAnswer, itemAnswer };
