// Builds the Express app. server/index.js starts it; tests build their own with small limits.
const path = require("path");
const express = require("express");
const { runAgent, safetyReply } = require("./agent");
const { sanitizeInventory } = require("./inventory");
const { sanitizeHistory, sanitizeUrgency } = require("./session");
const { createRateLimiter, envInt } = require("./ratelimit");
const knowledge = require("./knowledge");
const nearby = require("./nearby");

function sanitizeMarkers(raw) {
  if (!raw || typeof raw !== "object") return null;
  const user = Array.isArray(raw.user)
    ? raw.user.slice(0, 40).map((m) => ({
        kind:     String(m.kind  || "").slice(0, 20),
        label:    String(m.label || "").slice(0, 60),
        severity: String(m.severity || "").slice(0, 20),
        lat:      Number(m.lat) || 0,
        lng:      Number(m.lng) || 0,
      })).filter((m) => m.kind && m.label)
    : [];
  return { user };
}

const MODES = ["general", "apocalypse"];
const MAX_MESSAGE_LENGTH = 2000;

// Sanitize status payload from the client. Keeps only the shape statusTool needs.
function sanitizeStatus(raw) {
  if (!raw || typeof raw !== "object") return null;
  const medications = Array.isArray(raw.medications)
    ? raw.medications
        .filter((m) => m && typeof m.name === "string")
        .slice(0, 20)
        .map((m) => ({
          name:    String(m.name).slice(0, 60),
          time:    typeof m.time === "string" ? m.time.slice(0, 10) : "",
          taken:   !!m.taken,
          overdue: !!m.overdue,
        }))
    : [];
  const h = raw.hydration && typeof raw.hydration === "object" ? raw.hydration : {};
  const n = raw.nutrition && typeof raw.nutrition === "object" ? raw.nutrition : {};
  return {
    hydration:   { consumedMl: Number(h.consumedMl) || 0, targetMl: Number(h.targetMl) || 2000 },
    nutrition:   { consumedKcal: Number(n.consumedKcal) || 0, targetKcal: n.targetKcal ? Number(n.targetKcal) : null },
    medications,
  };
}
// Largest chat request body. The browser sends at most 30 history entries (user text up to
// 2000 characters, replies up to 500) and 50 inventory items, about 45 KB of JSON.
const MAX_BODY = "64kb";

// Limits from the environment, with defaults sized for one person chatting.
function limitsFromEnv() {
  return {
    perClientMax: envInt("RATE_LIMIT_MAX", 10), // chat requests per client IP per window
    globalMax: envInt("RATE_LIMIT_GLOBAL_MAX", 60), // chat requests for the whole site per window
    windowMs: envInt("RATE_LIMIT_WINDOW_MS", 60000),
  };
}

