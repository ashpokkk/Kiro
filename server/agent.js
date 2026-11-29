// Stub agent. Returns a hardcoded example of the structured response.
// Replace the body with the real AI call later; keep the return shape.
// Urgency is guidance only, not a medical diagnosis.

const EXAMPLE_RESPONSE = {
  urgency: "medium", // low | medium | high | critical
  assessment:
    "Example assessment (stub). This is placeholder output, not real guidance.",
  questions: ["Example question: is anyone injured?"],
  plan: {
    do: ["Example do: stay calm and move to a safe place."],
    avoid: ["Example avoid: do not act on this placeholder text."],
  },
  sources: [
    { id: "stub-1", title: "Placeholder source (no knowledge base yet)" },
  ],
};

// input: { message: string, mode: "general" | "apocalypse", inventory: array }
async function runAgent(input) {
  return {
    ...EXAMPLE_RESPONSE,
    plan: {
      do: [...EXAMPLE_RESPONSE.plan.do],
      avoid: [...EXAMPLE_RESPONSE.plan.avoid],
    },
    sources: EXAMPLE_RESPONSE.sources.map((s) => ({ ...s })),
    mode: input.mode,
  };
}

module.exports = { runAgent };
