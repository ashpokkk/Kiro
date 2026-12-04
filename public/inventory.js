// Inventory logic (no DOM). Browser: window.SGInventory. Node: module.exports.
(function (root) {
  const KEY = "sg-inventory";
  const MAX_NAME = 50;
  const MAX_QTY = 9999;

  const CATEGORIES = [
    "Food",
    "Drinking water",
    "Medical supplies",
    "Tools and equipment",
    "Shelter",
    "Clothing",
    "Communication devices",
    "Transportation",
    "Other resources",
  ];
  const DEFAULT_CATEGORY = "Other resources";

  const cleanName = (s) => String(s).replace(/\s+/g, " ").trim();

  // Keyword guess used when the user does not pick a category. Order matters.
  const CATEGORY_RULES = [
    ["Tools and equipment", /\b(water )?(filter|purif\w*|tablets?)\b/i],
    ["Medical supplies", /\b(first[- ]?aid|bandages?|medic\w*|gauze|antiseptic|splints?|tourniquets?|painkillers?|insulin|inhalers?)\b/i],
    ["Drinking water", /\b(water|canteen|hydration)\b/i],
    ["Food", /\b(food|rations?|canned|cans?|snacks?|bars?|rice|bread|biscuits?|nuts|meals?|noodles|beans|chips|crisps|cookies?|granola|mres?)\b/i],
    ["Communication devices", /\b(radio|phone|walkie[- ]?talkie|whistle|flares?|satellite|chargers?|power ?bank|signal mirror)\b/i],
    ["Shelter", /\b(tent|tarp|shelter|sleeping bag|blankets?|bivvy|bivouac)\b/i],
    ["Clothing", /\b(jackets?|coats?|boots?|shoes?|gloves?|hats?|socks?|clothes|clothing|raincoat|poncho|scarf)\b/i],
    ["Transportation", /\b(car|bike|bicycle|motorcycle|boat|truck|vehicle|scooter|canoe)\b/i],
    ["Tools and equipment", /\b(guns?|pistols?|handguns?|revolvers?|rifles?|shotguns?|firearms?|poles?|pipes?|rebar|knife|axe|hatchet|rope|flashlight|torch|lighter|matches|multi[- ]?tool|lantern|batter(y|ies)|compass|maps?|tools?|crowbar|hammer|duct tape|backpack|bag)\b/i],
  ];

  function inferCategory(name) {
    const text = cleanName(name == null ? "" : name);
    const hit = CATEGORY_RULES.find(([, re]) => re.test(text));
    return hit ? hit[0] : DEFAULT_CATEGORY;
  }

  // Returns { ok: true, name, quantity, category } or { ok: false, error }.
  // An empty category means "guess from the name".
  function validate(nameInput, quantityInput, categoryInput) {
    const name = cleanName(nameInput == null ? "" : nameInput);
    if (!name) return { ok: false, error: "Enter an item name." };
    if (name.length > MAX_NAME) return { ok: false, error: "Item name must be " + MAX_NAME + " characters or fewer." };

    const raw = String(quantityInput == null ? "" : quantityInput).trim();
    if (!/^\d+$/.test(raw)) return { ok: false, error: "Quantity must be a whole number from 1 to " + MAX_QTY + "." };
    const quantity = Number(raw);
    if (quantity < 1 || quantity > MAX_QTY) {
      return { ok: false, error: "Quantity must be a whole number from 1 to " + MAX_QTY + "." };
    }

    let category;
    if (categoryInput == null || categoryInput === "") category = inferCategory(name);
    else if (CATEGORIES.includes(categoryInput)) category = categoryInput;
    else return { ok: false, error: "Choose a category from the list." };

    return { ok: true, name, quantity, category };
  }

  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  const sameItem = (i, name, category) =>
    i.name.toLowerCase() === name.toLowerCase() && i.category === category;

  // Tools and gear you tell apart one by one (this crowbar, that flashlight) get their own
  // slot each, like equipment in a game. Consumables (water, food, batteries, rope) stack.
  const UNIQUE_RE = /\b(guns?|pistols?|handguns?|revolvers?|rifles?|shotguns?|firearms?|poles?|pipes?|rebar|crowbars?|knife|knives|axes?|hatchets?|machetes?|hammers?|wrench(es)?|multi[- ]?tools?|pliers|shovels?|spades?|saws?|screwdrivers?|flash ?lights?|torch(es)?|head ?lamps?|lanterns?|radios?|walkie[- ]?talkies?|phones?|compass(es)?|binoculars|backpacks?|rucksacks?|tents?|sleeping bags?|bicycles?|bikes?)\b/i;
  const MAX_UNIQUE_ADD = 20;
  const isUnique = (name) => UNIQUE_RE.test(String(name || ""));

  // Returns a new array. Stackable items with the same name and category (case-insensitive)
  // add to the quantity. Unique items get one new entry per unit, each with quantity 1.
  function add(items, name, quantity, category) {
    const cat = CATEGORIES.includes(category) ? category : inferCategory(name);
    if (isUnique(name)) {
      const n = Math.min(MAX_UNIQUE_ADD, Math.max(1, quantity));
      const fresh = Array.from({ length: n }, () => ({ id: newId(), name, quantity: 1, category: cat }));
      return [...items, ...fresh];
    }
    const existing = items.find((i) => sameItem(i, name, cat));
    if (existing) {
      return items.map((i) =>
        i === existing ? { ...i, quantity: Math.min(MAX_QTY, i.quantity + quantity) } : i
      );
    }
    return [...items, { id: newId(), name, quantity, category: cat }];
  }

  // Replaces name, quantity and category of one item. Returns { ok, items } or { ok: false, error }.
  function update(items, id, nameInput, quantityInput, categoryInput) {
    const target = items.find((i) => i.id === id);
    if (!target) return { ok: false, error: "That item no longer exists." };
    const v = validate(nameInput, quantityInput, categoryInput);
    if (!v.ok) return v;
    const clash = items.find((i) => i.id !== id && sameItem(i, v.name, v.category));
    if (clash) return { ok: false, error: "An item with that name already exists in this category." };
    return {
      ok: true,
      items: items.map((i) => (i.id === id ? { id, name: v.name, quantity: v.quantity, category: v.category } : i)),
    };
  }

  // Changes one item's quantity by delta (for + and - buttons). Stays within 1..MAX_QTY.
  function changeQuantity(items, id, delta) {
    return items.map((i) => {
      if (i.id !== id) return i;
      const next = i.quantity + delta;
      return next < 1 || next > MAX_QTY ? i : { ...i, quantity: next };
    });
  }

  function remove(items, id) {
    return items.filter((i) => i.id !== id);
  }

  // Groups items by category in CATEGORIES order. Empty categories are left out.
  function groupByCategory(items) {
    return CATEGORIES.map((category) => ({ category, items: items.filter((i) => i.category === category) })).filter(
      (g) => g.items.length > 0
    );
  }

  // Keeps only well-formed items; corrupt or missing data gives [].
  // Items saved before categories existed get a guessed category.
  function load(storage) {
    try {
      const parsed = JSON.parse(storage.getItem(KEY) || "[]");
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((i) => {
          if (!i || typeof i.id !== "string") return null;
          const v = validate(i.name, i.quantity, CATEGORIES.includes(i.category) ? i.category : "");
          return v.ok ? { id: i.id, name: v.name, quantity: v.quantity, category: v.category } : null;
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
  const toPayload = (items) => items.map((i) => ({ name: i.name, quantity: i.quantity, category: i.category }));

  const api = {
    KEY, MAX_NAME, MAX_QTY, CATEGORIES, DEFAULT_CATEGORY, MAX_UNIQUE_ADD,
    inferCategory, validate, isUnique, add, update, changeQuantity, remove, groupByCategory, load, save, toPayload,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SGInventory = api;
})(typeof window !== "undefined" ? window : this);
