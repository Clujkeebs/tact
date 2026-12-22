/**
 * Art directions for design_page.
 *
 * A direction is a whole system, not a colour: it sets the spacing scale, radii,
 * container and measure, the type scale ratio and weights, how borders, shadows
 * and motion are used, how photographs are framed, how lists and cards are built
 * and where the one bold move goes. Two directions on the same palette still
 * look like different pages.
 *
 * The first eight share their ids and idea with the Studio template directions
 * in `src/lib/templates/directions.ts`; the rest extend that set for subjects
 * those eight do not cover. `neutral` is the plain system used when the subject
 * is not recognised, and the one to pin when an existing brand must not move.
 */

export type FontVoice =
  | "oldstyle"
  | "didone"
  | "soft-serif"
  | "slab"
  | "grotesk"
  | "geometric"
  | "humanist"
  | "rounded"
  | "condensed"
  | "display"
  | "mono"
  | "civic";

export type Density = "airy" | "regular" | "compact";
export type PhotoTreatment = "bleed" | "split" | "stacked" | "arch" | "framed" | "inset" | "none";
export type CardStyle = "rows" | "soft" | "outline" | "flat" | "lift" | "legacy";
export type ListStyle = "ruled" | "bento" | "scenes" | "blocks" | "spec" | "cards";
export type CtaStyle = "solid" | "pill" | "outline" | "block" | "underline";
export type BandStyle = "inverse" | "accent" | "rule" | "surface";
export type EyebrowStyle = "none" | "plain" | "mono" | "smallcaps" | "legacy";

export const DESIGN_DIRECTION_IDS = [
  "editorial",
  "kinetic",
  "product",
  "poster",
  "organic",
  "blueprint",
  "cinematic",
  "atelier",
  "ledger",
  "signage",
  "gallery",
  "playroom",
  "terminal",
  "civic",
  "heritage",
  "neutral",
] as const;

export type DesignDirectionId = (typeof DESIGN_DIRECTION_IDS)[number];

export interface DesignDirection {
  id: DesignDirectionId;
  name: string;
  /** What the page is, in one sentence. */
  idea: string;
  /** True for the eight that also exist as Studio template directions. */
  studio: boolean;
  /** Vibe words that pull toward this direction, and words that rule it out. */
  vibes: string[];
  clashes: string[];
  density: Density;
  /** Ten spacing steps in px, base 4, strictly increasing. */
  space: number[];
  /** Spacing step numbers (1-based) for section padding: mobile, desktop. */
  section: [number, number];
  radius: [number, number, number];
  container: number;
  prose: number;
  /** Running-text measure in ch. */
  measure: number;
  type: {
    /** Body size in rem. */
    body: number;
    /** Modular scale ratio between steps. */
    ratio: number;
    /** How many ratio steps above body the display size sits. */
    displayStep: number;
    displayLeading: number;
    bodyLeading: number;
    weightDisplay: number;
    weightHeading: number;
    caps: boolean;
  };
  /** Type voices that suit the direction, best first. */
  voices: FontVoice[];
  /** Palette moods that suit the direction. */
  moods: string[];
  border: { width: number; use: string };
  shadow: { card: string; raised: string; use: string };
  motion: { ms: number; ease: string; use: string };
  align: "left" | "center";
  photo: PhotoTreatment;
  cards: CardStyle;
  list: ListStyle;
  cta: CtaStyle;
  band: BandStyle;
  eyebrow: EyebrowStyle;
  /** The one signature move. `{focus}` is the hero's main object. */
  move: string;
  /** The move written for hero forms the general wording does not suit. Keys are hero form ids. */
  moves?: Record<string, string>;
  /** Where the accent colour is at rest, before anyone hovers. */
  accent: string;
  /** The generic tells this direction is most at risk of. */
  avoid: string[];
}

const REGULAR = [4, 8, 12, 16, 24, 32, 48, 64, 96, 128];
const AIRY = [4, 8, 12, 20, 32, 48, 72, 104, 144, 192];
const COMPACT = [4, 8, 12, 16, 20, 24, 32, 48, 64, 96];
const ROOMY = [4, 8, 16, 24, 32, 48, 64, 96, 128, 160];

