// Builds the Express app. server/index.js starts it; tests build their own with small limits.
const path = require("path");
const express = require("express");
const https = require("https");
const { runAgent, safetyReply } = require("./agent");
const { sanitizeInventory } = require("./inventory");
const { sanitizeHistory, sanitizeUrgency } = require("./session");
const { createRateLimiter, envInt } = require("./ratelimit");
const knowledge = require("./knowledge");

// Allowed OSM amenity/healthcare tag combos for the nearby-search proxy.
// Keeping this list server-side prevents the client from querying arbitrary tags.
const ALLOWED_QUERIES = {
  hospital:        [["amenity","hospital"],["healthcare","hospital"]],
  clinic:          [["amenity","clinic"],["amenity","doctors"],["healthcare","clinic"]],
  "fire_station":  [["amenity","fire_station"]],
  "rooftop":       [["building","roof"],["building","yes"],["roof:shape","flat"]],
};

function buildOverpassQuery(key, lat, lng, radius) {
  const pairs = ALLOWED_QUERIES[key];
  if (!pairs) return null;
  const around = "(around:" + radius + "," + lat + "," + lng + ")";
  // nwr = node/way/relation — required prefix before the tag filter
  const parts = pairs.map(([k, v]) => "nwr[\"" + k + "\"=\"" + v + "\"]" + around + ";").join("");
  return "[out:json][timeout:30];(" + parts + ");out center tags 60;";
}

function httpsPost(url, body) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = Buffer.from(body, "utf8");
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname,
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Content-Length": data.length,
          "User-Agent": "SurvivalGuardian/1.0",
          "Accept": "application/json",
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          // Log first 200 chars so we can see if XML comes back
          if (!text.trim().startsWith("{")) {
            console.error("Overpass non-JSON response (" + res.statusCode + "):", text.slice(0, 200));
            reject(new Error("non-JSON response from Overpass"));
            return;
          }
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(text);
          } else {
            reject(new Error("upstream HTTP " + res.statusCode));
          }
        });
      }
    );
    req.on("error", reject);
    req.write(data);
    req.end();
  });
}

const MODES = ["general", "apocalypse"];
const MAX_MESSAGE_LENGTH = 2000;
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

  // Proxy for OpenStreetMap Overpass queries. The browser can't call Overpass directly
  // due to CORS on some deployments. This validates the query type and forwards it.
  app.get("/api/nearby", async (req, res) => {
    const { type, lat, lng, radius } = req.query;
    const latN = parseFloat(lat);
    const lngN = parseFloat(lng);
    const radN = Math.min(parseInt(radius, 10) || 5000, 20000);
    if (!ALLOWED_QUERIES[type]) return res.status(400).json({ error: "unknown type" });
    if (!isFinite(latN) || !isFinite(lngN) || latN < -90 || latN > 90 || lngN < -180 || lngN > 180) {
      return res.status(400).json({ error: "invalid coordinates" });
    }
    const query = buildOverpassQuery(type, latN, lngN, radN);
    const servers = [
      "https://overpass-api.de/api/interpreter",
      "https://overpass.kumi.systems/api/interpreter",
      "https://overpass.openstreetmap.ru/api/interpreter",
    ];
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    let lastErr = null;
    for (let i = 0; i < servers.length; i++) {
      if (i > 0) await sleep(1500); // brief pause before trying next server
      try {
        const body = await httpsPost(servers[i], "data=" + encodeURIComponent(query));
        const json = JSON.parse(body);
        return res.json({ elements: Array.isArray(json.elements) ? json.elements : [] });
      } catch (e) {
        lastErr = e;
      }
    }
    console.error("nearby proxy error:", lastErr && lastErr.message);
    res.status(502).json({ error: "overpass unavailable" });
  });

  app.post("/api/chat", express.json({ limit: MAX_BODY }), async (req, res) => {
    const { message, mode, inventory, history, previousUrgency } = req.body || {};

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
