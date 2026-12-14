// Chat, per-mode sessions and result panels. Inventory, knowledge base, gauge and tabs
// have their own scripts.
//
// Each mode (General, Apocalypse) has its own session: chat messages, history sent to the
// agent, last result. Switching mode switches session and never clears the other one.
// The page is drawn from the current session by renderSession().
(function () {
  const { el } = window.SGDom;

  const messagesEl = document.getElementById("messages");
  const emptyEl = document.getElementById("empty-state");
  const form = document.getElementById("chat-form");
  const input = document.getElementById("chat-input");
  const sendBtn = document.getElementById("send-btn");
  const newSessionBtn = document.getElementById("new-session-btn");
  const resolveBtn = document.getElementById("resolve-btn");
  const sessionInfoEl = document.getElementById("session-info");
  const situationEl = document.getElementById("situation-content");
  const bannerEl = document.getElementById("fiction-banner");
  const exitFictionBtn = document.getElementById("exit-apocalypse");
  const quickTitleEl = document.getElementById("quick-title");
  const quickListEl = document.getElementById("quick-list");
  const badgeEl = document.getElementById("urgency-badge");
  const reasonEl = document.getElementById("urgency-reason");
  const originEl = document.getElementById("origin-note");
  const planEl = document.getElementById("plan-content");
  const modeButtons = {
    general: document.getElementById("mode-general"),
    apocalypse: document.getElementById("mode-apocalypse"),
  };

  const MODE_KEY = "sg-mode";
  const SESSION_KEY = (m) => "sg-session-" + m;
  const THEMES = { general: "theme-field-ops", apocalypse: "theme-outbreak" };
  const LEVELS = ["Low", "Moderate", "High", "Critical"];
  const MAX_HISTORY = 30; // matches the server limit
  const MAX_SAVED_MESSAGES = 40;
  const MAX_LIST = 8;
  const MAX_TEXT = 500;

  const EMPTY_TEXT = {
    general: "Describe your situation to get started.",
    apocalypse: "Apocalypse Mode is fiction. Describe your scenario to get started.",
  };
  const PLACEHOLDER_FIRST = {
    general: "Describe your situation...",
    apocalypse: "Describe your fictional scenario...",
  };
  const PLACEHOLDER_UPDATE = "Add an update, for example: the exit is blocked...";
  const ORIGIN_NOTES = {
    "safety-precheck": "Automatic safety instructions (keyword check). Not an AI assessment.",
    ai: "AI-generated assessment.",
    fallback: "Rule-based fallback guidance. Not an AI assessment.",
  };
  const ORIGIN_SHORT = { "safety-precheck": "Safety check", ai: "AI", fallback: "Rule-based" };
  const PLAN_SECTIONS = [
    ["do", "Do this now"],
    ["next", "Next steps"],
    ["prepare", "Prepare"],
    ["avoid", "Avoid"],
  ];

  // Tap-to-fill starters: [icon, title, subtitle, text put in the input box].
  const STARTERS = {
    general: {
      title: "What's happening?",
      items: [
        ["\uD83C\uDF0D", "Earthquake", "Shaking or a damaged building", "There is an earthquake and I am "],
        ["\uD83C\uDF0A", "Flood", "Water rising or entering", "There is flooding near my house and "],
        ["\uD83D\uDC0D", "Snakebite", "Someone was bitten", "Someone was bitten by a snake and "],
        ["\uD83D\uDCA7", "No clean water", "Running out of drinking water", "I have run out of drinking water and "],
        ["\uD83E\uDE79", "Injury", "Someone is hurt or trapped", "Someone near me is injured and "],
        ["\uD83E\uDDED", "Lost or stranded", "No safe way home", "I am lost and "],
      ],
    },
    apocalypse: {
      title: "Choose a scenario",
      items: [
        ["\uD83E\uDDDF", "Outbreak nearby", "Infected creatures close", "There has been a zombie outbreak. I am "],
        ["\uD83C\uDFE2", "Trapped in a building", "Find exits and a safe room", "I am alone inside an office building and "],
        ["\uD83E\uDD6B", "Low on supplies", "Food and water running out", "We are running low on food and water and "],
        ["\uD83C\uDFDA\uFE0F", "Need shelter", "Find somewhere to hide", "I need a shelter. "],
        ["\uD83D\uDC65", "Other survivors", "Unknown people nearby", "I can hear people outside and "],
      ],
    },
  };
  // Quick updates once a session has started.
  const UPDATES = {
    general: ["The exit is blocked", "I have run out of drinking water", "Someone with me is injured", "I found a first-aid kit", "The danger has passed and we are safe now"],
    apocalypse: ["The main exit is blocked", "I can hear people outside", "I have run out of drinking water", "Someone with me is injured", "I found a first-aid kit", "What's in my inventory?"],
  };

  // ---------- Cleaning (live replies and saved data are treated the same) ----------
  const asText = (v) => (typeof v === "string" ? v.trim().slice(0, MAX_TEXT) : "");
  const asList = (v) => (Array.isArray(v) ? v.map(asText).filter(Boolean).slice(0, MAX_LIST) : []);

  // Returns a well-formed result object or null.
  function cleanResult(raw) {
    if (!raw || typeof raw !== "object") return null;
    const urgency = LEVELS.find((l) => l.toLowerCase() === String(raw.urgency || "").toLowerCase());
    if (!urgency) return null;
    const plan = raw.plan && typeof raw.plan === "object" ? raw.plan : {};
    const sources = Array.isArray(raw.sources)
      ? raw.sources
          .filter((s) => s && typeof s === "object")
          .map((s) => ({ id: asText(s.id), topic: asText(s.topic), title: asText(s.title), org: asText(s.org), url: typeof s.url === "string" ? s.url : "" }))
          .slice(0, 8)
      : [];
    return {
      urgency,
      urgencyReason: asText(raw.urgencyReason),
      assessment: asText(raw.assessment),
      threats: asList(raw.threats),
      questions: asList(raw.questions),
      changes: asList(raw.changes),
      plan: { do: asList(plan.do), next: asList(plan.next), prepare: asList(plan.prepare), avoid: asList(plan.avoid) },
      sources,
      origin: asText(raw.origin),
      mode: raw.mode === "apocalypse" ? "apocalypse" : "general",
    };
  }

  // ---------- Sessions ----------
  const newSessionId = () =>
    window.crypto && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : ("s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

  const freshSession = () => ({
    id: newSessionId(), // identifies the conversation to the server-side situation memory
    history: [], // [{ role: "user" | "assistant", text }] sent to the agent
    previousUrgency: null,
    criticalResolved: false, // set only by the "Situation resolved" button
    exchanges: 0,
    messages: [], // [{ kind: "user" | "agent" | "error", text, pending? }]
    last: null, // last cleaned result
    lastError: "",
    busy: false,
    draft: "",
  });

  function getStore() {
    try { return window.sessionStorage; } catch (_) { return null; }
  }
  const store = getStore();

  function restoreSession(mode) {
    const s = freshSession();
    if (!store) return s;
    try {
      const raw = JSON.parse(store.getItem(SESSION_KEY(mode)) || "null");
      if (!raw || typeof raw !== "object") return s;
      if (Array.isArray(raw.history)) {
        s.history = raw.history
          .filter((h) => h && (h.role === "user" || h.role === "assistant") && typeof h.text === "string")
          .map((h) => ({ role: h.role, text: h.text.slice(0, h.role === "user" ? 2000 : 500) }))
          .slice(-MAX_HISTORY);
      }
      s.previousUrgency = LEVELS.includes(raw.previousUrgency) ? raw.previousUrgency : null;
      s.criticalResolved = raw.criticalResolved === true;
      s.exchanges = Number.isInteger(raw.exchanges) && raw.exchanges > 0 ? raw.exchanges : 0;
      if (typeof raw.id === "string" && raw.id) s.id = raw.id; // keep the same server-side situation record
      if (Array.isArray(raw.messages)) {
        s.messages = raw.messages
          .filter((m) => m && ["user", "agent", "error"].includes(m.kind) && typeof m.text === "string")
          .map((m) => ({ kind: m.kind, text: m.text.slice(0, 4000) }))
          .slice(-MAX_SAVED_MESSAGES);
      }
      s.last = cleanResult(raw.last);
      s.lastError = asText(raw.lastError);
    } catch (_) {
      return freshSession();
    }
    return s;
  }

  function saveSession(mode) {
    if (!store) return;
    const s = sessions[mode];
    try {
      store.setItem(
        SESSION_KEY(mode),
        JSON.stringify({
          id: s.id,
          history: s.history,
          previousUrgency: s.previousUrgency,
          criticalResolved: s.criticalResolved,
          exchanges: s.exchanges,
          messages: s.messages.filter((m) => !m.pending).slice(-MAX_SAVED_MESSAGES),
          last: s.last,
          lastError: s.lastError,
        })
      );
    } catch (_) { /* storage full or blocked: the session still works in memory */ }
  }

  function loadMode() {
    try {
      return localStorage.getItem(MODE_KEY) === "apocalypse" ? "apocalypse" : "general";
    } catch (_) {
      return "general"; // storage unavailable (private mode etc.)
    }
  }

  let mode = loadMode();
  const sessions = { general: restoreSession("general"), apocalypse: restoreSession("apocalypse") };
  const current = () => sessions[mode];

  // ---------- Mode ----------
  function applyLabels() {
    document.querySelectorAll("[data-t-general]").forEach((node) => {
      node.textContent = mode === "apocalypse" ? node.dataset.tApocalypse : node.dataset.tGeneral;
    });
    const title = document.querySelector(".title-text");
    title.dataset.text = title.textContent;
  }

  function setTheme() {
    document.body.classList.remove(THEMES.general, THEMES.apocalypse);
    document.body.classList.add(THEMES[mode]);
    try { localStorage.setItem(MODE_KEY, mode); } catch (_) { /* ignore */ }
    Object.entries(modeButtons).forEach(([key, btn]) => {
      const active = key === mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    bannerEl.hidden = mode !== "apocalypse";
    // Inventory is an Apocalypse-only feature: hide its tab and stat card in General mode.
    const invOn = mode === "apocalypse";
    document.getElementById("tab-inventory").hidden = !invOn;
    document.getElementById("stat-inventory-card").hidden = !invOn;
    document.querySelector(".stats").classList.toggle("no-inv", !invOn);
    if (!invOn && !document.getElementById("view-inventory").hidden) window.SGTabs.show("assess");
    applyLabels();
    document.dispatchEvent(new CustomEvent("sg:mode", { detail: mode }));
  }

  // Switching mode shows that mode's own chat. Nothing is cleared.
  function switchMode(next) {
    if (next === mode) return;
    sessions[mode].draft = input.value;
    mode = next;
    setTheme();
    input.value = sessions[mode].draft;
    renderSession();
  }

  // ---------- Panels ----------
  function setBadge(urgency) {
    const level = String(urgency || "").toLowerCase();
    const known = LEVELS.some((l) => l.toLowerCase() === level);
    badgeEl.className = "badge " + (known ? "badge-" + level : "badge-none");
    badgeEl.textContent = known ? level.toUpperCase() : "No assessment yet";
    window.SGGauge.set(known ? LEVELS.find((l) => l.toLowerCase() === level) : null);
  }

  function resetPanels() {
    setBadge(null);
    reasonEl.textContent = "";
    originEl.textContent = "";
    planEl.replaceChildren(el("p", "placeholder", "Submit a situation to get a prioritized plan."));
    situationEl.replaceChildren(el("p", "placeholder", "Your situation summary, threats, and open questions appear here."));
  }

  function showPanelsLoading() {
    setBadge(null);
    badgeEl.textContent = "Assessing...";
    reasonEl.textContent = "";
    originEl.textContent = "";
    planEl.replaceChildren(el("p", "placeholder", "Preparing your plan..."));
    window.SGScan.mount(situationEl);
  }

  // A short, one-time alert when a reply is Critical: a red light in Apocalypse Mode, a red
  // outline on the plan in General Survival. Off with reduced motion (CSS).
  function alertFlash() {
    document.body.classList.remove("alert-flash");
    void document.body.offsetWidth;
    document.body.classList.add("alert-flash");
    setTimeout(() => document.body.classList.remove("alert-flash"), 1800);
  }

  function showPanelsError(message) {
    setBadge(null);
    badgeEl.textContent = "Unavailable";
    reasonEl.textContent = "";
    originEl.textContent = "";
    planEl.replaceChildren(el("p", "error-text", message));
    situationEl.replaceChildren(el("p", "error-text", message));
  }

  function listSection(title, items, className) {
    const section = el("div", "plan-section " + (className || ""));
    section.appendChild(el("h3", "", title));
    const ol = el("ol");
    items.forEach((item, i) => {
      const li = el("li", "", item);
      li.style.setProperty("--i", String(i)); // staggered reveal (CSS)
      ol.appendChild(li);
    });
    section.appendChild(ol);
    return section;
  }

  // Sources come only from the curated knowledge base. Links are shown only for https URLs.
  function renderSources(data) {
    const wrap = el("div", "sources");
    if (data.sources.length === 0) {
      wrap.appendChild(
        el("p", "panel-note", "Sources: no curated knowledge-base source matches this guidance. Contact local emergency services for real emergencies.")
      );
      return wrap;
    }
    wrap.appendChild(
      el(
        "p",
        "panel-note",
        data.mode === "apocalypse"
          ? "Real-world references (these are not about the fictional scenario):"
          : "Related sources from the knowledge base:"
      )
    );
    const ul = el("ul", "source-list");
    data.sources.forEach((s) => {
      const li = el("li");
      const label = (s.topic ? s.topic + ": " : "") + (s.title || s.id) + (s.org ? " (" + s.org + ")" : "");
      if (/^https:\/\//i.test(s.url)) {
        const a = el("a", "", label);
        a.href = s.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        li.appendChild(a);
      } else {
        li.textContent = label;
      }
      ul.appendChild(li);
    });
    wrap.appendChild(ul);
    if (data.origin === "ai") {
      wrap.appendChild(el("p", "panel-note", "AI-written text is not checked against these sources. Read them before relying on it."));
    }
    return wrap;
  }

  function renderPlan(data) {
    const frag = document.createDocumentFragment();
    PLAN_SECTIONS.forEach(([key, title]) => {
      const items = data.plan[key];
      if (items.length === 0) return;
      const critical = key === "do" && data.urgency === "Critical";
      frag.appendChild(
        listSection(critical ? "Emergency steps: do this now" : title, items, "plan-" + key + (critical ? " is-critical" : ""))
      );
    });
    frag.appendChild(renderSources(data));
    planEl.replaceChildren(frag);
  }

  function renderSituation(data) {
    const frag = document.createDocumentFragment();
    if (data.changes.length) frag.appendChild(listSection("What changed", data.changes, "sit-changes"));

    const summary = el("div", "plan-section sit-summary-card");
    summary.appendChild(el("h3", "", "Summary"));
    summary.appendChild(el("p", "sit-summary", data.assessment));
    frag.appendChild(summary);

    if (data.threats.length) {
      frag.appendChild(listSection("Identified threats", data.threats, "sit-threats"));
    } else {
      const none = el("div", "plan-section sit-threats");
      none.appendChild(el("h3", "", "Identified threats"));
      none.appendChild(el("p", "placeholder", "None identified yet."));
      frag.appendChild(none);
    }
    if (data.questions.length) frag.appendChild(listSection("Missing information", data.questions, "sit-questions"));
    situationEl.replaceChildren(frag);
  }

  function renderPanels(data) {
    // The map offers these threats as labels for markers you place (Apocalypse only).
    document.dispatchEvent(new CustomEvent("sg:result", { detail: { mode: data.mode, threats: data.threats } }));
    setBadge(data.urgency);
    reasonEl.textContent = data.urgencyReason;
    originEl.textContent = ORIGIN_NOTES[data.origin] || "";
    renderPlan(data);
    renderSituation(data);
  }

  // The chat bubble text for a result.
  function bubbleText(data) {
    const lines = [data.assessment];
    if (data.changes.length) lines.push("", "What changed:", ...data.changes.map((c) => "- " + c));
    if (data.questions.length) lines.push("", "Questions:", ...data.questions.map((q) => "- " + q));
    return lines.join("\n");
  }

  // A short digest of a reply, sent back as session context.
  function digest(data) {
    const actions = data.plan.do.slice(0, 3).join("; ");
    const questions = data.questions.slice(0, 2).join(" ");
    return (
      data.urgency + ". " + data.assessment +
      (actions ? " Actions: " + actions : "") +
      (questions ? " Open questions: " + questions : "")
    ).slice(0, 500);
  }

  // Structured follow-up context sent with every chat request: the last reply's open
  // questions and plan steps as their own fields, plus the resolve marker. The server
  // never has to parse these out of the digest string.
  function sessionContext(s) {
    return {
      openQuestions: s.last && Array.isArray(s.last.questions) ? s.last.questions.slice(0, 3) : [],
      currentPlan: s.last && s.last.plan ? s.last.plan.do.slice(0, 8) : [],
      criticalResolved: !!s.criticalResolved,
    };
  }

  // Chat text for a status reply (hydration / nutrition / medication ops from the chatbot).
  function statusReplyText(raw) {
    if (typeof raw.answer === "string" && raw.answer) return "Status: " + raw.answer;
    if (!window.SGStatusUI) return "Status: could not update — status module not loaded.";
    const results = window.SGStatusUI.applyOps(raw.ops);
    if (!results.length) return "Status: I could not identify what to log. Try: \"I drank 500 ml of water\" or \"I ate a banana\".";
    const lines = ["Status updated:", ...results.map((r) => (r.ok ? "\u2713 " : "\u2717 ") + r.text)];
    if (results.some((r) => r.ok)) lines.push("Your Status tab has been updated.");
    return lines.join("\n");
  }

  // Chat text for an inventory reply. Changes are applied first and only confirmed if they
  // really happened and were saved.
  function inventoryReplyText(raw) {
    if (typeof raw.answer === "string" && raw.answer) return "Inventory: " + raw.answer.slice(0, 1500);
    const { results, saved, items } = window.SGInventoryUI.apply(raw.ops);
    if (!results.length) return "Inventory: I could not tell which item you meant. Try, for example: add 2 water bottles.";
    const lines = ["Inventory updated:", ...results.map((r) => (r.ok ? "\u2713 " : "\u2717 ") + r.text)];
    if (results.some((r) => r.ok)) {
      lines.push("You now have " + items + (items === 1 ? " item" : " items") + ". See the Supplies tab.");
      if (!saved) lines.push("Warning: this browser could not save the change, so it will be lost when you reload.");
    }
    return lines.join("\n");
  }

  // ---------- Quick starters and updates ----------
  function fillInput(text) {
    input.value = text;
    input.focus();
    input.setSelectionRange(text.length, text.length);
  }

  function renderQuick() {
    const s = current();
    quickListEl.replaceChildren();
    if (s.exchanges === 0 && !s.busy) {
      const set = STARTERS[mode];
      quickTitleEl.textContent = set.title;
      quickListEl.className = "quick-list quick-starters";
      set.items.forEach(([icon, title, sub, text]) => {
        const li = el("li");
        const btn = el("button", "qp");
        btn.type = "button";
        btn.appendChild(el("span", "qp-icon", icon));
        const copy = el("span", "qp-text");
        copy.appendChild(el("strong", "", title));
        copy.appendChild(el("small", "", sub));
        btn.appendChild(copy);
        btn.addEventListener("click", () => fillInput(text));
        li.appendChild(btn);
        quickListEl.appendChild(li);
      });
    } else if (s.exchanges > 0) {
      quickTitleEl.textContent = "Quick updates";
      quickListEl.className = "quick-list quick-chips";
      UPDATES[mode].forEach((text) => {
        const li = el("li");
        const btn = el("button", "qp-chip", text);
        btn.type = "button";
        btn.addEventListener("click", () => fillInput(text));
        li.appendChild(btn);
        quickListEl.appendChild(li);
      });
    } else {
      quickTitleEl.textContent = "";
    }
  }

  // ---------- Stats ----------
  function updateStats() {
    const s = current();
    const inv = window.SGInventoryUI ? window.SGInventoryUI.summary() : { items: 0, categories: 0, total: 9 };
    document.getElementById("stat-items").textContent = String(inv.items);
    document.getElementById("stat-categories").textContent = inv.categories + " of " + inv.total + " categories";
    document.getElementById("stat-session").textContent = String(s.exchanges);
    document.getElementById("stat-origin").textContent = s.last ? ORIGIN_SHORT[s.last.origin] || "Unknown" : "None yet";
  }

  // ---------- Rendering ----------
  function updateSessionUi() {
    const s = current();
    sessionInfoEl.textContent =
      s.exchanges === 0
        ? "No session yet."
        : "Session: " + s.exchanges + (s.exchanges === 1 ? " message" : " messages") +
          ". This chat is separate from the " + (mode === "apocalypse" ? "General" : "Apocalypse") + " chat.";
    sendBtn.textContent = s.exchanges === 0 ? "Assess" : "Send update";
    sendBtn.disabled = s.busy;
    input.placeholder = s.exchanges === 0 ? PLACEHOLDER_FIRST[mode] : PLACEHOLDER_UPDATE;
    newSessionBtn.disabled = s.exchanges === 0 && s.messages.length === 0;
    // The resolve button appears only while this session is Critical and not yet resolved.
    resolveBtn.hidden = !(s.previousUrgency === "Critical" && !s.criticalResolved);
    resolveBtn.disabled = s.busy;
  }

  function renderSession() {
    const s = current();
    if (s.messages.length === 0) {
      emptyEl.textContent = EMPTY_TEXT[mode];
      messagesEl.replaceChildren(emptyEl);
    } else {
      messagesEl.replaceChildren(...s.messages.map((m) => el("div", "msg " + m.kind, m.text)));
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    if (s.busy) showPanelsLoading();
    else if (s.last) renderPanels(s.last);
    else if (s.lastError) showPanelsError(s.lastError);
    else resetPanels();

    updateSessionUi();
    renderQuick();
    updateStats();
  }

  // ---------- Events ----------
  modeButtons.general.addEventListener("click", () => switchMode("general"));
  modeButtons.apocalypse.addEventListener("click", () => switchMode("apocalypse"));
  exitFictionBtn.addEventListener("click", () => switchMode("general"));

  // Clears only the current mode's chat.
  newSessionBtn.addEventListener("click", () => {
    sessions[mode] = freshSession();
    if (store) { try { store.removeItem(SESSION_KEY(mode)); } catch (_) { /* ignore */ } }
    renderSession();
    input.focus();
  });

  // "Situation resolved": the ONLY action that clears the Critical floor for this
  // session. It tells the server explicitly; the server records it, stops flooring
  // later replies and says so in its reply. A new session also starts unfloored.
  resolveBtn.addEventListener("click", async () => {
    const s = current();
    if (s.busy || s.previousUrgency !== "Critical" || s.criticalResolved) return;
    const reqMode = mode;
    const userEntry = { role: "user", text: "The situation is resolved." };
    const pending = { kind: "agent", text: "Marking the situation resolved...", pending: true };
    s.busy = true;
    s.messages.push({ kind: "user", text: "The situation is resolved." }, pending);
    renderSession();
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "The situation is resolved: everyone is safe and emergency services are no longer needed.",
          mode: reqMode,
          clientId: window.SGAppSync ? window.SGAppSync.clientId() : null,
          sessionId: s.id,
          location: window.SGMapUI ? window.SGMapUI.getLocation() : null,
          history: s.history,
          previousUrgency: s.previousUrgency,
          ...sessionContext(s),
          criticalResolved: true,
        }),
      });
      if (!res.ok) throw new Error("Request failed (" + res.status + ")");
      const data = cleanResult(await res.json());
      if (!data) throw new Error("The server sent a reply the app could not read");
      if (sessions[reqMode] !== s) return; // chat cleared or switched while waiting
      s.criticalResolved = true;
      s.history = [...s.history, userEntry, { role: "assistant", text: digest(data) }].slice(-MAX_HISTORY);
      s.previousUrgency = data.urgency;
      s.exchanges += 1;
      s.last = data;
      s.lastError = "";
      pending.kind = "agent";
      pending.text = bubbleText(data);
      delete pending.pending;
    } catch (err) {
      if (sessions[reqMode] !== s) return;
      pending.kind = "error";
      pending.text = "Could not mark the situation resolved: " + err.message;
      delete pending.pending;
    } finally {
      if (sessions[reqMode] === s) {
        s.busy = false;
        saveSession(reqMode);
        if (mode === reqMode) {
          renderSession();
          input.focus();
        }
      }
    }
  });

  document.addEventListener("sg:inventory", updateStats);
  document.addEventListener("sg:status", updateStats);

  // How long a follow-up server call may take after an on-device safety reply.
  const ENRICH_TIMEOUT_MS = 8000;

  // Best-effort follow-up after an on-device safety reply: asks the server about the same
  // message, so it can add sources (or the weapon notice). A slow, asleep or offline
  // server is ignored: the on-device reply stands. Only another safety reply may replace it.
  async function enrichFromServer(s, reqMode, message, priorHistory, priorUrgency, pending, localData) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ENRICH_TIMEOUT_MS);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ctl.signal,
        body: JSON.stringify({
          message,
          mode: reqMode,
          clientId: window.SGAppSync ? window.SGAppSync.clientId() : null,
          sessionId: s.id,
          location: window.SGMapUI ? window.SGMapUI.getLocation() : null,
          history: priorHistory,
          previousUrgency: priorUrgency,
          ...sessionContext(s),
        }),
      });
      if (!res.ok) return;
      const data = cleanResult(await res.json());
      if (!data || data.origin !== "safety-precheck") return;
      if (sessions[reqMode] !== s || s.last !== localData) return; // chat cleared or moved on
      s.last = data;
      pending.text = bubbleText(data);
      saveSession(reqMode);
      if (mode === reqMode) renderSession();
    } catch (_) {
      /* offline or asleep: the on-device reply stands */
    } finally {
      clearTimeout(timer);
    }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const message = input.value.trim();
    const s = current();
    if (!message || s.busy) return;

    const reqMode = mode;
    const userEntry = { role: "user", text: message };
    const pending = { kind: "agent", text: "Thinking...", pending: true };

    // Instant on-device safety check: runs in the browser, needs no network and does not
    // wait for the server to wake up. The server is asked afterwards, in the background.
    let localData = null;
    try {
      const localRaw = window.SGSafety
        ? window.SGSafety.precheck(message, reqMode, window.SGRegions ? window.SGRegions.contactText() : "")
        : null;
      localData = localRaw ? cleanResult(localRaw) : null;
    } catch (_) {
      localData = null; // never let the local check block the normal path
    }
    if (localData) {
      const priorHistory = s.history;
      const priorUrgency = s.previousUrgency;
      s.messages.push({ kind: "user", text: message }, pending);
      pending.kind = "agent";
      pending.text = bubbleText(localData);
      delete pending.pending;
      s.history = [...s.history, userEntry, { role: "assistant", text: digest(localData) }].slice(-MAX_HISTORY);
      s.previousUrgency = localData.urgency;
      s.exchanges += 1;
      s.last = localData;
      s.lastError = "";
      input.value = "";
      saveSession(reqMode);
      if (mode === reqMode) {
        renderSession();
        alertFlash();
        input.focus();
      }
      enrichFromServer(s, reqMode, message, priorHistory, priorUrgency, pending, localData);
      return;
    }

    s.busy = true;
    s.messages.push({ kind: "user", text: message }, pending);
    input.value = "";
    renderSession();

    const failWith = (text) => {
      // Keep what the user said, so it is still part of the context when they try again.
      s.history = [...s.history, userEntry].slice(-MAX_HISTORY);
      s.exchanges += 1;
      s.last = null;
      s.lastError = text;
      pending.kind = "error";
      pending.text = text;
      delete pending.pending;
    };

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          mode: reqMode,
          clientId: window.SGAppSync ? window.SGAppSync.clientId() : null,
          sessionId: s.id,
          location: window.SGMapUI ? window.SGMapUI.getLocation() : null,
          history: s.history,
          previousUrgency: s.previousUrgency,
          ...sessionContext(s),
        }),
      });
      if (!res.ok) {
        let detail = "";
        try { detail = (await res.json()).error || ""; } catch (_) { /* not JSON */ }
        throw new Error(detail || "Request failed (" + res.status + ")");
      }
      const raw = await res.json();
      // A server-confirmed application state (chat-initiated inventory/status
      // changes were already applied server-side) canonicalizes the UI.
      if (raw && raw.appState && window.SGAppSync) window.SGAppSync.acceptState(raw.appState);
      if (raw && raw.origin === "inventory") {
        // Inventory request: apply it to the one inventory store, then report what actually
        // happened. The assessment panels keep the last assessment.
        if (sessions[reqMode] !== s) return;
        const text = inventoryReplyText(raw);
        s.history = [...s.history, userEntry, { role: "assistant", text: text.slice(0, 500) }].slice(-MAX_HISTORY);
        s.exchanges += 1;
        s.lastError = "";
        pending.kind = "agent";
        pending.text = text;
        delete pending.pending;
        return;
      }
      if (raw && raw.origin === "status") {
        // Status request: apply ops and report what happened.
        if (sessions[reqMode] !== s) return;
        const text = statusReplyText(raw);
        s.history = [...s.history, userEntry, { role: "assistant", text: text.slice(0, 500) }].slice(-MAX_HISTORY);
        s.exchanges += 1;
        s.lastError = "";
        pending.kind = "agent";
        pending.text = text;
        delete pending.pending;
        return;
      }
      if (raw && raw.origin === "map") {
        // Map query answered without AI.
        if (sessions[reqMode] !== s) return;
        const text = typeof raw.answer === "string" ? raw.answer : "Map: no result.";
        s.history = [...s.history, userEntry, { role: "assistant", text: text.slice(0, 500) }].slice(-MAX_HISTORY);
        s.exchanges += 1;
        s.lastError = "";
        pending.kind = "agent";
        pending.text = text;
        delete pending.pending;
        return;
      }
      const data = cleanResult(raw);
      if (!data) throw new Error("The server sent a reply the app could not read");
      if (sessions[reqMode] !== s) return; // this chat was cleared while waiting
      // Let the scan finish on screen with the real result before the panels change.
      if (mode === reqMode) await window.SGScan.finish(data);
      if (sessions[reqMode] !== s) return;
      if (data.urgency === "Critical" && mode === reqMode) alertFlash();
      s.history = [...s.history, userEntry, { role: "assistant", text: digest(data) }].slice(-MAX_HISTORY);
      s.previousUrgency = data.urgency;
      s.exchanges += 1;
      s.last = data;
      s.lastError = "";
      pending.kind = "agent";
      pending.text = bubbleText(data);
      delete pending.pending;
    } catch (err) {
      if (sessions[reqMode] !== s) return;
      window.SGScan.fail();
      failWith("Could not get an assessment: " + err.message + ". If this is an emergency, contact your local emergency services.");
    } finally {
      if (sessions[reqMode] === s) {
        s.busy = false;
        saveSession(reqMode);
        if (mode === reqMode) {
          renderSession();
          input.focus();
        }
      }
    }
  });

  // Local time in the Apocalypse HUD header (the device's own clock).
  const clockEl = document.getElementById("hud-clock");
  function tick() {
    const now = new Date();
    clockEl.textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    clockEl.dateTime = now.toISOString();
  }
  tick();
  setInterval(tick, 30000);

  setTheme();
  input.value = current().draft;
  renderSession();
})();
