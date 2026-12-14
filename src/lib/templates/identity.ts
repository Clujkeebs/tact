/**
 * Every template is its own business: its own name, its own logo and its own
 * arrangement of the page. Nothing here is stored. A seed (the template's
 * slug) rebuilds the same identity every time, and the catalogue hands out
 * seeds so that no two templates share a name or a mark.
 *
 * The marks are drawn from seven constructions on a 64 grid, in one colour
 * (`currentColor`), so they take the page's accent and survive at 16px.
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

const r2 = (value: number) => String(Math.round(value * 100) / 100);
const polar = (cx: number, cy: number, radius: number, degrees: number): [number, number] => {
  const a = (degrees * Math.PI) / 180;
  return [cx + radius * Math.cos(a), cy + radius * Math.sin(a)];
};

/* ------------------------------------------------------------------ marks */

/** One cell of a 2×2 tile mark, drawn in a box at (x, y) of side s. */
function tile(kind: number, x: number, y: number, s: number, round: number): string {
  const x2 = x + s;
  const y2 = y + s;
  switch (kind) {
    case 0:
      return `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${round}"/>`;
    case 1:
      return `<circle cx="${x + s / 2}" cy="${y + s / 2}" r="${s / 2}"/>`;
    // Quarter circles, the square corner at each corner of the cell in turn.
    case 2:
      return `<path d="M${x} ${y}H${x2}A${s} ${s} 0 0 1 ${x} ${y2}Z"/>`;
    case 3:
      return `<path d="M${x2} ${y}V${y2}A${s} ${s} 0 0 1 ${x} ${y}Z"/>`;
    case 4:
      return `<path d="M${x2} ${y2}H${x}A${s} ${s} 0 0 1 ${x2} ${y}Z"/>`;
    case 5:
      return `<path d="M${x} ${y2}V${y}A${s} ${s} 0 0 1 ${x2} ${y2}Z"/>`;
    // Right triangles.
    case 6:
      return `<path d="M${x} ${y}H${x2}L${x} ${y2}Z"/>`;
    case 7:
      return `<path d="M${x2} ${y}V${y2}L${x} ${y}Z"/>`;
    case 8:
      return `<path d="M${x2} ${y2}H${x}L${x2} ${y}Z"/>`;
    case 9:
      return `<path d="M${x} ${y2}V${y}L${x2} ${y2}Z"/>`;
    // Half cells.
    case 10:
      return `<rect x="${x}" y="${y}" width="${s}" height="${s / 2}" rx="${Math.min(round, s / 4)}"/>`;
    case 11:
      return `<rect x="${x}" y="${y}" width="${s / 2}" height="${s}" rx="${Math.min(round, s / 4)}"/>`;
    case 12:
      return `<circle cx="${x + s / 2}" cy="${y + s / 2}" r="${s / 4}"/>`;
    default:
      return "";
  }
}

function quadMark(pick: (n: number) => number): string {
  const s = 26;
  const at = [
    [4, 4],
    [34, 4],
    [34, 34],
    [4, 34],
  ];
  const round = [0, 0, 4, 8][pick(4)];
  const mode = pick(3);
  let kinds: number[];
  if (mode === 0) {
    // A pinwheel: one quarter or triangle turned through the four cells.
    const base = pick(2) === 0 ? 2 : 6;
    const start = pick(4);
    kinds = [0, 1, 2, 3].map((i) => base + ((start + i) % 4));
  } else {
    kinds = [pick(13), pick(13), pick(13), pick(13)];
    if (mode === 1) kinds[2] = kinds[0];
    // Leave at most one cell empty-looking, so the mark keeps its weight.
    if (new Set(kinds).size === 1) kinds[1] = (kinds[1] + 3) % 13;
  }
  const faded = pick(3) === 0 ? pick(4) : -1;
  return kinds.map((kind, i) => (i === faded ? `<g opacity=".45">${tile(kind, at[i][0], at[i][1], s, round)}</g>` : tile(kind, at[i][0], at[i][1], s, round))).join("");
}

