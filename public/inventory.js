// Inventory logic (no DOM). Browser: window.SGInventory. Node: module.exports.
(function (root) {
  const KEY = "sg-inventory";
  const MAX_NAME = 50;
  const MAX_QTY = 9999;

  const cleanName = (s) => String(s).replace(/\s+/g, " ").trim();

  // Returns { ok: true, name, quantity } or { ok: false, error }.
  function validate(nameInput, quantityInput) {
    const name = cleanName(nameInput == null ? "" : nameInput);
    if (!name) return { ok: false, error: "Enter an item name." };
    if (name.length > MAX_NAME) return { ok: false, error: "Item name must be " + MAX_NAME + " characters or fewer." };

    const raw = String(quantityInput == null ? "" : quantityInput).trim();
    if (!/^\d+$/.test(raw)) return { ok: false, error: "Quantity must be a whole number from 1 to " + MAX_QTY + "." };
    const quantity = Number(raw);
    if (quantity < 1 || quantity > MAX_QTY) {
      return { ok: false, error: "Quantity must be a whole number from 1 to " + MAX_QTY + "." };
    }
    return { ok: true, name, quantity };
  }

  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  // Returns a new array. Same name (case-insensitive) adds to the existing quantity.
  function add(items, name, quantity) {
    const key = name.toLowerCase();
    const existing = items.find((i) => i.name.toLowerCase() === key);
    if (existing) {
      return items.map((i) =>
        i === existing ? { ...i, quantity: Math.min(MAX_QTY, i.quantity + quantity) } : i
      );
    }
    return [...items, { id: newId(), name, quantity }];
  }

  function remove(items, id) {
    return items.filter((i) => i.id !== id);
  }

  // Keeps only well-formed items; corrupt or missing data gives [].
  function load(storage) {
    try {
      const parsed = JSON.parse(storage.getItem(KEY) || "[]");
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((i) => {
          if (!i || typeof i.id !== "string") return null;
          const v = validate(i.name, i.quantity);
          return v.ok ? { id: i.id, name: v.name, quantity: v.quantity } : null;
        })
        .filter(Boolean);
    } catch (_) {
      return [];
    }
  }

  // Returns true if saved, false if storage is unavailable or full.
  function save(storage, items) {
    try {
      storage.setItem(KEY, JSON.stringify(items));
      return true;
    } catch (_) {
      return false;
    }
  }

  // Shape sent to the server with each chat request.
  const toPayload = (items) => items.map((i) => ({ name: i.name, quantity: i.quantity }));

  const api = { KEY, MAX_NAME, MAX_QTY, validate, add, remove, load, save, toPayload };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SGInventory = api;
})(typeof window !== "undefined" ? window : this);
