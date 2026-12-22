import type { PageDoc, PageImage } from "./types";

/**
 * Photography for the content packs.
 *
 * Every picture was made with an image model from the brief stored beside it,
 * so nobody in them is a real person and no brand in them exists. The same
 * brief travels with the template: swap the business and an agent with an image
 * tool can regenerate a matching picture from an edited prompt.
 *
 * Files live in `public/photos`: `<pack>.webp` (wide hero, with a `-sm` copy)
 * and, for the most visual brands, `<pack>-detail.webp` (portrait close-up).
 */

const STYLE = "Shallow depth of field, natural light, photorealistic. No text, no logos, no watermarks.";

interface Shot {
  alt: string;
  prompt: string;
}

const HERO: Record<string, Shot> = {
  devtools: { alt: "Two engineers reviewing work on a monitor in a dim studio", prompt: "Two software engineers at a long dark desk at night, one pointing at a monitor seen from behind, cool blue and violet glow, deep navy tones." },
  "ai-assistant": { alt: "A writer's desk at dusk with an open notebook and annotated papers", prompt: "A writer's dark walnut desk at dusk: open notebook, annotated research papers with coloured tabs, a softly glowing laptop seen from the side, indigo and amber light." },
  budgeting: { alt: "A couple planning their budget at a sunlit kitchen table", prompt: "A young couple at a sunlit kitchen table with coffee, a few bills and a jar of coins, relaxed and smiling, sage green and cream palette." },
  accounting: { alt: "A shop owner sorting receipts at the counter", prompt: "The owner of a small flower shop calmly sorting paper receipts into neat piles beside a closed laptop, navy, white and soft green palette." },
  clinic: { alt: "A doctor talking with a child and parent in a bright consultation room", prompt: "A friendly doctor kneeling to talk with a smiling child and parent in a bright modern consultation room, calm teal and warm white palette." },
  wellness: { alt: "A woman meditating by a window at sunrise", prompt: "A woman sitting cross-legged on a linen cushion by a large window at sunrise, sheer curtains, sand, blush and sage palette, very calm." },
  fitness: { alt: "A coach spotting an athlete lifting a barbell in a dark gym", prompt: "A coach spotting an athlete lifting a barbell in a dark industrial gym, chalk dust in a beam of light, near-black with an orange rim light." },
  coffee: { alt: "A barista pouring water over a pour-over coffee in a roastery", prompt: "A barista's hands pouring from a black gooseneck kettle into a ceramic pour-over on a worn oak counter, burlap sacks and a copper roaster behind, browns, cream and deep green." },
  restaurant: { alt: "A chef plating a dish in front of a wood-fired oven", prompt: "A chef's hands plating charred vegetables and grilled fish at the pass, a glowing wood-fired oven behind, candlelit, charcoal and ember orange." },
  fashion: { alt: "A model in an undyed wool sweater against a plaster wall", prompt: "A model in an undyed oat-coloured wool crewneck against a pale plaster wall in soft overcast light, quiet luxury, oatmeal and stone palette." },
  furniture: { alt: "A solid oak dining table in a sunlit room", prompt: "A handmade solid oak dining table with simple chairs in a bright minimalist room, long afternoon window shadows, oak, cream and terracotta." },
  "real-estate": { alt: "A modern family home at golden hour", prompt: "A modern family home with white render and timber cladding at golden hour, warm interior lights on, neat front garden, blue sky." },
  travel: { alt: "A small group of hikers on a coastal path above the sea", prompt: "Five hikers with daypacks on a coastal cliff path above a turquoise sea at golden hour, a whitewashed village in the distance." },
  course: { alt: "Adult learners working together around a shared table", prompt: "A small group of adult learners around a bright shared table, a mentor pointing at a printed chart, soft blue, white and warm yellow." },
  nonprofit: { alt: "Volunteers packing crates of fresh food", prompt: "Volunteers in aprons packing crates of fresh vegetables, fruit and bread in a bright community hall, warm and hopeful, greens and orange." },
  studio: { alt: "A designer arranging printed cards under a spotlight", prompt: "A dark studio wall of abstract colour swatches and blank poster proofs, a designer's hands arranging printed cards under a spotlight, cobalt and coral accents." },
  photography: { alt: "A photographer taking a portrait in a natural-light studio", prompt: "A photographer seen from behind with a camera on a tripod, a relaxed sitter on a stool before a grey paper backdrop, soft window light." },
  legal: { alt: "Lawyers reviewing a contract with a client", prompt: "Two lawyers and a founder reviewing a paper contract at a walnut table in a calm meeting room with oak bookshelves, navy, walnut and cream." },
  recruiting: { alt: "A friendly job interview in a bright office", prompt: "A friendly interview in a bright small-company office, two interviewers shaking hands with a candidate, coral, teal and white palette." },
  security: { alt: "An engineer in a long aisle of servers", prompt: "A long aisle of server racks in a dark data centre with green and cyan status lights, a lone engineer in the distance, light haze." },
  logistics: { alt: "A warehouse worker scanning a parcel", prompt: "A bright, tidy warehouse with a worker scanning a parcel on a conveyor, shelves of plain boxes, a delivery van through the loading door." },
  energy: { alt: "Installers fitting solar panels on a roof", prompt: "Two installers in harnesses fitting solar panels on the tiled roof of a family home on a clear sunny morning, blue sky and green trees." },
  podcast: { alt: "Two people talking across microphones in a recording studio", prompt: "Two people talking across a wooden table in a small moody recording studio, broadcast microphones, headphones, a warm tungsten lamp." },
  "saas-analytics": { alt: "A product team at a wall of sticky notes and charts", prompt: "A product team of three at a glass wall of colourful sticky notes and hand-drawn charts, one pointing at a rising line, bright office." },
};