function radialMark(pick: (n: number) => number): string {
  const count = [3, 4, 5, 6, 8][pick(5)];
  const petal = pick(6);
  const turn = pick(2) === 0 ? 0 : 180 / count;
  const centre = pick(3);
  const shape =
    petal === 0
      ? `<ellipse cx="32" cy="16" rx="${count > 5 ? 5 : 7}" ry="12"/>`
      : petal === 1
        ? `<path d="M32 30C22 22 24 8 32 4c8 4 10 18 0 26Z"/>`
        : petal === 2
          ? `<rect x="${count > 5 ? 29 : 27.5}" y="4" width="${count > 5 ? 6 : 9}" height="20" rx="${pick(2) === 0 ? 0 : 3}"/>`
          : petal === 3
            ? `<path d="M32 28L${count > 5 ? 26 : 22} 4h${count > 5 ? 12 : 20}Z"/>`
            : petal === 4
              ? `<circle cx="32" cy="13" r="${count > 5 ? 6 : 8}"/>`
              : `<path d="M32 4a28 28 0 0 1 ${r2(28 * Math.sin((Math.PI * 1.4) / count))} ${r2(28 - 28 * Math.cos((Math.PI * 1.4) / count))}L32 32Z"/>`;
  const petals = Array.from({ length: count }, (_, i) => `<g transform="rotate(${r2(turn + (360 / count) * i)} 32 32)">${shape}</g>`).join("");
  return `${petals}${centre === 1 && petal !== 5 ? '<circle cx="32" cy="32" r="5"/>' : ""}`;
}

function ringMark(pick: (n: number) => number): string {
  const rings = 1 + pick(3);
  const width = rings === 1 ? 11 : rings === 2 ? 8 : 6;
  const gap = rings === 3 ? 4 : 5;
  let out = "";
  for (let i = 0; i < rings; i += 1) {
    const radius = 28 - width / 2 - i * (width + gap);
    const sweep = [1, 0.75, 0.5, 0.82][pick(4)];
    const around = 2 * Math.PI * radius;
    const start = pick(8) * 45;
    out += `<circle cx="32" cy="32" r="${r2(radius)}" fill="none" stroke="currentColor" stroke-width="${width}"${
      sweep < 1 ? ` stroke-dasharray="${r2(around * sweep)} ${r2(around)}" transform="rotate(${start} 32 32)"` : ""
    }/>`;
  }
  const inner = 28 - rings * (width + gap);
  const centre = pick(3);
  if (inner >= 4 && centre === 1) out += `<circle cx="32" cy="32" r="${r2(Math.min(inner, 7))}"/>`;
  if (inner >= 4 && centre === 2) out += `<rect x="${r2(32 - Math.min(inner, 6))}" y="${r2(32 - Math.min(inner, 6))}" width="${r2(Math.min(inner, 6) * 2)}" height="${r2(Math.min(inner, 6) * 2)}"/>`;
  return out;
}

function barMark(pick: (n: number) => number): string {
  const count = 3 + pick(3);
  const gap = count === 5 ? 4 : 5;
  const thick = (56 - gap * (count - 1)) / count;
  const pattern = pick(7);
  const round = pick(2) === 0 ? 0 : thick / 2;
  const angle = [0, 90, 45, -45][pick(4)];
  const bars = Array.from({ length: count }, (_, i) => {
    const t = count === 1 ? 0 : i / (count - 1);
    const lengths = [0.4 + 0.6 * t, 1 - 0.6 * t, 1 - Math.abs(t - 0.5) * 1.2, 0.4 + Math.abs(t - 0.5) * 1.2, i % 2 ? 0.55 : 1, 0.7, 0.7];
    const length = 56 * lengths[pattern];
    const offset = pattern === 5 ? (i % 2 ? 56 - length : 0) : pattern === 6 ? (56 - length) * t : pattern === 2 || pattern === 3 ? (56 - length) / 2 : 0;
    return `<rect x="${r2(4 + offset)}" y="${r2(4 + i * (thick + gap))}" width="${r2(length)}" height="${r2(thick)}" rx="${r2(round)}"/>`;
  }).join("");
  return angle ? `<g transform="rotate(${angle} 32 32)${Math.abs(angle) === 45 ? " scale(.78) translate(9 9)" : ""}">${bars}</g>` : bars;
}

