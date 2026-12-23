import { hashString, initials } from "./svg";

/**
 * The coaching half of design_logo. It returns no artwork here: the agent (or a person) draws the mark, and this brief gives
 * them what a good art director would: what is particular about the name,
 * three directions worth drawing (the starters follow the same three), the clichés to stay away from, the
 * construction rules, and the gates the finished SVG is checked against.
 *
 * Everything in the brief is words and numbers. It must never contain markup
 * for a mark, so a brief-only response has no SVG in it at all.
 */

export interface LogoBriefInput {
  brand: string;
  industry?: string;
  vibe: string;
  paper: string;
  primary: string;
  ink: string;
  fontFamily: string;
}

export interface LogoBrief {
  summary: string;
  name_notes: string[];
  directions: { id: string; title: string; idea: string; how_to_draw: string[] }[];
  avoid: string[];
  construction: {
    view_box: string;
    grid_px: number;
    stroke_px: number;
    corner_radius_px: number;
    line_cap: "butt" | "round";
    safe_area: string;
    max_shapes: number;
    max_colors: number;
    colors: { mark: string; ink: string; paper: string };
  };
  gates: { id: string; rule: string }[];
  submit: string;
}

/** The checks `reviewMark` runs. One list, so the brief and the review can never disagree. */
export const LOGO_GATES: { id: string; rule: string }[] = [
  { id: "view_box", rule: "Square viewBox, ideally 0 0 64 64, with the artwork inside it." },
  { id: "self_contained", rule: "Only shapes and paths: no scripts, images, external references or style sheets." },
  { id: "no_live_text", rule: "No <text>. Letters are drawn as paths so the file looks the same on every machine." },
  { id: "simple", rule: "At most 8 shapes and 120 path commands. If it needs more, it is an illustration, not a mark." },
  { id: "flat", rule: "Flat colour: no gradients, filters or shadows." },
  { id: "colors", rule: "One or two colours, written as hex." },
  { id: "contrast", rule: "Every colour reaches 3:1 against the background it sits on." },
  { id: "stroke", rule: "No stroke thinner than 1px when the mark is shown at 16px (4 units on a 64 grid)." },
  { id: "fills_canvas", rule: "The artwork spans at least 70% of the canvas in one direction and is centred within 8%." },
];

interface Subject {
  id: string;
  match: string[];
  /** Things worth drawing: specific, physical, and not the first thing everyone draws. */
  ideas: string[];
  /** The first thing everyone draws. */
  cliches: string[];
}

