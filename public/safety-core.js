// Safety core shared by the browser and the server (one file, two places).
//   Browser: <script src="safety-core.js"> gives window.SGSafety.
//   Server:  require("../public/safety-core") (see server/precheck.js and server/text.js).
// It holds the text clean-up, the life-threat keyword rules (English, Roman Urdu, Urdu) and
// the builder of the static pre-check reply. Keyword based, no negation handling: false
// positives are accepted, false negatives are not. No AI, no network, no storage.
//
// NOTE FOR THE REVIEWER: every instruction below is static text and must be checked against
// a named source before launch (see the brief, section 3). The Roman Urdu and Urdu trigger
// phrases are a first draft and need a native-speaker check.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SGSafety = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ---------- Text clean-up (matching only; the AI prompt still gets the original text) ----------
  const CURLY_APOSTROPHES = /[\u2018\u2019\u201B\u02BC\u2032\u0060\u00B4]/g;
  const INVISIBLE = /[\u200B-\u200D\u2060\uFEFF\u00AD]/g;
  const URDU_DIACRITICS = /[\u064B-\u065F\u0670\u0640]/g; // harakat, dagger alef, tatweel

  function normalizeText(input) {
    if (typeof input !== "string") return "";
    return input
      .normalize("NFKC")
      .replace(INVISIBLE, "")
      .replace(CURLY_APOSTROPHES, "'")
      .replace(URDU_DIACRITICS, "")
      // Arabic keyboard letters that look the same as the Urdu ones: yeh, kaf, heh.
      .replace(/[\u064A\u0649]/g, "\u06CC")
      .replace(/\u0643/g, "\u06A9")
      .replace(/\u0647/g, "\u06C1")
      .replace(/\s+/g, " ")
      .trim();
  }

  // ---------- Emergency contact wording ----------
  // contact is text such as "Rescue 1122, Punjab, Pakistan", or "" for the generic wording.
  function callFirstText(contact) {
    return (
      "Call your local emergency number now" +
      (contact ? " (" + contact + ")" : "") +
      ", or ask someone nearby to. Do not wait for this app."
    );
  }

  // ---------- Roman Urdu / Urdu trigger phrases (first draft) ----------
  const NAHI = "(?:nahi|nahin|nhi)";
  const IN = "(?:me|mein|main)";
  const local = (...parts) => new RegExp(parts.join("|"), "i");

  const RULES = [
    {
      id: "not-breathing",
      label: "someone may not be breathing or responding",
      // "can't breathe" is deliberately NOT here: it means difficulty breathing or choking
      // (see the choking rule) and must not tell the reader to start CPR.
      re: /\b(not|isn'?t|wasn'?t|aren'?t|hasn'?t|haven'?t|doesn'?t|won'?t|stopped|stop|no longer|barely)\s+(be\s+|been\s+)?(really\s+|properly\s+)?breath(e|es|ing)\b|\bstopped breathing\b|\bno pulse\b|\bunresponsive\b|\bunconscious\b|\bpassed out\b|\bcardiac arrest\b/i,
      local: local(
        String.raw`\bsa{1,3}ns\s+(?:band|ruk|${NAHI}\s+(?:le|lay|chal|hai)\b)`,
        String.raw`\b(?:be|bay)\s?hosh\b`,
        "سانس\\s*(?:بند|رک|نہیں\\s*(?:لے|چل|ہے))",
        "بے\\s*ہوش|بیہوش"
      ),
      do: [
        "Tell the emergency dispatcher the person is not breathing. They can guide you step by step.",
        "Lay the person on a firm, flat surface. If you are trained in CPR, start it and continue until help arrives.",
      ],
      avoid: ["Do not leave the person alone.", "Do not give food or drink."],
    },
    {
      // DRAFT wording, pending review. Dispatcher-led on purpose: the guided flow
      // ("Someone collapsed" protocol) will replace these two lines.
      id: "collapsed",
      label: "someone collapsed or is not responding",
      re: /\bcollaps(ed|es|ing)\b|\bfaint(ed|ing|s)\b|\bfell unconscious\b|\b(not|isn'?t|aren'?t|wasn'?t|won'?t|no longer|stopped)\s+(responding|responsive|respond|waking|wake)\b|\b(can'?t|cannot|cant|unable to)\s+wake\b/i,
      local: local(
        String.raw`\bhosh\s+(?:${IN}\s+)?${NAHI}\b`,
        String.raw`\bjawab\s+${NAHI}\s+de\b`,
        "ہوش\\s*(?:میں\\s*)?نہیں",
        "جواب\\s*نہیں\\s*د"
      ),
      do: [
        "Tell the emergency dispatcher the person collapsed and is not responding. They can guide you step by step.",
        "Stay with the person until help arrives.",
      ],
      avoid: ["Do not leave the person alone.", "Do not give food or drink."],
    },
    {
      id: "severe-bleeding",
      label: "severe bleeding",
      re: /\b(severe|heavy|serious|massive|a lot of|losing (a lot of )?)\s*(bleeding|blood)\b|\bbleeding (heavily|badly|a lot|won'?t stop|through)\b|\bbleeding out\b|\bblood is (spurting|pouring)\b/i,
      local: local(
        String.raw`\bkhoon\s+(?:beh|bah|nikal|${NAHI}\s+ruk)`,
        String.raw`\b(?:bohat|bahut|zyada|zyadah)\s+khoon\b`,
        "خون\\s*(?:بہہ|نکل|نہیں\\s*رک)",
        "بہت\\s*خون"
      ),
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
      local: local(String.raw`\baag\s+(?:lag|laga|lagi|lagay)`, "آگ\\s*لگ"),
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
      local: local(String.raw`\bdoob\s+(?:ra(?:ha|hi)|gaya|gayi|jaye|jayega|jayegi)`, "ڈوب\\s*(?:رہ|گ)"),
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
      local: local(
        String.raw`\bsa{1,3}ns\s+${NAHI}\s+(?:aa|a)\s+ra`,
        String.raw`\bsa{1,3}ns\s+(?:lene|lena)\s+${IN}\s+(?:mushkil|takleef|dikkat)`,
        String.raw`\bdam\s+ghut`,
        String.raw`\bgale\s+${IN}\s+(?:kuch\s+)?phans`,
        "سانس\\s*نہیں\\s*آ",
        "سانس\\s*لینے\\s*میں\\s*(?:مشکل|تکلیف|دقت)",
        "دم\\s*گھٹ",
        "گلے\\s*میں\\s*(?:کچھ\\s*)?پھنس"
      ),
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
      local: local(
        String.raw`\bdil\s+(?:ka|ki)\s+(?:daura|dora)`,
        String.raw`\bsee?ne\s+${IN}\s+(?:shadeed\s+|bohat\s+|bahut\s+)?dard`,
        String.raw`\bfalij\b`,
        "دل\\s*کا\\s*دورہ",
        "سینے\\s*میں\\s*(?:شدید\\s*)?درد",
        "فالج"
      ),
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
      local: local(
        String.raw`\bbijli\s+(?:ka\s+)?(?:jhatka|shock|lag)`,
        String.raw`\bcurrent\s+lag`,
        String.raw`\bzehar\b|\bzeher\b`,
        "کرنٹ\\s*لگ",
        "بجلی\\s*(?:کا\\s*)?جھٹکا",
        "زہر"
      ),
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
      local: local(String.raw`\bloo\s+lag`, "لو\\s*لگ"),
      do: [
        "Move the person out of the sun to a shaded or cooler place, indoors if you can, and remove outer clothing.",
        "Cool them quickly: wet their skin with cool water, put cool wet cloths on the neck, armpits and groin, and fan them.",
        "Stay with the person until help arrives.",
      ],
      avoid: ["Do not give the person food or drink.", "Do not leave the person alone."],
    },
  ];

  // Rules whose keywords appear in the (already normalised) text.
  function matchRules(text) {
    return RULES.filter((r) => r.re.test(text) || (r.local && r.local.test(text)));
  }

  // Ids of the matching rules, for tests and debugging.
  function ruleIds(message) {
    return matchRules(normalizeText(message)).map((r) => r.id);
  }

  // Returns null when nothing matches, otherwise a full structured response (same shape as
  // the server's agent reply). contact: see callFirstText.
  function precheck(message, mode, contact) {
    const text = normalizeText(message);
    const hits = matchRules(text);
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
        do: dedupe([callFirstText(contact), ...hits.flatMap((h) => h.do)]),
        next: ["Stay on the line with the dispatcher and follow their instructions."],
        prepare: ["Unlock the door and keep the area clear so responders can reach you quickly."],
        avoid: dedupe(hits.flatMap((h) => h.avoid)),
      },
      sources: [],
      origin: "safety-precheck",
      mode,
    };
  }

  return { normalizeText, callFirstText, RULES, matchRules, ruleIds, precheck };
});
