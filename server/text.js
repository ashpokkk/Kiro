// Text clean-up shared by the safety checks. The code lives in public/safety-core.js so the
// browser and the server clean text the same way. Phone keyboards and pasted text often use
// curly apostrophes, odd spaces or zero-width characters, which break keyword matching.
// The result is only used for matching. The AI prompt still gets the user's original text.

const { normalizeText } = require("../public/safety-core");

module.exports = { normalizeText };