const SUBJECTS: Subject[] = [
  {
    id: "keyboard",
    match: ["keyboard", "keeb", "keycap", "key switch", "mechanical switch", "typing"],
    ideas: [
      "one keycap seen from above: a rounded square inside a slightly larger one, offset toward the top like a sculpted cap",
      "the cross of a switch stem, with one arm cut short",
      "three keys in a staggered row, the middle one pressed (shorter, or filled)",
    ],
    cliches: ["a whole keyboard outline", "a generic computer monitor", "WASD keys"],
  },
  {
    id: "developer",
    match: ["developer", "devtool", "api", "code", "cli", "terminal", "mcp", "coding agent", "ai agent", "open source", "sdk"],
    ideas: [
      "a text cursor or caret doing the job of one stroke of the initial",
      "a diff: two bars, one shifted or shortened, forming the letter",
      "a prompt arrow that turns into the first letter in one continuous line",
    ],
    cliches: ["angle brackets </>", "a gear", "a robot head", "a lightning bolt", "a hexagon with a letter in it"],
  },
  {
    id: "ai",
    match: ["ai", "machine learning", "language model", "llm", "assistant", "copilot"],
    ideas: [
      "a shape being corrected: a rough arc next to its clean version",
      "one dot answering another: two marks of different size in conversation",
      "the initial with one stroke replaced by a guide line or measurement tick",
    ],
    cliches: ["a four-point sparkle", "a brain", "a circuit board", "a neural-network node graph", "a robot"],
  },
  {
    id: "coffee",
    match: ["coffee", "cafe", "café", "roast", "espresso", "tea"],
    ideas: [
      "the ring a cup leaves on a table, open where the initial's counter would be",
      "one line of steam that doubles as the letter's stroke",
      "a bean's centre crease used as negative space through a solid circle",
    ],
    cliches: ["a cup with three steam lines", "a plain coffee bean", "a barista apron badge with crossed tools"],
  },
  {
    id: "finance",
    match: ["finance", "fintech", "bank", "payment", "payroll", "invest", "accounting", "bookkeeping", "budget", "insurance"],
    ideas: [
      "two equal blocks in balance on a shared edge",
      "a ledger line: the initial sitting on a baseline rule that runs past it",
      "a coin seen edge-on: a short thick bar with rounded ends, repeated in steps",
    ],
    cliches: ["a rising line chart with an arrow", "a dollar sign", "a shield", "a piggy bank", "a globe"],
  },
  {
    id: "health",
    match: ["health", "clinic", "therapy", "therapist", "healthcare", "care home", "social care", "medical", "doctor", "dental", "dentist", "nurse", "patients", "patient care", "physio"],
    ideas: [
      "a plaster, at the angle one ends up on a knee",
      "two rounded forms leaning on each other, sharing an edge",
      "the tab torn from an appointment card, one edge straight and one not",
    ],
    cliches: ["a heart with a pulse line", "a medical cross", "a lotus", "cupped hands", "a leaf"],
  },
  {
    id: "food",
    match: ["food", "restaurant", "kitchen", "bar", "bistro", "pizza", "catering", "grocery", "chef", "dining", "wine"],
    ideas: [
      "the house's signature ingredient reduced to one cut shape",
      "a plate seen from above with a single wedge removed",
      "the initial built from the curve of a knife edge or the tines of a fork, once, not as a set",
    ],
    cliches: ["a crossed fork and knife", "a chef's hat", "a cloche", "a steaming bowl"],
  },
  {
    id: "logistics",
    match: ["logistics", "delivery", "freight", "shipping", "transport", "courier", "fleet", "supply"],
    ideas: [
      "a route: two points and the one bend between them",
      "a parcel corner: three faces of a box meeting at a point, with one face missing",
      "the initial leaning forward at a fixed angle, with a cut where the road would be",
    ],
    cliches: ["a truck silhouette", "a speed-lines arrow", "a globe with a ring", "a map pin"],
  },
  {
    id: "fashion",
    match: ["fashion", "apparel", "clothing", "atelier", "boutique", "jewellery", "jewelry", "luxury"],
    ideas: [
      "a single stitch or seam line crossing the initial",
      "a monogram where two letters share one stroke",
      "a hang-tag shape reduced to its hole and one cut corner",
    ],
    cliches: ["a coat hanger", "a crown", "a diamond", "a script signature"],
  },
  {
    id: "property",
    match: ["real estate", "property", "architect", "construction", "estate agent", "letting", "homes"],
    ideas: [
      "a floor-plan corner: two walls and a door swing",
      "a window with one pane open, built from the initial's counter",
      "a section cut: a solid block with one stepped notch",
    ],
    cliches: ["a house roofline", "a key", "a skyline", "a building inside a circle"],
  },
  {
    id: "education",
    match: ["education", "course", "school", "learning", "tutor", "coaching", "training"],
    ideas: [
      "a margin note: a short bracket or tick beside a block",
      "steps of different heights that also read as the initial",
      "a page corner turned once",
    ],
    cliches: ["a graduation cap", "an open book", "a lightbulb", "an owl", "a pencil"],
  },
  {
    id: "audio",
    match: ["music", "audio", "podcast", "sound", "radio", "recording"],
    ideas: [
      "one waveform period, cut flat at the top like a clipped signal",
      "a fader: a line and one offset stop",
      "the initial with a stroke replaced by a rest or tie mark",
    ],
    cliches: ["headphones", "a microphone", "an equaliser of five bars", "a treble clef", "a play button"],
  },
  {
    id: "security",
    match: ["security", "privacy", "compliance", "identity", "auth", "threat"],
    ideas: [
      "a closed loop with exactly one deliberate gap",
      "two interlocking notches, like a tally or a seal broken in half",
      "the initial with a keyed cut on one side only",
    ],
    cliches: ["a shield", "a padlock", "a fingerprint", "an eye"],
  },
  {
    id: "travel",
    match: ["travel", "hotel", "outdoor", "adventure", "tour", "camping", "trip", "holiday"],
    ideas: [
      "a horizon line with one interruption",
      "a trail switchback: a single line turning twice",
      "a compass reduced to one needle and its pivot",
    ],
    cliches: ["a paper plane", "a mountain pair with a sun", "a map pin", "a globe"],
  },
  {
    id: "design",
    match: ["design", "creative", "agency", "marketing", "branding", "media"],
    ideas: [
      "a grid cell with one corner pulled out of alignment",
      "a crop mark or registration mark used as the letter's serif",
      "two shapes overlapping where only the overlap is drawn",
    ],
    cliches: ["a pen nib", "a paint splash", "a lightbulb", "a rainbow colour wheel", "a megaphone"],
  },
  {
    id: "crypto",
    match: ["crypto", "blockchain", "defi", "web3", "token", "bitcoin", "ethereum", "crypto wallet", "digital wallet", "stablecoin", "on-chain", "onchain"],
    ideas: [
      "one coin split in two and slipped, so neither half works without the other",
      "two blocks that share a corner, each holding on to the one before",
      "a signature: one stroke that crosses itself exactly once",
    ],
    cliches: ["a hexagon", "a chain link", "a coin with a letter in it", "a cube drawn in lines", "a rocket or a moon"],
  },
  {
    id: "books",
    match: ["bookshop", "bookstore", "bookseller", "books", "publisher", "publishing", "library", "literary"],
    ideas: [
      "two books upright and one leaning, with the gap where a copy was taken",
      "the corner of a page folded down to keep a place",
      "a shelf seen end on: spines of different heights that also read as the initial",
    ],
    cliches: ["an open book", "a pair of reading glasses", "a quill", "a bookmark ribbon", "a stack of books"],
  },
  {
    id: "retail",
    match: ["shop", "retail", "store", "ecommerce", "e-commerce", "market", "homeware", "gifts", "stationery", "toys"],
    ideas: [
      "the awning over the shop window, reduced to its stripes",
      "the thing sold most, in outline, with its price tag's hole as the only detail",
      "a shop counter seen from the customer's side: one long edge and one object on it",
    ],
    cliches: ["a shopping bag", "a shopping cart", "a price tag with a percent sign", "a storefront icon"],
  },
  {
    id: "garden",
    match: ["florist", "flower", "garden", "plant", "nursery garden", "landscap", "botanic", "farm", "seeds"],
    ideas: [
      "one flower cut from paper: a cup and a stem, nothing else",
      "the first two leaves of a seedling, one ahead of the other",
      "a stem tied with a single band, seen as three lines and a cross-stroke",
    ],
    cliches: ["a rose", "a leaf in a circle", "a wreath around the name", "a tree with a round crown", "a watering can"],
  },
  {
    id: "children",
    match: ["children", "child", "kids", "baby", "toddler", "nursery", "preschool", "childcare", "toy", "parent"],
    ideas: [
      "three toy blocks, a square, a ball and an arch, balanced the way a child stacks them",
      "a height mark on a door frame: three short lines and one longer",
      "the initial drawn the way it is first learned, with one stroke too long",
    ],
    cliches: ["a handprint", "a rainbow", "a teddy bear", "a smiling sun", "letters in four primary colours"],
  },
  {
    id: "movement",
    match: ["yoga", "pilates", "meditation", "breathwork", "mindfulness", "wellness", "movement", "dance", "skincare", "beauty"],
    ideas: [
      "a body arched over a mat, in one curve",
      "a breath: wide lines getting shorter on the way out",
      "the initial drawn with a single soft stroke that never closes",
    ],
    cliches: ["a lotus", "a seated figure", "stacked stones", "a leaf", "a mandala"],
  },
  {
    id: "fitness",
    match: ["fitness", "gym", "strength", "crossfit", "personal train", "weightlifting", "boxing", "running", "cycling", "sport"],
    ideas: [
      "a loaded bar from the front, plates tight to the collars",
      "chalk marks for a set: four strokes and the one across them",
      "the initial leaning into a start, cut flat where it meets the floor",
    ],
    cliches: ["a flexed arm", "a dumbbell with a letter in it", "a flame", "a running figure", "a shield"],
  },
  {
    id: "bakery",
    match: ["bakery", "baker", "bread", "sourdough", "pastry", "patisserie", "cake"],
    ideas: [
      "a loaf with the cuts a baker makes across the crust",
      "a stamp in flour: the initial as the clean space it leaves",
      "one slice, its crust drawn twice as thick as the rest",
    ],
    cliches: ["a wheat ear", "a rolling pin", "a chef's hat", "a cupcake", "a croissant outline"],
  },
  {
    id: "furniture",
    match: ["furniture", "joinery", "joiner", "carpent", "woodwork", "cabinet", "upholster", "interior"],
    ideas: [
      "a chair in profile, one thickness all the way round",
      "a joint about to close: the tongue on one board and the slot it fits",
      "the end of a board, with the saw's one straight line across it",
    ],
    cliches: ["a tree ring", "a saw", "a sofa icon", "a house roofline"],
  },
  {
    id: "photography",
    match: ["photograph", "photo", "portrait", "camera", "videograph", "film-maker", "filmmaker"],
    ideas: [
      "the four corners of a viewfinder closing on one point",
      "a contact strip with one frame circled",
      "two rectangles, one crop inside the other",
    ],
    cliches: ["a camera", "an aperture of blades", "a lens with a glint", "a script signature"],
  },
  {
    id: "legal",
    match: ["law", "legal", "lawyer", "solicitor", "attorney", "barrister", "notary", "contract review", "contract law", "contract management", "contracts"],
    ideas: [
      "three lines of a contract, the middle one set in",
      "the line someone signs on, and the small cross at its start",
      "two initials divided by a single upright rule, as on a brass plate",
    ],
    cliches: ["scales of justice", "a gavel", "a column", "a shield", "a quill"],
  },
  {
    id: "energy",
    match: ["solar", "energy", "renewable", "heat pump", "battery", "wind power", "electricity", "ev charg"],
    ideas: [
      "four cells of a roof panel, seen at the angle you see it from the garden",
      "a dial with its needle past the middle",
      "a roof edge with the sun's line drawn along it, not above it",
    ],
    cliches: ["a sun with rays", "a lightning bolt", "a leaf with a plug", "a wind turbine", "a lightbulb"],
  },
  {
    id: "data",
    match: ["analytics", "data", "dashboard", "metrics", "reporting", "business intelligence", "forecast"],
    ideas: [
      "the widths of a funnel: how many started, stayed and finished",
      "one bar out of a row, measured by the line beside it",
      "a before and after: two marks at different heights on one scale",
    ],
    cliches: ["a rising bar chart", "a line chart with an arrow", "a pie chart", "an eye", "connected dots"],
  },
  {
    id: "hiring",
    match: ["recruit", "hiring", "talent", "staffing", "applicant", "human resources", "hr", "jobs"],
    ideas: [
      "an empty chair, side on: the seat someone is about to take",
      "a row of marks with one gap",
      "a name badge reduced to its clip and one line",
    ],
    cliches: ["a magnifying glass over a person", "a handshake", "a briefcase", "abstract people in a circle"],
  },
  {
    id: "community",
    match: ["charity", "nonprofit", "non-profit", "community", "volunteer", "foundation", "food bank", "mutual aid", "donat"],
    ideas: [
      "two hooks holding on to each other",
      "a crate with one side open",
      "many short strokes that make one long line",
    ],
    cliches: ["a heart", "cupped hands", "a globe held up", "people holding hands in a ring", "a ribbon"],
  },
  {
    id: "trades",
    match: ["repair", "plumb", "electrician", "mechanic", "garage", "roofing", "builder", "handyman", "engineering", "workshop", "bike"],
    ideas: [
      "a hex nut, flat to the bench",
      "a level: one long bar and the bubble resting in the middle",
      "the part most often replaced, drawn whole",
    ],
    cliches: ["crossed spanners", "a hard hat", "a gear", "a house with a tool in it", "a lightning bolt"],
  },
  {
    id: "hair",
    match: ["hair", "barber", "hairdress", "salon", "colourist", "beard"],
    ideas: ["a comb, teeth down", "the parting: two falls of hair and the line between them", "one lock cut straight across"],
    cliches: ["scissors", "a striped pole", "a face in profile with flowing hair", "a moustache"],
  },
  {
    id: "pets",
    match: ["dog", "cat", "pet", "groomer", "vet", "veterinar", "puppy", "kennel", "cattery", "horse", "equestrian"],
    ideas: ["a collar with its tag", "a bowl, full to the brim", "the shape a dog leaves in its bed"],
    cliches: ["a paw print", "a bone", "a dog and cat in silhouette", "a heart with an ear"],
  },
  {
    id: "brewery",
    match: ["brewery", "brewing", "brewer", "beer", "taproom", "distillery", "cider", "ale", "gin"],
    ideas: ["a pint with its head on", "a barrel on its end", "the ring a glass leaves on a bar top"],
    cliches: ["a hop cone", "crossed barley", "a bottle cap with a letter in it", "a beer mug with foam running over"],
  },
  {
    id: "cleaning",
    match: ["cleaning", "cleaner", "janitor", "laundry", "laundrette", "window clean", "housekeeping"],
    ideas: ["a squeegee at the top of a clean window", "a bucket with its handle up", "one clear stripe through a dull square"],
    cliches: ["a sparkle or a gleam", "a mop and bucket cartoon", "a bubble", "a house with a shine on it"],
  },
  {
    id: "funeral",
    match: ["funeral", "undertaker", "cremat", "memorial", "bereave", "hospice"],
    ideas: ["a light left on in a doorway", "two lines side by side, one of which stops", "an open gate"],
    cliches: ["a dove", "a lily", "a cross on a hill", "an angel", "folded hands"],
  },
  {
    id: "bells",
    match: ["bell", "bellring", "carillon", "bell foundry", "bell hanging"],
    ideas: ["the path two bells take as they change places in the row", "a bell in section, heavy at the lip", "the wheel and rope that swing it"],
    cliches: ["a bell with sound waves", "a church tower", "a ribbon and bell", "a musical note"],
  },
  {
    id: "church",
    match: ["church", "chapel", "parish", "ministry", "diocese", "synagogue", "mosque", "temple", "faith"],
    ideas: ["the door of the building, standing open", "a pair of its windows, one taller than the other", "the pattern in its floor"],
    cliches: ["a plain cross in a circle", "a dove", "praying hands", "a steeple", "a flame"],
  },
  {
    id: "bees",
    match: ["bee", "beekeep", "honey", "apiary", "hive"],
    ideas: ["a hive in the corner of a field: boxes, a roof and the way in", "a frame lifted out, partly filled", "the line of a bee going out and coming back"],
    cliches: ["a hexagon", "a cartoon bee", "a honey dipper", "a dripping edge"],
  },
  {
    id: "wedding",
    match: ["wedding", "bridal", "bride", "event planner", "event planning", "party", "celebrant"],
    ideas: ["two chairs drawn up to face each other", "the aisle between two blocks of seats", "a table plan with one name moved"],
    cliches: ["interlocking rings", "a heart", "an ampersand in script", "a floral wreath", "a champagne glass"],
  },
  {
    id: "cars",
    match: ["car wash", "car", "valeting", "vehicle", "motor", "tyre", "driving", "automotive", "dealership", "van hire"],
    ideas: ["a windscreen after one pass of the wiper", "a wheel from the side, reduced to tyre and hub", "the lane markings on a bend"],
    cliches: ["a car in side view", "a speedometer", "a chequered flag", "wings", "a water drop with a car in it"],
  },
  {
    id: "sauna",
    match: ["sauna", "steam room", "hot tub", "bathhouse", "cold plunge", "spa"],
    ideas: ["the ladle that throws water on the stones", "two benches, the top one hotter", "the small window in the door"],
    cliches: ["three wavy steam lines", "a flame", "a water drop", "a log cabin", "a leaf"],
  },
  {
    id: "museum",
    match: ["museum", "gallery", "exhibition", "heritage", "archive", "sculpture", "art"],
    ideas: ["one object on a plinth, with space around it", "a picture and the small card beside it", "the plan of the building"],
    cliches: ["a classical column", "a picture frame on its own", "a palette and brush", "a temple front"],
  },
  {
    id: "gaming",
    match: ["gaming", "game", "esports", "arcade", "board game", "tabletop"],
    ideas: ["the last block falling into place", "two ledges and the jump between them", "the move that wins it: one piece out of line"],
    cliches: ["a controller", "a joystick", "a pixel ghost", "a mascot with an angry face", "a dice"],
  },
  {
    id: "tickets",
    match: ["ticket", "box office", "theatre", "theater", "concert", "festival", "cinema", "live event", "venue"],
    ideas: ["a ticket and its stub, just after the tear", "two rows of seats, and yours", "a curtain a hand wide open"],
    cliches: ["a ticket with a star on it", "a spotlight", "comedy and tragedy masks", "a crowd in silhouette"],
  },
  {
    id: "weather",
    match: ["weather", "climate", "meteorolog", "rainfall", "storm"],
    ideas: ["the sign for a front, as weather maps draw it", "a rain gauge after a wet night", "the lines of equal pressure closing on one point"],
    cliches: ["a sun behind a cloud", "a raindrop", "an umbrella", "a lightning bolt", "a thermometer"],
  },
  {
    id: "ceramics",
    match: ["ceramic", "pottery", "potter", "stoneware", "porcelain", "clay", "tableware", "glassware"],
    ideas: ["a footed bowl, thrown in one go", "a jar with the line a finger leaves in the clay", "a glaze line that stops short of the foot"],
    cliches: ["a vase with a flower in it", "hands on a wheel", "a kiln flame", "a brush-drawn circle"],
  },
  {
    id: "watches",
    match: ["watchmak", "watch", "clock", "horolog", "timepiece"],
    ideas: ["the crown, pulled out to set the time", "five marks from the edge of a dial, the last one longer", "one tooth of the escape wheel"],
    cliches: ["a clock face", "a pair of hands at ten past ten", "a gear train", "an hourglass", "a crown for a king"],
  },
  {
    id: "hobby",
    match: ["model railway", "model shop", "scale model", "model kit", "miniature", "hobby", "craft", "sewing", "knitting", "yarn", "haberdash"],
    ideas: ["the points: a line and the branch leaving it", "two parts of a kit, still on the frame", "the smallest tool on the bench, drawn largest"],
    cliches: ["a steam engine in side view", "a paintbrush", "a ball of wool with needles", "a magnifying glass"],
  },
];

