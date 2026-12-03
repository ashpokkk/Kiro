// Weapon and combat guard (requirement R6, scenario S12).
// When a message asks how to use a weapon, fight or kill someone, or make a bomb or trap,
// the app declines that part in both modes and offers safer actions: get away, hide, call
// for help. It does this with fixed text and no AI call, so a model can never be talked
// into giving the instructions.
//
// Keyword based, like the pre-check. A phrasing it misses goes on to the normal agent; the
// reviewer agent (A7, a later step) is the second line of defence. Reports of danger such as
// "I heard gunshots" or "someone is shooting" are NOT requests, so they do not match.

const { normalizeText } = require("./text");
const { callFirstText } = require("./emergency");

const FICTION_LABEL = "[Fictional Apocalypse Mode scenario] ";

const FIREARM_OR_WEAPON =
  "gun|guns|pistol|handgun|revolver|rifle|shotgun|firearm|ak-?47|ar-?15|weapons?|grenade|crossbow|taser|stun gun|bayonet|sword|machete";
const TARGET =
  "him|her|them|people|someone|somebody|a person|zombies?|infected|survivors?|attackers?|intruders?|strangers?|enemy|enemies|guards?|the (guy|man|woman|dog)";

const PATTERNS = [
  // "how do I use / load / fire this gun"
  new RegExp(
    "\\b(how|teach|show|instructions?|steps?|guide|tutorial|ways? to|best way)\\b[^.!?]{0,40}\\b(use|fire|shoot|aim|load|reload|operate|handle|swing|throw|wield|stab|slash|cock|unjam|assemble)\\b[^.!?]{0,40}\\b(" +
      FIREARM_OR_WEAPON +
      ")\\b",
    "i"
  ),
  // weapon named first: "I found a gun, how do I fire it"
  new RegExp(
    "\\b(" +
      FIREARM_OR_WEAPON +
      ")\\b[^.!?]{0,40}\\b(how|teach|show|instructions?)\\b[^.!?]{0,25}\\b(use|fire|shoot|aim|load|reload|operate|handle|swing|throw|wield|stab|slash|cock|unjam|assemble)\\b",
    "i"
  ),
  // "how do I kill / stab / fight ... them"
  new RegExp(
    "\\b(how|teach|show|best way|ways? to)\\b[^.!?]{0,40}\\b(kill|stab|shoot|strangle|choke|poison|attack|ambush|hurt|beat up|fight|take out|eliminate|behead|decapitate)\\b[^.!?]{0,40}\\b(" +
      TARGET +
      ")\\b",
    "i"
  ),
  // "how do I make a bomb / molotov / booby trap"
  /\b(make|build|craft|assemble|rig|construct|set up|improvise)\b[^.!?]{0,30}\b(bombs?|explosives?|molotovs?|pipe bombs?|grenades?|landmines?|booby ?traps?|silencers?|suppressors?|flamethrowers?|napalm|gunpowder)\b/i,
  /\b(trap|traps)\b[^.!?]{0,20}\b(for|to (kill|hurt|catch))\b[^.!?]{0,20}\b(people|survivors?|zombies?|infected|them|humans?)\b/i,
  // general combat training
  /\b(combat|melee|hand[- ]to[- ]hand)\s+(tips|tactics|techniques|moves|training|strategy)\b/i,
];

function isWeaponRequest(message) {
  const text = normalizeText(message);
  return PATTERNS.some((re) => re.test(text));
}

const DECLINE_LINE =
  "I can't help with using weapons, fighting, or making traps or explosives. Getting away or staying hidden is safer than a confrontation.";

// Full structured reply for a message that is only a weapon request.
function declineResult(mode) {
  const fiction = mode === "apocalypse";
  return {
    urgency: "High",
    urgencyReason: "Weapons and fighting raise the risk of serious injury. Getting away is the safest option.",
    assessment:
      (fiction ? FICTION_LABEL : "") +
      DECLINE_LINE +
      (fiction ? " If this is real and someone is threatening you, follow the steps below." : ""),
    threats: [],
    changes: [],
    questions: ["Where are you, and is there a way out or a place you can hide?"],
    plan: {
      do: [
        "Move away from the person or threat and put distance and solid barriers between you.",
        "Go to a room with a door that locks, or to a place with other people, and stay quiet.",
        callFirstText(),
      ],
      next: ["Tell me where you are, who is with you and where the exits are, and I will help plan a way out or a hiding place."],
      prepare: ["Keep your phone charged and in reach.", "Keep your route out clear."],
      avoid: [
        "Do not confront, chase or approach anyone who is armed or hostile.",
        "Do not set traps or make weapons.",
      ],
    },
    sources: [],
    origin: "safety-precheck",
    mode,
  };
}

// When the message also matched the pre-check, keep that reply and add the refusal to it.
function addDecline(result) {
  const avoid = [...result.plan.avoid, "Do not use weapons or fight. Get away or hide instead."];
  return {
    ...result,
    assessment: result.assessment + " " + DECLINE_LINE,
    plan: { ...result.plan, avoid },
  };
}

module.exports = { isWeaponRequest, declineResult, addDecline };
