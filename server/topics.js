// Data for the rule-based fallback. General, conventional safety guidance only.
// No diagnosis, dosing, or invented facts.
//
// Every entry is a topic or an "update module". The fallback matches entries against
// the whole session text, so an update such as "the exit is blocked" adds to the plan
// instead of replacing it.
//
// Fields
//   re        matched against the session text (no "g" flag)
//   urgency   minimum urgency this entry sets
//   reason    short reason shown with the urgency
//   assessment, threats, questions, plan{do,next,prepare,avoid}
//   change    one line shown under "What changed" when the entry matches a new update
//   tags      used to add inventory notes ("water", "injury", "trapped", "supplies")
//   only      "general" or "apocalypse": the entry applies in that mode only
//   fictional true when the entry describes a fictional threat
//   fiction   overrides applied in Apocalypse Mode (plan keys, threats, change)

const ENTRIES = [
  {
    id: "earthquake",
    re: /\b(earthquake|quake|tremor|aftershock|shaking)\b/i,
    urgency: "High",
    reason: "Earthquake shaking and aftershocks can cause serious injury.",
    assessment: "Possible earthquake. The main dangers are falling objects, building damage, and aftershocks.",
    threats: ["Falling objects", "Building damage", "Aftershocks"],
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
    change: "Earthquake reported: the plan now starts with drop, cover, and hold on.",
    tags: ["supplies"],
  },
  {
    id: "flood",
    re: /\b(flood|flooding|flooded|flash flood|rising water|water is rising)\b/i,
    urgency: "High",
    reason: "Floodwater can rise quickly and is dangerous to walk or drive through.",
    assessment: "Possible flooding. The main dangers are moving water, contamination, and electrical hazards.",
    threats: ["Rising or moving water", "Contaminated floodwater", "Electrical hazards"],
    questions: ["Is water entering the building?", "Can you reach higher ground or an upper floor?"],
    plan: {
      do: ["Move to higher ground or an upper floor now.", "Follow official local evacuation alerts."],
      next: ["Switch off electricity at the main switch only if you can reach it without standing in water."],
      prepare: ["Gather drinking water, medication, a phone charger, and important documents in a bag."],
      avoid: ["Do not walk, swim, or drive through floodwater.", "Do not touch electrical equipment while wet.", "Do not drink floodwater."],
    },
    change: "Flooding reported: the plan now starts with moving to higher ground.",
    tags: ["supplies"],
  },
  {
    id: "snakebite",
    re: /\b(snake ?bite|snake bit|bitten by (a )?snake|snake bitten)\b/i,
    urgency: "High",
    reason: "A snakebite needs urgent medical care.",
    assessment: "Possible snakebite. The priority is to keep the person calm and still and get medical help quickly.",
    threats: ["Venom effects that need urgent medical care"],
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
    change: "Snakebite reported: getting medical help is now the first step.",
    tags: ["injury"],
  },
  {
    id: "outbreak",
    re: /\b(zombie|zombies|outbreak|undead|infected horde|apocalypse|societal collapse)\b/i,
    urgency: "High",
    reason: "A fictional outbreak scenario with immediate threats nearby.",
    assessment: "Outbreak scenario. Priorities are staying hidden, securing a defensible spot, and locating water and a safe exit route.",
    threats: ["Infected creatures nearby (fictional)", "Noise and light drawing attention", "Unsecured entrances"],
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
    change: "Outbreak scenario noted: the plan now starts with hiding and securing a room.",
    tags: ["water", "supplies"],
    fictional: true,
  },
  {
    id: "no-water",
    re: /\b(no (more )?(clean |drinking |safe )?water|out of (clean |drinking |safe )?water|(run|ran|running) out of (clean |drinking |safe )?water|water (has |had )?(run|ran) out|thirsty|dehydrat)/i,
    urgency: "Moderate",
    reason: "Water supply is a priority, but you may have time to act.",
    assessment: "Limited drinking water. Finding and treating a safe source is the priority.",
    threats: ["Running out of drinking water", "Unsafe untreated water"],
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
    change: "Water ran out: finding and treating a safe source is now a priority.",
    tags: ["water"],
  },
  {
    id: "exit-blocked",
    re: /\b(exit|exits|door|doors|stairs?|stairwell|way out|route)\b[^.!?]{0,40}\b(blocked|jammed|stuck|locked|barricaded|collapsed|cut off)\b|\b(blocked|jammed|barricaded|locked)\b[^.!?]{0,40}\b(exit|exits|door|doors|stairs?|stairwell|way out)\b|\b(can'?t|cannot|unable to) (get|go) out\b|\btrapped\b/i,
    urgency: "High",
    reason: "A blocked way out limits your options and raises the risk.",
    assessment: "A blocked exit means you need another way out or a way to signal for help.",
    threats: ["Blocked exit or escape route"],
    questions: ["Is there another door, stairwell, or window you can reach safely?"],
    plan: {
      do: [
        "Look for another way out: a different door or stairwell, a low window, or a roof or balcony you can reach safely.",
        "Do not force your way through debris or a blocked path that could be unstable.",
      ],
      next: ["If you cannot get out, move to the safest spot nearby and signal for help by phone, sound, or light."],
      prepare: ["Keep a light, a phone, and anything you can use to signal within reach."],
      avoid: ["Do not use elevators.", "Do not move debris that may be holding up part of the structure."],
    },
    fiction: {
      plan: {
        do: [
          "Look for a second exit: another stairwell, a service door, a low window, or the roof. Check it quietly before using it.",
          "Stay away from the blocked exit and keep noise down. Noise there may draw attention.",
        ],
        next: ["If there is no other exit, secure the room you are in and plan a route for when the area is quiet."],
        avoid: ["Do not break through the blocked exit loudly.", "Do not use elevators."],
      },
    },
    change: "Exit blocked: the plan now looks for another way out.",
    tags: ["trapped"],
  },
  {
    id: "other-people",
    re: /\b(survivors?|other people|strangers?|voices|footsteps|(people|someone|somebody|a person|a group) (is |are )?(outside|nearby|around|there|approaching|coming)|(hear|heard|hearing) (people|someone|voices|footsteps))\b/i,
    urgency: "Moderate",
    reason: "Other people nearby may help or may add risk. Their intentions are unknown.",
    assessment: "There are other people nearby. It is not yet clear whether they can help.",
    threats: [],
    questions: ["Can you see or hear who they are without being seen?"],
    plan: {
      do: ["If they look like rescuers or other survivors, make contact calmly from a safe position and say what you need."],
      next: ["Ask whether anyone has a phone or radio to call emergency services."],
      prepare: ["Decide in advance what you will share and where you will meet."],
      avoid: ["Do not leave a safe spot until you know who they are."],
    },
    fiction: {
      threats: ["Unknown people nearby (intentions unknown)"],
      plan: {
        do: [
          "Stay quiet and out of sight. Watch and listen to learn whether they are survivors or a threat.",
          "Do not open the door or call out until you are sure it is safe.",
        ],
        next: ["If they seem friendly, make contact from behind cover and agree on a signal first."],
        avoid: ["Do not trust strangers right away and do not show them your supplies.", "Do not make noise that gives away your position."],
      },
    },
    change: "Other people reported nearby: the plan now covers staying safe while you find out who they are.",
    tags: [],
  },
  {
    id: "injured-person",
    re: /\b(someone|somebody|friend|colleague|coworker|co-worker|brother|sister|mother|father|mom|dad|child|kid|person|partner|wife|husband|companion|he|she|they)\b[^.!?]{0,40}\b(injured|hurt|wounded|bleeding|bitten|in pain|can'?t walk|cannot walk)\b/i,
    urgency: "High",
    reason: "An injured person needs help soon.",
    assessment: "Someone with you is injured. Keep them safe and still while you get help or treat them within your training.",
    threats: ["Injured person who needs care"],
    questions: ["Is the injured person awake and breathing normally?", "Where are they hurt and is there heavy bleeding?"],
    plan: {
      do: [
        "Make sure the area is safe before you help.",
        "Keep the injured person still and calm, and check that they are awake and breathing.",
        "Call local emergency services if you can reach them.",
      ],
      next: ["Keep them warm and stay with them while you wait for help."],
      prepare: ["Gather clean cloth and any first-aid supplies you have."],
      avoid: ["Do not move the person unless they are in immediate danger.", "Do not give food or drink to a person who is not fully alert."],
    },
    fiction: {
      plan: {
        do: [
          "Make sure the area is quiet and safe before you help.",
          "Keep the injured person still and calm, and check that they are awake and breathing.",
          "Use only the first-aid skills and supplies you actually have.",
        ],
        next: ["Move them somewhere secure and keep watch while they rest."],
      },
    },
    change: "Someone with you is injured: the plan now includes caring for them.",
    tags: ["injury"],
  },
  {
    id: "first-aid-found",
    re: /\bfirst[- ]?aid( kit)?\b/i,
    urgency: "Low",
    reason: "A first-aid kit helps but does not change the danger on its own.",
    assessment: "You have a first-aid kit.",
    threats: [],
    questions: [],
    plan: {
      do: [],
      next: [],
      prepare: ["Keep the first-aid kit within reach and check what is in it."],
      avoid: [],
    },
    change: "First-aid kit noted: it is now listed under what to keep within reach.",
    tags: ["injury"],
  },

  // ---- Apocalypse Mode only (fictional) ----
  {
    id: "building",
    only: "apocalypse",
    re: /\b(office|building|floor|apartment|mall|supermarket|warehouse|school|hospital|stairwell|lobby)\b/i,
    urgency: "Moderate",
    reason: "Large buildings have many entrances and floors to secure.",
    assessment: "You are inside a building. Entrances, stairwells, and open floors decide how safe it is.",
    threats: ["Open floors and unsecured entrances"],
    questions: ["How many entrances and stairwells can you see from where you are?"],
    plan: {
      do: ["Find the room with the fewest entrances and a door that locks. Check it quietly before you settle in."],
      next: ["Map the floor: exits, stairwells, bathrooms with running water, and any storage rooms."],
      prepare: ["Look for a flashlight, a charger, and a radio in offices and storage rooms."],
      avoid: ["Do not use elevators.", "Do not leave lights on near windows."],
    },
    change: "Building location noted: the plan now covers securing a room and mapping exits.",
    tags: [],
    fictional: true,
  },
  {
    id: "shelter",
    only: "apocalypse",
    re: /\b(shelter|hideout|hide|hiding|safe ?house|bunker|barricade|fortify|where (to|should i) (stay|go))\b/i,
    urgency: "Moderate",
    reason: "A good shelter lowers risk and lets you plan.",
    assessment: "You need a place to stay. A good shelter has one entrance you can block, a second way out, and a water source.",
    threats: ["Exposure while looking for shelter"],
    questions: ["What places are within reach, and which have more than one exit?"],
    plan: {
      do: ["Pick a shelter with one entrance you can block, a second way out, and no ground-floor windows."],
      next: ["Check it room by room, quietly, before you settle.", "Store water and food in one place you can grab quickly."],
      prepare: ["Cover windows so light does not show at night."],
      avoid: ["Do not light fires or use bright lights that can be seen from outside."],
    },
    change: "Shelter question noted: the plan now covers choosing and securing a shelter.",
    tags: ["supplies"],
    fictional: true,
  },
  {
    id: "scarcity",
    only: "apocalypse",
    re: /\b(running (low|out)|low on|out of|no|not enough|little|limited|scarce|short of)\b[^.!?]{0,20}\b(food|water|supplies|rations?)\b|\b(scaveng\w*|loot\w*)\b/i,
    urgency: "Moderate",
    reason: "Limited supplies mean every choice about water and food matters.",
    assessment: "Supplies are limited. Rationing and short, planned trips matter more than speed.",
    threats: ["Limited food and water"],
    questions: ["How many days of water and food do you think you have?"],
    plan: {
      do: ["List what you have and ration: water first, then food."],
      next: ["Scavenge in short trips with a planned route back, and tell any companions where you are going."],
      prepare: ["Group supplies in one bag so you can leave fast."],
      avoid: ["Do not eat or drink anything you cannot judge as safe."],
    },
    change: "Supply limits noted: the plan now covers rationing and short supply runs.",
    tags: ["water", "supplies"],
    fictional: true,
  },
  {
    id: "isolation",
    only: "apocalypse",
    re: /\b(alone|isolated|nobody|no one|by myself|on my own)\b/i,
    urgency: "Moderate",
    reason: "Being alone makes every risk harder to manage.",
    assessment: "You are alone. Routine, rest, and small safe steps matter.",
    threats: ["Isolation and fatigue"],
    questions: [],
    plan: {
      do: [],
      next: ["Set a simple routine: rest, watch, eat, and check supplies at set times."],
      prepare: ["Keep a short written log of what you see and what you use."],
      avoid: ["Do not take big risks without a plan, because nobody else can cover for you."],
    },
    change: "Being alone noted: the plan now includes a routine and a log.",
    tags: [],
    fictional: true,
  },
];

// Cues for reassessment.
const RESOLVED_RE = /\b(stopped|is over|has ended|ended|safe now|we are safe|i am safe|i'?m safe|made it out|got out|escaped|rescued|help (has )?arrived|the water (went|is going) down)\b/i;
const GENERIC_HIGH = /\b(injur(ed|y)|hurt|wound(ed)?|bleed(ing)?|bitten|trapped|collapsed|burn(ed|s|t)?|broken (bone|leg|arm))\b/i;
const GENERIC_MODERATE = /\b(lost|stranded|evacuat\w*|storm|warning|power (cut|outage)|out of food|run out|no food)\b/i;

module.exports = { ENTRIES, RESOLVED_RE, GENERIC_HIGH, GENERIC_MODERATE };
