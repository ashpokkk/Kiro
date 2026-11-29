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

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const message = input.value.trim();
    if (!message) return;

    addMessage(message, "user");
    input.value = "";
    sendBtn.disabled = true;
    const loading = addMessage("Thinking...", "agent");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, mode, inventory: [] }),
      });
      if (!res.ok) throw new Error("Request failed (" + res.status + ")");
      const data = await res.json();
      // Skeleton: show the structured JSON as-is. Panels are wired in later slices.
      loading.textContent = JSON.stringify(data, null, 2);
    } catch (err) {
      loading.className = "msg error";
      loading.textContent = "Something went wrong: " + err.message;
    } finally {
      sendBtn.disabled = false;
      input.focus();
    }
  });
})();
