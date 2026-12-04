// Provider-neutral AI adapter, configured only by environment variables.
// Implemented provider: "openai-compatible" (POST {AI_BASE_URL}/chat/completions).
// Uses Node's built-in fetch. Never logs the API key.

const usageModule = require("./usage");

function isConfigured() {
  return Boolean(process.env.AI_API_KEY && process.env.AI_MODEL);
}

// Returns { text, usage } from the model's reply. `usage` is the provider's
// token count when present, otherwise zeros. Throws on any failure.
async function complete({ system, user }) {
  const provider = (process.env.AI_PROVIDER || "openai-compatible").toLowerCase();
  if (provider !== "openai-compatible") {
    throw new Error("Unsupported AI_PROVIDER: " + provider);
  }

  const base = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  const timeoutMs = Number(process.env.AI_TIMEOUT_MS) || 20000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();

  try {
    const res = await fetch(base + "/chat/completions", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + process.env.AI_API_KEY,
      },
      body: JSON.stringify({
        model: process.env.AI_MODEL,
        temperature: 0.2,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    if (!res.ok) throw new Error("AI provider returned HTTP " + res.status);
    const data = await res.json();
    const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (typeof text !== "string" || !text.trim()) throw new Error("AI provider returned no content");
    const usage = data && typeof data.usage === "object" && data.usage ? data.usage : {};
    const usageOut = {
      promptTokens: Number(usage.prompt_tokens) || 0,
      completionTokens: Number(usage.completion_tokens) || 0,
    };
    // Cost observability (aggregate numbers only, never content or keys).
    usageModule.recordApiUsage({
      model: process.env.AI_MODEL, ...usageOut, latencyMs: Date.now() - started, ok: true,
    }).catch(() => {});
    return { text, usage: usageOut };
  } catch (err) {
    usageModule.recordApiUsage({
      model: process.env.AI_MODEL, latencyMs: Date.now() - started, ok: false,
    }).catch(() => {});
    if (err.name === "AbortError") throw new Error("AI request timed out");
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { isConfigured, complete };
