// Server-side inventory sanitising. The client is not trusted.
const MAX_ITEMS = 50;
const MAX_NAME = 50;
const MAX_QTY = 9999;

function sanitizeInventory(input) {
  if (!Array.isArray(input)) return [];
  const out = [];
  for (const item of input) {
    if (out.length >= MAX_ITEMS) break;
    if (!item || typeof item.name !== "string") continue;
    const name = item.name.replace(/\s+/g, " ").trim().slice(0, MAX_NAME);
    const quantity = Number(item.quantity);
    if (!name || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY) continue;
    out.push({ name, quantity });
  }
  return out;
}

module.exports = { sanitizeInventory };
