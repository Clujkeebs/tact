import { hashString, initials } from "./svg";

/**
 * The coaching half of design_logo. Tact is not the designer and returns no
 * artwork here: the agent (or a person) draws the mark, and this brief gives
 * them what a good art director would: what is particular about the name,
 * three directions worth drawing, the clichés to stay away from, the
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
  match: string[];
  /** Things worth drawing: specific, physical, and not the first thing everyone draws. */
  ideas: string[];
  /** The first thing everyone draws. */
  cliches: string[];
}

const SUBJECTS: Subject[] = [
  {
    match: ["keyboard", "keeb", "keycap", "switch", "typing"],
    ideas: [
      "one keycap seen from above: a rounded square inside a slightly larger one, offset toward the top like a sculpted cap",
      "the cross of a switch stem, with the brand's initial fitted into one arm",
      "three keys in a staggered row, the middle one pressed (shorter, or filled)",
    ],
    cliches: ["a whole keyboard outline", "a generic computer monitor", "WASD keys"],
  },
  {
    match: ["developer", "devtool", "api", "code", "cli", "terminal", "mcp", "agent", "open source", "sdk"],
    ideas: [
      "a text cursor or caret doing the job of one stroke of the initial",
      "a diff: two bars, one shifted or shortened, forming the letter",
      "a prompt arrow that turns into the first letter in one continuous line",
    ],
    cliches: ["angle brackets </>", "a gear", "a robot head", "a lightning bolt", "a hexagon with a letter in it"],
  },
  {
    match: ["ai", "machine learning", "model", "llm", "assistant", "copilot"],
    ideas: [
      "a shape being corrected: a rough arc next to its clean version",
      "one dot answering another: two marks of different size in conversation",
      "the initial with one stroke replaced by a guide line or measurement tick",
    ],
    cliches: ["a four-point sparkle", "a brain", "a circuit board", "a neural-network node graph", "a robot"],
  },
  {
    match: ["coffee", "cafe", "café", "roast", "espresso", "tea", "bakery"],
    ideas: [
      "the ring a cup leaves on a table, open where the initial's counter would be",
      "one line of steam that doubles as the letter's stroke",
      "a bean's centre crease used as negative space through a solid circle",
    ],
    cliches: ["a cup with three steam lines", "a plain coffee bean", "a barista apron badge with crossed tools"],
  },
  {
    match: ["finance", "fintech", "bank", "payment", "invest", "accounting", "bookkeeping", "budget", "crypto"],
    ideas: [
      "two equal blocks in balance on a shared edge",
      "a ledger line: the initial sitting on a baseline rule that runs past it",
      "a coin seen edge-on: a short thick bar with rounded ends, repeated in steps",
    ],
    cliches: ["a rising line chart with an arrow", "a dollar sign", "a shield", "a piggy bank", "a globe"],
  },
  {
    match: ["health", "wellness", "clinic", "therapy", "care", "yoga", "fitness", "spa", "skincare", "beauty"],
    ideas: [
      "a breath: one arc that opens wider on the way out",
      "two rounded forms leaning on each other, sharing an edge",
      "the initial drawn with a single soft stroke that never closes",
    ],
    cliches: ["a heart with a pulse line", "a medical cross", "a lotus", "cupped hands", "a leaf"],
  },
  {
    match: ["food", "restaurant", "kitchen", "bar", "bistro", "pizza", "catering", "grocery"],
    ideas: [
      "the house's signature ingredient reduced to one cut shape",
      "a plate seen from above with a single wedge removed",
      "the initial built from the curve of a knife edge or the tines of a fork, once, not as a set",
    ],
    cliches: ["a crossed fork and knife", "a chef's hat", "a cloche", "a steaming bowl"],
  },
  {
    match: ["logistics", "delivery", "freight", "shipping", "transport", "courier", "fleet", "supply"],
    ideas: [
      "a route: two points and the one bend between them",
      "a parcel corner: three faces of a box meeting at a point, with one face missing",
      "the initial leaning forward at a fixed angle, with a cut where the road would be",
    ],
    cliches: ["a truck silhouette", "a speed-lines arrow", "a globe with a ring", "a map pin"],
  },
  {
    match: ["fashion", "apparel", "clothing", "atelier", "boutique", "jewellery", "jewelry", "luxury"],
    ideas: [
      "a single stitch or seam line crossing the initial",
      "a monogram where two letters share one stroke",
      "a hang-tag shape reduced to its hole and one cut corner",
    ],
    cliches: ["a coat hanger", "a crown", "a diamond", "a script signature"],
  },
  {
    match: ["real estate", "property", "architecture", "construction", "interior", "home"],
    ideas: [
      "a floor-plan corner: two walls and a door swing",
      "a window with one pane open, built from the initial's counter",
      "a section cut: a solid block with one stepped notch",
    ],
    cliches: ["a house roofline", "a key", "a skyline", "a building inside a circle"],
  },
  {
    match: ["education", "course", "school", "learning", "tutor", "coaching", "training"],
    ideas: [
      "a margin note: a short bracket or tick beside a block",
      "steps of different heights that also read as the initial",
      "a page corner turned once",
    ],
    cliches: ["a graduation cap", "an open book", "a lightbulb", "an owl", "a pencil"],
  },
  {
    match: ["music", "audio", "podcast", "sound", "radio", "studio"],
    ideas: [
      "one waveform period, cut flat at the top like a clipped signal",
      "a fader: a line and one offset stop",
      "the initial with a stroke replaced by a rest or tie mark",
    ],
    cliches: ["headphones", "a microphone", "an equaliser of five bars", "a treble clef", "a play button"],
  },
  {
    match: ["security", "privacy", "compliance", "identity", "auth", "insurance"],
    ideas: [
      "a closed loop with exactly one deliberate gap",
      "two interlocking notches, like a tally or a seal broken in half",
      "the initial with a keyed cut on one side only",
    ],
    cliches: ["a shield", "a padlock", "a fingerprint", "an eye"],
  },
  {
    match: ["travel", "hotel", "outdoor", "adventure", "tour", "camp"],
    ideas: [
      "a horizon line with one interruption",
      "a trail switchback: a single line turning twice",
      "a compass reduced to one needle and its pivot",
    ],
    cliches: ["a paper plane", "a mountain pair with a sun", "a map pin", "a globe"],
  },
  {
    match: ["design", "creative", "agency", "studio", "marketing", "brand", "media"],
    ideas: [
      "a grid cell with one corner pulled out of alignment",
      "a crop mark or registration mark used as the letter's serif",
      "two shapes overlapping where only the overlap is drawn",
    ],
    cliches: ["a pen nib", "a paint splash", "a lightbulb", "a rainbow colour wheel", "a megaphone"],
  },
];