const DEFAULT_SUBJECT: Subject = {
  id: "",
  match: [],
  ideas: [
    "the one physical object or gesture a customer would name first, reduced to two shapes",
    "what the product changes, as a before and after: one shape and the same shape altered",
    "the initial with exactly one stroke moved, cut or shared",
  ],
  cliches: ["a globe", "a swoosh around a letter", "a lightbulb", "a generic abstract person", "a letter inside a hexagon or circle"],
};

/** Words match from their start ("roast" finds "roastery"); short ones only whole, or "repair" becomes an AI company. */
const matches = (word: string, text: string) => new RegExp(`(?<![a-z0-9])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}${word.length <= 4 ? "s?(?![a-z0-9])" : ""}`).test(text);

/** Words that name a way of trading, not a trade. Any word that names the trade itself beats them: a model railway shop is about railways. */
const GENERAL = new Set(["clinic", "shop", "store", "retail", "market", "ecommerce", "e-commerce", "training", "coaching", "design", "creative", "media", "agency", "repair", "workshop", "engineering", "delivery", "community", "supply", "care", "assistant", "data", "reporting", "luxury", "craft", "art", "party", "builder", "motor", "salon", "garage", "bar", "homes", "interior", "jobs"]);

/**
 * The kind of business, from what the business says it is. The vibe never
 * decides: "patient" describes a watchmaker's manner, not a clinic. It only
 * settles a tie. A field that was named and not recognised stays unknown,
 * because a drawing of the wrong trade is worse than none.
 */
