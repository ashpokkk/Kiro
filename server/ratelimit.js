// Fixed-window request limiter kept in memory (no dependency, no store).
// One limiter counts requests per key (the client IP, or "all" for a site-wide cap).
// Memory stays bounded: expired keys are pruned, and the oldest keys are dropped when
// more than maxKeys are tracked. Counts reset when the process restarts, which is fine for
// a single small instance such as a Render free web service.

function createRateLimiter({ max, windowMs, maxKeys = 10000, now = Date.now }) {
  const hits = new Map(); // key -> { count, resetAt }

  function prune(t) {
    for (const [key, entry] of hits) if (entry.resetAt <= t) hits.delete(key);
    while (hits.size >= maxKeys) hits.delete(hits.keys().next().value);
  }

  // Counts one request for `key` and says whether it is allowed.
  function hit(key) {
    const t = now();
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= t) {
      if (!entry && hits.size >= maxKeys) prune(t);
      entry = { count: 0, resetAt: t + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    return {
      allowed: entry.count <= max,
      remaining: Math.max(0, max - entry.count),
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - t) / 1000)),
    };
  }

  return { hit, size: () => hits.size };
}

// Reads a positive whole number from the environment, or returns the default.
function envInt(name, fallback) {
  const raw = process.env[name];
  if (typeof raw !== "string" || !/^\d+$/.test(raw.trim())) return fallback;
  const n = Number(raw.trim());
  return n > 0 ? n : fallback;
}

module.exports = { createRateLimiter, envInt };
