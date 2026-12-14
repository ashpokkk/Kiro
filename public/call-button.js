// Always-visible "Call emergency services" button. One tap dials; it never waits for the
// network, the AI or the server. It is fixed to the bottom of the screen (thumb reach) and
// is added to every page and mode. Needs regions.js first.
(function () {
  if (!window.SGRegions || document.getElementById("call-bar")) return;

  const link = document.createElement("a");
  link.id = "call-bar";
  link.className = "call-bar";
  link.href = window.SGRegions.telHref();
  link.setAttribute("aria-label", window.SGRegions.callLabel() + " emergency services");

  const icon = document.createElement("span");
  icon.className = "call-bar-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = "\u260E\uFE0E"; // telephone

  const text = document.createElement("span");
  text.className = "call-bar-text";
  text.textContent = window.SGRegions.callLabel();

  link.append(icon, text);
  document.body.appendChild(link);
})();