const NO_SHADOW = "none";

export const DESIGN_DIRECTIONS: DesignDirection[] = [
  {
    id: "editorial",
    name: "Editorial",
    idea: "Oversized type on ruled rows: the page reads like a well-set front page.",
    studio: true,
    vibes: ["editorial", "refined", "confident", "literary", "premium", "quiet", "considered", "intelligent", "journalistic", "thoughtful"],
    clashes: ["playful", "loud", "cute", "sweaty"],
    density: "regular",
    space: REGULAR,
    section: [8, 9],
    radius: [0, 2, 4],
    container: 1280,
    prose: 640,
    measure: 62,
    type: { body: 1.0625, ratio: 1.333, displayStep: 5, displayLeading: 1, bodyLeading: 1.6, weightDisplay: 400, weightHeading: 500, caps: false },
    voices: ["oldstyle", "soft-serif", "didone", "grotesk"],
    moods: ["editorial", "quiet", "literary", "confident", "premium", "minimal"],
    border: { width: 1, use: "Hairline rules between list rows and under the masthead. No boxes." },
    shadow: { card: NO_SHADOW, raised: NO_SHADOW, use: "None." },
    motion: { ms: 200, ease: "ease-out", use: "Link underlines and disclosures only." },
    align: "left",
    photo: "stacked",
    cards: "rows",
    list: "ruled",
    cta: "solid",
    band: "rule",
    eyebrow: "plain",
    move: "Set {focus} at display size on one full-width hairline rule. That rule and the jump in type size are the whole design.",
    accent: "The accent is ink: it fills the primary button and marks nothing else. Rules and type stay in the text colour.",
    avoid: [
      "one headline word in italic or the accent colour",
      "cards with shadows",
      "section numbers where there is no real sequence",
    ],
  },
  {
    id: "kinetic",
    name: "Kinetic",
    idea: "A bento grid of unequal panels with one element that keeps moving.",
    studio: true,
    vibes: ["futuristic", "dynamic", "energetic", "innovative", "techy", "experimental", "electric", "fast", "bold"],
    clashes: ["traditional", "sober", "quiet", "calm", "rustic", "classic"],
    density: "regular",
    space: REGULAR,
    section: [8, 9],
    radius: [10, 16, 28],
    container: 1240,
    prose: 640,
    measure: 64,
    type: { body: 1, ratio: 1.3, displayStep: 5, displayLeading: 1.02, bodyLeading: 1.6, weightDisplay: 600, weightHeading: 600, caps: false },
    voices: ["display", "geometric", "grotesk"],
    moods: ["futuristic", "bold", "creative", "techy", "modern", "energetic"],
    border: { width: 1, use: "Panel edges in the bento grid." },
    shadow: {
      card: "0 1px 0 rgb(0 0 0 / 0.04), 0 12px 32px -12px rgb(0 0 0 / 0.18)",
      raised: "0 24px 64px -24px rgb(0 0 0 / 0.35)",
      use: "Panels lift on hover; the hero object carries the raised shadow.",
    },
    motion: {
      ms: 500,
      ease: "cubic-bezier(0.22, 1, 0.36, 1)",
      use: "One looping element in the hero and hover response on panels. Nothing is scroll-triggered.",
    },
    align: "left",
    photo: "inset",
    cards: "lift",
    list: "bento",
    cta: "pill",
    band: "accent",
    eyebrow: "none",
    move: "Give {focus} one slow, continuous motion (a drift, an orbit or a typed line) and keep every other element still.",
    moves: {
      headline: "Let the headline stand alone, then put the screen that follows it in one raised frame with a slow drift. Nothing else on the page moves or casts a shadow.",
    },
    accent: "The accent is the energy: a filled pill for the action and one full band near the end of the page.",
    avoid: ["fade-and-slide-up on every section", "gradient mesh backgrounds", "a glow behind every card"],
  },
  {
    id: "product",
    name: "Product",
    idea: "The product on stage: one real working window, then feature scenes that alternate sides.",
    studio: true,
    vibes: ["modern", "clean", "practical", "clear", "friendly", "professional", "simple", "straightforward", "reassuring", "useful"],
    clashes: ["rustic", "traditional", "loud", "handcrafted"],
    density: "regular",
    space: REGULAR,
    section: [8, 9],
    radius: [6, 10, 14],
    container: 1200,
    prose: 640,
    measure: 66,
    type: { body: 1, ratio: 1.25, displayStep: 5, displayLeading: 1.06, bodyLeading: 1.6, weightDisplay: 600, weightHeading: 600, caps: false },
    voices: ["geometric", "grotesk", "humanist"],
    moods: ["clean", "modern", "professional", "friendly", "calm", "trustworthy"],
    border: { width: 1, use: "Frames around product shots, inputs and table rows." },
    shadow: {
      card: NO_SHADOW,
      raised: "0 1px 2px rgb(0 0 0 / 0.06), 0 28px 64px -28px rgb(0 0 0 / 0.32)",
      use: "The product frame only.",
    },
    motion: { ms: 150, ease: "ease-out", use: "Hover and focus states. The product frame may play one short capture, paused by default." },
    align: "left",
    photo: "split",
    cards: "flat",
    list: "scenes",
    cta: "solid",
    band: "surface",
    eyebrow: "plain",
    move: "Put {focus} on stage in one real, legible frame that carries the only shadow on the page.",
    moves: {
      headline: "Set the headline alone on the first screen, then put the product straight after it in the one frame that carries a shadow.",
    },
    accent: "The accent belongs to the primary button and to the product's own screens. The page around them is neutral.",
    avoid: [
      "three equal feature cards with icons",
      "an abstract dashboard mock with made-up numbers",
      "a logo strip under the buttons with no real customers",
    ],
  },
  {
    id: "poster",
    name: "Poster",
    idea: "Heavy type, thick outlines and one hard shadow, laid out like a printed poster.",
    studio: true,
    vibes: ["bold", "loud", "energetic", "punchy", "brutal", "sweaty", "raw", "street", "rebellious", "fun", "community"],
    clashes: ["calm", "quiet", "gentle", "sober", "soft", "reassuring", "elegant", "luxury"],
    density: "regular",
    space: ROOMY,
    section: [7, 8],
    radius: [0, 0, 0],
    container: 1280,
    prose: 600,
    measure: 58,
    type: { body: 1.125, ratio: 1.4, displayStep: 5, displayLeading: 0.94, bodyLeading: 1.5, weightDisplay: 800, weightHeading: 700, caps: true },
    voices: ["condensed", "display", "grotesk", "slab"],
    moods: ["loud", "bold", "energetic", "streetwear", "bright", "playful"],
    border: { width: 3, use: "A thick outline on the few things that are boxed: the hero object and buttons." },
    shadow: { card: NO_SHADOW, raised: "8px 8px 0 var(--color-text)", use: "One hard offset shadow, on the hero object." },
    motion: { ms: 80, ease: "linear", use: "Instant state changes. Buttons shift 2px on press. No easing, no scroll effects." },
    align: "left",
    photo: "framed",
    cards: "outline",
    list: "blocks",
    cta: "block",
    band: "accent",
    eyebrow: "none",
    move: "One thick outline with a hard offset shadow, on {focus} only. Nothing else on the page is boxed.",
    accent: "The accent is printed flat: the button and one whole band, never a tint or a wash.",
    avoid: ["hard shadows on every card", "rotated stickers and marquee tickers as decoration", "body copy in capitals"],
  },
  {
    id: "organic",
    name: "Organic",
    idea: "Soft shapes, generous space and one arched frame; the page breathes.",
    studio: true,
    vibes: ["calm", "soft", "natural", "grounded", "gentle", "welcoming", "serene", "peaceful", "botanical", "slow", "mindful", "earthy"],
    clashes: ["bold", "loud", "energetic", "sweaty", "technical", "precise", "fast", "operational"],
    density: "airy",
    space: AIRY,
    section: [8, 9],
    radius: [12, 24, 40],
    container: 1120,
    prose: 600,
    measure: 60,
    type: { body: 1.0625, ratio: 1.28, displayStep: 5, displayLeading: 1.08, bodyLeading: 1.7, weightDisplay: 400, weightHeading: 500, caps: false },
    voices: ["soft-serif", "humanist", "oldstyle", "rounded"],
    moods: ["calm", "natural", "soft", "earthy", "gentle", "warm"],
    border: { width: 1, use: "Almost none. Space and a tinted surface separate things." },
    shadow: { card: NO_SHADOW, raised: NO_SHADOW, use: "None." },
    motion: { ms: 600, ease: "ease-in-out", use: "Slow opacity changes on images and disclosures. Nothing slides." },
    align: "center",
    photo: "arch",
    cards: "soft",
    list: "cards",
    cta: "pill",
    band: "surface",
    eyebrow: "none",
    move: "One arched frame, around {focus}. Every other shape on the page is a plain rounded rectangle.",
    accent: "The accent fills the one rounded button. Panels take the surface tint, not a paler accent.",
    avoid: [
      "blob shapes behind every section",
      "wave dividers between all sections",
      "cream background, serif headline and terracotta accent picked by default",
    ],
  },
  {
    id: "blueprint",
    name: "Blueprint",
    idea: "Visible grid lines, labelled parts and spec-sheet lists, like a technical drawing.",
    studio: true,
    vibes: ["technical", "precise", "exact", "engineered", "operational", "rigorous", "systematic", "analytical", "industrial"],
    clashes: ["playful", "soft", "romantic", "cosy", "handcrafted", "welcoming"],
    density: "compact",
    space: COMPACT,
    section: [8, 9],
    radius: [0, 2, 4],
    container: 1160,
    prose: 640,
    measure: 68,
    type: { body: 0.9375, ratio: 1.25, displayStep: 5, displayLeading: 1.05, bodyLeading: 1.6, weightDisplay: 500, weightHeading: 600, caps: false },
    voices: ["mono", "grotesk", "slab", "civic"],
    moods: ["technical", "precise", "industrial", "neutral", "practical", "professional"],
    border: { width: 1, use: "Grid lines that separate real cells: specs, steps and table rows." },
    shadow: { card: NO_SHADOW, raised: NO_SHADOW, use: "None." },
    motion: { ms: 120, ease: "linear", use: "State changes only." },
    align: "left",
    photo: "inset",
    cards: "rows",
    list: "spec",
    cta: "solid",
    band: "rule",
    eyebrow: "mono",
    move: "Draw {focus} as a labelled diagram or spec sheet on visible grid lines. The lines are the only decoration.",
    moves: {
      headline: "Set the headline inside a visible grid of fine lines. The lines are the only decoration.",
    },
    accent: "The accent marks what can be acted on: the button, and one line or value in the drawing.",
    avoid: ["a grid-paper texture behind running text", "invented measurements and coordinates", "monospace for body copy"],
  },
  {
    id: "cinematic",
    name: "Cinematic",
    idea: "One full-width photograph that settles slowly, a centred title, and a great deal of quiet.",
    studio: true,
    vibes: ["dramatic", "immersive", "atmospheric", "luxury", "premium", "moody", "elegant", "sensory", "romantic"],
    clashes: ["technical", "plain", "plain-spoken", "practical", "operational", "playful"],
    density: "airy",
    space: AIRY,
    section: [8, 9],
    radius: [0, 0, 0],
    container: 1360,
    prose: 620,
    measure: 60,
    type: { body: 1.0625, ratio: 1.45, displayStep: 4, displayLeading: 1.02, bodyLeading: 1.7, weightDisplay: 400, weightHeading: 400, caps: false },
    voices: ["didone", "oldstyle", "soft-serif", "condensed"],
    moods: ["dramatic", "premium", "luxury", "elegant", "warm", "earthy"],
    border: { width: 1, use: "None, apart from input borders." },
    shadow: { card: NO_SHADOW, raised: NO_SHADOW, use: "None." },
    motion: {
      ms: 900,
      ease: "cubic-bezier(0.16, 1, 0.3, 1)",
      use: "The hero photograph settles once on load (scale 1.04 to 1). Nothing else moves.",
    },
    align: "center",
    photo: "bleed",
    cards: "flat",
    list: "scenes",
    cta: "solid",
    band: "inverse",
    eyebrow: "none",
    move: "{Focus} runs edge to edge once and settles slowly on load, with the title on a solid panel. Nothing else is full width.",
    moves: {
      headline: "Give the headline a whole screen of flat dark colour to itself, centred, with one button under it. The first photograph waits until it has been read.",
      index: "Set the titles at headline size, one to a row, on a whole screen of flat dark colour. No picture until one is chosen.",
    },
    accent: "The accent appears once on the opening screen, as the filled button. After that the photographs hold the colour.",
    avoid: ["text laid straight over a busy photograph", "parallax on every section", "stock skylines, handshakes and laptops"],
  },
  {
    id: "atelier",
    name: "Atelier",
    idea: "A rounded photograph with one small card floating over it, soft surfaces and a wide picture band.",
    studio: true,
    vibes: ["warm", "handcrafted", "friendly", "welcoming", "soft", "crafted", "personal", "cosy", "thoughtful", "caring", "boutique"],
    clashes: ["technical", "brutal", "loud", "operational", "sober", "sweaty", "punchy", "raw"],
    density: "regular",
    space: [4, 8, 12, 16, 24, 36, 52, 72, 104, 144],
    section: [8, 9],
    radius: [10, 18, 28],
    container: 1200,
    prose: 620,
    measure: 62,
    type: { body: 1.0625, ratio: 1.28, displayStep: 5, displayLeading: 1.06, bodyLeading: 1.65, weightDisplay: 500, weightHeading: 500, caps: false },
    voices: ["soft-serif", "geometric", "humanist", "didone"],
    moods: ["warm", "premium", "handcrafted", "soft", "friendly", "elegant"],
    border: { width: 1, use: "Hairline edges on tinted cards." },
    shadow: {
      card: NO_SHADOW,
      raised: "0 2px 6px rgb(0 0 0 / 0.06), 0 18px 44px -18px rgb(0 0 0 / 0.22)",
      use: "The one floating card over the hero photograph.",
    },
    motion: { ms: 300, ease: "ease-out", use: "Hover states and the floating card easing in once." },
    align: "left",
    photo: "inset",
    cards: "soft",
    list: "cards",
    cta: "pill",
    band: "surface",
    eyebrow: "plain",
    move: "One small card overlaps the corner of {focus} and carries a single real fact (a price, a time, a name). Nothing else on the page overlaps.",
    accent: "The accent fills the button and the one small overlapping card. Everything else is paper and soft panels.",
    avoid: [
      "identical rounded cards with the same soft shadow in every section",
      "pastel gradient washes",
      "a pill badge above every heading",
    ],
  },
  {
    id: "ledger",
    name: "Ledger",
    idea: "Dense, ruled and tabular: figures line up, terms are defined, nothing is decorative.",
    studio: false,
    vibes: ["sober", "exact", "dependable", "precise", "serious", "trustworthy", "rigorous", "compliant", "established", "operational"],
    clashes: ["playful", "loud", "cute", "dreamy", "sweaty"],
    density: "compact",
    space: COMPACT,
    section: [8, 9],
    radius: [2, 4, 6],
    container: 1120,
    prose: 640,
    measure: 68,
    type: { body: 0.9375, ratio: 1.2, displayStep: 6, displayLeading: 1.08, bodyLeading: 1.6, weightDisplay: 600, weightHeading: 600, caps: false },
    voices: ["civic", "grotesk", "slab", "oldstyle"],
    moods: ["trustworthy", "professional", "institutional", "established", "calm", "serious"],
    border: { width: 1, use: "Table rules and input borders." },
    shadow: { card: NO_SHADOW, raised: NO_SHADOW, use: "None." },
    motion: { ms: 100, ease: "linear", use: "State changes only." },
    align: "left",
    photo: "inset",
    cards: "rows",
    list: "ruled",
    cta: "solid",
    band: "rule",
    eyebrow: "plain",
    move: "Show {focus} as a real table with aligned figures (tabular numerals, amounts right-aligned). The alignment is the design.",
    moves: {
      headline: "Set the headline between two heavy rules, like the total line of an account, with one real figure aligned beneath it.",
      form: "Set the form like a page of accounts: labels in one column, fields in the next, heavy rules above and below.",
    },
    accent: "The accent is kept for the button and for one figure that needs noticing. Totals and rules stay in ink.",
    avoid: [
      "a stats band with invented numbers",
      "trust badges that do not name the body that issued them",
      "a blue gradient hero",
    ],
  },
  {
    id: "signage",
    name: "Signage",
    idea: "Plain facts set as large as a shop sign: what, where, when, how much.",
    studio: false,
    vibes: ["direct", "practical", "local", "honest", "no-nonsense", "bold", "straightforward", "reliable", "simple", "hardworking"],
    clashes: ["luxury", "dreamy", "elegant", "romantic", "delicate", "calm", "quiet", "gentle", "soft", "serene"],
    density: "regular",
    space: REGULAR,
    section: [7, 8],
    radius: [2, 4, 8],
    container: 1200,
    prose: 600,
    measure: 56,
    type: { body: 1.125, ratio: 1.333, displayStep: 5, displayLeading: 0.98, bodyLeading: 1.5, weightDisplay: 800, weightHeading: 700, caps: false },
    voices: ["grotesk", "condensed", "slab", "geometric"],
    moods: ["bold", "practical", "industrial", "confident", "energetic", "trustworthy"],
    border: { width: 2, use: "One rule under the header and between facts." },
    shadow: { card: NO_SHADOW, raised: NO_SHADOW, use: "None." },
    motion: { ms: 100, ease: "linear", use: "State changes only." },
    align: "left",
    photo: "split",
    cards: "rows",
    list: "blocks",
    cta: "block",
    band: "accent",
    eyebrow: "none",
    move: "Set the one fact a visitor needs, {focus}, as large as a shop sign on a flat block of the accent colour. Everything else stays small and plain.",
    moves: {
      headline: "Set the headline as large as a shop sign on one flat block of the accent colour. Everything else stays small and plain.",
      form: "Put the form on one flat block of the accent colour beside a headline as large as a shop sign. Everything else stays small and plain.",
      menu: "Paint the price list on one flat block of the accent colour, prices as large as the names, like a board outside the door.",
      schedule: "Paint the timetable on one flat block of the accent colour with the times as large as the names, like a board outside the door.",
      photo: "Put the headline on one flat block of the accent colour as large as a shop sign, with the photograph beside it.",
    },
    accent: "The accent is the sign: one flat block of it on the first screen and one near the end, with the button cut out of it in ink.",
    avoid: ["a hero photo of a smiling stock team", "an icon grid of generic services", "clusters of badges"],
  },
  {
    id: "gallery",
    name: "Gallery",
    idea: "The work at full width, captions in small type, an interface that nearly disappears.",
    studio: false,
    vibes: ["minimal", "quiet", "refined", "artistic", "understated", "curated", "spare", "restrained", "calm", "serene"],
    clashes: ["loud", "playful", "sweaty", "busy", "chatty"],
    density: "airy",
    space: AIRY,
    section: [7, 8],
    radius: [0, 0, 2],
    container: 1440,
    prose: 560,
    measure: 56,
    type: { body: 0.9375, ratio: 1.22, displayStep: 5, displayLeading: 1.1, bodyLeading: 1.6, weightDisplay: 400, weightHeading: 500, caps: false },
    voices: ["grotesk", "didone", "oldstyle", "geometric"],
    moods: ["minimal", "neutral", "premium", "refined", "quiet", "editorial"],
    border: { width: 1, use: "None. White space separates." },
    shadow: { card: NO_SHADOW, raised: NO_SHADOW, use: "None." },
    motion: { ms: 400, ease: "ease", use: "Captions fade in on image hover and focus." },
    align: "left",
    photo: "stacked",
    cards: "flat",
    list: "scenes",
    cta: "underline",
    band: "rule",
    eyebrow: "none",
    move: "Let {focus} take the full width at its natural proportions with a small caption beneath. The interface nearly disappears.",
    moves: {
      headline: "Leave the headline alone in a whole screen of space, then let the first picture take the full width. The interface nearly disappears.",
      index: "Set the titles large with wide space around them and no pictures beside them. The interface nearly disappears.",
    },
    accent: "The accent is a line: it underlines the action and nothing else, so the pictures keep all the colour.",
    avoid: ["text laid over the work", "hover zoom on every image", "a large headline about passion"],
  },
  {
    id: "playroom",
    name: "Playroom",
    idea: "Chunky rounded shapes and one flat block of bright colour on an otherwise calm page.",
    studio: false,
    vibes: ["playful", "fun", "bright", "cheerful", "kids", "joyful", "silly", "colourful", "colorful", "cute", "lively"],
    clashes: ["sober", "serious", "luxury", "corporate", "exact", "moody"],
    density: "regular",
    space: REGULAR,
    section: [8, 9],
    radius: [12, 20, 32],
    container: 1160,
    prose: 600,
    measure: 58,
    type: { body: 1.0625, ratio: 1.3, displayStep: 5, displayLeading: 1.04, bodyLeading: 1.6, weightDisplay: 800, weightHeading: 700, caps: false },
    voices: ["rounded", "soft-serif", "geometric", "humanist"],
    moods: ["playful", "bright", "friendly", "youthful", "energetic", "warm"],
    border: { width: 2, use: "Chunky outlines on cards and buttons." },
    shadow: { card: NO_SHADOW, raised: "0 4px 0 var(--color-text)", use: "A press shadow under the primary button and the hero object." },
    motion: { ms: 200, ease: "cubic-bezier(0.34, 1.56, 0.64, 1)", use: "Buttons press down. One small wobble on hover. Nothing loops." },
    align: "center",
    photo: "inset",
    cards: "outline",
    list: "cards",
    cta: "pill",
    band: "surface",
    eyebrow: "none",
    move: "Put {focus} on one flat, saturated panel with a chunky outline. The rest of the page stays white and calm so it reads as play, not noise.",
    accent: "The accent fills one panel and the button. The bands below it are calm, so the panel stays the only loud thing.",
    avoid: [
      "confetti, stars and doodles scattered as decoration",
      "rainbow gradients",
      "every section in a different bright colour",
    ],
  },
  {
    id: "terminal",
    name: "Terminal",
    idea: "Real output in a mono face: the command and what it prints are the picture.",
    studio: false,
    vibes: ["technical", "fast", "minimal", "developer", "hacker", "terse", "lean", "low-level", "efficient"],
    clashes: ["warm", "soft", "playful", "luxury", "romantic", "welcoming", "handcrafted"],
    density: "compact",
    space: COMPACT,
    section: [8, 9],
    radius: [2, 4, 6],
    container: 1080,
    prose: 640,
    measure: 70,
    type: { body: 0.9375, ratio: 1.2, displayStep: 6, displayLeading: 1.1, bodyLeading: 1.65, weightDisplay: 700, weightHeading: 600, caps: false },
    voices: ["mono", "grotesk", "slab"],
    moods: ["technical", "developer", "precise", "quiet", "neutral", "minimal"],
    border: { width: 1, use: "Code block and table edges." },
    shadow: { card: NO_SHADOW, raised: NO_SHADOW, use: "None." },
    motion: { ms: 80, ease: "linear", use: "A copy confirmation. No typing animation." },
    align: "left",
    photo: "none",
    cards: "rows",
    list: "spec",
    cta: "solid",
    band: "rule",
    eyebrow: "mono",
    move: "Show {focus} as real, copyable output in the mono face. The only accent colour on the page is inside that block.",
    moves: {
      headline: "Set the headline after a prompt sign, as if it had been typed. The prompt is the only accent colour on the page besides the button.",
    },
    accent: "The accent is the prompt sign, the button and one value in the output. All other text is a single ink.",
    avoid: [
      "a near-black background with one acid accent picked by default",
      "fake window chrome with three coloured dots",
      "a typing animation that hides the command",
    ],
  },
  {
    id: "civic",
    name: "Civic",
    idea: "Plain language at a comfortable size, full-contrast controls and no decoration.",
    studio: false,
    vibes: ["plain", "plain-spoken", "clear", "reassuring", "trustworthy", "accessible", "honest", "inclusive", "helpful", "public", "caring"],
    clashes: ["luxury", "edgy", "loud", "mysterious", "brutal"],
    density: "regular",
    space: REGULAR,
    section: [7, 8],
    radius: [2, 4, 8],
    container: 1120,
    prose: 680,
    measure: 66,
    type: { body: 1.125, ratio: 1.25, displayStep: 4, displayLeading: 1.1, bodyLeading: 1.6, weightDisplay: 700, weightHeading: 700, caps: false },
    voices: ["civic", "humanist", "grotesk", "slab"],
    moods: ["trustworthy", "plain", "institutional", "calm", "clean", "professional"],
    border: { width: 2, use: "Input borders and the current-page marker, at full contrast." },
    shadow: { card: NO_SHADOW, raised: NO_SHADOW, use: "None." },
    motion: { ms: 0, ease: "linear", use: "None." },
    align: "left",
    photo: "split",
    cards: "rows",
    list: "ruled",
    cta: "solid",
    band: "surface",
    eyebrow: "none",
    move: "Answer the visitor's first question with {focus}, in plain words at a large size, and make the next step one unmistakable button. No decoration at all.",
    accent: "The accent means one thing, act here: it is on the primary button and never used as decoration.",
    avoid: ["a headline in jargon", "a carousel", "low-contrast grey helper text"],
  },
  {
    id: "heritage",
    name: "Heritage",
    idea: "Centred and symmetrical under a double rule, like a printed card or a menu.",
    studio: false,
    vibes: ["traditional", "classic", "family", "established", "rustic", "convivial", "timeless", "old-world", "artisan", "formal", "dignified"],
    clashes: ["futuristic", "technical", "modern", "fast", "edgy", "playful"],
    density: "regular",
    space: REGULAR,
    section: [8, 9],
    radius: [0, 2, 2],
    container: 1080,
    prose: 600,
    measure: 60,
    type: { body: 1.0625, ratio: 1.3, displayStep: 5, displayLeading: 1.05, bodyLeading: 1.65, weightDisplay: 500, weightHeading: 500, caps: false },
    voices: ["oldstyle", "didone", "slab", "soft-serif"],
    moods: ["classic", "established", "traditional", "warm", "elegant", "academic"],
    border: { width: 1, use: "A double rule under the masthead and single rules in lists." },
    shadow: { card: NO_SHADOW, raised: NO_SHADOW, use: "None." },
    motion: { ms: 250, ease: "ease", use: "Hover states only." },
    align: "center",
    photo: "inset",
    cards: "rows",
    list: "ruled",
    cta: "outline",
    band: "rule",
    eyebrow: "smallcaps",
    move: "Centre {focus} under a double rule like a printed card. Symmetry and one ink colour carry the page.",
    accent: "The accent is the second ink of a two-ink print: the double rule, the headings of the card and the outline of the button.",
    avoid: [
      "cream background with a terracotta accent picked by default",
      "script typefaces",
      "ornaments and flourishes on every heading",
    ],
  },
  {
    id: "neutral",
    name: "Neutral",
    idea: "A plain, well-spaced page with one accent colour; the system used when the subject is not recognised.",
    studio: false,
    vibes: [],
    clashes: [],
    density: "regular",
    space: REGULAR,
    section: [8, 9],
    radius: [8, 12, 20],
    container: 1200,
    prose: 680,
    measure: 68,
    type: { body: 1, ratio: 1.25, displayStep: 5, displayLeading: 1.05, bodyLeading: 1.6, weightDisplay: 700, weightHeading: 600, caps: false },
    voices: ["grotesk", "geometric", "humanist", "soft-serif"],
    moods: ["clean", "neutral", "modern", "calm"],
    border: { width: 1, use: "Card and input edges." },
    shadow: { card: NO_SHADOW, raised: NO_SHADOW, use: "None." },
    motion: { ms: 150, ease: "ease-out", use: "Hover and focus states." },
    align: "left",
    photo: "split",
    cards: "legacy",
    list: "cards",
    cta: "solid",
    band: "inverse",
    eyebrow: "legacy",
    move: "Let {focus} carry the page at display size, with the accent colour on the primary action and nowhere else.",
    accent: "The accent marks the primary action and nowhere else. Everything else is ink on paper.",
    avoid: [
      "three equal feature cards with icons",
      "a logo strip and a stats band with no real data behind them",
      "an uppercase label above every heading",
    ],
  },
];

export const DIRECTION_BY_ID = new Map<string, DesignDirection>(
  DESIGN_DIRECTIONS.map((direction) => [direction.id, direction]),
);
