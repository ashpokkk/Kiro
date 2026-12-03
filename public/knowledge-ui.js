// Knowledge base view: group chips, search, topic list, entry. Data: GET /api/knowledge.
(function () {
  const { el } = window.SGDom;
  const searchEl = document.getElementById("kb-search");
  const chipsEl = document.getElementById("kb-chips");
  const listEl = document.getElementById("kb-list");
  const entryEl = document.getElementById("kb-entry");
  const noteEl = document.getElementById("kb-note");
  const statusEl = document.getElementById("kb-status");
  const ALL = "All";

  let topics = [];
  let selectedId = null;
  let group = ALL;

  const haystack = (t) =>
    [t.title, t.summary, ...t.guidance, ...t.warnings, ...t.sources.map((s) => s.org + " " + s.title)]
      .join(" ")
      .toLowerCase();

  function visibleTopics() {
    const q = searchEl.value.trim().toLowerCase();
    return topics.filter((t) => (group === ALL || t.group === group) && (!q || haystack(t).includes(q)));
  }

  function textList(tag, items) {
    const list = el(tag);
    items.forEach((item) => list.appendChild(el("li", "", item)));
    return list;
  }

  function sourceLink(source) {
    const li = el("li");
    const label = source.title + " (" + source.org + ")";
    if (typeof source.url === "string" && /^https:\/\//i.test(source.url)) {
      const a = el("a", "", label);
      a.href = source.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      li.appendChild(a);
    } else {
      li.textContent = label;
    }
    return li;
  }

  function renderEntry(topic) {
    if (!topic) {
      entryEl.replaceChildren(el("p", "placeholder", "Select a topic to read it."));
      return;
    }
    const frag = document.createDocumentFragment();
    frag.appendChild(el("h3", "kb-title", topic.title));
    frag.appendChild(el("p", "kb-summary", topic.summary));

    const guidance = el("div", "plan-section plan-do");
    guidance.appendChild(el("h4", "", "Practical guidance"));
    guidance.appendChild(textList("ol", topic.guidance));
    frag.appendChild(guidance);

    const warnings = el("div", "plan-section plan-avoid");
    warnings.appendChild(el("h4", "", "Important warnings"));
    warnings.appendChild(textList("ul", topic.warnings));
    frag.appendChild(warnings);

    const sources = el("div", "plan-section plan-next");
    sources.appendChild(el("h4", "", "Sources"));
    const ul = el("ul", "source-list");
    topic.sources.forEach((s) => ul.appendChild(sourceLink(s)));
    sources.appendChild(ul);
    frag.appendChild(sources);
    entryEl.replaceChildren(frag);
  }

  function renderChips() {
    const groups = [ALL, ...new Set(topics.map((t) => t.group).filter(Boolean))];
    const buttons = groups.map((g) => {
      const btn = el("button", "chip" + (g === group ? " active" : ""), g);
      btn.type = "button";
      btn.setAttribute("aria-pressed", String(g === group));
      btn.addEventListener("click", () => {
        group = g;
        renderChips();
        renderList();
      });
      return btn;
    });
    chipsEl.replaceChildren(...buttons);
  }

  function renderList() {
    const shown = visibleTopics();
    const filtering = searchEl.value.trim() || group !== ALL;
    statusEl.textContent = filtering
      ? shown.length + (shown.length === 1 ? " topic matches" : " topics match") + "."
      : "";

    if (shown.length === 0) {
      listEl.replaceChildren();
      entryEl.replaceChildren(el("p", "placeholder", "No topics match your search. Try a shorter word."));
      return;
    }
    if (!shown.some((t) => t.id === selectedId)) selectedId = shown[0].id;

    const items = shown.map((t) => {
      const li = el("li");
      const btn = el("button", "kb-topic" + (t.id === selectedId ? " active" : ""));
      btn.type = "button";
      btn.setAttribute("aria-pressed", String(t.id === selectedId));
      btn.appendChild(el("span", "kb-topic-name", t.title));
      btn.appendChild(el("span", "kb-chevron", "\u203A"));
      btn.addEventListener("click", () => {
        selectedId = t.id;
        renderList();
      });
      li.appendChild(btn);
      return li;
    });
    listEl.replaceChildren(...items);
    renderEntry(shown.find((t) => t.id === selectedId));
  }

  async function loadKnowledge() {
    entryEl.replaceChildren(el("p", "placeholder", "Loading topics..."));
    listEl.replaceChildren();
    chipsEl.replaceChildren();
    try {
      const res = await fetch("/api/knowledge");
      if (!res.ok) throw new Error("Request failed (" + res.status + ")");
      const data = await res.json();
      topics = Array.isArray(data.topics) ? data.topics : [];
      noteEl.textContent =
        (data.note || "") + (data.lastChecked ? " Sources last checked " + data.lastChecked + "." : "");
      if (topics.length === 0) {
        entryEl.replaceChildren(el("p", "error-text", "The knowledge base has no topics. Check data/knowledge-base.json."));
        return;
      }
      renderChips();
      renderList();
    } catch (err) {
      const retry = el("button", "secondary-btn", "Try again");
      retry.type = "button";
      retry.addEventListener("click", loadKnowledge);
      entryEl.replaceChildren(el("p", "error-text", "Could not load the knowledge base: " + err.message), retry);
    }
  }

  searchEl.addEventListener("input", () => {
    if (topics.length) renderList();
  });

  loadKnowledge();
})();
