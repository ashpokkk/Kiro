// Supplies screen: an equipment grid with a drawn object per item, "+" slots that open the
// add form, and a detail panel (inspect, quantity, edit, remove). Data and rules live in
// inventory.js; pictures come from item-art.js. Everything shown here is the real,
// saved inventory.
// Exposes window.SGInventoryUI = { getPayload, summary } and fires "sg:inventory" on
// document when the inventory changes.
(function () {
  const { el } = window.SGDom;
  const Art = window.SGItemArt;
  const invForm = document.getElementById("inventory-form");
  const invName = document.getElementById("inv-name");
  const invQty = document.getElementById("inv-qty");
  const invCategory = document.getElementById("inv-category");
  const invError = document.getElementById("inventory-error");
  const invNote = document.getElementById("inventory-note");
  const invStatus = document.getElementById("inventory-status");
  const grid = document.getElementById("inventory-content");
  const detail = document.getElementById("inv-detail");

  const MIN_SLOTS = 12;
  const reducedMotion = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function getStorage() {
    try { return window.localStorage; } catch (_) { return null; }
  }
  const storage = getStorage();
  let items = storage ? SGInventory.load(storage) : [];
  let selectedId = null;
  let editing = false;
  // One-shot animation cues, used by the next render only.
  let freshIds = new Set();
  let bumps = new Map(); // id -> { from, delta }

  // ---------- Helpers ----------
  function fillCategoryOptions(select, withAuto) {
    const options = [];
    if (withAuto) {
      const auto = el("option", "", "Category: guess from name");
      auto.value = "";
      options.push(auto);
    }
    SGInventory.CATEGORIES.forEach((c) => {
      const o = el("option", "", c);
      o.value = c;
      options.push(o);
    });
    select.replaceChildren(...options);
  }
  fillCategoryOptions(invCategory, true);

  // The picture markup is built by item-art.js from fixed strings only.
  function artNode(item, className) {
    const wrap = el("span", className);
    wrap.innerHTML = Art.svg(Art.keyFor(item.name, item.category));
    return wrap;
  }

  function button(className, text, label, onClick) {
    const b = el("button", className, text);
    b.type = "button";
    if (label) b.setAttribute("aria-label", label);
    b.addEventListener("click", onClick);
    return b;
  }

  function say(text) {
    invStatus.textContent = text;
    invStatus.classList.remove("is-shown");
    void invStatus.offsetWidth; // restart the CSS animation
    invStatus.classList.add("is-shown");
  }

  function persist() {
    const saved = storage ? SGInventory.save(storage, items) : false;
    invNote.textContent = saved ? "" : "Storage is unavailable, so this inventory will be lost when you reload the page.";
  }

  function summary() {
    const used = new Set(items.map((i) => i.category));
    return { items: items.length, categories: used.size, total: SGInventory.CATEGORIES.length };
  }

  function commit() {
    persist();
    render();
    document.dispatchEvent(new CustomEvent("sg:inventory"));
  }

  // Counts up or down to the new number on a quantity badge.
  function rollCount(node, from, to) {
    if (reducedMotion() || from === to) { node.textContent = String(to); return; }
    const start = performance.now();
    const dur = 420;
    const step = (t) => {
      const p = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      node.textContent = String(Math.round(from + (to - from) * eased));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ---------- Grid ----------
  function tile(item, index) {
    const li = el("li", "inv-cell");
    const b = el("button", "inv-tile");
    b.type = "button";
    b.dataset.id = item.id;
    b.style.setProperty("--i", String(index));
    const selected = item.id === selectedId;
    b.setAttribute("aria-pressed", String(selected));
    b.setAttribute("aria-label", item.name + ", quantity " + item.quantity + ", " + item.category + ". Inspect.");
    if (selected) b.classList.add("is-selected");

    b.appendChild(artNode(item, "inv-art"));
    b.appendChild(el("span", "inv-tile-name", item.name));
    const badge = el("span", "inv-badge");
    badge.setAttribute("aria-hidden", "true");
    const count = el("span", "inv-count", String(item.quantity));
    badge.append(el("span", "inv-x", "\u00d7"), count);
    b.appendChild(badge);

    if (freshIds.has(item.id)) {
      b.classList.add("is-new");
      const chip = el("span", "inv-new", "New");
      chip.setAttribute("aria-hidden", "true");
      b.appendChild(chip);
    }
    const bump = bumps.get(item.id);
    if (bump) {
      b.classList.add("is-bump");
      const d = el("span", "inv-delta", (bump.delta > 0 ? "+" : "\u2212") + Math.abs(bump.delta));
      d.setAttribute("aria-hidden", "true");
      b.appendChild(d);
      rollCount(count, bump.from, item.quantity);
    }

    b.addEventListener("click", () => select(item.id));
    li.appendChild(b);
    return li;
  }

  function emptySlot(i) {
    const li = el("li", "inv-cell");
    const b = button("inv-slot", "+", i === 0 ? "Add an item" : "Add an item (empty slot)", openAddForm);
    if (i > 0) b.tabIndex = -1; // one empty slot in the tab order is enough
    li.appendChild(b);
    return li;
  }

  function render() {
    const cells = items.map((item, i) => tile(item, i));
    const total = Math.max(MIN_SLOTS, Math.ceil((items.length + 1) / 4) * 4);
    for (let i = 0; items.length + i < total; i++) cells.push(emptySlot(i));
    grid.replaceChildren(...cells);
    grid.classList.toggle("is-empty", items.length === 0);
    freshIds = new Set();
    bumps = new Map();
    renderDetail();
  }

  // Arrow keys move between tiles, row by row.
  grid.addEventListener("keydown", (e) => {
    const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];
    if (!keys.includes(e.key)) return;
    const all = Array.from(grid.querySelectorAll(".inv-tile, .inv-slot"));
    const i = all.indexOf(document.activeElement);
    if (i < 0) return;
    const firstTop = all[0].offsetTop;
    const cols = Math.max(1, all.filter((n) => n.offsetTop === firstTop).length);
    const target = { ArrowLeft: i - 1, ArrowRight: i + 1, ArrowUp: i - cols, ArrowDown: i + cols, Home: 0, End: all.length - 1 }[e.key];
    if (target >= 0 && target < all.length) {
      e.preventDefault();
      all[target].focus();
    }
  });

  function openAddForm() {
    invForm.classList.remove("is-calling");
    void invForm.offsetWidth;
    invForm.classList.add("is-calling");
    invForm.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
    invName.focus();
  }

  // ---------- Detail panel ----------
  function select(id) {
    selectedId = id;
    editing = false;
    invError.textContent = "";
    render();
    detail.classList.remove("is-opening");
    void detail.offsetWidth;
    detail.classList.add("is-opening");
  }

  function closeDetail() {
    selectedId = null;
    editing = false;
    render();
  }

  // Tilts the object toward the pointer, like turning it in your hand.
  function attachTilt(stage, turntable) {
    if (reducedMotion()) return;
    stage.addEventListener("pointermove", (e) => {
      if (stage.classList.contains("has-3d")) return; // the 3D view handles the pointer
      const r = stage.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      turntable.style.setProperty("--ry", (x * 40).toFixed(1) + "deg");
      turntable.style.setProperty("--rx", (-y * 26).toFixed(1) + "deg");
      stage.style.setProperty("--lx", ((x + 0.5) * 100).toFixed(0) + "%");
      stage.style.setProperty("--ly", ((y + 0.5) * 100).toFixed(0) + "%");
      stage.classList.add("is-handled");
    });
    stage.addEventListener("pointerleave", () => {
      turntable.style.removeProperty("--ry");
      turntable.style.removeProperty("--rx");
      stage.classList.remove("is-handled");
    });
  }

  function renderDetail() {
    const item = items.find((i) => i.id === selectedId);
    if (!item) {
      selectedId = null;
      const empty = el("div", "inv-d-empty");
      empty.appendChild(el("p", "inv-d-hint", items.length ? "Select an item to inspect it." : "Your supplies appear here. Add what you have with you."));
      detail.replaceChildren(el("h2", "card-title", "Inspect"), empty);
      detail.classList.remove("has-item");
      return;
    }
    detail.classList.add("has-item");
    const key = Art.keyFor(item.name, item.category);

    const stage = el("div", "inv-stage");
    const turntable = el("div", "inv-turntable");
    turntable.appendChild(artNode(item, "inv-d-art"));
    stage.append(turntable, el("span", "inv-stage-light"));
    attachTilt(stage, turntable);
    // Real-time 3D for items that have a model. If it cannot load, the drawing stays.
    if (window.SG3D && window.SG3D.has(key)) {
      const hint = el("span", "inv-3d-hint", "Drag to turn");
      hint.setAttribute("aria-hidden", "true");
      stage.appendChild(hint);
      window.SG3D.show(stage, key, item.id).catch(() => false);
    }

    const name = el("h3", "inv-d-name", item.name);
    const meta = el("p", "inv-d-meta", item.category + " \u00b7 " + Art.LABELS[key]);

    const qtyRow = el("div", "inv-d-qty");
    const minus = button("inv-step", "\u2212", "Decrease quantity of " + item.name, () => changeQty(item.id, -1));
    minus.disabled = item.quantity <= 1;
    const plus = button("inv-step", "+", "Increase quantity of " + item.name, () => changeQty(item.id, 1));
    plus.disabled = item.quantity >= SGInventory.MAX_QTY;
    const out = el("output", "inv-d-count", String(item.quantity));
    out.setAttribute("aria-label", "Quantity");
    qtyRow.append(el("span", "inv-d-label", "Quantity"), minus, out, plus);

    const parts = [el("h2", "card-title", "Inspect"), stage, name, meta, qtyRow];

    if (editing) {
      parts.push(editForm(item));
    } else {
      const actions = el("div", "inv-d-actions");
      actions.append(
        button("secondary-btn", "Edit", "Edit " + item.name, () => {
          editing = true;
          renderDetail();
        }),
        button("secondary-btn inv-danger", "Remove", "Remove " + item.name, () => removeItem(item.id)),
        button("secondary-btn", "Close", "Close inspection", closeDetail)
      );
      parts.push(actions);
    }
    parts.push(el("p", "panel-note", "Recorded by you. Plans in Apocalypse Mode take this list into account."));
    detail.replaceChildren(...parts);
  }

  function editForm(item) {
    const form = el("form", "inv-edit-form");
    form.noValidate = true;
    const name = el("input");
    name.type = "text";
    name.value = item.name;
    name.maxLength = 60;
    name.setAttribute("aria-label", "Item name");
    const qty = el("input");
    qty.type = "number";
    qty.min = "1";
    qty.max = String(SGInventory.MAX_QTY);
    qty.step = "1";
    qty.value = String(item.quantity);
    qty.setAttribute("aria-label", "Quantity");
    const category = el("select");
    category.setAttribute("aria-label", "Category");
    fillCategoryOptions(category, false);
    category.value = item.category;
    const save = el("button", "inv-save", "Save");
    save.type = "submit";
    const cancel = button("secondary-btn", "Cancel", "Cancel editing " + item.name, () => {
      editing = false;
      invError.textContent = "";
      renderDetail();
    });
    form.append(name, qty, category, save, cancel);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const before = item.quantity;
      const result = SGInventory.update(items, item.id, name.value, qty.value, category.value);
      if (!result.ok) {
        invError.textContent = result.error;
        return;
      }
      invError.textContent = "";
      items = result.items;
      const after = items.find((i) => i.id === item.id);
      if (after && after.quantity !== before) bumps.set(item.id, { from: before, delta: after.quantity - before });
      editing = false;
      say("Updated: " + after.name + " \u00d7" + after.quantity);
      commit();
    });
    form.addEventListener("keydown", (e) => {
      if (e.key === "Escape") cancel.click();
    });
    setTimeout(() => name.focus(), 0);
    return form;
  }

  // ---------- Changes ----------
  function changeQty(id, delta) {
    const before = items.find((i) => i.id === id);
    if (!before) return;
    items = SGInventory.changeQuantity(items, id, delta);
    const after = items.find((i) => i.id === id);
    if (after.quantity !== before.quantity) {
      bumps.set(id, { from: before.quantity, delta: after.quantity - before.quantity });
      say(after.name + ": " + after.quantity);
    }
    commit();
  }

  // Plays the exit animation, then removes the item for real.
  function removeItem(id) {
    const item = items.find((i) => i.id === id);
    if (!item) return;
    const done = () => {
      items = SGInventory.remove(items, id);
      if (selectedId === id) { selectedId = null; editing = false; }
      say("Removed: " + item.name);
      commit();
    };
    const node = grid.querySelector('.inv-tile[data-id="' + CSS.escape(id) + '"]');
    if (!node || reducedMotion()) return done();
    detail.classList.add("is-closing");
    node.classList.add("is-leaving");
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      detail.classList.remove("is-closing");
      done();
    };
    node.addEventListener("animationend", finish, { once: true });
    setTimeout(finish, 600); // in case the animation does not run
  }

  invForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const result = SGInventory.validate(invName.value, invQty.value, invCategory.value);
    if (!result.ok) {
      invError.textContent = result.error;
      return;
    }
    invError.textContent = "";
    const ids = new Set(items.map((i) => i.id));
    const old = new Map(items.map((i) => [i.id, i.quantity]));
    items = SGInventory.add(items, result.name, result.quantity, result.category);
    const added = items.find((i) => !ids.has(i.id));
    const merged = items.find((i) => old.has(i.id) && old.get(i.id) !== i.quantity);
    if (added) {
      freshIds.add(added.id);
      selectedId = added.id;
      say("Added: " + added.name + " \u00d7" + added.quantity);
    } else if (merged) {
      bumps.set(merged.id, { from: old.get(merged.id), delta: merged.quantity - old.get(merged.id) });
      selectedId = merged.id;
      say(merged.name + ": " + old.get(merged.id) + " \u2192 " + merged.quantity);
    }
    editing = false;
    commit();
    invName.value = "";
    invQty.value = "1";
    invCategory.value = "";
    invName.focus();
  });

  // When the Supplies screen opens, the tiles arrive one after another.
  document.addEventListener("sg:tab", (e) => {
    if (e.detail !== "inventory") return;
    grid.classList.remove("is-entering");
    void grid.offsetWidth;
    grid.classList.add("is-entering");
    setTimeout(() => grid.classList.remove("is-entering"), 1200);
  });

  render();
  if (!storage) persist();

  window.SGInventoryUI = { getPayload: () => SGInventory.toPayload(items), summary };
})();