// trustProxy: number of proxy hops in front of the app (1 on Render), so req.ip is the
// visitor's address and not the proxy's. Leave it unset when nothing sits in front, or
// clients could fake their address with an X-Forwarded-For header.
function createApp({ limits = limitsFromEnv(), trustProxy = envInt("TRUST_PROXY", 0), now } = {}) {
  const app = express();
  if (trustProxy > 0) app.set("trust proxy", trustProxy);

  const perClient = createRateLimiter({ max: limits.perClientMax, windowMs: limits.windowMs, now });
  const global = createRateLimiter({ max: limits.globalMax, windowMs: limits.windowMs, now });

  app.use(express.static(path.join(__dirname, "..", "public")));
  // Leaflet (map library), served from this app so the page loads no third-party script.
  app.use("/vendor/leaflet", express.static(path.join(path.dirname(require.resolve("leaflet")), ".")));
  // Three.js (3D item inspection), loaded by the browser only when a 3D item is opened.
  // (three's package "exports" hides package.json, so the folder is found from its main file.)
  const threeBuild = path.dirname(require.resolve("three"));
  app.use("/vendor/three", express.static(threeBuild));
  app.use("/vendor/three-addons", express.static(path.join(threeBuild, "..", "examples", "jsm")));

  // Used by the host (for example Render) to check that the app is up. No data, no AI call.
  app.get("/api/health", (req, res) => {
    res.json({ ok: true });
  });

  app.get("/api/knowledge", (req, res) => {
    res.json(knowledge.all());
  });

  // Nearby place search — delegates to server/nearby.js (Overpass, circuit-breaker, cache).
  app.get("/api/nearby", async (req, res) => {
    const { type, lat, lng, radius } = req.query;
    const latN = parseFloat(lat);
    const lngN = parseFloat(lng);
    const radN = Math.min(parseInt(radius, 10) || 5000, 20000);

    if (!nearby.KNOWN_TYPES.has(type))
      return res.status(400).json({ error: "unknown type" });
    if (!isFinite(latN) || !isFinite(lngN) || latN < -90 || latN > 90 || lngN < -180 || lngN > 180)
      return res.status(400).json({ error: "invalid coordinates" });

    try {
      const result = await nearby.search(type, latN, lngN, radN);
      // If stale, kick off a background refresh for next time
      if (result.stale) nearby.backgroundRefresh(type, latN, lngN, radN).catch(() => {});
      return res.json(result); // { elements, cached, stale }
    } catch (e) {
      console.error("nearby error:", e.message);
      return res.status(502).json({ error: "place search unavailable" });
    }
  });

  // Proxy for nearby place searches via Overpass (OSM, no key required).
  app.get("/api/nearby", async (req, res) => {
    const { type, lat, lng, radius } = req.query;
    const latN = parseFloat(lat);
    const lngN = parseFloat(lng);
    const radN = Math.min(parseInt(radius, 10) || 5000, 20000);

    if (!OVERPASS_TAGS[type]) return res.status(400).json({ error: "unknown type" });
    if (!isFinite(latN) || !isFinite(lngN) || latN < -90 || latN > 90 || lngN < -180 || lngN > 180) {
      return res.status(400).json({ error: "invalid coordinates" });
    }

    try {
      const elements = await overpassNearby(type, latN, lngN, radN);
      return res.json({ elements });
    } catch (e) {
      console.error("nearby proxy error:", e.message);
      return res.status(502).json({ error: "place search unavailable" });
    }
  });

  app.post("/api/chat", express.json({ limit: MAX_BODY }), async (req, res) => {
    const { message, mode, inventory, history, previousUrgency, status, markers } = req.body || {};

    // Every chat request counts, valid or not. The client IP is used only as a key here and
    // is never logged. A client already over its own limit does not use up the site-wide
    // budget, so one noisy visitor cannot lock everyone else out.
    const client = perClient.hit(req.ip || "unknown");
    const site = client.allowed ? global.hit("all") : { allowed: true, retryAfterSec: 0 };
    if (!client.allowed || !site.allowed) {
      // Over the limit, a life-threatening message still gets its safety steps. They are
      // static text and cost no AI call.
      if (typeof message === "string" && message.length <= MAX_MESSAGE_LENGTH && MODES.includes(mode)) {
        const safety = safetyReply({
          message: message.trim(),
          mode,
          history: sanitizeHistory(history),
          previousUrgency: sanitizeUrgency(previousUrgency),
        });
        if (safety) return res.json(safety);
      }
      const wait = Math.max(client.allowed ? 0 : client.retryAfterSec, site.allowed ? 0 : site.retryAfterSec);
      res.set("Retry-After", String(wait));
      return res.status(429).json({ error: "too many requests, please wait " + wait + " seconds and try again" });
    }

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ error: "message is required" });
    }
    if (message.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({ error: "message is too long" });
    }
    if (!MODES.includes(mode)) {
      return res.status(400).json({ error: "mode must be general or apocalypse" });
    }

    try {
      const result = await runAgent({
        message: message.trim(),
        mode,
        inventory: sanitizeInventory(inventory),
        status: sanitizeStatus(status),
        markers: sanitizeMarkers(markers),
        history: sanitizeHistory(history),
        previousUrgency: sanitizeUrgency(previousUrgency),
      });
      res.json(result);
    } catch (err) {
      console.error("agent error:", err.message);
      res.status(500).json({ error: "agent failed" });
    }
  });

  // Body-parser errors as JSON, so the UI can show them. Anything else is a plain 500.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err && err.type === "entity.too.large") return res.status(413).json({ error: "request is too large" });
    if (err && err.type === "entity.parse.failed") return res.status(400).json({ error: "request body is not valid JSON" });
    console.error("server error:", err && err.message);
    res.status(500).json({ error: "server error" });
  });

  return app;
}

module.exports = { createApp, MAX_MESSAGE_LENGTH, MAX_BODY };