export function subjectFor(input: { brand: string; industry?: string; vibe: string }): Subject {
  const industry = (input.industry ?? "").toLowerCase().trim();
  const brand = input.brand.toLowerCase();
  const vibe = input.vibe.toLowerCase();
  const points = (subject: Subject, text: string) => subject.match.filter((word) => matches(word, text)).reduce((sum, word) => sum + (GENERAL.has(word) ? 1 : 3), 0);
  let best = DEFAULT_SUBJECT;
  let bestScore = 0;
  for (const subject of SUBJECTS) {
    const said = points(subject, industry || brand);
    if (said === 0) continue;
    const score = said + (industry ? Math.min(0.9, points(subject, brand) * 0.2) : 0) + Math.min(0.09, points(subject, vibe) * 0.01);
    if (score > bestScore) {
      best = subject;
      bestScore = score;
    }
  }
  return best;
}

/** What to ask about a finished mark. No program can answer these, so they are never scored. */
export function conceptQuestions(input: { brand: string; industry?: string; vibe: string }): string[] {
  const { id, cliches } = subjectFor(input);
  return [
    `Would someone call it ${cliches.slice(0, 4).join(", or ")}? ${id ? "Those are what everyone in the field draws." : "Those are what people draw for any company."}`,
    `Could a competitor use it by changing the name? If so, what in it is only true of ${input.brand}?`,
    "Shown for two seconds and taken away, could someone describe it in a few words?",
    "Is anything in it there only to fill space? Take that part out and look again.",
  ];
}

