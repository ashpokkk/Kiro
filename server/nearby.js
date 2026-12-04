// Reliable nearby-place search.
// Tries Overpass servers in order with per-request timeouts, exponential back-off,
// and a per-server circuit breaker. Caches successful results in memory so the map
// stays usable when providers are unavailable.
//
// Public API:
//   search(type, lat, lng, radius) → Promise<{ elements, cached, stale }>
//   KNOWN_TYPES  — set of valid type strings
"use strict";

// ── OSM tag definitions ───────────────────────────────────────────────────────
const OSM_TAGS = {
  hospital:     [["amenity", "hospital"]],
  clinic:       [["amenity", "clinic"]],
  police:       [["amenity", "police"]],
  fire_station: [["amenity", "fire_station"]],
  pharmacy:     [["amenity", "pharmacy"]],
  water_source: [["amenity", "drinking_water"], ["natural", "spring"], ["man_made", "water_well"]],
  fuel_station: [["amenity", "fuel"]],
  supermarket:  [["shop", "supermarket"], ["shop", "convenience"], ["shop", "grocery"]],
};
const KNOWN_TYPES = new Set(Object.keys(OSM_TAGS));

const SERVERS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter",
];

// ── Config ────────────────────────────────────────────────────────────────────
const REQUEST_TIMEOUT_MS  = 15000;  // per individual server attempt
const CIRCUIT_OPEN_MS     = 90000;  // ignore a server for 90 s after failure
const CACHE_FRESH_MS      = 10 * 60 * 1000;  // 10 min — results are "fresh"
const CACHE_STALE_MS      = 30 * 24 * 60 * 60 * 1000;  // 1 hr  — still usable but show "cached"
const CACHE_MAX_ENTRIES   = 200;
const GRID_DEG            = 0.05;   // ~5 km cell for cache key

// ── Circuit breaker state (in-process, resets on server restart) ──────────────
// failAt[url] = timestamp of last failure; we skip that server until CIRCUIT_OPEN_MS passes
const failAt = {};
function isOpen(url)  { return failAt[url] && (Date.now() - failAt[url] < CIRCUIT_OPEN_MS); }
function markFail(url){ failAt[url] = Date.now(); }
function markOk(url)  { delete failAt[url]; }

// ── In-memory cache ───────────────────────────────────────────────────────────
// key: "type:gridLat:gridLng:radius"
const cache = new Map();
const fs = require("fs");
const path = require("path");
const CACHE_FILE = path.join(__dirname, "..", "data", "nearby-cache.json");
try {
  const saved = JSON.parse(fs.readFileSync(CACHE_FILE, "utf8"));
  for (const [k, v] of saved) cache.set(k, v);
} catch (_) { /* no saved cache yet */ }
function saveCache() {
  try { fs.writeFileSync(CACHE_FILE, JSON.stringify([...cache])); } catch (_) {}
}

function cacheKey(type, lat, lng, radius) {
  const gLat = Math.floor(lat / GRID_DEG);
  const gLng = Math.floor(lng / GRID_DEG);
  return type + ":" + gLat + ":" + gLng + ":" + radius;
}

function cacheGet(key) {
  return cache.get(key) || null;
}

function cachePut(key, elements) {
  if (cache.size >= CACHE_MAX_ENTRIES) {
    // Evict oldest entry
    cache.delete(cache.keys().next().value);
  }
  cache.set(key, { elements, ts: Date.now() });
  saveCache();
}

// ── HTTP helpers ──────────────────────────────────────────────────────────────
const https = require("https");

function httpsPost(url, body, timeoutMs) {
  return new Promise((resolve, reject) => {
    const u    = new URL(url);
    const data = Buffer.from(body, "utf8");
    let done   = false;

    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      req.destroy();
      reject(new Error("timeout after " + timeoutMs + "ms"));
    }, timeoutMs);

    const req = https.request(
      {
        hostname: u.hostname, path: u.pathname, method: "POST",
        headers: {
          "Content-Type":   "application/x-www-form-urlencoded",
          "Content-Length": data.length,
          "User-Agent":     "SurvivalGuardian/1.0 (ayeshaeman112@gmail.com)",
          "Accept":         "application/json",
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          const text = Buffer.concat(chunks).toString("utf8");
          const trimmed = text.trimStart();
          // Reject non-JSON (HTML error pages, XML capacity notices, etc.)
          if (!trimmed.startsWith("{")) {
            reject(new Error("non-JSON response (HTTP " + res.statusCode + "): " + trimmed.slice(0, 80)));
            return;
          }
          if (res.statusCode >= 400) {
            reject(new Error("HTTP " + res.statusCode));
            return;
          }
          resolve(text);
        });
      }
    );
    req.on("error", (e) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      reject(e);
    });
    req.write(data);
    req.end();
  });
}

// ── Overpass query builder ────────────────────────────────────────────────────
function buildQuery(type, lat, lng, radius) {
  const pairs = OSM_TAGS[type];
  const around = "(around:" + radius + "," +
    lat.toFixed(6) + "," + lng.toFixed(6) + ")";
  const parts = pairs
    .map(([k, v]) => "nwr[\"" + k + "\"=\"" + v + "\"]" + around + ";")
    .join("");
  return "[out:json][timeout:25];(" + parts + ");out center tags 60;";
}

