// Understands inventory requests in chat ("what's in my inventory?", "add 3 water bottles",
// "I used two batteries", "remove my flashlight"). Rule-based: no AI call, same result every time.
// The server uses it as the chat's inventory tool; the browser uses match() to apply changes.
// Browser: window.SGIntent. Node: module.exports.
(function (root) {
  const NUM = {
    a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, fifteen: 15, twenty: 20, couple: 2, pair: 2,
  };
  const QTY = "(\\d{1,4}|a couple of|a pair of|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)";
  const toQty = (s) => {
    if (!s) return null;
    const t = s.trim().replace(/^a (couple|pair) of$/, "$1");
    if (/^\d+$/.test(t)) return Number(t);
    return NUM[t] || null;
  };

  // ---------- Names ----------
  const STOP = new Set(["my", "the", "some", "of", "a", "an", "more", "all", "any", "few", "please", "extra", "spare", "new"]);
  const singular = (w) =>
    w.length > 3 && w.endsWith("ies") ? w.slice(0, -3) + "y"
      : w.length > 3 && /(ches|shes|xes|sses)$/.test(w) ? w.slice(0, -2)
      : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1)
      : w;
  const words = (s) =>
    String(s || "").toLowerCase().replace(/[^a-z0-9 -]/g, " ").split(/[\s-]+/).filter((w) => w && !STOP.has(w)).map(singular);
  const key = (s) => words(s).join(" ");

  // Cleans the item part of a sentence: "my two water bottles to my inventory" -> "water bottles".
  function cleanName(raw) {
    let s = String(raw || "").toLowerCase();
    s = s.replace(/\b(to|into|in|from|out of)\s+(my|the)?\s*(inventory|supplies|supply|bag|backpack|pack|kit|stash|list)\b.*$/, "");
    s = s.replace(/\b(please|now|too|as well|for me|today|already)\b/g, " ");
    s = s.replace(/^\s*(of|my|the|some|all of my|all my|all|more|an?)\s+/, "").replace(/^\s*(my|the)\s+/, "");
    s = s.replace(/[^a-z0-9' -]/g, " ").replace(/\s+/g, " ").trim();
    return s.slice(0, 50);
  }

  // Finds the stored item a name refers to. Returns the item or null.
  // strict: only the same item ("water bottle" -> "Water bottles"), not a loose word overlap.
  function match(items, name, strict) {
    const q = key(name);
    if (!q || !Array.isArray(items)) return null;
    const qs = q.split(" ");
    let best = null;
    let bestScore = 0;
    for (const item of items) {
      const k = key(item.name);
      if (!k) continue;
      let score = 0;
      if (k === q) score = 100;
      else if (k.includes(q) || q.includes(k)) score = 60 + Math.min(k.length, q.length);
      else {
        const ks = new Set(k.split(" "));
        const shared = qs.filter((w) => ks.has(w) && w.length > 2).length;
        if (shared) score = 20 * shared;
      }
      if (score > bestScore) { bestScore = score; best = item; }
    }
    return strict && bestScore < 60 ? null : best;
  }

  // Gives the name back the capitals the user typed ("AA batteries"), or a capital first letter.
  function restoreCase(raw, name) {
    const i = raw.toLowerCase().indexOf(name);
    const out = i >= 0 ? raw.substr(i, name.length) : name;
    return out === out.toLowerCase() ? out.charAt(0).toUpperCase() + out.slice(1) : out;
  }

  // ---------- Parsing ----------
  const sentences = (m) => String(m || "").replace(/[\u2018\u2019]/g, "'").split(/(?<=[.!?;])\s+|\n+/).map((s) => s.trim()).filter(Boolean);

  const Q = "(?:" + QTY.slice(1, -1) + ")";
  const RE = {
    listAll: /\b(what('?s| is| do i have)?|show|list|check|tell me|see)\b[^.?!]*\b(inventory|supplies|my stuff|my gear|my equipment|in my (bag|backpack|pack))\b|^\s*what do i (have|carry)\b|^\s*(inventory|supplies)\s*\??$/,
    howMany: /\bhow (many|much) (.+?) (do i have|have i got|are left|is left|left|remain)\b/,
    doIHave: /^\s*(do|have) i (still )?(got |have )?(an?|any|some)? ?(.+?)\s*\??$/,
    addPronoun: /\b(add|put|store|pack|stash|log|record) (it|them|that|those|this)\b/,
    // groups: 1 verb, 2 quantity, 3 name
    addExplicit: new RegExp("\\b(add|store|stash|log|record)\\s+(?:(" + Q + ")\\s+)?(.+)$"),
    // groups: 1 verb, 2 quantity, 3 "more", 4 name
    haveMore: new RegExp("\\bi (have|got|found|picked up|grabbed|collected|scavenged) (?:(" + Q + ") )?(more|extra|another|additional) (.+)$"),
    // groups: 1 verb, 2 quantity, 3 name
    found: new RegExp("\\bi (found|picked up|grabbed|got|collected|scavenged|have) (" + Q + ") (.+)$"),
    // groups: 1 verb, 2 determiner, 3 quantity, 4 name
    used: new RegExp("\\bi (used up|used|ate|drank|consumed|burned through|went through|spent|finished) (all of my |all my |all |my |the |)(?:(" + Q + ") )?(.+)$"),
    removeExplicit: new RegExp("\\b(remove|delete|discard|throw away|throw out|get rid of)\\s+(all of my |all my |all |my |the |)(?:(" + Q + ")\\s+)?(.+)$"),
    lost: new RegExp("\\bi (lost|broke|gave away|left behind|dropped) (my |the |)(?:(" + Q + ") )?(.+)$"),
  };
  // Things people say they "have more of" that are not supplies.
  const NOT_ITEMS = /^(people|persons?|survivors?|kids?|child(ren)?|friends?|family|men|women|guys|minutes?|hours?|days?|seconds?|zombies?|infected|questions?|floors?|rooms?|exits?|doors?|problems?|injur\w*|wounds?|options?|time|ideas?)\b/;

  // Returns null (not an inventory request) or { kind: "list" } | { kind: "item", name }
  // | { kind: "ops", ops: [{ op: "add"|"use"|"remove", name, quantity|null, all? }] }.
  // `items` is the current inventory: implicit phrases ("I used the stairs") only count when
  // they name something that is actually in it.
  function parse(message, items) {
    const parts = sentences(message);
    const ops = [];
    let lastFound = null;
    for (const raw of parts) {
      const s = raw.toLowerCase().replace(/[.!?;]+$/, "").trim();
      let m;
      if (parts.length === 1 || /inventory|supplies|have/.test(s)) {
        if ((m = s.match(RE.howMany))) return { kind: "item", name: cleanName(m[2]) };
        if (RE.listAll.test(s) && !RE.addExplicit.test(s) && !RE.removeExplicit.test(s)) return { kind: "list" };
        if ((m = s.match(RE.doIHave)) && match(items, cleanName(m[5]))) return { kind: "item", name: cleanName(m[5]) };
      }
      if ((m = s.match(RE.haveMore))) {
        const name = cleanName(m[4]);
        if (!NOT_ITEMS.test(name)) ops.push({ op: "add", name, quantity: toQty(m[2]) || 1 });
        continue;
      }
      if (RE.addPronoun.test(s)) {
        // "I found a crowbar, add it" in one sentence: take the find from before "add it".
        const before = s.split(RE.addPronoun)[0].replace(/[,\s]*(and|so)?\s*$/, "");
        const f = before.match(RE.found);
        if (f && !NOT_ITEMS.test(cleanName(f[3]))) lastFound = { name: cleanName(f[3]), quantity: toQty(f[2]) || 1 };
        if (lastFound) { ops.push({ op: "add", ...lastFound }); lastFound = null; }
        continue;
      }
      if ((m = s.match(RE.removeExplicit))) {
        // "remove the debris" is about the scene, not the inventory: it counts only when it
        // names something stored, says "my", or mentions the inventory.
        const name = cleanName(m[4]);
        const mine = /my/.test(m[2]) || /\b(inventory|supplies|bag|backpack|pack)\b/.test(s);
        if (!mine && !match(items, name)) continue;
        const all = /all/.test(m[2]);
        ops.push({ op: m[3] && !all ? "use" : "remove", name, quantity: all ? null : toQty(m[3]), explicit: true });
        continue;
      }
      if ((m = s.match(RE.addExplicit))) { ops.push({ op: "add", name: cleanName(m[3]), quantity: toQty(m[2]) || 1 }); continue; }
      if ((m = s.match(RE.used))) {
        const name = cleanName(m[4]);
        if (match(items, name)) ops.push({ op: /all/.test(m[2]) || m[1] === "used up" && !m[3] ? "remove" : "use", name, quantity: toQty(m[3]) || 1 });
        continue;
      }
      if ((m = s.match(RE.lost))) {
        const name = cleanName(m[4]);
        if (match(items, name)) ops.push({ op: m[3] ? "use" : "remove", name, quantity: toQty(m[3]) || 1 });
        continue;
      }
      if ((m = s.match(RE.found)) && !NOT_ITEMS.test(cleanName(m[3]))) {
        lastFound = { name: cleanName(m[3]), quantity: toQty(m[2]) || 1 };
        // "I have/found/got X" on its own (not followed by "add it") — add directly.
        ops.push({ op: "add", ...lastFound });
        lastFound = null; // consumed: a later "add it" must not add it twice
      }
    }
    const good = ops.filter((o) => o.name).map((o) => ({ ...o, name: restoreCase(String(message || "").replace(/[\u2018\u2019]/g, "'"), o.name) }));
    return good.length ? { kind: "ops", ops: good } : null;
  }

  const api = { parse, match, cleanName, key };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SGIntent = api;
})(typeof window !== "undefined" ? window : this);
