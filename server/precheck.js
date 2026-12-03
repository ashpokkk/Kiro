// Rule-based pre-check for immediate life-threatening input.
// Returns static safety instructions before any AI call. Keyword based, no
// negation handling: false positives are accepted, false negatives are not.

// The message is normalised first (curly apostrophes, odd spaces), see text.js.

const { normalizeText } = require("./text");
const { callFirstText } = require("./emergency");

const RULES = [
  {
    id: "not-breathing",
    label: "someone may not be breathing or responding",
    re: /\b(not|isn'?t|wasn'?t|aren'?t|hasn'?t|haven'?t|doesn'?t|won'?t|stopped|stop|no longer|can'?t|cannot|barely)\s+(be\s+|been\s+)?(really\s+|properly\s+)?breath(e|es|ing)\b|\bstopped breathing\b|\bno pulse\b|\bunresponsive\b|\bunconscious\b|\bpassed out\b|\bcardiac arrest\b/i,
    do: [
      "Tell the emergency dispatcher the person is not breathing. They can guide you step by step.",
      "Lay the person on a firm, flat surface. If you are trained in CPR, start it and continue until help arrives.",
    ],
    avoid: ["Do not leave the person alone.", "Do not give food or drink."],
  },
  {
    id: "severe-bleeding",
    label: "severe bleeding",
    re: /\b(severe|heavy|serious|massive|a lot of|losing (a lot of )?)\s*(bleeding|blood)\b|\bbleeding (heavily|badly|a lot|won'?t stop|through)\b|\bbleeding out\b|\bblood is (spurting|pouring)\b/i,
    do: [
      "Press firmly and directly on the wound with a clean cloth or clothing. Keep pressing.",
      "If blood soaks through, add more cloth on top. Do not remove the first layer.",
      "Keep the injured person lying down and still.",
    ],
    avoid: ["Do not lift the cloth to check the wound.", "Do not remove objects stuck in the wound."],
  },
  {
    id: "fire",
    label: "fire",
    re: /\b(on fire|house fire|building fire|fire (in|at|is|has|broke|started|spreading)|there'?s a fire|there is a fire|caught fire|smoke (everywhere|filling)|fire!)\b|^\s*fire\s*[.!]*\s*$/i,
    do: [
      "Get out of the building right now and stay out.",
      "Stay low if there is smoke. Feel doors with the back of your hand before opening; do not open a hot door.",
      "Move away from the building to a safe meeting point.",
    ],
    avoid: ["Do not use elevators.", "Do not go back inside for belongings or pets."],
  },
  {
    id: "drowning",
    label: "drowning",
    re: /\b(drown(ing|ed)?|underwater and|fell (in|into) (the )?(water|river|lake|pool|sea)|pulled under)\b/i,
    do: [
      "Shout for help. Reach or throw something that floats (rope, pole, life ring) from solid ground.",
      "Once the person is out of the water, check breathing. If not breathing and you are trained, start CPR.",
    ],
    avoid: ["Do not jump in unless you are trained in water rescue.", "Do not leave the person alone."],
  },
  {
    id: "choking",
    label: "choking",
    re: /\b(choking|can'?t breathe|cannot breathe|something stuck in (his|her|their|my) (throat|airway))\b/i,
    do: [
      "If the person cannot cough, speak, or breathe, get help and use choking first-aid steps you have been trained in.",
      "If you are alone and choking, try to get the attention of anyone nearby.",
    ],
    avoid: ["Do not slap the back of someone who is coughing forcefully.", "Do not put fingers blindly in the mouth."],
  },
  {
    id: "heart-attack",
    label: "possible heart attack or stroke",
    re: /\b(heart attack|chest pain|crushing chest|stroke|face (is )?drooping|slurred speech)\b/i,
    do: [
      "Have the person sit or lie down and stay as calm and still as possible.",
      "Tell the dispatcher the symptoms. Unlock the door and keep the area clear for responders.",
    ],
    avoid: ["Do not let the person walk or drive themselves to hospital.", "Do not give food or drink."],
  },
  {
    id: "electrocution-poison",
    label: "electric shock or poisoning",
    re: /\b(electrocut(ed|ion)|electric shock|live wire|overdose|swallowed (poison|bleach)|poisoned)\b/i,
    do: [
      "For electric shock: do not touch the person until the power is switched off at the source.",
      "For poisoning or overdose: tell the dispatcher what was taken and when, and follow their instructions.",
    ],
    avoid: ["Do not induce vomiting unless the dispatcher tells you to.", "Do not touch a person who is still in contact with a live source."],
  },
  {
    // Steps follow CDC first-aid guidance for heat stroke: call for help, move to a cooler
    // place, cool the person with cool water and cloths, stay with them, give no fluids.
    // (cdc.gov/niosh/heat-stress/about/illnesses.html, CDC "Heat Related Illnesses" sheet)
    // This rule is not yet linked to a knowledge-base source (planned for Step 3).
    id: "heat-stroke",
    label: "possible heat stroke",
    re: /\b(heat ?stroke|sun ?stroke)\b|\b(overheat(ed|ing)?|too hot|heat ?wave|in the (sun|heat)|hot (day|weather|car|room))\b[^.!?]{0,60}\b(confus\w*|disorient\w*|pass(ed)? out|collaps\w*|faint\w*|unresponsive|seiz\w*|slurred|stopped sweating|not sweating|(hot|red),? (and )?dry skin)\b|\b(confus\w*|disorient\w*|collaps\w*|faint\w*|seiz\w*|slurred|stopped sweating|not sweating|(hot|red),? (and )?dry skin)\b[^.!?]{0,60}\b(overheat(ed|ing)?|too hot|heat ?wave|in the (sun|heat)|hot (day|weather|car|room))\b/i,
    do: [
      "Move the person out of the sun to a shaded or cooler place, indoors if you can, and remove outer clothing.",
      "Cool them quickly: wet their skin with cool water, put cool wet cloths on the neck, armpits and groin, and fan them.",
      "Stay with the person until help arrives.",
    ],
    avoid: ["Do not give the person food or drink.", "Do not leave the person alone."],
  },
];

// Returns null when nothing matches, otherwise a full structured response.
function precheck(message, mode) {
  const text = normalizeText(message);
  const hits = RULES.filter((r) => r.re.test(text));
  if (hits.length === 0) return null;

  const dedupe = (arr) => [...new Set(arr)];
  const labels = hits.map((h) => h.label).join("; ");

  const fictionNote =
    mode === "apocalypse"
      ? " If this is part of your fictional scenario you can keep playing, but if it is real, follow these steps now."
      : "";

  return {
    urgency: "Critical",
    urgencyReason: "Your message mentions a possible immediate danger to life (" + labels + ").",
    assessment:
      "This looks like a real emergency. Follow these safety steps first. This is automatic keyword-based guidance, not a diagnosis." +
      fictionNote,
    threats: hits.map((h) => h.label.charAt(0).toUpperCase() + h.label.slice(1)),
    changes: [],
    questions: ["Have you been able to contact local emergency services?"],
    plan: {
      do: dedupe([callFirstText(), ...hits.flatMap((h) => h.do)]),
      next: ["Stay on the line with the dispatcher and follow their instructions."],
      prepare: ["Unlock the door and keep the area clear so responders can reach you quickly."],
      avoid: dedupe(hits.flatMap((h) => h.avoid)),
    },
    sources: [],
    origin: "safety-precheck",
    mode,
  };
}

module.exports = { precheck, RULES };