function normalise(elements) {
  return elements
    .map((e) => ({
      lat:  e.lat  != null ? e.lat  : (e.center && e.center.lat),
      lng:  e.lon  != null ? e.lon  : (e.center && e.center.lon),
      tags: Object.assign({}, e.tags || {}, {
        name: (e.tags && (e.tags["name:en"] || e.tags["name"])) || "",
      }),
    }))
    .filter((p) => p.lat != null && p.lng != null);
}

// ── Core search ───────────────────────────────────────────────────────────────
// In-flight dedup: key → Promise
const inflight = new Map();

async function tryOnce(url, body, timeoutMs) {
  const text = await httpsPost(url, body, timeoutMs);
  const json = JSON.parse(text);
  if (!Array.isArray(json.elements)) throw new Error("missing elements array");
  markOk(url);
  return normalise(json.elements);
}

// Ask ALL Overpass servers at the same time; the first good answer wins.
async function fetchFresh(type, lat, lng, radius) {
  const query = buildQuery(type, lat, lng, radius);
  const body  = "data=" + encodeURIComponent(query);

  for (let round = 1; round <= 2; round++) {
    let urls = SERVERS.filter((u) => !isOpen(u));
    if (urls.length === 0) urls = SERVERS;

    try {
      return await Promise.any(
        urls.map((url) =>
          tryOnce(url, body, REQUEST_TIMEOUT_MS).catch((err) => {
            markFail(url);
            console.error("[nearby] " + url + " failed:", err.message);
            throw err;
          })
        )
      );
    } catch (_) {
      if (round < 2) await new Promise((r) => setTimeout(r, 2000));
    }
  }

  // Backup: Nominatim
  try {
    const places = await fetchNominatim(type, lat, lng, radius);
    if (places.length) {
      console.warn("[nearby] using Nominatim backup");
      return places;
    }
  } catch (err) {
    console.error("[nearby] Nominatim failed:", err.message);
  }
  throw new Error("all Overpass servers unavailable");
}

/**
 * search(type, lat, lng, radius)
 * Returns { elements: [...], cached: bool, stale: bool }
 * Throws only when no data at all is available.
 */
async function search(type, lat, lng, radius) {
  if (!KNOWN_TYPES.has(type)) throw new Error("unknown type: " + type);

  const key     = cacheKey(type, lat, lng, radius);
  const cached  = cacheGet(key);
  const age     = cached ? Date.now() - cached.ts : Infinity;
  const isFresh = age < CACHE_FRESH_MS;
  const isStale = age < CACHE_STALE_MS;

  // Fresh cache → return immediately
  if (cached && isFresh) {
    return { elements: cached.elements, cached: true, stale: false };
  }

  // Dedup: if the same search is already in flight, wait for it
  if (inflight.has(key)) {
    try {
      const elements = await inflight.get(key);
      return { elements, cached: false, stale: false };
    } catch (_) {
      // Fall through to stale cache or error below
    }
  }

  // Fire the request and register in-flight
  const promise = fetchFresh(type, lat, lng, radius);
  inflight.set(key, promise);
  promise.finally(() => inflight.delete(key)).catch(() => {});

  try {
    const elements = await promise;
    cachePut(key, elements);
    return { elements, cached: false, stale: false };
  } catch (err) {
    // Providers failed — return stale cache if we have it, otherwise throw
    if (cached && isStale) {
      console.warn("[nearby] providers failed, serving stale cache for", key);
      return { elements: cached.elements, cached: true, stale: true };
    }
    throw err;
  }
}

// Background refresh: when stale cache is served, quietly try to update it
// (fire-and-forget — the user already got a response)
async function backgroundRefresh(type, lat, lng, radius) {
  const key = cacheKey(type, lat, lng, radius);
  if (inflight.has(key)) return;
  try {
    const elements = await fetchFresh(type, lat, lng, radius);
    cachePut(key, elements);
  } catch (_) { /* ignore */ }
}

module.exports = { search, backgroundRefresh, KNOWN_TYPES };const NOMINATIM_WORDS = {
  hospital: "hospital", clinic: "clinic", police: "police station",
  fire_station: "fire station", pharmacy: "pharmacy",
  water_source: "drinking water", fuel_station: "fuel station",
  supermarket: "supermarket",
};

function httpsGet(url, timeoutMs) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { headers: { "User-Agent": "SurvivalGuardian/1.0", "Accept": "application/json" }, timeout: timeoutMs },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8").trimStart();
          if (res.statusCode >= 400 || !text.startsWith("[")) {
            reject(new Error("HTTP " + res.statusCode));
            return;
          }
          resolve(text);
        });
      }
    );
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}

// Backup source: Nominatim (separate servers from Overpass)
async function fetchNominatim(type, lat, lng, radius) {
  const r = Number(radius);
  const dLat = r / 111320;
  const dLng = r / (111320 * Math.max(Math.cos(lat * Math.PI / 180), 0.01));
  const viewbox = [lng - dLng, lat + dLat, lng + dLng, lat - dLat].join(",");
  const url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=40&bounded=1" +
    "&viewbox=" + viewbox + "&q=" + encodeURIComponent(NOMINATIM_WORDS[type] || type);
  const list = JSON.parse(await httpsGet(url, 10000));
  return list
    .map((p) => ({
      lat: parseFloat(p.lat),
      lng: parseFloat(p.lon),
      tags: { name: p.name || String(p.display_name || "").split(",")[0] },
    }))
    .filter((p) => isFinite(p.lat) && isFinite(p.lng));
}