function stackMark(pick: (n: number) => number): string {
  const count = 2 + pick(3);
  const kind = pick(5);
  const width = count === 4 ? 6 : count === 3 ? 7 : 9;
  const step = (56 - width) / Math.max(count - 1, 1) / (kind === 2 ? 1.6 : 1.25);
  const fade = pick(2) === 0;
  const angle = pick(4) * 90;
  const cap = pick(2) === 0 ? "butt" : "round";
  const line = (i: number): string => {
    const y = 14 + i * step;
    if (kind === 0) return `M8 ${r2(y + 12)}L32 ${r2(y - 6)}L56 ${r2(y + 12)}`;
    if (kind === 1) return `M6 ${r2(y + 10)}Q32 ${r2(y - 18)} 58 ${r2(y + 10)}`;
    if (kind === 2) return `M6 ${r2(y)}q13 -12 26 0t26 0`;
    if (kind === 3) return `M6 ${r2(y + 8)}L19 ${r2(y - 4)}L32 ${r2(y + 8)}L45 ${r2(y - 4)}L58 ${r2(y + 8)}`;
    return `M8 ${r2(y)}H${r2(56 - i * (36 / count))}`;
  };
  const lines = Array.from(
    { length: count },
    (_, i) => `<path d="${line(i)}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="${cap}" stroke-linejoin="${cap === "round" ? "round" : "miter"}"${fade ? ` opacity="${r2(1 - (i * 0.6) / count)}"` : ""}/>`,
  ).join("");
  return angle ? `<g transform="rotate(${angle} 32 32)">${lines}</g>` : lines;
}

function cutMark(pick: (n: number) => number): string {
  const base = pick(7);
  const hexagon = [0, 1, 2, 3, 4, 5].map((i) => polar(32, 32, 28, 60 * i - 90).map(r2).join(" ")).join("L");
  const outline = [
    "M32 4a28 28 0 1 0 0 56a28 28 0 1 0 0-56Z",
    "M4 4H60V60H4Z",
    "M16 4H48A12 12 0 0 1 60 16V48A12 12 0 0 1 48 60H16A12 12 0 0 1 4 48V16A12 12 0 0 1 16 4Z",
    `M${hexagon}Z`,
    "M32 4L60 32L32 60L4 32Z",
    "M6 6H58V34C58 48 46 56 32 60C18 56 6 48 6 34Z",
    "M32 5L60 57H4Z",
  ][base];
  const cut = pick(7);
  const hole = [
    "M22 70L52 -6H62L32 70Z",
    "M-4 27H68V37H-4Z",
    "M40 12a14 14 0 1 0 0 28a14 14 0 1 0 0-28Z",
    "M32 32H70V-6H32Z",
    "M32 20L44 32L32 44L20 32Z",
    "M-4 20H68V27H-4ZM-4 37H68V44H-4Z",
    "M32 24a8 8 0 1 0 0 16a8 8 0 1 0 0-16Z",
  ][cut];
  const angle = pick(4) * 90;
  // The hole is cut with the even-odd rule, then everything outside the base shape is clipped away.
  const id = `c${base}${cut}${angle}`;
  return `<clipPath id="${id}"><path d="${outline}"/></clipPath><g clip-path="url(#${id})"><path fill-rule="evenodd" d="M-8 -8H72V72H-8Z${hole}" transform="rotate(${angle} 32 32)"/></g>`;
}

