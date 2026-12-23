import type { LabelId } from "./types";

/**
 * What each content pack calls its own sections, and whether it is software.
 *
 * A template's page says "On the menu" where a generic page would say "What we
 * offer". The renderer finds these through the template's seed (its slug names
 * the pack), so the words stay out of the document: a Studio project, whose
 * document carries no template seed, gets the plain default headings instead
 * and can never inherit a heading written for another business.
 *
 * Kept apart from the rest of the pack copy because the renderer is bundled
 * into Studio's editor: this table is small, the copy is not.
 */

export type PackLabels = Record<Exclude<LabelId, "values">, string>;

export interface PackVoice {
  /** Only software pages may draw a product screen. Everything else leads with its photograph. */
  software: boolean;
  labels: PackLabels;
  /** How the pack's own list is set out: a restaurant's as a menu, a gym's as a timetable. Unset, it is a plain strip of names. */
  offer?: OfferForm;
  /** A menu link's name for that list, when its heading is too long for one. */
  offerNav?: string;
}

/**
 * The forms a business's own list can take. Each is something the reader would
 * meet in that business: a menu, a class timetable, bags on a shelf, a price
 * list, a syllabus or back catalogue in order, an index of what is done.
 */
export type OfferForm = "menu" | "timetable" | "shelf" | "list" | "sequence" | "index";

const voice = (
  software: boolean,
  features: string,
  steps: string,
  faq: string,
  /** What the pack calls its prices: plans, menus, fees, sessions. */
  pricing: string,
  /** What the pack's own list is: the menu, the services, the tools it connects to. */
  items: string,
  work: string,
  articles: string,
  updates: string,
  roles: string,
): PackVoice => ({ software, labels: { features, steps, faq, pricing, items, work, articles, updates, roles } });

export const PACK_VOICE: Record<string, PackVoice> = {
  devtools: voice(true, "What a preview gives a reviewer", "From repository to review", "Questions teams ask first", "Plans", "Works with", "What teams use previews for", "From the engineering blog", "Recent changes", "Open roles"),
  "ai-assistant": voice(true, "What makes a draft checkable", "From sources to a cited draft", "Questions about your content", "Plans", "Works with", "What people write with it", "From the notebook", "Recent changes", "Open roles"),
  budgeting: voice(true, "What the app does for you", "How it works", "Questions about your money and your data", "Plans", "Accounts it understands", "What people use it for", "Money notes", "Recent changes", "Open roles"),
  accounting: voice(true, "What gets done for you", "How a month closes", "Questions owners and accountants ask", "Plans", "Connects to", "Who it is for", "From the ledger", "Recent changes", "Open roles"),
  clinic: voice(false, "What to expect from us", "How a visit works", "Questions patients ask", "Prices", "Services", "Who we look after", "Health notes", "Clinic news", "Join the team"),
  wellness: voice(true, "What is inside", "How a session goes", "Questions before you start", "Plans", "Sessions", "When people use it", "Quiet reading", "Recent changes", "Open roles"),
  fitness: voice(false, "How we train", "Your first week", "Questions before your first class", "Memberships", "This week's classes", "Who trains here", "Training notes", "Gym news", "Join the team"),
  coffee: voice(false, "What you get with every bag", "How an order works", "Questions about coffee and delivery", "Subscriptions", "On the shelf this month", "Who we roast for", "From the roastery", "Roastery news", "Join the roastery"),
  restaurant: voice(false, "What to expect", "How booking works", "Questions before you come", "Menus", "On the menu", "Tables and occasions", "From the kitchen", "This season", "Join the team"),
  fashion: voice(false, "How it is made", "How buying and repairs work", "Questions about fit and care", "The range", "In the collection", "Pieces and how people wear them", "The journal", "New this season", "Join us"),
  furniture: voice(false, "How each piece is made", "From order to delivery", "Questions about wood and delivery", "Prices", "What we make", "Pieces we have made", "Workshop notes", "From the workshop", "Join the workshop"),
  "real-estate": voice(false, "What the fee covers", "How selling works", "Questions about fees and timing", "Fees", "What we handle", "Homes we sell", "Selling guides", "Agency news", "Join the agency"),
  travel: voice(false, "How we travel", "How booking works", "Questions before you book", "Trips", "Next departures", "Kinds of trip", "Field notes", "New departures", "Join the team"),
  course: voice(false, "How the course works", "From application to graduation", "Questions before you apply", "Fees", "The syllabus", "What students build", "Study notes", "Course news", "Teach with us"),
  nonprofit: voice(false, "How the network works", "How food reaches a family", "Questions about giving", "Ways to give", "Ways to help", "Where your gift goes", "From the network", "Network news", "Work and volunteer with us"),
  studio: voice(false, "How we work", "How a sprint runs", "Questions before you brief us", "Sprints", "What we design", "Kinds of project", "Studio notes", "Studio news", "Join the studio"),
  photography: voice(false, "How I work", "How a session runs", "Questions before a shoot", "Sessions", "Who I photograph", "Selected work", "Notes", "News", "Work with me"),
  legal: voice(false, "How we work", "How an engagement works", "Questions about fees", "Fees", "Practice areas", "Matters we handle", "Briefings", "Firm news", "Join the firm"),
  recruiting: voice(true, "What the product does", "From role to offer", "Questions before you post", "Plans", "Works with", "Who hires with it", "Hiring notes", "Recent changes", "Open roles"),
  security: voice(true, "What a scan covers", "From connection to fix", "Questions about access", "Plans", "What it scans", "Who uses it", "Security notes", "Recent changes", "Open roles"),
  logistics: voice(true, "What the dashboard does", "Getting set up", "Questions about carriers and limits", "Plans", "Connects to", "Who uses it", "Operations notes", "Recent changes", "Open roles"),
  energy: voice(false, "What is included", "From quote to switch-on", "Questions about quotes and batteries", "Systems", "What we install", "Homes we fit", "Solar explained", "News", "Join the team"),
  podcast: voice(false, "What you get", "How to listen", "Questions about the show", "Membership", "Recent episodes", "Kinds of episode", "Show notes", "From the show", "Work on the show"),
  "saas-analytics": voice(true, "What you can ask and see", "From snippet to answer", "Questions about data and limits", "Plans", "Connects to", "Questions teams answer", "Analytics notes", "Recent changes", "Open roles"),
};

const OFFERS: Record<string, OfferForm> = {
  clinic: "list", wellness: "sequence", fitness: "timetable", coffee: "shelf", restaurant: "menu", fashion: "list", furniture: "list",
  "real-estate": "sequence", travel: "sequence", course: "sequence", nonprofit: "list", studio: "index", photography: "index", legal: "index", energy: "list", podcast: "sequence",
};
for (const [id, offer] of Object.entries(OFFERS)) PACK_VOICE[id].offer = offer;
PACK_VOICE.coffee.offerNav = "Coffees";
PACK_VOICE.fitness.offerNav = "Timetable";
PACK_VOICE.fashion.offerNav = "Collection";
PACK_VOICE.budgeting.offerNav = "Accounts";

/** The pack a template's seed names. Template seeds are slugs: `<kind>--<pack>--<direction>`. */
export function voiceOfSeed(seed: string | undefined): PackVoice | undefined {
  const pack = seed?.split("--")[1];
  return pack && Object.prototype.hasOwnProperty.call(PACK_VOICE, pack) ? PACK_VOICE[pack] : undefined;
}
