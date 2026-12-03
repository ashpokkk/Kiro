// Server-side inventory sanitising. The client is not trusted.
// Limits, categories and the category guess are shared with the browser module.
const { MAX_NAME, MAX_QTY, CATEGORIES, inferCategory } = require("../public/inventory");

const MAX_ITEMS = 50;

function sanitizeInventory(input) {
  if (!Array.isArray(input)) return [];
  const out = [];
  for (const item of input) {
    if (out.length >= MAX_ITEMS) break;
    if (!item || typeof item.name !== "string") continue;
    const name = item.name.replace(/\s+/g, " ").trim().slice(0, MAX_NAME);
    const quantity = Number(item.quantity);
    if (!name || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY) continue;
    const category = CATEGORIES.includes(item.category) ? item.category : inferCategory(name);
    out.push({ name, quantity, category });
  }
  return out;
}

module.exports = { sanitizeInventory };
