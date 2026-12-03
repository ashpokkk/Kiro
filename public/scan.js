// Recon scan: shows an assessment while it runs, then completes with the real result.
// The steps are what the server actually does: receive the report, run the safety check,
// then assess (AI or rule-based). The final line reports the real threat count.
// The radar sweep only shows that work is in progress. It never places threats at positions,
// because the app has no location data for them.
// window.SGScan = { mount(container), finish(result) -> Promise, fail() }
(function () {
  const { el } = window.SGDom;
  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const STEPS = ["Report received", "Running the safety check", "Assessing the situation"];

  const RADAR =
    '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
    '<defs><linearGradient id="scan-wedge" x1="0" y1="0" x2="1" y2="0">' +
    '<stop offset="0" stop-color="currentColor" stop-opacity="0"/><stop offset="1" stop-color="currentColor" stop-opacity=".55"/></linearGradient></defs>' +
    '<circle cx="50" cy="50" r="46" class="scan-ring"/><circle cx="50" cy="50" r="31" class="scan-ring"/>' +
    '<circle cx="50" cy="50" r="16" class="scan-ring"/>' +
    '<path d="M50 4 V96 M4 50 H96" class="scan-cross"/>' +
    '<g class="scan-sweep"><path d="M50 50 L50 4 A46 46 0 0 1 89.8 27 Z" fill="url(#scan-wedge)"/>' +
    '<path d="M50 50 L89.8 27" class="scan-arm"/></g>' +
    '<circle cx="50" cy="50" r="46" class="scan-ping"/>' +
    '<circle cx="50" cy="50" r="2.6" class="scan-core"/></svg>';

  let current = null;

  function stopTimers() {
    if (current) current.timers.forEach(clearTimeout);
  }

  function setStep(n) {
    if (!current) return;
    current.lines.forEach((li, i) => {
      li.classList.toggle("is-done", i < n);
      li.classList.toggle("is-active", i === n);
    });
  }

  function mount(container) {
    stopTimers();
    const root = el("div", "scan");
    root.setAttribute("role", "status");
    const radar = el("div", "scan-radar");
    radar.innerHTML = RADAR;
    const list = el("ol", "scan-steps");
    const lines = STEPS.map((text) => {
      const li = el("li", "scan-step", text);
      list.appendChild(li);
      return li;
    });
    const bar = el("div", "scan-bar");
    bar.appendChild(el("span", "scan-bar-fill"));
    root.append(radar, list, bar);
    container.replaceChildren(root);
    current = { root, lines, timers: [] };
    setStep(0);
    if (reduced()) {
      setStep(2);
    } else {
      current.timers.push(setTimeout(() => setStep(1), 600));
      current.timers.push(setTimeout(() => setStep(2), 1300));
    }
  }

  // Marks every step done and shows the result line. Resolves once the user has seen it.
  function finish(result) {
    return new Promise((resolve) => {
      if (!current || !current.root.isConnected) return resolve();
      stopTimers();
      setStep(STEPS.length);
      const n = result && Array.isArray(result.threats) ? result.threats.length : 0;
      const level = result && result.urgency ? result.urgency : "";
      const text =
        "Complete: " + (n === 0 ? "no threats identified yet" : n + (n === 1 ? " threat" : " threats") + " identified") +
        (level ? ", urgency " + level : "");
      const line = el("li", "scan-step is-result", text);
      current.lines[0].parentNode.appendChild(line);
      current.root.classList.add("is-complete");
      current.root.dataset.level = level.toLowerCase();
      const root = current.root;
      current = null;
      setTimeout(resolve, reduced() ? 0 : root.isConnected ? 900 : 0);
    });
  }

  function fail() {
    if (!current) return;
    stopTimers();
    current.root.classList.add("is-failed");
    current = null;
  }

  window.SGScan = { mount, finish, fail };
})();
