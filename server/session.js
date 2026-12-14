// Sanitising for the session data the browser sends with each request.
// The server keeps no session state. The client is not trusted.
const MAX_TURNS = 30; // 15 exchanges
const MAX_USER_TEXT = 2000;
const MAX_ASSISTANT_TEXT = 500;
const LEVELS = ["Critical", "High", "Moderate", "Low"];

// Returns the last MAX_TURNS well-formed { role, text } entries.
function sanitizeHistory(input) {
  if (!Array.isArray(input)) return [];
  const out = [];
  for (const entry of input) {
    if (!entry || (entry.role !== "user" && entry.role !== "assistant")) continue;
    if (typeof entry.text !== "string") continue;
    const limit = entry.role === "user" ? MAX_USER_TEXT : MAX_ASSISTANT_TEXT;
    const text = entry.text.trim().slice(0, limit);
    if (text) out.push({ role: entry.role, text });
  }
  return out.slice(-MAX_TURNS);
}

// Returns a canonical level name, or null.
function sanitizeUrgency(input) {
  if (typeof input !== "string") return null;
  return LEVELS.find((l) => l.toLowerCase() === input.trim().toLowerCase()) || null;
}

// A bounded list of short strings: open questions (3 x 200) or plan steps (8 x 200),
// sent as their own structured fields instead of packed into a digest string.
function sanitizeStringList(input, maxItems, maxLen) {
  if (!Array.isArray(input)) return [];
  const out = [];
  for (const entry of input) {
    if (typeof entry !== "string") continue;
    const text = entry.trim().slice(0, maxLen);
    if (text) out.push(text);
    if (out.length >= maxItems) break;
  }
  return out;
}

const sanitizeQuestions = (input) => sanitizeStringList(input, 3, 200);
const sanitizePlan = (input) => sanitizeStringList(input, 8, 200);

module.exports = {
  sanitizeHistory, sanitizeUrgency, sanitizeQuestions, sanitizePlan,
  MAX_TURNS, MAX_USER_TEXT, MAX_ASSISTANT_TEXT,
};
