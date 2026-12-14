// Rule-based pre-check for immediate life-threatening input.
// Returns static safety instructions before any AI call. The rules and the reply builder
// live in public/safety-core.js, which the browser also runs, so the same keywords work
// on the device with no network and no server wake-up. Keyword based, no negation
// handling: false positives are accepted, false negatives are not.

const core = require("../public/safety-core");
const { emergencyContact } = require("./emergency");

// Returns null when nothing matches, otherwise a full structured response.
function precheck(message, mode) {
  return core.precheck(message, mode, emergencyContact());
}

module.exports = { precheck, RULES: core.RULES };
