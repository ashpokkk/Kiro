// Inventory panel: add form, items grouped by category, change quantity, edit, remove.
// Logic lives in inventory.js. Exposes window.SGInventoryUI = { getPayload, summary }
// and fires a "sg:inventory" event on document when the inventory changes.
(function () {
  const { el } = window.SGDom;
  const invForm = document.getElementById("inventory-form");
  const invName = document.getElementById("inv-name");
  const invQty = document.getElementById("inv-qty");
  const invCategory = document.getElementById("inv-category");
  const invError = document.getElementById("inventory-error");
  const invNote = document.getElementById("inventory-note");
  const invList = document.getElementById("inventory-content");

  function getStorage() {
    try { return window.localStorage; } catch (_) { return null; }
  }
  const storage = getStorage();
  let inventoryItems = storage ? SGInventory.load(storage) : [];
  let editingId = null;

  // Category choices, shared by the add form and the edit row.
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

  function persistInventory() {
    const saved = storage ? SGInventory.save(storage, inventoryItems) : false;
    invNote.textContent = saved
      ? ""
      : "Storage is unavailable, so this inventory will be lost when you reload the page.";
  }

  // Item count and how many of the categories have something in them (for the stat cards).
  function summary() {
    const used = new Set(inventoryItems.map((i) => i.category));
    return { items: inventoryItems.length, categories: used.size, total: SGInventory.CATEGORIES.length };
  }

  function notify() {
    document.dispatchEvent(new CustomEvent("sg:inventory"));
  }

  function commit() {
    persistInventory();
    renderInventory();
    notify();
  }

  function iconButton(label, text, className, onClick) {
    const btn = el("button", className, text);
    btn.type = "button";
    btn.setAttribute("aria-label", label);
    btn.addEventListener("click", onClick);
    return btn;
  }

  function itemRow(item) {
    const li = el("li", "inv-row");
    li.appendChild(el("span", "inv-name", item.name));

    const qty = el("span", "inv-qtybox");
    const minus = iconButton("Decrease quantity of " + item.name, "\u2212", "inv-step", () => {
      inventoryItems = SGInventory.changeQuantity(inventoryItems, item.id, -1);
      commit();
    });
    minus.disabled = item.quantity <= 1;
    const plus = iconButton("Increase quantity of " + item.name, "+", "inv-step", () => {
      inventoryItems = SGInventory.changeQuantity(inventoryItems, item.id, 1);
      commit();
    });
    plus.disabled = item.quantity >= SGInventory.MAX_QTY;
    qty.append(minus, el("span", "inv-qty", "x" + item.quantity), plus);
    li.appendChild(qty);

    li.appendChild(
      iconButton("Edit " + item.name, "Edit", "inv-remove", () => {
        editingId = item.id;
        invError.textContent = "";
        renderInventory();
      })
    );
    li.appendChild(
      iconButton("Remove " + item.name, "Remove", "inv-remove", () => {
        inventoryItems = SGInventory.remove(inventoryItems, item.id);
        if (editingId === item.id) editingId = null;
        commit();
      })
    );
    return li;
  }

  function editRow(item) {
    const li = el("li", "inv-row inv-editing");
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
    const cancel = iconButton("Cancel editing " + item.name, "Cancel", "inv-remove", () => {
      editingId = null;
      invError.textContent = "";
      renderInventory();
    });

    form.append(name, qty, category, save, cancel);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const result = SGInventory.update(inventoryItems, item.id, name.value, qty.value, category.value);
      if (!result.ok) {
        invError.textContent = result.error;
        return;
      }
      invError.textContent = "";
      inventoryItems = result.items;
      editingId = null;
      commit();
    });
    form.addEventListener("keydown", (e) => {
      if (e.key === "Escape") cancel.click();
    });
    li.appendChild(form);
    setTimeout(() => name.focus(), 0);
    return li;
  }

  function renderInventory() {
    if (inventoryItems.length === 0) {
      invList.replaceChildren(el("p", "placeholder", "No items yet. Add what you have with you."));
      return;
    }
    const groups = SGInventory.groupByCategory(inventoryItems).map((g) => {
      const section = el("section", "inv-group");
      section.appendChild(el("h3", "", g.category + " (" + g.items.length + ")"));
      const ul = el("ul", "inventory-list");
      g.items.forEach((item) => ul.appendChild(item.id === editingId ? editRow(item) : itemRow(item)));
      section.appendChild(ul);
      return section;
    });
    invList.replaceChildren(...groups);
  }

  invForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const result = SGInventory.validate(invName.value, invQty.value, invCategory.value);
    if (!result.ok) {
      invError.textContent = result.error;
      return;
    }
    invError.textContent = "";
    inventoryItems = SGInventory.add(inventoryItems, result.name, result.quantity, result.category);
    commit();
    invName.value = "";
    invQty.value = "1";
    invName.focus();
  });

  renderInventory();
  if (!storage) persistInventory();

  window.SGInventoryUI = { getPayload: () => SGInventory.toPayload(inventoryItems), summary };
})();
