/**
 * Every template is its own business: its own name and its own arrangement of
 * the page. Nothing here is stored. A seed (the template's slug) rebuilds the
 * same identity every time, and the catalogue hands out names so that no two
 * templates share one.
 *
 * A template has no logo. Its brand is the name set in type, in one of six
 * wordmark settings. Drawing a mark is the job of whoever builds on the page.
 */

function hash(value: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A small deterministic generator: each call returns the next integer below `n`. */
function picker(seed: string): (n: number) => number {
  let state = hash(seed) || 1;
  return (n) => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state % n;
  };
}

/** How many ways the stylesheet sets a brand name (`.bw0` to `.bw5`). */
export const WORDMARK_STYLES = 6;

/**
 * Which wordmark setting a brand's name is set in. This is type only: a case,
 * a weight, a size and a tracking. Nothing is drawn.
 */
export function wordmarkStyle(seed: string): number {
  return picker(`lockup:${seed}`)(WORDMARK_STYLES);
}

/* ------------------------------------------------------------------ names */

const ROOTS = [
  "Alder", "Arbor", "Aster", "Basalt", "Birch", "Bramble", "Brio", "Cairn", "Cedar", "Cinder", "Cress", "Copper", "Coral", "Crest", "Dune", "Ember",
  "Fallow", "Fern", "Fjord", "Flint", "Garnet", "Glade", "Harbor", "Hazel", "Heron", "Isle", "Iris", "Jetty", "Kiln", "Lark", "Linden", "Linnet",
  "Maple", "Marlow", "Meridian", "Mesa", "Moss", "Nimbus", "North", "Oak", "Onyx", "Opal", "Orchard", "Oriole", "Pebble", "Petrel", "Pine", "Plume",
  "Quarry", "Quill", "Raven", "Rill", "Ridge", "River", "Rowan", "Sable", "Sorrel", "Salt", "Shale", "Slate", "Sol", "Sparrow", "Spruce", "Summit",
  "Tallow", "Tern", "Thistle", "Tansy", "Timber", "Umber", "Vale", "Verve", "Vireo", "Wren", "Willow", "Wick", "Yarrow", "Zephyr", "Anchor", "Beacon",
  "Bloom", "Cobble", "Croft", "Dale", "Eddy", "Field", "Forge", "Garden", "Heath", "Haven", "Hearth", "Jute", "Keystone", "Lantern", "Larch", "Mill",
  "Nettle", "Oxbow", "Paper", "Plover", "Shoal", "Stone", "Thread", "Tarn", "Vessel", "Wold", "Amber", "Bay", "Clove", "Dawn", "Elm", "Finch",
];

/** What follows the root for each kind of business. A leading space makes two words; none joins them. */
const SUFFIXES: Record<string, string[]> = {
  devtools: ["line", "stack", "kit", "base", " Labs", " Deploy", " CI", "works"],
  "ai-assistant": [" AI", "mind", " Notes", "scribe", " Assist", " Draft", "ly", " Write"],
  budgeting: [" Budget", "pocket", " Money", " Save", " Wallet", " & Co", " Pay", " Plan"],
  accounting: [" Books", " Ledger", " Accounts", "tally", " Bookkeeping", " Tax", "ly", " Finance"],
  clinic: [" Clinic", " Health", " Medical", " Family Practice", " Care", " Medicine", " Health Centre", " Doctors"],
  wellness: [" Wellness", " Calm", " Rituals", " Breath", " Mind", " Stillness", " Wellbeing", " Rest"],
  fitness: [" Fitness", " Strength", " Athletics", " Lab", " Training", " Barbell", " Gym", " Movement"],
  coffee: [" Roasters", " Coffee", " Coffee Co.", " & Bean", " Roastery", " Espresso", " Coffee House", " Roasting"],
  restaurant: [" Kitchen", " Table", " & Ash", " Bistro", " Supper Club", " Grill", " & Fire", " Dining Room"],
  fashion: [" Knitwear", "loom", " Goods", " & Thread", " Apparel", " Wool", " Atelier", " Studio"],
  furniture: [" Furniture", "haus", " & Oak", " Joinery", " Home", " Woodworks", " Workshop", " Makers"],
  "real-estate": [" Homes", " Realty", " Property", " Estates", " & Key", " Living", " Residential", " Agents"],
  travel: [" Travel", "fare", " Journeys", " Trails", " Tours", " Expeditions", " Voyages", " Trips"],
  course: [" Academy", " School", " Learning", " Courses", " Institute", " Classroom", " Bootcamp", " Lessons"],
  nonprofit: [" Pantry", " Food Bank", " Kitchen Project", " Community Table", " Harvest", " Neighbours", " Food Share", " Common"],
  studio: [" Studio", " & Partners", " Design", " Works", " Office", " Collective", " Bureau", " Creative"],
  photography: [" Photography", " Studio", " Portraits", " & Light", " Photo", " Pictures", " Photographs", " Images"],
  legal: [" & Hale", " Law", " Legal", " & Partners", " Counsel", " LLP", " Solicitors", " Law Group"],
  recruiting: [" Hire", " Talent", "team", " People", " Recruit", "ly", " Hiring", " Crew"],
  security: [" Security", "guard", " Shield", " Watch", " Sentry", "wall", " Defense", " Secure"],
  logistics: ["wind", " Freight", " Ship", " Logistics", "route", " Parcel", " Cargo", " Track"],
  energy: [" Solar", "fold", " Energy", " Power", " Sun", " Electric", " Renewables", " Roof"],
  podcast: [" Signal", " Radio", " Audio", " Hour", " Tapes", " Sessions", " FM", " Stories"],
  "saas-analytics": [" Analytics", "metrics", " Insights", "board", " Data", " Signals", "scope", " Reports"],
};