const LETTER_NOTES: Record<string, string> = {
  A: "A is a triangle with a bar: drop the bar, or let it run past the legs, and it is still an A.",
  B: "B is a stem with two bowls: the bowls can differ in size or open at the stem.",
  C: "C is an open circle: where it opens, and how wide, is the whole character of the letter.",
  D: "D is a stem and one bowl: a flat side against a round one is a strong silhouette on its own.",
  E: "E is a stem with three arms: the arms can be three separate bars with no stem at all.",
  F: "F is top-heavy: let the two arms differ in length, or float the lower one.",
  G: "G is a C with a spur: the spur is the only part that needs care; everything else can be a plain arc.",
  H: "H is two posts and a bridge: move the bridge up or down, or make it the only coloured part.",
  I: "I is a single stroke: it needs a companion (a dot, a base, a cut) to become a mark.",
  J: "J is a hook: its curve can carry the whole mark while the top stays a plain cut.",
  K: "K is a stem meeting two diagonals: let the diagonals detach from the stem and read as an arrow.",
  L: "L is a corner: it frames whatever sits inside its angle.",
  M: "M is two peaks: it can be drawn as one folded stroke with even gaps.",
  N: "N is two posts and a diagonal: as one zigzag stroke it reads at any size.",
  O: "O is a ring: it needs one interruption or an off-centre counter to belong to this brand.",
  P: "P is a stem with a high bowl: the bowl can stay open at the bottom.",
  Q: "Q is an O with a tail: the tail is the brand; make it deliberate.",
  R: "R is a P with a leg: the leg can kick out from the bowl without touching the stem.",
  S: "S is two opposed curves: two separate arcs that almost meet still read as S.",
  T: "T is a bar on a stem: shift the stem off-centre or lift the bar and it stays a T.",
  U: "U is a cup: the weight of its base against its two arms sets the tone.",
  V: "V is a single angle: it points, so decide what it points at.",
  W: "W is two Vs: overlap them or let the middle peak run short.",
  X: "X is a crossing: one stroke can pass over the other with a visible gap.",
  Y: "Y is a fork: the branch point can sit high (elegant) or low (sturdy).",
  Z: "Z is two bars and a diagonal: as one folded stroke it has natural motion.",
};