const DEFAULT_SUBJECT: Subject = {
  match: [],
  ideas: [
    "the one physical object or gesture a customer would name first, reduced to two shapes",
    "what the product changes, as a before and after: one shape and the same shape altered",
    "the initial with exactly one stroke moved, cut or shared",
  ],
  cliches: ["a globe", "a swoosh around a letter", "a lightbulb", "a generic abstract person", "a letter inside a hexagon or circle"],
};

function subjectFor(text: string): Subject {
  const lower = text.toLowerCase();
  let best = DEFAULT_SUBJECT;
  let bestScore = 0;
  for (const subject of SUBJECTS) {
    // Short tokens ("ai", "bar") only count as whole words, or "repair" becomes an AI company.
    const score = subject.match.filter((word) => (word.length <= 3 ? new RegExp(`\\b${word}\\b`).test(lower) : lower.includes(word))).length;
    if (score > bestScore) {
      best = subject;
      bestScore = score;
    }
  }
  return best;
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
  const subject = subjectFor(`${industry} ${input.brand} ${input.vibe}`);
  const feel = feelFor(input.vibe, industry);
  const marks = initials(input.brand);
  // Rotate the subject ideas by brand, so two brands in one industry lead with different ideas.
  const start = hashString(input.brand.toLowerCase()) % subject.ideas.length;
  const ideas = subject.ideas.map((_, index) => subject.ideas[(start + index) % subject.ideas.length]);
  const gridNote = `Snap every point to the ${4}-unit grid and keep strokes ${feel.stroke} units wide.`;

  return {
    summary: `Draw the mark for "${input.brand}" yourself as SVG, using one of the directions below, then call design_logo again with it in \`mark_svg\`. Tact checks it against the gates and returns \`kit\`: the lockups, app icon and favicon built around your mark, with the name set in ${input.fontFamily}. Tact does not draw the mark, so this response holds no logo until you send one.`,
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
      ...subject.cliches.map((cliche) => `${cliche[0].toUpperCase()}${cliche.slice(1)}: the first thing everyone in this field draws.`),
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
