// Text clean-up shared by the safety checks. Phone keyboards and pasted text often use
// curly apostrophes, odd spaces or zero-width characters, which break keyword matching.
// The result is only used for matching. The AI prompt still gets the user's original text.

const CURLY_APOSTROPHES = /[\u2018\u2019\u201B\u02BC\u2032\u0060\u00B4]/g;
const INVISIBLE = /[\u200B-\u200D\u2060\uFEFF\u00AD]/g;

function normalizeText(input) {
  if (typeof input !== "string") return "";
  return input
    .normalize("NFKC")
    .replace(INVISIBLE, "")
    .replace(CURLY_APOSTROPHES, "'")
    .replace(/\s+/g, " ")
    .trim();
}

module.exports = { normalizeText };
