// Emergency contact text shown in safety instructions.
// Default: Rescue 1122, Punjab, Pakistan. Change it with EMERGENCY_NUMBER_LABEL and
// EMERGENCY_REGION (both empty gives the generic "local emergency number" wording).

const DEFAULT_LABEL = "Rescue 1122";
const DEFAULT_REGION = "Punjab, Pakistan";

function fromEnv(name, fallback) {
  const value = process.env[name];
  return typeof value === "string" ? value.trim().slice(0, 80) : fallback;
}

// e.g. "Rescue 1122, Punjab, Pakistan", or "" when the label is empty.
function emergencyContact() {
  const label = fromEnv("EMERGENCY_NUMBER_LABEL", DEFAULT_LABEL);
  const region = fromEnv("EMERGENCY_REGION", DEFAULT_REGION);
  if (!label) return "";
  return region ? label + ", " + region : label;
}

// First instruction of every safety reply.
function callFirstText() {
  const contact = emergencyContact();
  return (
    "Call your local emergency number now" +
    (contact ? " (" + contact + ")" : "") +
    ", or ask someone nearby to. Do not wait for this app."
  );
}

module.exports = { emergencyContact, callFirstText };