const DETAIL: Record<string, Shot> = {
  coffee: { alt: "A bag of coffee beside roasted beans and a cup", prompt: "A plain kraft-paper coffee bag with a blank label on worn oak beside roasted beans and a ceramic cup of black coffee, deep green wall." },
  restaurant: { alt: "Charred leeks with romesco on a dark plate", prompt: "Overhead view of charred leeks with romesco and hazelnuts on a dark ceramic plate, a glass of orange wine, candlelight." },
  fashion: { alt: "A folded wool sweater on a stone plinth", prompt: "A neatly folded undyed oat wool crewneck on a pale stone plinth, close enough to see the knit, soft diffused daylight." },
  furniture: { alt: "A woodworker planing the edge of an oak tabletop", prompt: "A woodworker's hands running a hand plane along a solid oak tabletop in a sunlit workshop, curls of shavings, visible joinery." },
  "real-estate": { alt: "A bright living room with a garden view", prompt: "A bright modern living room with a linen sofa, oak floor and tall windows onto a garden, fresh flowers on a round table." },
  travel: { alt: "A cobbled street in an old town at golden hour", prompt: "A narrow cobbled street in an old Portuguese town at golden hour, pastel tiled houses, a cafe table, a yellow tram in the distance." },
  wellness: { alt: "Herbal tea, a candle and eucalyptus in morning light", prompt: "A cup of herbal tea, a lit beeswax candle, folded linen and eucalyptus on pale stone in soft morning light, sand and sage palette." },
  fitness: { alt: "A chalked hand gripping a kettlebell", prompt: "A chalked hand gripping a black kettlebell on a dark gym floor, chalk dust in a beam of orange light, high contrast." },
  photography: { alt: "A natural-light portrait of a woman in a charcoal blazer", prompt: "A natural-light editorial portrait of a confident woman in a charcoal blazer by a large window, plain warm grey wall." },
  energy: { alt: "A couple in front of their home with solar panels", prompt: "A happy couple in front of their brick family home with solar panels on the roof, late afternoon sun, green garden." },
};

const shot = (file: string, { alt, prompt }: Shot, frame: string): PageImage => ({
  src: `/photos/${file}.webp`,
  alt,
  prompt: `${prompt} ${frame} ${STYLE}`,
  credit: "Generated for Tact",
});

/** The photographs for a content pack: a wide hero and, where there is one, a portrait close-up. */
export function packImages(pack: string): PageDoc["images"] {
  const hero = HERO[pack];
  if (!hero) return undefined;
  const detail = DETAIL[pack];
  return {
    hero: shot(pack, hero, "Wide 16:9 landscape with calm space on the left."),
    ...(detail ? { detail: shot(`${pack}-detail`, detail, "Vertical 4:5 composition.") } : {}),
  };
}

export const PHOTO_PACKS = Object.keys(HERO);

/**
 * Words that say what a business is, and words that only hint at it. Matched
 * whole (with a plural), so "report" is not a port and "homepage" is not a home.
 */
