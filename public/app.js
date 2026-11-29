(function () {
  const messagesEl = document.getElementById("messages");
  const emptyEl = document.getElementById("empty-state");
  const form = document.getElementById("chat-form");
  const input = document.getElementById("chat-input");
  const sendBtn = document.getElementById("send-btn");
  const modeButtons = {
    general: document.getElementById("mode-general"),
    apocalypse: document.getElementById("mode-apocalypse"),
  };

  const MODE_KEY = "sg-mode";
  const THEMES = { general: "theme-field-ops", apocalypse: "theme-outbreak" };

  function loadMode() {
    try {
      const saved = localStorage.getItem(MODE_KEY);
      return saved === "apocalypse" ? "apocalypse" : "general";
    } catch (_) {
      return "general"; // storage unavailable (private mode etc.)
    }
  }

  let mode = loadMode();

  function setMode(next) {
    mode = next;
    document.body.classList.remove(THEMES.general, THEMES.apocalypse);
    document.body.classList.add(THEMES[next]);
    try { localStorage.setItem(MODE_KEY, next); } catch (_) { /* ignore */ }
    Object.entries(modeButtons).forEach(([key, btn]) => {
      const active = key === next;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }
  setMode(mode);
  modeButtons.general.addEventListener("click", () => setMode("general"));
  modeButtons.apocalypse.addEventListener("click", () => setMode("apocalypse"));

  function addMessage(text, kind) {
    if (emptyEl) emptyEl.remove();
    const div = document.createElement("div");
    div.className = "msg " + kind;
    div.textContent = text;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return div;
  }

  const badgeEl = document.getElementById("urgency-badge");
  const reasonEl = document.getElementById("urgency-reason");
  const originEl = document.getElementById("origin-note");
  const planEl = document.getElementById("plan-content");

  const ORIGIN_NOTES = {
    "safety-precheck": "Automatic safety instructions (keyword check). Not an AI assessment.",
    ai: "AI-generated assessment.",
    fallback: "Rule-based fallback guidance. Not an AI assessment.",
  };
  const PLAN_SECTIONS = [
    ["do", "Do this now"],
    ["next", "Next steps"],
    ["prepare", "Prepare"],
    ["avoid", "Avoid"],
  ];

  function setBadge(urgency) {
    const level = String(urgency || "").toLowerCase();
    const known = ["critical", "high", "moderate", "low"].includes(level);
    badgeEl.className = "badge " + (known ? "badge-" + level : "badge-none");
    badgeEl.textContent = known ? level.toUpperCase() : "No assessment yet";
  }

  function showPanelsLoading() {
    setBadge(null);
    badgeEl.textContent = "Assessing...";
    reasonEl.textContent = "";
    originEl.textContent = "";
    planEl.replaceChildren(textNode("p", "placeholder", "Preparing your plan..."));
  }

  function showPanelsError(message) {
    setBadge(null);
    badgeEl.textContent = "Unavailable";
    reasonEl.textContent = "";
    originEl.textContent = "";
    planEl.replaceChildren(textNode("p", "error-text", message));
  }

  function textNode(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    el.textContent = text;
    return el;
  }

  function renderPlan(data) {
    const frag = document.createDocumentFragment();
    PLAN_SECTIONS.forEach(([key, title]) => {
      const items = (data.plan && data.plan[key]) || [];
      if (items.length === 0) return;
      const section = document.createElement("div");
      section.className = "plan-section plan-" + key;
      section.appendChild(textNode("h3", "", title));
      const ol = document.createElement("ol");
      items.forEach((item) => ol.appendChild(textNode("li", "", item)));
      section.appendChild(ol);
      frag.appendChild(section);
    });
    const sources = data.sources || [];
    frag.appendChild(
      textNode(
        "p",
        "panel-note",
        sources.length
          ? "Sources: " + sources.map((s) => s.title || s.id).join("; ")
          : "Sources: none available yet (knowledge base not added)."
      )
    );
    planEl.replaceChildren(frag);
  }

  function renderResult(data, bubble) {
    setBadge(data.urgency);
    reasonEl.textContent = data.urgencyReason || "";
    originEl.textContent = ORIGIN_NOTES[data.origin] || "";
    renderPlan(data);

    const lines = [data.assessment || ""];
    if (data.questions && data.questions.length) {
      lines.push("", "Questions:", ...data.questions.map((q) => "- " + q));
    }
    bubble.textContent = lines.join("\n");
  }

  // ---------- Inventory (logic lives in inventory.js) ----------
  const invForm = document.getElementById("inventory-form");
  const invName = document.getElementById("inv-name");
  const invQty = document.getElementById("inv-qty");
  const invError = document.getElementById("inventory-error");
  const invNote = document.getElementById("inventory-note");
  const invList = document.getElementById("inventory-content");

  function getStorage() {
    try { return window.localStorage; } catch (_) { return null; }
  }
  const storage = getStorage();
  let inventoryItems = storage ? SGInventory.load(storage) : [];
  let canPersist = Boolean(storage);

  function persistInventory() {
    canPersist = storage ? SGInventory.save(storage, inventoryItems) : false;
    invNote.textContent = canPersist
      ? ""
      : "Storage is unavailable, so this inventory will be lost when you reload the page.";
  }

  function renderInventory() {
    if (inventoryItems.length === 0) {
      invList.replaceChildren(textNode("p", "placeholder", "No items yet. Add what you have with you."));
      return;
    }
    const ul = document.createElement("ul");
    ul.className = "inventory-list";
    inventoryItems.forEach((item) => {
      const li = document.createElement("li");
      li.appendChild(textNode("span", "inv-name", item.name));
      li.appendChild(textNode("span", "inv-qty", "x" + item.quantity));
      const btn = textNode("button", "inv-remove", "Remove");
      btn.type = "button";
      btn.setAttribute("aria-label", "Remove " + item.name);
      btn.addEventListener("click", () => {
        inventoryItems = SGInventory.remove(inventoryItems, item.id);
        persistInventory();
        renderInventory();
      });
      li.appendChild(btn);
      ul.appendChild(li);
    });
    invList.replaceChildren(ul);
  }

  invForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const result = SGInventory.validate(invName.value, invQty.value);
    if (!result.ok) {
      invError.textContent = result.error;
      return;
    }
    invError.textContent = "";
    inventoryItems = SGInventory.add(inventoryItems, result.name, result.quantity);
    persistInventory();
    renderInventory();
    invName.value = "";
    invQty.value = "1";
    invName.focus();
  });

  renderInventory();
  if (!storage) persistInventory();

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const message = input.value.trim();
    if (!message) return;

    addMessage(message, "user");
    input.value = "";
    sendBtn.disabled = true;
    const bubble = addMessage("Thinking...", "agent");
    showPanelsLoading();

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, mode, inventory: SGInventory.toPayload(inventoryItems) }),
      });
      if (!res.ok) {
        let detail = "";
        try { detail = (await res.json()).error || ""; } catch (_) { /* not JSON */ }
        throw new Error(detail || "Request failed (" + res.status + ")");
      }
      renderResult(await res.json(), bubble);
    } catch (err) {
      const text = "Could not get an assessment: " + err.message + ". If this is an emergency, contact your local emergency services.";
      bubble.className = "msg error";
      bubble.textContent = text;
      showPanelsError(text);
    } finally {
      sendBtn.disabled = false;
      input.focus();
    }
  });
})();
