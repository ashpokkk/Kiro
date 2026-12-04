// Curated knowledge base: data/knowledge-base.json. Small file, loaded once at start-up.
// Only sources listed in this file are ever shown as sources. AI-supplied sources are discarded.
const fs = require("fs");
const path = require("path");

const FILE = path.join(__dirname, "..", "data", "knowledge-base.json");
const MAX_MATCHES = Number(process.env.KB_TOP_K) > 0 ? Number(process.env.KB_TOP_K) : 3;
const MAX_SOURCES = 6;
// A topic is only returned when it scores at least this. A hit in the newest
// message scores 3, a hit anywhere earlier in the session 1, so the default
// threshold of 3 means "the current message itself mentions the topic".
const MIN_SCORE = Number(process.env.KB_MIN_SCORE) > 0 ? Number(process.env.KB_MIN_SCORE) : 3;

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

// Topics related to a session. A hit in the newest message counts 3 (the
// message itself mentions the topic), a hit anywhere earlier counts 1 (longer
// keywords count double, since multi-word keywords are more specific).
function score(topic, res, message, earlierText) {
  const latest = res.filter((re) => re.test(message)).length;
  const earlier = res.filter((re) => re.test(earlierText)).length;
  const specificity = res.reduce((n, re) => n + (re.source.includes(" ") ? 0.5 : 0), 0);
  return { latest, earlier, score: latest * 3 + earlier + specificity };
}

// Returns topics scoring at least KB_MIN_SCORE, best first, top KB_TOP_K.
function match(message, earlierText = "") {
  return kb.topics
    .map((t) => {
      const s = score(t, matchers.get(t.id), message, earlierText);
      return { topic: t, ...s };
    })
    .filter((m) => m.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_MATCHES)
    .map((m) => m.topic);
}

// Retrieval with an explicit weak/insufficient signal: `sufficient` is false
// when nothing in the current message matched (history-only or no match at
// all), so the caller can say the evidence is weak instead of presenting it
// as grounded.
function retrieve(message, earlierText = "") {
  const scored = kb.topics
    .map((t) => ({ topic: t, ...score(t, matchers.get(t.id), message, earlierText) }))
    .sort((a, b) => b.score - a.score);
  const current = scored.filter((m) => m.latest > 0);
  const topics = scored
    .filter((m) => m.score >= MIN_SCORE)
    .slice(0, MAX_MATCHES)
    .map((m) => m.topic);
  return { topics, sufficient: topics.length > 0 && current.length > 0 };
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
// When retrieval was weak, the prompt says so, so the model admits it instead
// of leaning on a loose match.
function groundingFor(topics, { sufficient = true } = {}) {
  if (topics.length === 0) return "none";
  const body = topics
    .map((t) => `${t.title}: ${t.summary} Guidance: ${t.guidance.join(" ")} Warnings: ${t.warnings.join(" ")}`)
    .join("\n");
  return sufficient ? body : body + "\n(Note: this reference material matches the session only loosely; treat it as weak evidence.)";
}

module.exports = { all, match, retrieve, sourcesFor, groundingFor, load };