const STAND_INS: Record<string, { is: string; hints?: string }> = {
  coffee: { is: "coffee, café, cafe, espresso, roaster, roastery, roasted", hints: "beans, brew, barista, grind" },
  restaurant: { is: "restaurant, bistro, pizzeria, chef, supper club, trattoria", hints: "kitchen, dinner, menu, dish, table for, bar, food, lunch" },
  fashion: { is: "fashion, clothing, clothes, apparel, knitwear, sweater, menswear, womenswear", hints: "wear, wool, cotton, boutique, wardrobe" },
  furniture: { is: "furniture, dining table, joinery, sofa, cabinet maker", hints: "wood, chair, oak, walnut, workshop, interior" },
  "real-estate": { is: "real estate, estate agent, realtor, letting agent, property", hints: "home, house, apartment, viewing, valuation, listing" },
  travel: { is: "travel, tours, tour operator, trips, itinerary, holiday, hostel", hints: "guide, hotel, flight, adventure, destination" },
  wellness: { is: "meditation, mindfulness, yoga, breathwork, wellness", hints: "calm, sleep, breath, relax, session" },
  fitness: { is: "gym, fitness, personal trainer, crossfit, barbell, strength training", hints: "coach, workout, training, class, membership" },
  photography: { is: "photographer, photography, portrait, headshot", hints: "photo, shoot, wedding, studio, gallery" },
  energy: { is: "solar, solar panel, heat pump, ev charger, renewable", hints: "energy, battery, roof, electricity, installer" },
  clinic: { is: "clinic, doctor, medical practice, gp, physician, paediatric", hints: "patient, appointment, health, insurance, nurse" },
  legal: { is: "law firm, lawyer, solicitor, attorney, legal advice", hints: "legal, contract, counsel, dispute" },
  accounting: { is: "accounting, accountant, bookkeeping, bookkeeper", hints: "tax, invoice, payroll, receipt, ledger" },
  budgeting: { is: "budgeting, budget app, personal finance", hints: "budget, spending, saving, bills" },
  course: { is: "online course, bootcamp, cohort, syllabus, course", hints: "lesson, learn, student, mentor, curriculum, class" },
  podcast: { is: "podcast, episodes", hints: "listen, show, interview, host, audio" },
  nonprofit: { is: "charity, nonprofit, non-profit, food bank, donate, volunteer", hints: "donation, community, families" },
  recruiting: { is: "recruiting, recruitment, applicant tracking, hiring", hints: "candidate, interview, job, talent" },
  logistics: { is: "logistics, freight, courier, shipment, shipping software", hints: "carrier, delivery, warehouse, parcel, tracking, fleet" },
  security: { is: "cybersecurity, cloud security, vulnerability, penetration testing, threat detection", hints: "security, compliance, risk, scan, breach" },
  "saas-analytics": { is: "product analytics, web analytics, analytics", hints: "funnel, dashboard, event, metric, retention" },
  "ai-assistant": { is: "ai writer, ai writing, writing assistant, ai assistant", hints: "draft, citation, prompt, document, writing" },
  studio: { is: "design studio, design agency, branding agency, creative agency, brand identity", hints: "branding, logo, studio, agency, designer" },
  // A desk at night with a keyboard and two monitors, so it also stands in for the people who make those.
  devtools: { is: "keyboard, developer tool, pull request, deploy preview, devtools, code review", hints: "developer, repository, api, sdk, engineering, github" },
};

const phrases = (list = "") => list.split(",").map((phrase) => new RegExp(`(?<![\\p{L}\\p{N}])${phrase.trim()}(?:e?s)?(?![\\p{L}\\p{N}])`, "u"));
const MATCHERS = Object.entries(STAND_INS).map(([pack, { is, hints }]) => ({ pack, is: phrases(is), hints: phrases(hints) }));

/** How well a description fits a pack: a naming word is worth three, a hint one. Below three it is a guess. */
function fit(text: string, { is, hints }: { is: RegExp[]; hints: RegExp[] }): number {
  const count = (list: RegExp[]) => list.filter((pattern) => pattern.test(text)).length;
  const named = count(is);
  // Hints alone never decide it: "home", "house" and "listing" also describe a hi-fi shop.
  return named ? named * 3 + count(hints) : 0;
}

/**
 * The nearest library photograph for a business described in words, or
 * undefined when nothing clearly fits or two businesses fit equally: a page
 * without a picture is better than a bank with a coffee pot on it. It is a
 * stand-in so a new page is not empty: the page keeps a prompt written for the
 * real business, to replace it with.
 */
export function standInImages(about: string): PageDoc["images"] {
  const text = about.toLowerCase();
  const [first, second] = MATCHERS.map((matcher) => ({ pack: matcher.pack, score: fit(text, matcher) })).sort((a, b) => b.score - a.score);
  if (first.score < 3 || first.score === second.score) return undefined;
  const images = packImages(first.pack);
  if (!images) return undefined;
  const mark = (image: PageImage | undefined): PageImage | undefined => (image ? { src: image.src, alt: image.alt, credit: "Stand-in from the Tact library; replace with your own" } : undefined);
  return { hero: mark(images.hero), ...(images.detail ? { detail: mark(images.detail) } : {}) };
}