function letterMark(pick: (n: number) => number, letter: string): string {
  const container = pick(6);
  const detail = pick(5);
  const shape = [
    '<circle cx="32" cy="32" r="28"/>',
    '<rect x="4" y="4" width="56" height="56" rx="14"/>',
    '<rect x="4" y="4" width="56" height="56"/>',
    '<path d="M32 3L61 32L32 61L3 32Z"/>',
    '<path d="M32 4L56.2 18V46L32 60L7.8 46V18Z"/>',
    '<path d="M4 4H46A14 14 0 0 1 60 18V60H18A14 14 0 0 1 4 46Z"/>',
  ][container];
  const size = container === 3 ? 26 : 34;
  const glyph = `<text x="32" y="${r2(32 + size * 0.36)}" text-anchor="middle" font-size="${size}" font-weight="700" fill="var(--bg)" style="font-family:var(--font-heading)">${letter}</text>`;
  const extra = [
    "",
    '<circle cx="52" cy="52" r="7" fill="var(--bg)"/><circle cx="52" cy="52" r="4"/>',
    '<rect x="14" y="50" width="36" height="3" fill="var(--bg)"/>',
    '<circle cx="12" cy="12" r="7" fill="var(--bg)"/><circle cx="12" cy="12" r="4"/>',
    '<path d="M40 -2L62 20V-2Z" fill="var(--bg)"/>',
  ][detail];
  return `${shape}${glyph}${container === 3 && detail !== 0 ? "" : extra}`;
}

const FAMILIES = ["quad", "radial", "ring", "bar", "stack", "cut", "letter"] as const;

/** The inside of a 64×64 logo mark for a seed. `letter` is used by the lettermark construction. */
export function brandMarkBody(seed: string, letter = "A"): string {
  const pick = picker(`mark:${seed}`);
  // Tiles and cut shapes carry the most variety, so they come up most often.
  const family = FAMILIES[[0, 0, 0, 1, 1, 2, 2, 3, 4, 5, 5, 5, 6][pick(13)]];
  const safe = /^[A-Z0-9]$/.test(letter) ? letter : "A";
  switch (family) {
    case "quad":
      return quadMark(pick);
    case "radial":
      return radialMark(pick);
    case "ring":
      return ringMark(pick);
    case "bar":
      return barMark(pick);
    case "stack":
      return stackMark(pick);
    case "cut":
      return cutMark(pick);
    default:
      return letterMark(pick, safe);
  }
}

/** How the name is set beside the mark, and how the mark is coloured. */
export function brandLockup(seed: string): { word: number; tone: number } {
  const pick = picker(`lockup:${seed}`);
  return { word: pick(6), tone: pick(4) };
}

/* ------------------------------------------------------------------ names */

const ROOTS = [
  "Alder", "Arbor", "Aster", "Basalt", "Birch", "Bramble", "Brio", "Cairn", "Cedar", "Cinder", "Cobalt", "Copper", "Coral", "Crest", "Dune", "Ember",
  "Fable", "Fern", "Fjord", "Flint", "Garnet", "Glade", "Harbor", "Hazel", "Heron", "Indigo", "Iris", "Juniper", "Kiln", "Lark", "Linden", "Lumen",
  "Maple", "Marlow", "Meridian", "Mesa", "Moss", "Nimbus", "North", "Oak", "Onyx", "Opal", "Orchard", "Otter", "Pebble", "Pilot", "Pine", "Plume",
  "Quarry", "Quill", "Raven", "Reed", "Ridge", "River", "Rowan", "Sable", "Sage", "Salt", "Sierra", "Slate", "Sol", "Sparrow", "Spruce", "Summit",
  "Tallow", "Tern", "Thistle", "Tide", "Timber", "Umber", "Vale", "Verve", "Vista", "Wren", "Willow", "Wick", "Yarrow", "Zephyr", "Anchor", "Beacon",
  "Bloom", "Canvas", "Compass", "Drift", "Echo", "Field", "Forge", "Garden", "Halo", "Haven", "Hearth", "Juno", "Keystone", "Lantern", "Loom", "Mill",
  "Nest", "Orbit", "Paper", "Prism", "Signal", "Stone", "Thread", "Tinder", "Vessel", "Wander", "Amber", "Bay", "Clove", "Dawn", "Elm", "Finch",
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
