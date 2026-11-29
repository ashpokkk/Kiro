// Rule-based fallback used when the AI is not configured or fails.
// General, conventional safety guidance only. No diagnosis, dosing, or invented facts.
// Output is labelled origin "fallback" so the UI never presents it as an AI assessment.

const LEVELS = ["Low", "Moderate", "High", "Critical"];
const rank = (u) => LEVELS.indexOf(u);

const TOPICS = [
  {
    re: /\b(earthquake|quake|tremor|aftershock|shaking)\b/i,
    urgency: "High",
    reason: "Earthquake shaking and aftershocks can cause serious injury.",
    assessment: "Possible earthquake. The main dangers are falling objects, building damage, and aftershocks.",
    questions: ["Is the shaking still happening?", "Is anyone injured or trapped?"],
    plan: {
      do: [
        "Drop to your hands and knees, cover your head and neck, and hold on to sturdy cover until shaking stops.",
        "Stay away from windows, mirrors, and heavy objects that can fall.",
      ],
      next: [
        "After shaking stops, check yourself and others for injuries.",
        "If the building is damaged or you smell gas, leave by the stairs and move to open ground. Expect aftershocks.",
      ],
      prepare: ["Keep shoes, a flashlight, water, and a phone within reach.", "Listen for official local alerts."],
      avoid: ["Do not run outside while the ground is shaking.", "Do not use elevators.", "Do not go near damaged buildings or downed power lines."],
    },
  },
  {
    re: /\b(flood|flooding|flooded|flash flood|rising water|water is rising)\b/i,
    urgency: "High",
    reason: "Floodwater can rise quickly and is dangerous to walk or drive through.",
    assessment: "Possible flooding. The main dangers are moving water, contamination, and electrical hazards.",
    questions: ["Is water entering the building?", "Can you reach higher ground or an upper floor?"],
    plan: {
      do: [
        "Move to higher ground or an upper floor now.",
        "Follow official local evacuation alerts.",
      ],
      next: ["Switch off electricity at the main switch only if you can reach it without standing in water."],
      prepare: ["Gather drinking water, medication, a phone charger, and important documents in a bag."],
      avoid: ["Do not walk, swim, or drive through floodwater.", "Do not touch electrical equipment while wet.", "Do not drink floodwater."],
    },
  },
  {
    re: /\b(snake ?bite|snake bit|bitten by (a )?snake|snake bitten)\b/i,
    urgency: "High",
    reason: "A snakebite needs urgent medical care.",
    assessment: "Possible snakebite. The priority is to keep the person calm and still and get medical help quickly.",
    questions: ["How long ago was the bite?", "Can you reach emergency services or a medical facility now?"],
    plan: {
      do: [
        "Call local emergency services or get to a medical facility as fast as possible.",
        "Keep the person calm and the bitten limb still.",
        "Remove rings, watches, and tight clothing near the bite before swelling starts.",
      ],
      next: ["Note what the snake looked like only if you can do so safely."],
      prepare: ["Arrange transport to a hospital."],
      avoid: ["Do not cut the wound or try to suck out venom.", "Do not apply a tourniquet, ice, or alcohol.", "Do not try to catch or kill the snake."],
    },
  },
  {
    re: /\b(zombie|zombies|outbreak|undead|infected horde|apocalypse|societal collapse)\b/i,
    urgency: "High",
    reason: "A fictional outbreak scenario with immediate threats nearby.",
    assessment: "Outbreak scenario. Priorities are staying hidden, securing a defensible spot, and locating water and a safe exit route.",
    questions: ["Is your current room secured?", "What supplies do you have on you?"],
    plan: {
      do: [
        "Move quietly to a room with one door that locks and no ground-floor windows.",
        "Block the door with heavy furniture and keep noise and light low.",
        "Take stock of water, food, and tools you can carry.",
      ],
      next: ["Scout exits and stairwells before moving.", "Plan a route to a more defensible location with water."],
      prepare: ["Fill every container with water.", "Keep a bag packed for a fast exit."],
      avoid: ["Do not use lights or make noise near entrances.", "Do not split up from other survivors without a plan."],
    },
    fictional: true,
  },
  {
    re: /\b(no (clean |drinking |safe )?water|out of (clean |drinking )?water|run out of water|ran out of water|thirsty|dehydrat)/i,
    urgency: "Moderate",
    reason: "Water supply is a priority, but you may have time to act.",
    assessment: "Limited drinking water. Finding and treating a safe source is the priority.",
    questions: ["How much water do you have left?", "Do you have any way to boil or filter water?"],
    plan: {
      do: [
        "Ration what you have and drink small amounts regularly.",
        "Look for the cleanest available source. Treat it before drinking: boil it at a rolling boil for at least 1 minute if you can.",
      ],
      next: ["Filter cloudy water through clean cloth first, then boil."],
      prepare: ["Collect and store containers for water.", "Note sources of safe water nearby."],
      avoid: ["Do not drink floodwater or visibly contaminated water untreated.", "Do not drink seawater."],
    },
  },
];

const GENERIC_HIGH = /\b(injur(ed|y)|hurt|wound(ed)?|bleed(ing)?|bitten|trapped|collapsed|burn(ed|s|t)?|broken (bone|leg|arm))\b/i;
const GENERIC_MODERATE = /\b(lost|stranded|evacuat\w*|storm|warning|power (cut|outage)|out of food|run out|no food)\b/i;

function fallbackAssess({ message, mode }) {
  const topic = TOPICS.find((t) => t.re.test(message));

  let urgency = "Low";
  if (GENERIC_HIGH.test(message)) urgency = "High";
  else if (GENERIC_MODERATE.test(message)) urgency = "Moderate";
  if (topic && rank(topic.urgency) > rank(urgency)) urgency = topic.urgency;

  const fictional = mode === "apocalypse" || Boolean(topic && topic.fictional);
  const prefix = fictional ? "[Fictional Apocalypse Mode scenario] " : "";

  if (topic) {
    return {
      urgency,
      urgencyReason: topic.reason,
      assessment: prefix + topic.assessment,
      questions: topic.questions,
      plan: topic.plan,
      sources: [],
      origin: "fallback",
      mode,
    };
  }

  const urgencyReason = {
    High: "Your message mentions an injury or being trapped, which needs urgent attention.",
    Moderate: "Your message suggests a situation that needs preparation or monitoring.",
    Low: "No immediate danger was detected in your message.",
  }[urgency];

  return {
    urgency,
    urgencyReason,
    assessment:
      prefix + "Basic rule-based guidance, because detailed assessment is unavailable. Give more detail for better advice.",
    questions: ["Where are you and is anyone hurt?", "What supplies do you have with you?"],
    plan: {
      do:
        urgency === "High"
          ? ["Move away from immediate danger if you can do so safely.", "Call local emergency services if anyone is seriously hurt."]
          : ["Move to a safe, stable place.", "Take a moment to note what you have and what you need."],
      next: ["Tell me what changed or what you can see so the plan can be refined."],
      prepare: ["Gather water, a light source, a phone and charger, and a first-aid kit."],
      avoid: ["Do not take risks you do not need to take.", "Do not separate from others without a plan."],
    },
    sources: [],
    origin: "fallback",
    mode,
  };
}

module.exports = { fallbackAssess, LEVELS };
