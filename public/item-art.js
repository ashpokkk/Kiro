// Item art: a drawn, lit object for every inventory item.
// The art is picked from the item's actual name (water bottle, flashlight, rope...), with a
// fallback per category, so every item gets a sensible picture and never a broken image.
// All art is static SVG built here. User text never goes into the markup.
// Browser: window.SGItemArt. Node (tests): module.exports.
(function (root) {
  // Name rules, checked in order. First match wins.
  const NAME_RULES = [
    ["first-aid", /\b(first[- ]?aid|med ?kit|medkit|trauma kit|ifak)\b/i],
    ["tool", /\bduct tape\b/i],
    ["bandage", /\b(bandages?|gauze|plasters?|band-?aids?|dressings?|tourniquets?|splints?)\b/i],
    ["medicine", /\b(pills?|tablets?|medicine|medication|meds|aspirin|ibuprofen|paracetamol|antibiotics?|insulin|inhalers?|antiseptic|ointment|painkillers?|vitamins?|iodine|purif\w*)\b/i],
    ["water", /\b(water|bottles?|canteen|hydration|flask)\b/i],
    ["can", /\b(cans?|canned|tinned|tins?|beans|soup|tuna|sardines)\b/i],
    ["chips", /\b(chips|crisps)\b/i],
    ["granola", /\b(granola|(protein|energy|cereal|granola|snack) bars?)\b/i],
    ["cookie", /\bcookies?\b/i],
    ["ration", /\b(rations?|bars?|mres?|snacks?|biscuits?|crackers?|nuts|rice|bread|noodles?|meals?|food|jerky|oats|chocolate|energy)\b/i],
    ["flashlight", /\b(flash ?lights?|torch(es)?|head ?lamps?|lanterns?)\b/i],
    ["phone", /\b(phones?|mobile|smartphone|satellite|gps)\b/i],
    ["battery", /\b(batter(y|ies)|cells?|power ?banks?|chargers?|aa|aaa)\b/i],
    ["rope", /\b(ropes?|cords?|paracord|twine|string|cable)\b/i],
    ["gun", /\b(guns?|pistols?|handguns?|revolvers?|rifles?|shotguns?|firearms?)\b/i],
    ["knife", /\b(knife|knives|blades?|machete|axe|hatchet|saw)\b/i],
    ["radio", /\b(radios?|walkie[- ]?talkies?|transceiver|whistles?|flares?)\b/i],
    ["tent", /\b(tents?|tarps?|shelter|bivvy|bivouac|tarpaulin)\b/i],
    ["bedroll", /\b(blankets?|sleeping bags?|bedrolls?|mats?|thermal)\b/i],
    ["boots", /\b(boots?|shoes?|sneakers?|trainers?)\b/i],
    ["jacket", /\b(jackets?|coats?|ponchos?|raincoats?|hoodies?|shirts?|clothes|clothing|gloves?|hats?|scarf|socks?|sweaters?)\b/i],
    ["lighter", /\b(lighters?|matches|matchbox|fire ?starters?|flint|ferro\w*|candles?)\b/i],
    ["compass", /\bcompass(es)?\b/i],
    ["map", /\bmaps?\b/i],
    ["backpack", /\b(backpacks?|rucksacks?|bags?|packs?|duffel)\b/i],
    ["crowbar", /\b(crowbars?|pry ?bars?|prybars?|wrecking bars?)\b/i],
    ["hammer", /\b((sledge ?)?hammers?|mallets?)\b/i],
    ["pole", /\b(poles?|pipes?|rebar|steel bars?|metal bars?)\b/i],
    ["tool", /\b(wrench|hammer|multi[- ]?tools?|tools?|crowbar|pliers|screwdrivers?|shovel|spade|filters?|tape)\b/i],
    ["vehicle", /\b(car|bikes?|bicycles?|motorcycles?|scooters?|boats?|truck|vehicles?|canoe|kayak)\b/i],
  ];

  const CATEGORY_ART = {
    Food: "ration",
    "Drinking water": "water",
    "Medical supplies": "first-aid",
    "Tools and equipment": "tool",
    Shelter: "tent",
    Clothing: "jacket",
    "Communication devices": "radio",
    Transportation: "vehicle",
    "Other resources": "crate",
  };

  // Plain-language object names, used as the accessible label of each picture.
  const LABELS = {
    water: "water bottle", can: "food can", ration: "ration pack", "first-aid": "first-aid kit",
    medicine: "medicine bottle", bandage: "bandage roll", flashlight: "flashlight", battery: "battery",
    rope: "coiled rope", knife: "knife", tool: "wrench", radio: "radio", phone: "phone", tent: "tent",
    bedroll: "bedroll", jacket: "jacket", boots: "boots", lighter: "lighter", compass: "compass",
    map: "folded map", backpack: "backpack", vehicle: "bicycle", crate: "supply crate", crowbar: "crowbar",
    gun: "handgun", hammer: "hammer", pole: "metal pole", chips: "bag of chips", granola: "granola bar", cookie: "cookies",
  };

  function keyFor(name, category) {
    const text = String(name == null ? "" : name);
    const hit = NAME_RULES.find(([, re]) => re.test(text));
    if (hit) return hit[0];
    return CATEGORY_ART[category] || "crate";
  }

  // Shared gradients. Light always comes from the top left, so every object looks lit the
  // same way, like renders from one product shoot.
  const DEFS = `
<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">
<defs>
  <radialGradient id="ia-shadow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  <linearGradient id="ia-water" x1="0" x2="1"><stop offset="0" stop-color="#b9ecff"/><stop offset=".35" stop-color="#4fb3ea"/><stop offset="1" stop-color="#14507f"/></linearGradient>
  <linearGradient id="ia-cap" x1="0" x2="1"><stop offset="0" stop-color="#5fb4ff"/><stop offset="1" stop-color="#0b3f80"/></linearGradient>
  <linearGradient id="ia-metal" x1="0" x2="1"><stop offset="0" stop-color="#eef2f4"/><stop offset=".45" stop-color="#a7b0b8"/><stop offset="1" stop-color="#4b535a"/></linearGradient>
  <linearGradient id="ia-metal-v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f7f8"/><stop offset="1" stop-color="#7b858d"/></linearGradient>
  <linearGradient id="ia-dark" x1="0" x2="1"><stop offset="0" stop-color="#5a6168"/><stop offset=".5" stop-color="#2b3035"/><stop offset="1" stop-color="#141719"/></linearGradient>
  <linearGradient id="ia-red" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7a6b"/><stop offset=".45" stop-color="#d4261c"/><stop offset="1" stop-color="#7a0d09"/></linearGradient>
  <linearGradient id="ia-white" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cfd5d9"/></linearGradient>
  <linearGradient id="ia-amber" x1="0" x2="1"><stop offset="0" stop-color="#ffc56b"/><stop offset=".45" stop-color="#c66d05"/><stop offset="1" stop-color="#6b3500"/></linearGradient>
  <linearGradient id="ia-olive" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9caf68"/><stop offset=".5" stop-color="#56652f"/><stop offset="1" stop-color="#2c3618"/></linearGradient>
  <linearGradient id="ia-tan" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1e2b8"/><stop offset="1" stop-color="#b39457"/></linearGradient>
  <linearGradient id="ia-rope" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0d39a"/><stop offset=".5" stop-color="#b48a47"/><stop offset="1" stop-color="#6e4f22"/></linearGradient>
  <linearGradient id="ia-copper" x1="0" x2="1"><stop offset="0" stop-color="#ffe0a1"/><stop offset=".5" stop-color="#d9902e"/><stop offset="1" stop-color="#7d4a0d"/></linearGradient>
  <linearGradient id="ia-orange" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffbd6e"/><stop offset=".5" stop-color="#e9661b"/><stop offset="1" stop-color="#8d3405"/></linearGradient>
  <linearGradient id="ia-brown" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b9895a"/><stop offset=".55" stop-color="#714421"/><stop offset="1" stop-color="#3a210d"/></linearGradient>
  <linearGradient id="ia-wood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9b27a"/><stop offset=".6" stop-color="#9a6a35"/><stop offset="1" stop-color="#583815"/></linearGradient>
  <linearGradient id="ia-screen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5dffb4"/><stop offset="1" stop-color="#0b5f3c"/></linearGradient>
  <radialGradient id="ia-lens" cx="40%" cy="40%" r="60%"><stop offset="0" stop-color="#fffbe6"/><stop offset=".5" stop-color="#ffe16b"/><stop offset="1" stop-color="#b48a00"/></radialGradient>
  <linearGradient id="ia-beam" x1="0" x2="1"><stop offset="0" stop-color="#fff3b0" stop-opacity=".55"/><stop offset="1" stop-color="#fff3b0" stop-opacity="0"/></linearGradient>
  <linearGradient id="ia-paper" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6eed6"/><stop offset="1" stop-color="#c9bb8f"/></linearGradient>
  <linearGradient id="ia-gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
</defs>
</svg>`;

  const SHADOW = '<ellipse class="ia-ground" cx="32" cy="58" rx="19" ry="3.6" fill="url(#ia-shadow)"/>';

  const ART = {
    water: `
      <path d="M24 19 Q24 15.5 27.5 14.5 H36.5 Q40 15.5 40 19 V26 Q38 29 40 32 V52 Q40 56 36 56 H28 Q24 56 24 52 V32 Q26 29 24 26 Z" fill="url(#ia-water)"/>
      <rect x="27" y="7" width="10" height="7.5" rx="1.6" fill="url(#ia-cap)"/>
      <path d="M27 9.5 H37 M27 12 H37" stroke="#08305f" stroke-width=".7" opacity=".7"/>
      <rect x="24.5" y="35" width="15" height="10" fill="#eaf8ff" opacity=".88"/>
      <path d="M24.5 41.5 q3.8-3 7.5 0 t7.5 0" stroke="#2a8fd6" stroke-width="1.6" fill="none"/>
      <path d="M27.5 20 V50" stroke="#fff" stroke-width="1.8" opacity=".55" stroke-linecap="round"/>`,
    can: `
      <rect x="18" y="20" width="28" height="34" fill="url(#ia-metal)"/>
      <ellipse cx="32" cy="54" rx="14" ry="3.6" fill="#5b636a"/>
      <rect x="18" y="26.5" width="28" height="21" fill="url(#ia-red)"/>
      <ellipse cx="32" cy="37" rx="6.5" ry="5.5" fill="#fff4d6"/>
      <path d="M29 34.5 q3 4 6 0" stroke="#b2321e" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      <ellipse cx="32" cy="20" rx="14" ry="3.6" fill="url(#ia-metal-v)"/>
      <ellipse cx="32" cy="20" rx="10.5" ry="2.5" fill="none" stroke="#7d868d" stroke-width=".9"/>
      <path d="M21.5 22 V52" stroke="#fff" stroke-width="1.6" opacity=".6"/>`,
    ration: `
      <path d="M14 26 L44 18 L52 38 L22 47 Z" fill="url(#ia-olive)"/>
      <path d="M14 26 L44 18 L45.5 22 L15.5 30 Z" fill="#b5c47f" opacity=".55"/>
      <path d="M22 33 L41 28 L44.5 37 L25.5 42 Z" fill="url(#ia-tan)"/>
      <path d="M27 35.5 L39 32.3 M28 38.5 L40 35.3" stroke="#6b5a2c" stroke-width="1.2"/>
      <path d="M22 47 L52 38 L52.5 40.5 L22.5 49.5 Z" fill="#1d2410"/>
      <path d="M44 18 L46 16 M47 19.5 L49.5 18" stroke="#2c3618" stroke-width="1.2"/>`,
    "first-aid": `
      <path d="M26 13 H38 A2.5 2.5 0 0 1 40.5 15.5 V20.5 H37 V16.5 H27 V20.5 H23.5 V15.5 A2.5 2.5 0 0 1 26 13 Z" fill="url(#ia-dark)"/>
      <rect x="11" y="20" width="42" height="33" rx="4.5" fill="url(#ia-red)"/>
      <rect x="11" y="20" width="42" height="6" rx="3" fill="#ff9c90" opacity=".45"/>
      <path d="M28 28.5 H36 V34 H41.5 V42 H36 V47.5 H28 V42 H22.5 V34 H28 Z" fill="url(#ia-white)"/>
      <rect x="15" y="23" width="4" height="3" rx=".8" fill="#e8e8e8"/><rect x="45" y="23" width="4" height="3" rx=".8" fill="#e8e8e8"/>
      <path d="M13.5 24 V49" stroke="#fff" stroke-width="1.4" opacity=".4"/>`,
    medicine: `
      <rect x="22" y="9" width="20" height="9" rx="2" fill="url(#ia-white)"/>
      <path d="M22 12 H42 M22 15 H42" stroke="#aeb5ba" stroke-width=".8"/>
      <path d="M21 19 H43 V52 Q43 56 39 56 H25 Q21 56 21 52 Z" fill="url(#ia-amber)"/>
      <rect x="21" y="28" width="22" height="16" fill="#fff6e6"/>
      <path d="M27 36 H37 M32 31 V41" stroke="#d4261c" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M24.5 21 V52" stroke="#ffe2b0" stroke-width="1.6" opacity=".6"/>`,
    bandage: `
      <ellipse cx="39" cy="34" rx="10" ry="17" fill="#dfe4e8"/>
      <path d="M17 17 H39 V51 H17 Z" fill="url(#ia-white)"/>
      <ellipse cx="17" cy="34" rx="10" ry="17" fill="#f3f5f7"/>
      <ellipse cx="17" cy="34" rx="7" ry="12" fill="none" stroke="#c5ccd2" stroke-width="1"/>
      <ellipse cx="17" cy="34" rx="4" ry="7" fill="none" stroke="#c5ccd2" stroke-width="1"/>
      <ellipse cx="17" cy="34" rx="1.6" ry="3" fill="#aab3ba"/>
      <path d="M39 51 Q48 53 50 57 L40 57 Z" fill="#eef1f3"/>
      <path d="M22 19 H36" stroke="#fff" stroke-width="2" opacity=".8"/>`,
    flashlight: `
      <path d="M52 22 L63 14 V54 L52 46 Z" fill="url(#ia-beam)"/>
      <rect x="8" y="28" width="30" height="12" rx="3" fill="url(#ia-dark)"/>
      <path d="M12 28 V40 M16 28 V40 M20 28 V40" stroke="#0d0f11" stroke-width="1.1" opacity=".8"/>
      <rect x="25" y="25.5" width="6" height="3" rx="1" fill="#e9661b"/>
      <path d="M38 27 L48 22 V46 L38 41 Z" fill="url(#ia-metal)"/>
      <ellipse cx="49" cy="34" rx="3.5" ry="12" fill="#3a4046"/>
      <ellipse cx="49.5" cy="34" rx="2.6" ry="10" fill="url(#ia-lens)"/>
      <path d="M10 30 H36" stroke="#fff" stroke-width="1.2" opacity=".35"/>`,
    battery: `
      <rect x="27" y="8" width="10" height="5" rx="1.2" fill="url(#ia-metal)"/>
      <rect x="20" y="12" width="24" height="44" rx="3.5" fill="url(#ia-dark)"/>
      <path d="M20 15.5 A3.5 3.5 0 0 1 23.5 12 H40.5 A3.5 3.5 0 0 1 44 15.5 V26 H20 Z" fill="url(#ia-copper)"/>
      <path d="M29 39 H35 M32 36 V42" stroke="#ffd27a" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M29 48 H35" stroke="#9aa3aa" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M23.5 15 V53" stroke="#fff" stroke-width="1.6" opacity=".4"/>`,
    rope: `
      <ellipse cx="32" cy="36" rx="20" ry="15" fill="none" stroke="url(#ia-rope)" stroke-width="5"/>
      <ellipse cx="32" cy="36" rx="14" ry="10" fill="none" stroke="url(#ia-rope)" stroke-width="5"/>
      <ellipse cx="32" cy="36" rx="8" ry="5.5" fill="none" stroke="url(#ia-rope)" stroke-width="5"/>
      <g fill="none" stroke="#5c4019" stroke-width="1.1" stroke-dasharray="1.6 3" opacity=".75">
        <ellipse cx="32" cy="36" rx="20" ry="15"/><ellipse cx="32" cy="36" rx="14" ry="10"/><ellipse cx="32" cy="36" rx="8" ry="5.5"/>
      </g>
      <path d="M50 42 Q57 48 55 55" fill="none" stroke="url(#ia-rope)" stroke-width="5" stroke-linecap="round"/>
      <path d="M18 27 Q30 20 44 25" fill="none" stroke="#fff3d6" stroke-width="1.3" opacity=".6"/>`,
    knife: `
      <path d="M10 41 L40 25 Q44 23 46 25 L44 29 L15 45 Q11 46 10 41 Z" fill="url(#ia-metal)"/>
      <path d="M12 42 L41 26.5" stroke="#fff" stroke-width="1" opacity=".75"/>
      <rect x="43" y="23" width="5" height="10" rx="1.2" transform="rotate(-28 45.5 28)" fill="#2b3035"/>
      <path d="M47 27 L58 21 Q61 20 62 23 Q62 25 60 26 L49 32 Z" fill="url(#ia-brown)"/>
      <circle cx="54" cy="24.5" r="1" fill="#d9b27a"/><circle cx="58" cy="22.6" r="1" fill="#d9b27a"/>`,
    tool: `
      <path d="M17 45 L40 22" stroke="url(#ia-metal)" stroke-width="7" stroke-linecap="round"/>
      <path d="M38 12 A10 10 0 1 0 52 26 L46 24 L42 20 L40 14 Z" fill="url(#ia-metal)"/>
      <circle cx="16" cy="46" r="7.5" fill="url(#ia-metal)"/>
      <circle cx="16" cy="46" r="3.6" fill="#2b3035"/>
      <path d="M20 41 L38 23" stroke="#fff" stroke-width="1.3" opacity=".6"/>`,
    radio: `
      <rect x="37" y="5" width="3.5" height="16" rx="1.6" fill="url(#ia-dark)"/>
      <rect x="19" y="17" width="26" height="40" rx="4" fill="url(#ia-dark)"/>
      <rect x="23" y="21" width="18" height="9" rx="1.5" fill="url(#ia-screen)"/>
      <path d="M25 27 l3-3 3 2 3-3 3 2" stroke="#02120b" stroke-width="1" fill="none"/>
      <g stroke="#0d0f11" stroke-width="1.6" stroke-linecap="round"><path d="M24 36 H40 M24 40 H40 M24 44 H40 M24 48 H40"/></g>
      <circle cx="40" cy="15" r="2" fill="#e9661b"/>
      <path d="M21.5 20 V54" stroke="#fff" stroke-width="1.2" opacity=".3"/>`,
    phone: `
      <rect x="20" y="8" width="24" height="48" rx="4.5" fill="url(#ia-dark)"/>
      <rect x="22.5" y="13" width="19" height="36" rx="1.5" fill="url(#ia-screen)" opacity=".85"/>
      <path d="M22.5 13 L41.5 13 L22.5 34 Z" fill="#fff" opacity=".12"/>
      <rect x="29" y="10" width="6" height="1.4" rx=".7" fill="#0d0f11"/>
      <circle cx="32" cy="52.5" r="1.8" fill="#4a5056"/>`,
    tent: `
      <path d="M6 54 L32 12 L58 54 Z" fill="url(#ia-orange)"/>
      <path d="M32 12 L58 54 H44 Z" fill="#7a2c04" opacity=".45"/>
      <path d="M26 54 L32 34 L38 54 Z" fill="#2a1406"/>
      <path d="M32 12 V8 M32 12 L4 56 M32 12 L60 56" stroke="#3a4046" stroke-width="1.2"/>
      <path d="M14 42 L30 16" stroke="#ffd6a8" stroke-width="1.4" opacity=".55"/>`,
    bedroll: `
      <rect x="10" y="22" width="40" height="24" rx="12" fill="url(#ia-olive)"/>
      <ellipse cx="50" cy="34" rx="7" ry="12" fill="#3a4721"/>
      <ellipse cx="50" cy="34" rx="4.5" ry="8" fill="none" stroke="#9caf68" stroke-width="1.2"/>
      <ellipse cx="50" cy="34" rx="2" ry="3.5" fill="none" stroke="#9caf68" stroke-width="1"/>
      <rect x="20" y="20.5" width="4" height="27" rx="1" fill="#1d2410"/><rect x="36" y="20.5" width="4" height="27" rx="1" fill="#1d2410"/>
      <path d="M14 26 H44" stroke="#c9d89a" stroke-width="1.4" opacity=".5"/>`,
    jacket: `
      <path d="M22 10 L32 15 L42 10 L54 18 L58 34 L50 36 L48 26 V56 H16 V26 L14 36 L6 34 L10 18 Z" fill="url(#ia-olive)"/>
      <path d="M32 15 V56" stroke="#1d2410" stroke-width="1.4"/>
      <path d="M26 11.5 L32 22 L38 11.5" fill="none" stroke="#2c3618" stroke-width="1.6"/>
      <rect x="20" y="36" width="8" height="6" rx="1" fill="#3a4721"/><rect x="36" y="36" width="8" height="6" rx="1" fill="#3a4721"/>
      <path d="M12 20 L16 24" stroke="#c9d89a" stroke-width="1.4" opacity=".5"/>`,
    boots: `
      <path d="M14 10 H30 V36 L48 42 Q56 44 56 50 V54 H14 Z" fill="url(#ia-brown)"/>
      <path d="M14 50 H56 V55 H14 Z" fill="#1b1e21"/>
      <path d="M18 16 H28 M18 21 H28 M18 26 H28 M18 31 H28" stroke="#d9b27a" stroke-width="1.3"/>
      <path d="M14 10 H30 V13 H14 Z" fill="#3a210d"/>
      <path d="M16 14 V48" stroke="#e8c49a" stroke-width="1.2" opacity=".45"/>`,
    lighter: `
      <path d="M32 6 Q27 13 31 17 Q28 12 33 9 Q33 14 36 13 Q36 9 32 6 Z" fill="#ffb000"/>
      <path d="M32 9.5 Q30 13 32 15.5 Q34 13 32 9.5 Z" fill="#fff3b0"/>
      <rect x="24" y="17" width="16" height="9" rx="1.5" fill="url(#ia-metal)"/>
      <circle cx="35" cy="21.5" r="2.4" fill="#4b535a"/>
      <rect x="22" y="26" width="20" height="30" rx="3" fill="url(#ia-red)"/>
      <path d="M25 29 V53" stroke="#fff" stroke-width="1.5" opacity=".45"/>`,
    compass: `
      <circle cx="32" cy="34" r="22" fill="url(#ia-metal)"/>
      <circle cx="32" cy="34" r="18" fill="#f6eed6"/>
      <g stroke="#6b5a2c" stroke-width="1"><path d="M32 17 V20 M32 48 V51 M15 34 H18 M46 34 H49"/></g>
      <path d="M32 21 L35.5 34 H28.5 Z" fill="#d4261c"/>
      <path d="M32 47 L35.5 34 H28.5 Z" fill="#cfd5d9"/>
      <circle cx="32" cy="34" r="2.2" fill="#2b3035"/>
      <rect x="29" y="9" width="6" height="4" rx="1" fill="url(#ia-metal)"/>
      <path d="M18 26 A18 18 0 0 1 30 16.5" stroke="#fff" stroke-width="2" fill="none" opacity=".55"/>`,
    map: `
      <path d="M8 16 L24 12 L40 16 L56 12 V50 L40 54 L24 50 L8 54 Z" fill="url(#ia-paper)"/>
      <path d="M24 12 V50 M40 16 V54" stroke="#a8996b" stroke-width="1"/>
      <path d="M24 12 L40 16 V54 L24 50 Z" fill="#000" opacity=".08"/>
      <path d="M12 40 Q20 30 28 36 T46 26 Q50 24 52 28" fill="none" stroke="#d4261c" stroke-width="1.6" stroke-dasharray="2.4 2"/>
      <path d="M14 22 Q18 26 22 22 M42 40 Q46 44 52 40" stroke="#5a8f6b" stroke-width="1.4" fill="none"/>
      <circle cx="46" cy="26" r="2.4" fill="#d4261c"/>`,
    backpack: `
      <path d="M22 12 Q22 6 32 6 Q42 6 42 12" fill="none" stroke="#2c3618" stroke-width="3"/>
      <rect x="14" y="12" width="36" height="44" rx="9" fill="url(#ia-olive)"/>
      <rect x="20" y="32" width="24" height="18" rx="4" fill="#4a5729"/>
      <path d="M20 37 H44" stroke="#2c3618" stroke-width="1.4"/>
      <rect x="29.5" y="35" width="5" height="4" rx="1" fill="#b48a47"/>
      <path d="M14 22 Q32 28 50 22" fill="none" stroke="#2c3618" stroke-width="1.6"/>
      <path d="M18 16 V48" stroke="#c9d89a" stroke-width="1.6" opacity=".4"/>`,
    vehicle: `
      <circle cx="17" cy="42" r="11" fill="none" stroke="url(#ia-dark)" stroke-width="3.2"/>
      <circle cx="47" cy="42" r="11" fill="none" stroke="url(#ia-dark)" stroke-width="3.2"/>
      <circle cx="17" cy="42" r="1.8" fill="#9aa3aa"/><circle cx="47" cy="42" r="1.8" fill="#9aa3aa"/>
      <path d="M17 42 L27 24 H43 L47 42 M27 24 L33 42 L43 24 M33 42 H17" fill="none" stroke="url(#ia-orange)" stroke-width="3" stroke-linejoin="round"/>
      <path d="M24 20 H31 M41 20 L44 16 H48" stroke="#1b1e21" stroke-width="2.6" stroke-linecap="round"/>`,
    gun: `
      <path d="M12 22 H52 Q54 22 54 24 V30 H12 Z" fill="url(#ia-dark)"/>
      <path d="M16 23 V29 M19 23 V29 M22 23 V29" stroke="#0d0f11" stroke-width="1"/>
      <path d="M14 30 H44 V35 H14 Z" fill="#1a1d20"/>
      <path d="M15 34 H27 L24 54 Q23.5 56 21 56 H14 Q12 56 12.5 53 Z" fill="url(#ia-dark)"/>
      <path d="M27 35 Q27 42 32 42 Q36 42 36 35" fill="none" stroke="#1a1d20" stroke-width="2.2"/>
      <path d="M31 35 L30 40" stroke="#4b535a" stroke-width="1.6" stroke-linecap="round"/>
      <rect x="50" y="20" width="2" height="2.4" fill="#2b3035"/><rect x="14" y="20" width="4" height="2.4" fill="#2b3035"/>
      <path d="M13 24 H50" stroke="#fff" stroke-width="1" opacity=".3"/>`,
    hammer: `
      <path d="M14 56 L40 22" stroke="url(#ia-wood)" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M14 56 L21 47" stroke="#1c1f22" stroke-width="7" stroke-linecap="round"/>
      <path d="M30 12 L48 26 L44 31 L26 17 Z" fill="url(#ia-metal)"/>
      <path d="M46 24 L53 29 L49 34 L42 29 Z" fill="url(#ia-metal-v)"/>
      <path d="M30 12 Q24 8 21 11 M27 15 Q22 13 20 16" fill="none" stroke="url(#ia-metal)" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M31 14 L46 25.5" stroke="#fff" stroke-width="1" opacity=".55"/>`,
    pole: `
      <path d="M9 52 L55 12" stroke="url(#ia-metal)" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M9 52 L17 45" stroke="#1c1f22" stroke-width="6.5" stroke-linecap="round"/>
      <path d="M35 29.5 L38.5 26.5" stroke="#8a5a2b" stroke-width="6" opacity=".8"/>
      <ellipse cx="55" cy="12" rx="2.6" ry="2" fill="#3a4046"/>
      <path d="M11 49 L53 12.5" stroke="#fff" stroke-width="1.2" opacity=".5"/>`,
    chips: `
      <path d="M18 14 Q32 10 46 14 Q50 34 46 54 Q32 58 18 54 Q14 34 18 14 Z" fill="url(#ia-orange)"/>
      <path d="M17 12 L47 12 L46 16 L18 16 Z" fill="#a85a10"/><path d="M17 56 L47 56 L46 52 L18 52 Z" fill="#a85a10"/>
      <path d="M19 12 V16 M23 12 V16 M27 12 V16 M31 12 V16 M35 12 V16 M39 12 V16 M43 12 V16 M19 52 V56 M23 52 V56 M27 52 V56 M31 52 V56 M35 52 V56 M39 52 V56 M43 52 V56" stroke="#6b3500" stroke-width=".8"/>
      <circle cx="32" cy="34" r="9" fill="#d4261c"/>
      <ellipse cx="32" cy="34" rx="5.5" ry="3.8" fill="#f6d27a" transform="rotate(-18 32 34)"/>
      <path d="M21 18 Q19 34 21 50" stroke="#fff" stroke-width="1.6" fill="none" opacity=".45"/>`,
    granola: `
      <rect x="10" y="26" width="44" height="14" rx="4" fill="url(#ia-olive)"/>
      <path d="M8 25 H12 V41 H8 Z M52 25 H56 V41 H52 Z" fill="#2c3618"/>
      <rect x="22" y="28.5" width="20" height="9" rx="1.5" fill="#f1e2b8"/>
      <circle cx="27" cy="33" r="1.4" fill="#b07a3c"/><circle cx="31" cy="31.5" r="1.2" fill="#b07a3c"/><circle cx="35" cy="34" r="1.5" fill="#8a5a2b"/><circle cx="38" cy="32" r="1.1" fill="#b07a3c"/>
      <path d="M12 28.5 H52" stroke="#c9d89a" stroke-width="1.2" opacity=".5"/>`,
    cookie: `
      <ellipse cx="38" cy="44" rx="18" ry="8" fill="#8a5a2b"/>
      <ellipse cx="38" cy="42" rx="18" ry="8" fill="url(#ia-tan)"/>
      <circle cx="32" cy="41" r="1.8" fill="#3b2414"/><circle cx="40" cy="39" r="1.6" fill="#3b2414"/><circle cx="45" cy="43" r="1.8" fill="#3b2414"/><circle cx="36" cy="45" r="1.5" fill="#3b2414"/>
      <circle cx="24" cy="28" r="15" fill="#a9733d"/>
      <circle cx="23" cy="27" r="15" fill="url(#ia-tan)"/>
      <circle cx="18" cy="22" r="2" fill="#3b2414"/><circle cx="27" cy="20" r="1.8" fill="#3b2414"/><circle cx="29" cy="31" r="2" fill="#3b2414"/><circle cx="17" cy="33" r="1.7" fill="#3b2414"/><circle cx="23" cy="27" r="1.5" fill="#3b2414"/>`,
    crowbar: `
      <path d="M14 52 L44 16 Q47 12 51 12 Q55 12 57 15 Q58 17 56 18 Q53 16 50 17 Q48 18 47 20 L18 55 Z" fill="url(#ia-red)"/>
      <path d="M15.5 52.5 L45 17.5" stroke="#ff9c90" stroke-width="1.2" opacity=".7"/>
      <path d="M14 52 Q10 54 9 58 Q12 59 15 56 L18 55 Z" fill="url(#ia-metal)"/>
      <path d="M53 13 Q56 13 57 15 Q58 17 56 18" fill="none" stroke="url(#ia-metal)" stroke-width="2.2"/>
      <path d="M22 44 L26 47 M30 35 L34 38" stroke="#5a0805" stroke-width="1" opacity=".6"/>`,
    crate: `
      <path d="M10 22 L32 14 L54 22 L32 30 Z" fill="#d9b27a"/>
      <path d="M10 22 L32 30 V56 L10 48 Z" fill="url(#ia-wood)"/>
      <path d="M54 22 L32 30 V56 L54 48 Z" fill="#6e4a20"/>
      <path d="M10 22 L32 56 M32 30 L10 48 M54 22 L32 56 M32 30 L54 48" stroke="#4a3010" stroke-width="1.3" opacity=".55"/>
      <path d="M12 25 L30 31.5" stroke="#f3d7a8" stroke-width="1.4" opacity=".6"/>`,
  };

  // Markup for one object. `key` comes from keyFor(), so it is always one of ours.
  function svg(key) {
    const known = Object.prototype.hasOwnProperty.call(ART, key) ? key : "crate";
    return (
      '<svg class="ia-svg ia-' + known + '" viewBox="0 0 64 64" role="img" aria-label="' + LABELS[known] + '">' +
      SHADOW + '<g class="ia-object">' + ART[known] + "</g></svg>"
    );
  }

  function mountDefs(doc) {
    if (doc.getElementById("ia-defs")) return;
    const holder = doc.createElement("div");
    holder.id = "ia-defs";
    holder.innerHTML = DEFS;
    doc.body.prepend(holder);
  }

  const api = { keyFor, svg, mountDefs, LABELS, KEYS: Object.keys(ART), CATEGORY_ART };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else {
    root.SGItemArt = api;
    mountDefs(document);
  }
})(typeof window !== "undefined" ? window : this);