function nameNotes(brand: string, fontFamily: string): string[] {
  const notes: string[] = [];
  const letters = [...brand.replace(/[^\p{L}\p{N}]/gu, "")];
  const words = brand.split(/[\s-]+/).filter(Boolean);
  const marks = initials(brand);
  const first = marks[0];

  if (letters.length <= 5) {
    notes.push(`"${brand}" is ${letters.length} letters: short enough for the wordmark itself to be the logo, with one custom letter instead of a separate symbol.`);
  } else if (letters.length >= 11) {
    notes.push(`"${brand}" is ${letters.length} letters: too long to read small, so the logo needs a compact mark that can stand alone as the favicon and avatar.`);
  } else {
    notes.push(`"${brand}" is ${letters.length} letters: a mark plus the name works in headers; the mark alone has to carry avatars and favicons.`);
  }

  if (words.length >= 2 && marks.length === 2) {
    notes.push(`Two words give the initials ${marks[0]} and ${marks[1]}: look for a stroke the two letters can share before setting them side by side.`);
  }
  if (LETTER_NOTES[first]) notes.push(LETTER_NOTES[first]);

  const lower = brand.toLowerCase();
  const double = lower.match(/([a-z])\1/);
  if (double) {
    notes.push(`The double "${double[0]}" is a pattern the name already owns: join the pair, mirror it, or let the two letters share a stroke.`);
  }
  const counts = new Map<string, number>();
  for (const letter of lower.replace(/[^a-z]/g, "")) counts.set(letter, (counts.get(letter) ?? 0) + 1);
  const repeated = [...counts.entries()].filter(([letter, count]) => count >= 3 && letter !== double?.[1]).map(([letter]) => letter);
  if (repeated.length > 0) notes.push(`The letter "${repeated[0]}" appears ${counts.get(repeated[0])} times: treating it the same special way each time gives the wordmark a rhythm.`);
  if (lower.length > 1 && lower[0] === lower[lower.length - 1] && /[a-z]/.test(lower[0])) {
    notes.push(`The name starts and ends on "${lower[0]}": the two can bracket the word.`);
  }
  notes.push(`The name is set in ${fontFamily}. Match the mark's stroke weight and corner shape to that typeface so the two look drawn by one hand.`);
  return notes;
}

