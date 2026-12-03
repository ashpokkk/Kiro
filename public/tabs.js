// Section tabs (Assess, Inventory, Knowledge). Keyboard: arrows, Home, End.
// window.SGTabs = { show(name) }.
(function () {
  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));

  function show(name, moveFocus) {
    tabs.forEach((tab) => {
      const on = tab.dataset.tab === name;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      document.getElementById(tab.getAttribute("aria-controls")).hidden = !on;
      if (on && moveFocus) tab.focus();
    });
    window.scrollTo(0, 0);
    document.dispatchEvent(new CustomEvent("sg:tab", { detail: name }));
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => show(tab.dataset.tab));
    tab.addEventListener("keydown", (e) => {
      // Arrow keys skip tabs that are hidden (the Inventory tab in General mode).
      const visible = tabs.filter((t) => !t.hidden);
      const pos = visible.indexOf(tab);
      const keys = { ArrowRight: pos + 1, ArrowDown: pos + 1, ArrowLeft: pos - 1, ArrowUp: pos - 1, Home: 0, End: visible.length - 1 };
      if (!(e.key in keys)) return;
      e.preventDefault();
      show(visible[(keys[e.key] + visible.length) % visible.length].dataset.tab, true);
    });
  });

  window.SGTabs = { show };
})();
