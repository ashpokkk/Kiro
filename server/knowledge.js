// Curated knowledge base: data/knowledge-base.json. Small file, loaded once at start-up.
// Only sources listed in this file are ever shown as sources. AI-supplied sources are discarded.
const fs = require("fs");
const path = require("path");

const FILE = path.join(__dirname, "..", "data", "knowledge-base.json");
const MAX_MATCHES = 3;
const MAX_SOURCES = 6;

const isText = (v) => typeof v === "string" && v.trim().length > 0;
const isTextList = (v) => Array.isArray(v) && v.every(isText);
const isHttps = (u) => isText(u) && /^https:\/\//i.test(u);

// Keeps only well-formed topics. A broken entry is skipped and logged, never shown half-filled.
function validTopic(t) {
  return (
    t &&
    isText(t.id) &&
    isText(t.title) &&
    (t.group === undefined || isText(t.group)) &&
    isText(t.summary) &&
    isTextList(t.keywords) &&
    isTextList(t.guidance) &&
    isTextList(t.warnings) &&
    Array.isArray(t.sources) &&
    t.sources.length > 0 &&
    t.sources.every((s) => s && isText(s.title) && isText(s.org) && isHttps(s.url))
  );
}

function load(file) {
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    const topics = Array.isArray(raw.topics) ? raw.topics : [];
    const good = topics.filter((t) => {
      const ok = validTopic(t);
      if (!ok) console.error("knowledge base: skipped an invalid entry:", t && t.id);
      return ok;
    });
    return { lastChecked: raw.lastChecked || "", note: raw.note || "", topics: good };
  } catch (err) {
    console.error("knowledge base could not be loaded:", err.message);
    return { lastChecked: "", note: "", topics: [] };
  }
}

const kb = load(FILE);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// A keyword matches at the start of a word, so "bleed" also matches "bleeding".
const matchers = new Map(
  kb.topics.map((t) => [t.id, t.keywords.map((k) => new RegExp("\\b" + escapeRe(k), "i"))])
);

// Browser-facing copy (keywords are internal).
function all() {
  return {
    lastChecked: kb.lastChecked,
    note: kb.note,
    topics: kb.topics.map(({ keywords, ...rest }) => rest),
  };
}

// Topics related to a session. Words in the newest message count more than earlier ones.
function match(message, earlierText = "") {
  return kb.topics
    .map((t) => {
      const res = matchers.get(t.id);
      const latest = res.filter((re) => re.test(message)).length;
      const earlier = res.filter((re) => re.test(earlierText)).length;
      return { topic: t, score: latest * 3 + earlier };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_MATCHES)
    .map((m) => m.topic);
}

// Flat, de-duplicated source list for the response.
function sourcesFor(topics) {
  const seen = new Set();
  const out = [];
  for (const t of topics) {
    for (const s of t.sources) {
      if (seen.has(s.url)) continue;
      seen.add(s.url);
      out.push({ topicId: t.id, topic: t.title, title: s.title, org: s.org, url: s.url });
    }
  }
  return out.slice(0, MAX_SOURCES);
}

// Reference text for the AI prompt, so facts come from the curated entries.
function groundingFor(topics) {
  if (topics.length === 0) return "none";
  return topics
    .map((t) => `${t.title}: ${t.summary} Guidance: ${t.guidance.join(" ")} Warnings: ${t.warnings.join(" ")}`)
    .join("\n");
}

module.exports = { all, match, sourcesFor, groundingFor, load };
