// Urgency gauge: a half-circle dial with four zones and a needle.
// window.SGGauge = { set(level) } where level is Low | Moderate | High | Critical | null.
(function () {
  const container = document.getElementById("urgency-gauge");
  const NS = "http://www.w3.org/2000/svg";
  const LEVELS = ["Low", "Moderate", "High", "Critical"];
  const NEEDLE_ANGLE = { Low: -67.5, Moderate: -22.5, High: 22.5, Critical: 67.5 };
  const REST_ANGLE = -90;
  const CX = 100, CY = 100, R = 76;

  const svgEl = (name, attrs) => {
    const node = document.createElementNS(NS, name);
    Object.entries(attrs || {}).forEach(([k, v]) => node.setAttribute(k, v));
    return node;
  };

  // Point on the dial for a math angle in degrees (180 = left, 0 = right).
  const point = (deg, radius) => {
    const rad = (deg * Math.PI) / 180;
    return [CX + radius * Math.cos(rad), CY - radius * Math.sin(rad)];
  };

  function arc(fromDeg, toDeg) {
    const [x1, y1] = point(fromDeg, R);
    const [x2, y2] = point(toDeg, R);
    return "M" + x1.toFixed(2) + " " + y1.toFixed(2) + " A" + R + " " + R + " 0 0 1 " + x2.toFixed(2) + " " + y2.toFixed(2);
  }

  const svg = svgEl("svg", { viewBox: "0 0 200 122", class: "gauge-svg", "aria-hidden": "true", focusable: "false" });

  LEVELS.forEach((_, i) => {
    const from = 180 - i * 45 - 1.5;
    const to = 180 - (i + 1) * 45 + 1.5;
    svg.appendChild(svgEl("path", { d: arc(from, to), class: "g-seg g-seg-" + i, fill: "none", "stroke-width": "15" }));
  });

  // Tick marks every 15 degrees.
  for (let deg = 180; deg >= 0; deg -= 15) {
    const [x1, y1] = point(deg, R + 11);
    const [x2, y2] = point(deg, R + 15);
    svg.appendChild(svgEl("line", { x1: x1.toFixed(1), y1: y1.toFixed(1), x2: x2.toFixed(1), y2: y2.toFixed(1), class: "g-tick" }));
  }

  const needle = svgEl("g", { class: "g-needle" });
  needle.appendChild(svgEl("line", { x1: CX, y1: CY, x2: CX, y2: CY - 62, class: "g-needle-line" }));
  svg.appendChild(needle);
  svg.appendChild(svgEl("circle", { cx: CX, cy: CY, r: 7, class: "g-hub" }));

  const low = svgEl("text", { x: 22, y: 118, class: "g-label", "text-anchor": "middle" });
  low.textContent = "LOW";
  const crit = svgEl("text", { x: 178, y: 118, class: "g-label", "text-anchor": "middle" });
  crit.textContent = "CRIT";
  svg.append(low, crit);

  container.setAttribute("role", "img");
  container.appendChild(svg);

  function setAngle(deg) {
    needle.style.transformOrigin = CX + "px " + CY + "px";
    needle.style.transform = "rotate(" + deg + "deg)";
  }

  function set(level) {
    const known = LEVELS.includes(level);
    setAngle(known ? NEEDLE_ANGLE[level] : REST_ANGLE);
    container.dataset.level = known ? level.toLowerCase() : "none";
    container.setAttribute("aria-label", known ? "Urgency gauge: " + level : "Urgency gauge: no assessment yet");
  }

  set(null);
  window.SGGauge = { set };
})();