interface Feel {
  stroke: number;
  radius: number;
  cap: "butt" | "round";
  words: string;
}

function feelFor(vibe: string, industry: string): Feel {
  const text = `${vibe} ${industry}`.toLowerCase();
  const has = (...words: string[]) => words.some((word) => text.includes(word));
  if (has("playful", "friendly", "warm", "soft", "kind", "cosy", "cozy", "fun", "calm", "organic", "gentle")) {
    return { stroke: 8, radius: 10, cap: "round", words: "round terminals, generous curves, nothing pointed" };
  }
  if (has("bold", "loud", "sport", "strong", "confident", "poster", "heavy")) {
    return { stroke: 10, radius: 2, cap: "butt", words: "heavy, blunt shapes with tight gaps" };
  }
  if (has("elegant", "luxury", "premium", "editorial", "refined", "minimal", "quiet")) {
    return { stroke: 5, radius: 0, cap: "butt", words: "thin, exact lines with a lot of space around them" };
  }
  return { stroke: 6, radius: 2, cap: "butt", words: "even strokes, square ends, corners barely eased" };
}

export function logoBrief(input: LogoBriefInput): LogoBrief {
  const industry = input.industry ?? "";
  const subject = subjectFor(input);
  const feel = feelFor(input.vibe, industry);
  const marks = initials(input.brand);
  // Rotate the subject ideas by brand, so two brands in one industry lead with different ideas.
  const start = hashString(input.brand.toLowerCase()) % subject.ideas.length;
  const ideas = subject.ideas.map((_, index) => subject.ideas[(start + index) % subject.ideas.length]);
  const gridNote = `Snap every point to the ${4}-unit grid and keep strokes ${feel.stroke} units wide.`;

  return {
    summary: `Draw the mark for "${input.brand}" yourself as SVG, using one of the directions below, then call design_logo again with it in \`mark_svg\`. Tact checks it against the gates and returns \`kit\`: the lockups, app icon and favicon built around your mark, with the name set in ${input.fontFamily}. \`starters\` holds three quick starting points, not finished drawings of the directions below.${subject.id ? "" : ` Tact does not know ${industry ? `the field "${industry}"` : "what this business does"}, so the ideas and warnings here are general: ask the user what a customer sees, holds or hears first, and draw from that.`}`,
    name_notes: nameNotes(input.brand, input.fontFamily),
    directions: [
      {
        id: "idea",
        title: "An idea from the business",
        idea: `${ideas[0][0].toUpperCase()}${ideas[0].slice(1)}.`,
        how_to_draw: [
          "Sketch it as two or three solid shapes before adding any detail. If it does not read as a black silhouette, change the idea, not the styling.",
          gridNote,
          `Other ideas worth one sketch each: ${ideas.slice(1).join("; ")}.`,
        ],
      },
      {
        id: "letter",
        title: `The ${marks.length > 1 ? "initials" : "initial"}, constructed`,
        idea: `Build ${marks.split("").join(" and ")} from straight bars and arcs on the grid, then make exactly one deliberate change: a cut, a shared stroke or a shifted part that ties it to ${industry || "what the business does"}.`,
        how_to_draw: [
          "Start from geometry, not from a font: bars, quarter circles and 45° cuts.",
          "Make the one change large enough to see at 16px. Two changes cancel each other out.",
          `${feel.words[0].toUpperCase()}${feel.words.slice(1)}.`,
        ],
      },
      {
        id: "wordmark",
        title: "The name, with one custom letter",
        idea: `Draw one letter of "${input.brand}" your own way, as paths, so the word could not belong to anyone else. That letter is the mark you send; Tact sets the full name beside it in ${input.fontFamily}.`,
        how_to_draw: [
          "Pick the letter the name notes point at, and draw it from bars and arcs on the grid, not from a font.",
          `Match its weight and proportions to ${input.fontFamily}, so it sits with the typeset name as one word.`,
          "It has to stand alone as the square mark for favicons and avatars, so give it one feature that survives at 16px.",
        ],
      },
    ],
    avoid: [
      ...subject.cliches.map((cliche) => `${cliche[0].toUpperCase()}${cliche.slice(1)}: ${subject.id ? "the first thing everyone in this field draws" : "a stand-in used for any company"}.`),
      "A letter dropped inside a circle, square or hexagon with nothing done to the letter.",
      "Detail that disappears at 16px: thin outlines, small gaps, more than three separate parts.",
    ],
    construction: {
      view_box: "0 0 64 64",
      grid_px: 4,
      stroke_px: feel.stroke,
      corner_radius_px: feel.radius,
      line_cap: feel.cap,
      safe_area: "Keep artwork between 4 and 60 on both axes, and centre it by eye: a shape heavy on one side sits slightly toward the other.",
      max_shapes: 8,
      max_colors: 2,
      colors: { mark: input.primary, ink: input.ink, paper: input.paper },
    },
    gates: LOGO_GATES,
    submit: `Call design_logo again with the same inputs plus mark_svg: your drawing as one complete SVG element with viewBox "0 0 64 64". The response adds \`review\` (each gate, pass or fail, with what to fix) and \`kit\` (every logo file, built around your mark). Fix what \`review.fixes\` lists and send the corrected mark again until \`review.passes\` is true, then use the files.`,
  };
}