/**
 * Names that belong to a real business in the same trade, or come too close
 * to one. Template brands are invented: the catalogue never hands these out.
 * The list is kept by hand and is not complete; add to it when one is found.
 */
const RESERVED_NAMES = new Set(
  [
    "Harbor Freight", "Keystone Freight", "Pine Labs", "Mesa Labs", "Opal Labs", "Linden Lab", "Linden Labs", "Ridge Wallet", "Wren Kitchen",
    "Opal Security", "Salt Security", "Ridge Security", "Onyx AI", "Quill AI", "Wren AI", "Iris AI", "Opal AI", "Coral AI", "Dawn AI", "Nimbus Notes",
    "Dune Analytics", "Heron Data", "Maple Finance", "Bloom Energy", "Meridian Energy", "Zephyr Energy", "Flint Energy", "Harbor Energy",
    "Arbor Realty", "Garden Homes", "Linden Homes", "Summit Homes", "Keystone Law", "Field Law", "Summit Law Group", "Oak Academy", "Oak Furniture",
    "Alder Apparel", "Thread & Thread", "Oak & Oak",
    "Hazel Health", "Spruce Health", "Beacon Health", "Lark Health", "Dawn Health", "Haven Health", "Lantern Health", "Vessel Health", "Summit Health",
    "Summit Medical", "Ember Health", "Meridian Health", "Meridian Medical", "Harbor Health", "Garnet Health", "Garnet Medical", "Keystone Health",
    "Onyx Health", "River Health", "Rowan Medicine", "Forge Health", "Bay Health", "Fern Health", "Raven Health",
  ].map((name) => name.toLowerCase()),
);

/** A root that is a well-known name in one trade is never used for a template in that trade. */
const RESERVED_ROOTS: Record<string, string[]> = {
  clinic: ["Aster", "Maple", "Cedar", "Sparrow", "Plume"],
  coffee: ["Onyx", "Verve", "Dune", "Summit"],
  "real-estate": ["Orchard"],
  podcast: ["Anchor"],
  budgeting: ["Copper", "Sable", "Moss"],
};

/** True when a candidate name must not be given to a template of this pack. */
export function isReservedName(pack: string, name: string): boolean {
  if (RESERVED_NAMES.has(name.toLowerCase())) return true;
  return (RESERVED_ROOTS[pack] ?? []).some((root) => name.startsWith(root));
}

/** The `attempt`-th candidate name for a seed; the catalogue walks attempts until one is free. */
export function brandName(pack: string, seed: string, attempt = 0): string {
  const suffixes = SUFFIXES[pack] ?? [" Co", " Studio", " Works", " & Co"];
  const start = hash(`name:${seed}`);
  const index = (start + attempt * 7919) % (ROOTS.length * suffixes.length);
  const root = ROOTS[index % ROOTS.length];
  const suffix = suffixes[Math.floor(index / ROOTS.length)];
  // "Coral" + "a" reads better than "Corala"; a joined suffix after a vowel drops its own vowel.
  return suffix.startsWith(" ") ? `${root}${suffix}` : `${root}${/[aeiou]$/.test(root) && /^[aeiou]/.test(suffix) ? suffix.slice(1) : suffix}`;
}

/* ----------------------------------------------------------------- layout */

export interface PageLayout {
  nav: number;
  hero: number;
  /** How many directions along the page borrows its feature section from; 0 keeps its own. */
  features: number;
  /** The same for the steps section. */
  steps: number;
  faq: number;
  cta: number;
  footer: number;
  /** Which of the page's headline candidates leads. */
  headline: number;
  /** Rotation applied to the feature list, so different pages lead with different features. */
  lead: number;
  /** Order of the middle sections. */
  order: number;
  /** Where the photograph sits in its frame. */
  crop: number;
}

export const LAYOUT_SIZES = { nav: 4, hero: 3, features: 8, steps: 8, faq: 3, cta: 4, footer: 4, headline: 3, lead: 6, order: 6, crop: 3 } as const;

export function pageLayout(seed: string): PageLayout {
  const pick = picker(`layout:${seed}`);
  const layout = {} as PageLayout;
  for (const key of Object.keys(LAYOUT_SIZES) as (keyof PageLayout)[]) layout[key] = pick(LAYOUT_SIZES[key]);
  return layout;
}

/** The class list a layout puts on <body>; the stylesheet does the rest. */
export function layoutClasses(layout: PageLayout): string {
  return `ln${layout.nav} lh${layout.hero} lf${layout.features} ls${layout.steps} lq${layout.faq} lc${layout.cta} lo${layout.footer} lp${layout.crop}`;
}
