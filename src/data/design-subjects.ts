/**
 * Subjects design_page can read from a brief.
 *
 * A subject is a kind of business or project with the words of its world: what a
 * visitor comes looking for, what the hero should open on, what a photograph of
 * it honestly shows. An archetype groups subjects that share a page shape (a
 * place with a timetable, a place with a menu, a tool with a command). The
 * reader in `src/lib/tools/design-subject.ts` matches `keys` against the brief,
 * industry and audience; nothing here is a fact about any one business.
 */

import type { DesignDirectionId, FontVoice } from "./design-directions";
import { LOCAL_SUBJECTS } from "./design-subjects-local";

export const ARCHETYPE_IDS = [
  "classes",
  "venue",
  "stay",
  "trade",
  "clinic",
  "salon",
  "professional",
  "shop",
  "consumer_app",
  "saas",
  "sales_b2b",
  "devtool",
  "editorial",
  "portfolio",
  "event",
  "cause",
  "group",
  "place",
  "education",
  "general",
] as const;
export type Archetype = (typeof ARCHETYPE_IDS)[number];

export const HERO_FORM_IDS = [
  "headline",
  "photo",
  "product",
  "demo",
  "proof",
  "schedule",
  "menu",
  "code",
  "catalogue",
  "form",
  "letter",
  "index",
] as const;
export type HeroForm = (typeof HERO_FORM_IDS)[number];

/** What a hero or a showcase shows: a phone screen, a desktop screen, text output or a photograph. */
export type ScreenShape = "phone" | "desktop" | "code" | "photo";

export type ActionGoal = "signup" | "purchase" | "waitlist" | "demo" | "read" | "contact" | "visit";

export interface ArchetypeSeed {
  /** Reads after "for": "for somewhere people attend classes". */
  label: string;
  /** Art directions that suit it, best first. Vibe words reorder them. */
  directions: DesignDirectionId[];
  /** Palette mood words, best first. */
  families: string[];
  voices: FontVoice[];
  /** Industry tags the font and palette tables use. */
  tags: string[];
  /** A photograph of the real thing belongs on the page. */
  photo: boolean;
  /** What an honest photograph shows when the subject has no scene of its own. */
  scene: string;
  /** Copy voice. */
  voice: string;
  /** Primary action label by goal: signup, purchase, waitlist, demo, read. */
  actions: [string, string, string, string, string];
  /** Label when the goal is a call, a message or a visit. */
  contact: string;
  visit: string;
  /** Real facts the page needs from the owner. Slots, never values. */
  facts: string[];
  /** What people ask before they commit, in their words. */
  questions: string[];
  /** What the main screen of this kind of thing is. */
  screen: ScreenShape;
  /** How the page is left: a phone number in the nav, an address in the footer, or neither. */
  reach: "phone" | "address" | "links";
  /** The generic tells this kind of page is most at risk of. */
  avoid: string[];
  /** What the hero object is, per hero form, when the subject does not say. */
  objects: Partial<Record<HeroForm, string>>;
  /** Image direction id in `src/data/image-directions.ts`. */
  image: string;
}

const SCREEN = "the real product on a screen, in the place it is used, readable";

export const ARCHETYPES: Record<Archetype, ArchetypeSeed> = {
  classes: {
    label: "somewhere people attend classes",
    directions: ["organic", "atelier", "signage", "poster", "kinetic", "editorial"],
    families: ["friendly", "energetic", "calm", "natural"],
    voices: ["humanist", "soft-serif", "grotesk", "condensed"],
    tags: ["fitness", "wellness", "education"],
    photo: true,
    scene: "a real class in progress in the real room",
    voice: "Second person, present tense, practical. Say what happens in a class and what to bring before any philosophy.",
    actions: ["Book a class", "Buy a pass", "Join the waiting list", "Book a trial class", "See the timetable"],
    contact: "Ask a question",
    visit: "Plan your visit",
    questions: ["Do I need any experience?", "What do I bring and wear?", "Can I pay for one class?", "How do I cancel a booking?"],
    screen: "photo",
    reach: "address",
    facts: ["class times, levels and who teaches each", "prices, passes and the exact terms of any intro offer", "address, entrance and what to bring"],
    avoid: ["a mission statement where the timetable should be", "stock photos of models in poses nobody teaches here"],
    objects: { schedule: "this week's timetable", form: "book a first class", catalogue: "the passes on sale" },
    image: "studio",
  },
  venue: {
    label: "a place to eat or drink",
    directions: ["heritage", "atelier", "cinematic", "editorial", "poster", "organic", "signage"],
    families: ["warm", "earthy", "classic", "established", "handcrafted"],
    voices: ["oldstyle", "didone", "soft-serif", "slab"],
    tags: ["food", "hospitality"],
    photo: true,
    scene: "the room in service, with real food on the table",
    voice: "Plain and sensory. Name dishes, ingredients and where they come from; no adjective a menu would not print.",
    actions: ["Book a table", "Order now", "Join the list", "Book a table", "See the menu"],
    contact: "Call the restaurant",
    visit: "Find us",
    questions: ["Do you take walk-ins?", "Can you cater for allergies?", "Do you take large tables?", "Is there step-free access?"],
    screen: "photo",
    reach: "address",
    facts: ["the current menu with prices", "opening hours, address and how to book", "allergen and dietary information"],
    avoid: ["a carousel of dishes with no prices", "the menu as a PDF or a photograph of a menu"],
    objects: { menu: "the current menu, with prices", form: "book a table", schedule: "opening hours for the week" },
    image: "restaurant",
  },
  stay: {
    label: "somewhere to stay or travel to",
    directions: ["cinematic", "organic", "heritage", "gallery", "atelier", "editorial"],
    families: ["calm", "natural", "premium", "warm", "travel"],
    voices: ["didone", "oldstyle", "soft-serif", "geometric"],
    tags: ["hospitality", "travel"],
    photo: true,
    scene: "the place itself in real light, with nobody posed in it",
    voice: "Specific and unhurried. Describe the room, the view and the walk to the door; give dates and rates plainly.",
    actions: ["Check availability", "Book your stay", "Join the list", "Enquire", "See the rooms"],
    contact: "Ask us a question",
    visit: "Plan your journey",
    questions: ["What time is check-in?", "Is there parking?", "What is the cancellation policy?", "Do you take dogs or children?"],
    screen: "photo",
    reach: "address",
    facts: ["room or pitch types, rates and what is included", "location, arrival times and how to get there", "cancellation terms"],
    avoid: ["a drone shot with a headline laid over it", "words such as nestled and hidden gem"],
    objects: { form: "check dates", catalogue: "the rooms, with nightly rates", schedule: "the next departures" },
    image: "travel",
  },
  trade: {
    label: "a local service that comes to you",
    directions: ["signage", "civic", "product", "poster", "ledger", "atelier"],
    families: ["bold", "practical", "trustworthy", "industrial", "confident"],
    voices: ["grotesk", "condensed", "slab", "civic"],
    tags: ["construction", "small business", "automotive"],
    photo: true,
    scene: "the person who turns up, at work on a real job",
    voice: "Short and direct. Say the job, the area covered and how fast someone answers; one clear way to get a price.",
    actions: ["Get a quote", "Book a visit", "Join the list", "Request a callback", "See what we do"],
    contact: "Call us",
    visit: "See the area we cover",
    questions: ["Do you cover my area?", "Is there a call-out charge?", "How soon can you come?", "Is the work guaranteed?"],
    screen: "photo",
    reach: "phone",
    facts: ["the area covered and how quickly you respond", "licences, insurance and guarantees you actually hold", "typical jobs with a price or a price range"],
    avoid: ["accreditation badges you cannot show a certificate for", "a stock photo of a smiling worker holding a clipboard"],
    objects: { form: "get a quote", schedule: "opening hours and call-out times" },
    image: "trade",
  },
  clinic: {
    label: "a health or care practice",
    directions: ["civic", "organic", "product", "atelier", "ledger", "editorial"],
    families: ["calm", "clean", "trustworthy", "health", "soft"],
    voices: ["humanist", "civic", "soft-serif", "geometric"],
    tags: ["health", "wellness"],
    photo: true,
    scene: "the real room and the person who will see you",
    voice: "Calm, plain language anyone can follow. Say what happens at a first appointment and what it costs.",
    actions: ["Book an appointment", "Book and pay", "Join the waiting list", "Request a call", "See treatments"],
    contact: "Call the practice",
    visit: "Find the practice",
    questions: ["Are you taking new patients?", "Do I need a referral?", "What does a first appointment cost?", "What happens if I need to cancel?"],
    screen: "photo",
    reach: "phone",
    facts: ["treatments offered, with fees", "practitioner names and registrations", "opening hours, address and access"],
    avoid: ["health claims you cannot evidence", "stock photos of perfect teeth, stethoscopes or lab coats"],
    objects: { form: "request an appointment", schedule: "opening hours and the next free appointments" },
    image: "health",
  },
  salon: {
    label: "a salon, spa or studio you book",
    directions: ["atelier", "organic", "cinematic", "gallery", "poster", "editorial"],
    families: ["soft", "premium", "beauty", "elegant", "warm"],
    voices: ["didone", "soft-serif", "geometric", "oldstyle"],
    tags: ["beauty", "wellness", "lifestyle"],
    photo: true,
    scene: "real work in progress at the chair or the table",
    voice: "Warm and exact. List services with durations and prices; let the work shown do the talking.",
    actions: ["Book now", "Buy a voucher", "Join the list", "Book a consultation", "See services"],
    contact: "Call the salon",
    visit: "Find us",
    questions: ["Do I need a patch test?", "Can I choose who I see?", "How late can I cancel?", "Do you take walk-ins?"],
    screen: "photo",
    reach: "address",
    facts: ["the service list with durations and prices", "who does the work", "opening hours and booking rules"],
    avoid: ["stock beauty photography of nobody who works here", "a price list hidden behind a booking widget"],
    objects: { menu: "the service list, with durations and prices", form: "book an appointment" },
    image: "beauty",
  },
  professional: {
    label: "a professional practice",
    directions: ["ledger", "editorial", "heritage", "civic", "gallery", "product"],
    families: ["trustworthy", "established", "professional", "calm", "premium"],
    voices: ["oldstyle", "civic", "grotesk", "slab"],
    tags: ["legal", "finance", "consulting"],
    photo: false,
    scene: "the people a client will actually deal with, photographed plainly",
    voice: "Measured and specific. Name the kinds of work taken on and who does them; no superlatives.",
    actions: ["Arrange a consultation", "Instruct us", "Join the list", "Book a call", "Read how we work"],
    contact: "Arrange a call",
    visit: "Visit the office",
    questions: ["How do you charge?", "Who will handle my work?", "What do you need from me first?", "How long does it usually take?"],
    screen: "photo",
    reach: "phone",
    facts: ["areas of work and who leads each", "fees, or how fees are set", "regulator and registration details"],
    avoid: ["a skyline or a handshake photograph", "claims of being leading or trusted with no source"],
    objects: { form: "arrange a first conversation", index: "recent work and writing" },
    image: "legal",
  },
  shop: {
    label: "a shop that sells physical goods",
    directions: ["atelier", "gallery", "playroom", "editorial", "poster", "organic", "heritage"],
    families: ["warm", "handcrafted", "premium", "friendly", "playful"],
    voices: ["soft-serif", "geometric", "didone", "rounded"],
    tags: ["retail", "consumer", "lifestyle"],
    photo: true,
    scene: "the product in real use, in real light",
    voice: "Concrete and tactile. Say what it is made of, how big it is and when it arrives; prices are always visible.",
    actions: ["Shop now", "Shop now", "Join the list", "Ask a question", "Browse the range"],
    contact: "Ask a question",
    visit: "Visit the shop",
    questions: ["When will it arrive?", "What does delivery cost?", "How do I return something?", "What is it made of?"],
    screen: "photo",
    reach: "address",
    facts: ["products with real prices and your own photographs", "materials, sizes and care", "delivery times, delivery cost and the returns policy"],
    avoid: ["lifestyle photographs with no product visible", "a discount banner as the first thing on the page"],
    objects: { catalogue: "real products, each with a photograph and a price", menu: "the price list" },
    image: "ecommerce",
  },
  consumer_app: {
    label: "an app for individuals",
    directions: ["product", "civic", "playroom", "kinetic", "organic", "atelier"],
    families: ["friendly", "clean", "modern", "bright", "calm"],
    voices: ["geometric", "humanist", "rounded", "grotesk"],
    tags: ["consumer"],
    photo: false,
    scene: "the real app on a phone in someone's hand, in the place it gets used",
    voice: "Friendly and literal. Say what the app does on the first screen a new user sees; one idea per sentence.",
    actions: ["Get the app", "Start a plan", "Join the waitlist", "Try it", "See how it works"],
    contact: "Contact support",
    visit: "See how it works",
    questions: ["What does it cost?", "What do you do with my data?", "Which phones does it work on?", "How do I leave?"],
    screen: "phone",
    reach: "links",
    facts: ["real screens from the current build", "price, free tier and platforms supported", "what data is collected and where it is kept"],
    avoid: ["a phone floating at an angle with a blurred screen", "store badges for platforms you are not on yet"],
    objects: { product: "the app's main screen, readable", demo: "one real task, done in the page", form: "join with one field" },
    image: "app",
  },
  saas: {
    label: "software for teams",
    directions: ["product", "editorial", "kinetic", "blueprint", "ledger", "atelier"],
    families: ["clean", "modern", "professional", "confident", "technical"],
    voices: ["grotesk", "geometric", "humanist", "oldstyle"],
    tags: ["saas", "b2b"],
    photo: false,
    scene: SCREEN,
    voice: "Specific over clever. Name the job, the person who does it and what changes for them.",
    actions: ["Start free", "Choose a plan", "Join the waitlist", "Book a demo", "See how it works"],
    contact: "Talk to us",
    visit: "See how it works",
    questions: ["What does it cost as the team grows?", "What does it connect to?", "How long does set-up take?", "How do we get our data out?"],
    screen: "desktop",
    reach: "links",
    facts: ["real product screens", "pricing and what each plan includes", "integrations that exist today"],
    avoid: ["an abstract dashboard with made-up numbers", "a logo strip of companies that are not customers"],
    objects: { product: "the product's main screen with real data in it", demo: "one real task, done in the page", form: "start with a work email" },
    image: "saas",
  },
  sales_b2b: {
    label: "a product sold to operations teams",
    directions: ["blueprint", "ledger", "product", "signage", "editorial", "civic"],
    families: ["industrial", "practical", "trustworthy", "technical", "professional"],
    voices: ["grotesk", "condensed", "civic", "slab"],
    tags: ["enterprise", "b2b"],
    photo: false,
    scene: "the operation itself: the floor, the yard or the site, with the people who run it",
    voice: "Operational and exact. Use the terms the floor uses; show the screen that answers the question.",
    actions: ["Book a demo", "Request pricing", "Join the waitlist", "Book a demo", "See the product"],
    contact: "Talk to us",
    visit: "See the product",
    questions: ["What systems does it read from?", "How long is a rollout?", "Where is the data kept?", "How is it priced?"],
    screen: "desktop",
    reach: "links",
    facts: ["real product screens with real field names", "what systems and data it connects to", "security, rollout and support terms"],
    avoid: ["a globe with glowing lines", "return-on-investment percentages with no source"],
    objects: { product: "one real screen that answers one operational question", form: "book a demo", demo: "one real report, explorable" },
    image: "operations",
  },
  devtool: {
    label: "a tool for developers",
    directions: ["terminal", "blueprint", "editorial", "product", "kinetic", "ledger"],
    families: ["technical", "developer", "minimal", "neutral", "precise"],
    voices: ["mono", "grotesk", "slab", "geometric"],
    tags: ["developer tools", "infrastructure", "open source"],
    photo: false,
    scene: SCREEN,
    voice: "Terse and exact. Show the command and its output; describe it in the words the docs use.",
    actions: ["Install", "Choose a plan", "Join the waitlist", "Talk to us", "Read the docs"],
    contact: "Talk to us",
    visit: "Read the docs",
    questions: ["What does it need installed?", "What data leaves my machine?", "How do I remove it?", "What is the licence?"],
    screen: "code",
    reach: "links",
    facts: ["the real install command and its real output", "supported platforms and versions", "licence and pricing"],
    avoid: ["a fake terminal with invented output", "speed claims with no benchmark you can link to"],
    objects: { code: "the install command and its output", demo: "one real call you can run in the page", product: "one real screen of output" },
    image: "developer-tools",
  },
  editorial: {
    label: "a publication",
    directions: ["editorial", "heritage", "gallery", "poster", "cinematic", "atelier"],
    families: ["editorial", "literary", "quiet", "classic", "confident"],
    voices: ["oldstyle", "didone", "grotesk", "slab"],
    tags: ["media", "publishing"],
    photo: false,
    scene: "the publication itself: a cover, a spread or the person behind the microphone",
    voice: "Written like the publication itself. Lead with the best recent piece, not a description of the brand.",
    actions: ["Subscribe", "Subscribe", "Join the list", "Get in touch", "Read the latest"],
    contact: "Write to the editor",
    visit: "Read the latest",
    questions: ["How often does it come out?", "What does it cost?", "Can I read a past issue first?", "How do I unsubscribe?"],
    screen: "photo",
    reach: "links",
    facts: ["recent issues or episodes with titles and dates", "who makes it", "how often it comes out and what it costs"],
    avoid: ["a subscribe box with no sample of the work", "subscriber counts you cannot show"],
    objects: { index: "the latest issues, newest first", form: "subscribe with one field" },
    image: "editorial",
  },
  portfolio: {
    label: "a portfolio of work",
    directions: ["gallery", "editorial", "cinematic", "poster", "kinetic", "atelier"],
    families: ["minimal", "neutral", "premium", "editorial", "creative"],
    voices: ["grotesk", "didone", "oldstyle", "display"],
    tags: ["agency", "art", "portfolio"],
    photo: true,
    scene: "one piece of real work, shown large and uncropped",
    voice: "Few words. Name the client, the brief and what was made; let the work carry it.",
    actions: ["Get in touch", "Commission work", "Join the list", "Book a call", "See the work"],
    contact: "Get in touch",
    visit: "See the work",
    questions: ["Are you taking on work now?", "How do you price a project?", "How long does a project take?", "Who owns the finished work?"],
    screen: "photo",
    reach: "links",
    facts: ["selected projects with client, year and role", "how to commission and typical timescales"],
    avoid: ["a large headline about passion or craft", "thumbnails too small to judge the work"],
    objects: { index: "selected projects, with client and year", form: "start a project" },
    image: "agency",
  },
  event: {
    label: "an event with a date",
    directions: ["poster", "kinetic", "cinematic", "editorial", "heritage", "signage"],
    families: ["bold", "energetic", "loud", "creative", "dramatic"],
    voices: ["condensed", "display", "grotesk", "didone"],
    tags: ["events", "entertainment"],
    photo: true,
    scene: "a past edition from inside the crowd",
    voice: "Date, place, who is on. Everything else comes after.",
    actions: ["Get tickets", "Buy tickets", "Join the waiting list", "Enquire", "See the programme"],
    contact: "Contact the organisers",
    visit: "Plan your visit",
    questions: ["Can I get a refund?", "What time should I arrive?", "Is the venue accessible?", "Can I transfer a ticket?"],
    screen: "photo",
    reach: "address",
    facts: ["dates, times and venue", "the line-up or programme", "ticket types, prices and refund terms"],
    avoid: ["a countdown timer as the hero", "speaker headshots with no talk titles"],
    objects: { schedule: "the programme, by day and time", form: "register" },
    image: "event",
  },
  cause: {
    label: "a cause or community organisation",
    directions: ["civic", "editorial", "signage", "organic", "poster", "atelier"],
    families: ["trustworthy", "warm", "human", "natural", "plain"],
    voices: ["humanist", "civic", "slab", "oldstyle"],
    tags: ["nonprofit", "education"],
    photo: true,
    scene: "one person or place the work reaches, shown with consent and a name",
    voice: "Human and concrete. One person, one place, one thing the money or the time does.",
    actions: ["Get involved", "Donate", "Join the list", "Contact us", "Read our work"],
    contact: "Contact us",
    visit: "Find us",
    questions: ["Where does the money go?", "Can I give my time instead?", "How do I stop a regular gift?", "Are you a registered organisation?"],
    screen: "photo",
    reach: "links",
    facts: ["what a donation or an hour pays for", "registered charity or organisation details", "who runs it and where"],
    avoid: ["statistics with no source", "photographs that use people as props"],
    objects: { form: "give or sign up", schedule: "when and where we meet", index: "recent work" },
    image: "nonprofit",
  },
  group: {
    label: "a group people join",
    directions: ["signage", "heritage", "civic", "poster", "atelier", "editorial"],
    families: ["friendly", "warm", "classic", "bold"],
    voices: ["slab", "humanist", "oldstyle", "condensed"],
    tags: ["events", "education"],
    photo: true,
    scene: "the members together at a real meeting, mid-activity, faces visible",
    voice: "Warm and practical, like a member talking. Say what a first evening is like before anything about the group's history.",
    actions: ["Come along", "Pay your subs", "Join the list", "Come along", "See what is on"],
    contact: "Ask a question",
    visit: "Come along",
    questions: ["Do I need any experience?", "Can I come once before I decide?", "What does it cost?", "Will I know anyone?"],
    screen: "photo",
    reach: "address",
    facts: ["the day, time and place you meet", "what it costs, and whether the first time is free", "who to look for on a first visit"],
    avoid: ["donation language: people are joining, not giving", "a committee history before the meeting time"],
    objects: { schedule: "when and where the group meets next", form: "say you are coming", index: "what is coming up" },
    image: "group",
  },
  place: {
    label: "a place to visit",
    directions: ["gallery", "editorial", "signage", "cinematic", "poster", "civic"],
    families: ["minimal", "editorial", "natural", "creative", "bold"],
    voices: ["grotesk", "didone", "slab", "condensed"],
    tags: ["art", "entertainment", "travel"],
    photo: true,
    scene: "the place on an ordinary open day, with visitors in it",
    voice: "Clear and curious. Opening times, prices and what is on first; one true detail about the place.",
    actions: ["Plan your visit", "Buy tickets", "Join the list", "Book a group visit", "See what is on"],
    contact: "Ask a question",
    visit: "Plan your visit",
    questions: ["Do I need to book?", "How long does a visit take?", "Is there parking?", "Is it accessible?"],
    screen: "photo",
    reach: "address",
    facts: ["opening days and times, with exceptions", "admission or session prices", "address, parking and access"],
    avoid: ["opening times hidden behind a link", "a slideshow as the first screen"],
    objects: { schedule: "opening times and what is on this week", form: "book a visit", menu: "prices, by ticket or session" },
    image: "event",
  },
  education: {
    label: "a place or course to learn",
    directions: ["civic", "editorial", "product", "playroom", "atelier", "heritage"],
    families: ["friendly", "trustworthy", "bright", "academic", "calm"],
    voices: ["humanist", "slab", "civic", "rounded"],
    tags: ["education"],
    photo: true,
    scene: "learners at work in the real room",
    voice: "Clear and encouraging. Say who it is for, what they will be able to do and how long it takes.",
    actions: ["Apply", "Enrol", "Join the waiting list", "Book a visit", "See the course"],
    contact: "Ask a question",
    visit: "Book a visit",
    questions: ["Who is it for?", "How much time does it take each week?", "What does it cost in total?", "What if I miss a session?"],
    screen: "photo",
    reach: "address",
    facts: ["the syllabus or curriculum outline", "dates, duration and fees", "who teaches and any accreditation held"],
    avoid: ["outcome claims with no source", "stock photos of students pointing at a laptop"],
    objects: { form: "apply or book a visit", schedule: "dates and times", product: "one real lesson" },
    image: "education",
  },
  general: {
    label: "a business or project",
    directions: ["neutral", "product", "editorial", "atelier", "signage", "civic"],
    families: ["clean", "neutral", "modern", "calm"],
    voices: ["grotesk", "humanist", "geometric", "soft-serif"],
    tags: [],
    photo: false,
    scene: "the real thing being offered, photographed plainly",
    voice: "Plain and specific. Say what it is, who it is for and what to do next, in the brief's own words.",
    actions: ["Get in touch", "See prices", "Join the list", "Get in touch", "Read more"],
    contact: "Get in touch",
    visit: "Find us",
    questions: ["What exactly do I get?", "What does it cost?", "How long does it take?", "Who do I talk to?"],
    screen: "photo",
    reach: "links",
    facts: ["what is offered, in one sentence", "the price, or how pricing works", "how to get in touch"],
    avoid: ["three equal feature cards with icons", "a stats band or a logo strip with no real data behind it"],
    objects: { form: "get in touch" },
    image: "generic",
  },
};

export interface SubjectSeed {
  id: string;
  /** Reads after "for": "for a yoga studio". */
  label: string;
  archetype: Archetype;
  /** Lowercase phrases matched on word boundaries in the brief, industry and audience. */
  keys: string[];
  /** Words of the subject's world, for copy and section naming. */
  world: string[];
  /** The most characteristic thing: what the first hero form puts in front of the visitor. */
  focus: string;
  scene?: string;
  /** A stock search for an honest stand-in photograph. */
  shot?: string;
  directions?: DesignDirectionId[];
  heroes?: HeroForm[];
  families?: string[];
  voices?: FontVoice[];
  tags?: string[];
  /** An umbrella entry: a more specific subject of the same archetype wins over it. */
  general?: boolean;
  /** Too broad a word to lend its world to another subject. */
  topicless?: boolean;
  /** Button labels that differ from the archetype's. */
  actions?: Partial<Record<ActionGoal, string>>;
  facts?: string[];
  questions?: string[];
  /** Copy voice, when the archetype's would be wrong. */
  voice?: string;
  /** Image direction id, when the archetype's would be wrong. */
  image?: string;
  /** Palette moods that would be wrong here whatever the vibe says. */
  bar?: string[];
  screen?: ScreenShape;
  /** The section only this subject would have. It replaces a section of the same kind, or follows the first one after the hero. */
  own?: OwnSection;
}

export interface OwnSection {
  /** A section kind from `design-layouts.ts`. */
  kind: "showcase" | "code" | "steps" | "assurance" | "menu" | "gallery" | "schedule";
  name: string;
  purpose: string;
  components: string[];
  copy_notes: string;
}

type Extra = Omit<SubjectSeed, "id" | "label" | "archetype" | "keys" | "world" | "focus">;

const s = (
  id: string,
  label: string,
  archetype: Archetype,
  keys: string[],
  world: string[],
  focus: string,
  extra: Extra = {},
): SubjectSeed => ({ id, label, archetype, keys, world, focus, ...extra });

export const SUBJECTS: SubjectSeed[] = [
  // Classes: the timetable is the product.
  s("yoga", "a yoga studio", "classes", ["yoga", "pilates", "barre", "meditation studio"], ["mat", "class", "teacher", "drop-in", "beginners", "flow", "practice", "studio"], "this week's class timetable", { scene: "a class in the real studio, mats down, the teacher adjusting a student, in daylight", shot: "yoga class studio daylight", directions: ["organic", "atelier", "gallery", "editorial"], heroes: ["schedule", "photo", "headline"], families: ["calm", "natural", "soft", "earthy"], tags: ["wellness", "fitness"], questions: ["I am not flexible: is that a problem?", "What do I bring and wear?", "Which class should I start with?", "Can I pay for one class?"], own: {kind: "assurance", name: "Which class is for me", purpose: "Help a beginner choose without asking.", components: ["class name", "what it feels like", "who it suits and who it does not"], copy_notes: "Describe effort and pace in plain words. No Sanskrit without a translation."} }),
  s("gym", "a gym", "classes", ["gym", "fitness studio", "crossfit", "strength training", "personal trainer", "personal training", "hiit", "spin studio", "fitness club"], ["session", "coach", "membership", "rack", "class", "programme", "open gym", "induction"], "today's sessions and opening hours", { scene: "members mid-session on the real gym floor, chalk and plates, nobody posed", shot: "gym floor training session", directions: ["poster", "signage", "kinetic", "product", "atelier"], families: ["bold", "energetic", "industrial", "confident"], voices: ["condensed", "grotesk", "display"], tags: ["fitness", "sports"] }),
  s("martial-arts", "a martial arts gym", "classes", ["martial arts", "karate", "judo", "jiu jitsu", "bjj", "boxing gym", "boxing club", "taekwondo", "kickboxing", "muay thai", "dojo"], ["class", "coach", "belt", "beginners", "sparring", "kids class", "mat", "trial"], "the weekly timetable by age and level", { scene: "a coach holding pads for a beginner in the real gym", shot: "boxing gym coach pads training", directions: ["poster", "signage", "heritage", "atelier"], families: ["bold", "industrial", "energetic"], voices: ["condensed", "slab", "grotesk"], tags: ["sports", "fitness"] }),
  s("dance", "a dance school", "classes", ["dance school", "dance studio", "ballet", "salsa", "dance class", "dance classes", "dance"], ["class", "term", "teacher", "beginners", "studio", "level", "trial", "showcase"], "this term's class timetable", { scene: "dancers mid-movement in the studio, mirrors and barre in frame", shot: "dance studio class rehearsal", directions: ["kinetic", "poster", "atelier", "cinematic", "organic"], families: ["energetic", "creative", "bold", "elegant"], voices: ["display", "didone", "grotesk"], tags: ["events", "education"] }),
  s("climbing", "a climbing gym", "classes", ["climbing gym", "climbing wall", "bouldering", "climbing centre", "climbing center"], ["wall", "route", "grade", "induction", "day pass", "shoes", "session", "reset"], "opening hours, the day pass price and the next induction", { scene: "a climber on a bright wall seen from the mats, holds filling the frame", shot: "bouldering wall climber indoor", directions: ["poster", "kinetic", "signage", "playroom"], heroes: ["headline", "schedule", "photo"], families: ["energetic", "bright", "bold", "playful"], voices: ["condensed", "grotesk", "display"], tags: ["sports", "fitness"] }),
  s("swim-school", "a swim school", "classes", ["swim school", "swimming lessons", "swimming pool", "swim club", "leisure centre", "leisure center", "swimming school", "baby swimming"], ["lesson", "lane", "level", "instructor", "term", "pool", "badge", "timetable"], "the lesson timetable by level", { scene: "an instructor in the water with a small group at the pool edge", shot: "swimming lesson pool instructor", directions: ["civic", "playroom", "signage", "product"], families: ["clean", "bright", "calm", "friendly"], voices: ["humanist", "rounded", "grotesk"], tags: ["health", "education", "children"] }),
  s("music-school", "a music school", "classes", ["music school", "music lessons", "piano lessons", "guitar lessons", "singing lessons", "music teacher", "violin lessons"], ["lesson", "instrument", "teacher", "grade", "practice", "recital", "term", "trial lesson"], "lessons by instrument, with teacher and day", { scene: "a teacher and a pupil at one instrument, hands in frame", shot: "piano lesson teacher pupil hands", directions: ["heritage", "atelier", "editorial", "playroom"], families: ["warm", "classic", "creative", "friendly"], voices: ["oldstyle", "soft-serif", "humanist"], tags: ["education", "art"] }),
  s("art-classes", "a studio that runs art classes", "classes", ["art studio classes", "pottery classes", "pottery workshops", "ceramics studio", "pottery studio", "art classes", "art class", "painting class", "craft workshop", "life drawing", "cooking class", "cooking classes", "cookery school"], ["wheel", "kiln", "glaze", "session", "beginners", "taster", "studio", "clay"], "upcoming courses and taster sessions, with dates", { scene: "hands at work in the real studio, shelves of drying pieces behind", shot: "pottery wheel hands studio", directions: ["atelier", "organic", "heritage", "gallery"], families: ["handcrafted", "earthy", "warm", "creative"], voices: ["soft-serif", "humanist", "oldstyle"], tags: ["art", "lifestyle", "education"] }),

  // Venues: the menu is the product.
  s("restaurant", "a restaurant", "venue", ["restaurant", "canteen", "supper club", "grill", "trattoria", "bistro", "brasserie", "osteria", "pizzeria", "tavern", "eatery", "steakhouse", "taqueria", "diner", "gastropub", "ramen", "sushi", "fish and chip shop", "chip shop", "chippy", "takeaway"], ["menu", "table", "kitchen", "oven", "seasonal", "booking", "wine list", "chef"], "the current menu, with prices", { scene: "the dining room in service, or the oven with a dish coming out of it", shot: "restaurant dining room wood oven", heroes: ["menu", "photo", "headline", "letter"], actions: { purchase: "Book a table", contact: "Call the restaurant" } }),
  s("cafe", "a cafe", "venue", ["cafe", "coffee shop", "coffee house", "espresso bar", "tea room", "tearoom", "brunch"], ["counter", "espresso", "pastry", "brunch", "regulars", "takeaway", "beans", "morning"], "what is on the counter today, with prices", { scene: "the counter mid-morning: machine, pastries, a hand passing a cup", shot: "cafe counter espresso pastries", directions: ["atelier", "heritage", "poster", "organic", "signage"], heroes: ["menu", "photo", "headline"], families: ["warm", "earthy", "friendly", "minimal"], tags: ["food", "hospitality", "small business"], actions: { signup: "See the menu", purchase: "Order ahead", demo: "Ask about a table", contact: "Call the cafe", visit: "Find us" }, questions: ["Do you take bookings?", "What do you have without gluten or dairy?", "Can I work here with a laptop?", "Are dogs welcome?"] }),
  s("bakery", "a bakery", "venue", ["bakery", "patisserie", "bakehouse", "sourdough", "cake shop", "cakes to order", "bagel", "ice cream", "gelato", "gelateria"], ["loaf", "bake", "oven", "morning", "order", "counter", "batch", "pastry"], "today's bake and when it comes out of the oven", { scene: "the rack straight from the oven, flour still on the bench", shot: "bakery bread rack loaves", directions: ["heritage", "atelier", "poster", "organic", "playroom"], heroes: ["menu", "photo", "headline"], families: ["warm", "earthy", "handcrafted", "classic"], voices: ["slab", "oldstyle", "soft-serif"], tags: ["food", "small business"], actions: { signup: "Order for collection", purchase: "Order for collection", demo: "Ask about a cake", contact: "Call the bakery", visit: "Find us" }, facts: ["what is baked on which day, with prices", "how to order ahead and when to collect", "address, opening hours and when things sell out"], questions: ["When does the bread come out?", "Can I order ahead?", "Do you make cakes to order?", "What is made without nuts?"], own: {kind: "schedule", name: "What comes out when", purpose: "Tell people when to come for what they want.", components: ["day or hour", "what is baked", "price", "whether it can be reserved"], copy_notes: "Real times from the oven, and an honest line on when things sell out."} }),
  s("bar", "a bar", "venue", ["bar", "cocktail bar", "pub", "nightclub", "night club", "micropub", "wine bar", "speakeasy", "cocktails"], ["list", "pour", "bartender", "booking", "late", "snacks", "draught", "table"], "the drinks list, with prices", { scene: "the bar at night, bottles lit, a drink being finished", shot: "cocktail bar night bartender", directions: ["cinematic", "heritage", "poster", "editorial"], heroes: ["menu", "photo", "headline"], families: ["dramatic", "premium", "warm", "luxury"], voices: ["didone", "condensed", "oldstyle"], tags: ["hospitality", "events"], actions: { purchase: "Book a table", contact: "Call the bar" } }),
  s("brewery", "a brewery", "venue", ["brewery", "microbrewery", "craft beer", "distillery", "cidery", "brewpub", "taproom", "winery", "vineyard", "cellar door", "wine tasting"], ["tap list", "brew", "tank", "pour", "tour", "batch", "tasting", "bottle"], "what is pouring now, and the tours you can book", { scene: "the tanks or the barrels and the taps in one frame, a glass being poured", shot: "brewery taproom tanks pour", directions: ["poster", "heritage", "cinematic", "signage", "atelier"], heroes: ["menu", "photo", "headline"], families: ["bold", "earthy", "retro", "premium"], voices: ["condensed", "slab", "didone"], tags: ["food", "hospitality"], actions: { signup: "Book a tour", purchase: "Order online", contact: "Call the brewery" } }),
  s("street-food", "a street food business", "venue", ["food truck", "street food", "takeaway", "take away", "food stall", "delivery kitchen", "burger", "kebab", "fish and chips", "catering", "taco truck", "ice cream van", "coffee van", "burger van"], ["menu", "order", "pickup", "today", "special", "hatch", "queue", "pitch"], "today's menu and where to find the hatch", { scene: "the hatch open and food being handed out", shot: "food truck street food serving", directions: ["poster", "signage", "playroom", "atelier"], heroes: ["menu", "headline", "photo"], families: ["bold", "bright", "energetic", "playful"], voices: ["condensed", "display", "slab"], tags: ["food", "events"], actions: { signup: "See where we are", purchase: "Order now", demo: "Book us for an event", contact: "Call us" }, questions: ["Where are you this week?", "Do you take cards?", "Can you cater a party?", "What is suitable for vegetarians?"] }),

  // Stays.
  s("hotel", "a hotel", "stay", ["hotel", "boutique hotel", "country inn", "retreat centre", "wellness retreat", "yoga retreat", "resort", "lodge", "hostel"], ["room", "stay", "check-in", "breakfast", "view", "suite", "night", "front desk"], "the dates you want and which rooms are free", { scene: "one room with the bed made and the window open on the real view", shot: "boutique hotel room window view", heroes: ["photo", "form", "headline"], tags: ["hospitality", "travel", "luxury"] }),
  s("guesthouse", "a guesthouse", "stay", ["bed and breakfast", "b&b", "guesthouse", "guest house", "farm stay"], ["room", "breakfast", "host", "garden", "night", "check-in", "village", "parking"], "the rooms, with nightly rates", { scene: "the breakfast table laid by a window, the garden beyond", shot: "guesthouse breakfast table garden", directions: ["heritage", "organic", "atelier", "cinematic"], heroes: ["photo", "letter", "headline"], families: ["warm", "natural", "calm", "classic"] }),
  s("holiday-let", "a holiday let", "stay", ["holiday cottage", "holiday let", "vacation rental", "cabin", "chalet", "villa", "holiday home", "cottage", "campsite", "camping", "glamping", "caravan park"], ["sleeps", "nights", "fire", "view", "kitchen", "check-in", "walks", "pitch"], "availability and the nightly rate", { scene: "the place from outside at dusk with the lights on", shot: "cabin dusk lights forest", directions: ["cinematic", "organic", "gallery", "heritage", "signage"], heroes: ["photo", "form", "headline"], families: ["natural", "calm", "warm", "earthy"] }),
  s("tours", "a tour operator", "stay", ["tour operator", "tours", "travel agency", "walking tours", "guided tours", "boat trips", "travel company", "safari", "expedition", "day trips"], ["itinerary", "guide", "departure", "group size", "day", "route", "included", "dates"], "the next departures, with dates and prices", { scene: "the group on the route with the guide, landscape filling the frame", shot: "guided tour group landscape trail", directions: ["cinematic", "editorial", "poster", "organic"], heroes: ["photo", "schedule", "headline"], families: ["travel", "bright", "natural", "optimistic"], tags: ["travel"] }),

  // Trades.
  s("plumber", "a plumbing and heating business", "trade", ["plumber", "plumbing", "heating engineer", "boiler", "gas engineer", "drainage", "drains", "locksmith", "pest control", "handyman", "hvac", "air conditioning"], ["call-out", "leak", "boiler", "quote", "same day", "engineer", "parts", "guarantee"], "the phone number, the area covered and how soon someone can come", { scene: "the engineer at work under a real sink or at a boiler, van outside", shot: "plumber working under sink tools", heroes: ["headline", "form", "photo"] }),
  s("electrician", "an electrician", "trade", ["electrician", "electrical contractor", "rewire", "rewiring", "ev charger installation", "electrical services"], ["rewire", "fuse board", "certificate", "quote", "call-out", "test", "install", "socket"], "the jobs taken on and how to get a quote", { scene: "an electrician at an open consumer unit, tester in hand", shot: "electrician fuse board testing", heroes: ["form", "headline", "photo"] }),
  s("builder", "a building firm", "trade", ["builder", "building contractor", "roofer", "roofing", "construction company", "extensions", "loft conversion", "renovation", "carpenter", "joiner", "kitchen fitter", "bathroom fitter", "general contractor", "decorator", "tiler", "plasterer", "bricklayer", "scaffolder", "scaffolding", "glazier", "double glazing", "fencing contractor", "flooring", "damp proofing", "building firm"], ["quote", "site", "extension", "timeline", "finish", "materials", "snagging", "drawings"], "recent jobs, with what was done and where", { scene: "a finished job photographed straight on, with the before if you have it", shot: "house extension finished exterior", directions: ["signage", "gallery", "product", "atelier", "poster"], heroes: ["photo", "form", "headline"], tags: ["construction", "architecture"], actions: { signup: "Ask for a quote", contact: "Call us" } }),
  s("landscaper", "a landscaping business", "trade", ["landscaper", "landscaping", "gardener", "garden design", "tree surgeon", "lawn care", "gardening service", "gardening", "arborist", "paving", "driveways"], ["garden", "planting", "season", "patio", "visit", "quote", "maintenance", "design"], "the services and the area covered", { scene: "a finished garden in season, taken from the house", shot: "landscaped garden patio planting", directions: ["organic", "signage", "atelier", "gallery"], heroes: ["photo", "form", "headline"], families: ["natural", "earthy", "calm", "practical"], tags: ["agriculture", "construction", "lifestyle"] }),
  s("cleaner", "a cleaning business", "trade", ["cleaning company", "cleaner", "cleaning service", "cleaning services", "window cleaner", "window cleaning", "carpet cleaning", "carpet cleaner", "end of tenancy", "housekeeping", "gutter cleaning", "oven cleaning", "house cleaning", "office cleaning"], ["visit", "hourly", "checklist", "regular", "deep clean", "supplies", "quote", "crew"], "a price for your home in a few fields", { scene: "the crew at work in a real, lived-in home", shot: "home cleaning kitchen real", directions: ["civic", "product", "atelier", "signage"], heroes: ["form", "headline", "photo"], families: ["clean", "bright", "friendly", "trustworthy"], tags: ["small business", "consumer"], actions: { signup: "Get a price" } }),
  s("garage", "a garage", "trade", ["garage", "car mechanic", "mechanic", "auto repair", "car repair", "mot", "car service", "body shop", "tyres", "tires", "car servicing", "car wash", "detailing"], ["service", "booking", "diagnostic", "parts", "courtesy car", "quote", "ramp", "test"], "book a service or a test, with prices", { scene: "a car on the ramp in the real workshop, a mechanic underneath", shot: "car workshop ramp mechanic", directions: ["signage", "poster", "blueprint", "ledger"], heroes: ["form", "headline", "photo"], families: ["industrial", "bold", "practical"], voices: ["condensed", "grotesk", "slab"], tags: ["automotive"], actions: { signup: "Book your car in", purchase: "Book your car in", demo: "Call the garage", contact: "Call the garage", visit: "Find the garage" } }),

  // Clinics.
  s("dentist", "a dental practice", "clinic", ["dentist", "dental", "orthodontist", "dental practice", "dental clinic"], ["check-up", "hygienist", "appointment", "treatment", "fees", "new patients", "emergency", "x-ray"], "whether new patients are being taken, and the fees", { scene: "the real surgery and the dentist who will see you, relaxed", shot: "dentist surgery friendly real", families: ["clean", "calm", "health", "trustworthy"], tags: ["dental", "health"], questions: ["Are you taking new patients?", "I am nervous: what can you do?", "What does a check-up cost?", "What do I do in an emergency?"], own: {kind: "assurance", name: "If you are nervous", purpose: "Say plainly what is done for people who put this off.", components: ["what you can ask for", "what happens if you need to stop", "who to tell when you book"], copy_notes: "In the dentist's own words. No promise of painless."} }),
  s("medical", "a medical practice", "clinic", ["medical clinic", "medical practice", "doctor", "gp", "private clinic", "health clinic", "urgent care", "dermatology", "paediatric", "pediatric", "hospital", "optician", "optometrist", "pharmacy", "audiologist", "midwife", "eye clinic", "hearing clinic", "walk-in clinic", "tattoo removal", "laser clinic", "skin clinic", "maternity nurse", "nursing agency", "aesthetics clinic"], ["appointment", "consultation", "referral", "results", "prescription", "doctor", "fee", "opening hours"], "how to get an appointment", { scene: "reception as it is, someone being greeted", shot: "medical clinic reception", heroes: ["headline", "form", "photo"] }),
  s("physio", "a physiotherapy practice", "clinic", ["physiotherapy", "physiotherapist", "physio", "chiropractor", "osteopath", "sports massage", "rehabilitation", "podiatry", "podiatrist", "chiropodist", "acupuncture", "acupuncturist"], ["assessment", "treatment plan", "session", "exercise", "injury", "referral", "fee", "follow-up"], "what happens in a first assessment and what it costs", { scene: "a therapist working on a knee or a shoulder in the treatment room", shot: "physiotherapy treatment room session", directions: ["civic", "product", "organic", "signage"], families: ["clean", "calm", "health", "energetic"], tags: ["health", "fitness"] }),
  s("vet", "a veterinary practice", "clinic", ["vet", "veterinary", "animal hospital", "veterinarian", "pet clinic"], ["appointment", "vaccination", "check-up", "emergency", "nurse", "consultation", "register", "pet"], "how to register and book, and the out-of-hours number", { scene: "a vet with an animal on the table, the owner beside them", shot: "veterinarian examining dog clinic", directions: ["civic", "atelier", "organic", "playroom"], families: ["friendly", "calm", "health", "warm"], tags: ["health", "pets"] }),
  s("therapy", "a therapy practice", "clinic", ["therapist", "counselling", "counseling", "psychotherapy", "psychologist", "life coach", "mental health practice", "counsellor", "counselor", "hypnotherapist", "nutritionist", "dietitian"], ["session", "first call", "confidential", "approach", "fee", "online", "weekly", "availability"], "who you would be talking to and how a first session works", { scene: "the real room: two chairs, a window, nobody posed", shot: "therapy room two chairs window", directions: ["organic", "civic", "editorial", "atelier"], heroes: ["letter", "headline", "photo"], families: ["calm", "soft", "natural", "human"], voices: ["soft-serif", "humanist", "oldstyle"], tags: ["health", "wellness"] }),

  // Salons.
  s("hair-salon", "a hair salon", "salon", ["hair salon", "hairdresser", "hair stylist", "salon", "hair studio", "colourist"], ["cut", "colour", "stylist", "appointment", "patch test", "consultation", "blow-dry", "price list"], "the price list, by stylist level", { scene: "a stylist finishing a cut at the chair, the result in the mirror", shot: "hair salon stylist chair mirror", heroes: ["photo", "menu", "headline"] }),
  s("barber", "a barbershop", "salon", ["barber", "barbershop", "barber shop"], ["cut", "fade", "beard", "walk-in", "chair", "appointment", "hot towel", "price list"], "the price list and whether walk-ins are taken", { scene: "the chair, the clippers and the mirror, mid-cut", shot: "barbershop chair mid cut", directions: ["heritage", "poster", "signage", "atelier"], heroes: ["menu", "photo", "headline"], families: ["classic", "bold", "retro", "established"], voices: ["slab", "condensed", "oldstyle"], tags: ["beauty", "small business"] }),
  s("spa", "a spa", "salon", ["spa", "massage", "day spa", "sauna", "wellness centre", "wellness center", "float tank", "hammam"], ["treatment", "ritual", "therapist", "minutes", "voucher", "robe", "steam", "booking"], "the treatment list, with durations and prices", { scene: "the treatment room made up, warm light, nobody in shot", shot: "spa treatment room warm light", directions: ["organic", "cinematic", "atelier", "gallery"], heroes: ["photo", "menu", "headline"], families: ["calm", "soft", "natural", "premium"], tags: ["wellness", "beauty"] }),
  s("beauty", "a beauty studio", "salon", ["nail salon", "nail bar", "beauty salon", "lash", "brow", "aesthetics", "skin clinic", "tattoo", "tattoo studio", "piercing", "makeup artist"], ["appointment", "treatment", "patch test", "artist", "design", "aftercare", "deposit", "price list"], "recent work and how to book", { scene: "close work in progress: hands, tools and the finished result", shot: "nail artist close work", directions: ["atelier", "gallery", "poster", "cinematic"], heroes: ["photo", "menu", "headline"] }),

  // Professional practices.
  s("law", "a law firm", "professional", ["law firm", "solicitor", "solicitors", "lawyer", "attorney", "legal practice", "barrister", "conveyancing", "family law", "notary"], ["matter", "advice", "fee", "consultation", "partner", "instruction", "case", "regulated"], "the kinds of matter handled and who handles them", { shot: "lawyer office plain portrait", tags: ["legal"] }),
  s("accountant", "an accountancy practice", "professional", ["accountant", "accountancy", "bookkeeper", "bookkeeping", "tax adviser", "tax advisor", "cpa", "chartered accountant", "tax return"], ["accounts", "tax return", "deadline", "fixed fee", "payroll", "year end", "self assessment", "receipts"], "what is done for you each year, with fixed fees", { shot: "accountant desk paperwork", directions: ["ledger", "civic", "product", "editorial"], heroes: ["headline", "form", "letter"], tags: ["finance", "small business"] }),
  s("financial-adviser", "a financial advice firm", "professional", ["financial adviser", "financial advisor", "wealth management", "financial planner", "financial planning", "pension adviser", "ifa", "insurance broker", "mortgage broker", "mortgage adviser", "mortgage advisor"], ["plan", "pension", "review", "fee", "risk", "adviser", "cover", "regulated"], "how advice is charged for and who regulates it", { shot: "financial adviser client meeting table", directions: ["ledger", "heritage", "editorial", "civic"], families: ["trustworthy", "established", "premium", "calm"], tags: ["finance", "insurance"] }),
  s("estate-agent", "an estate agency", "professional", ["estate agent", "estate agency", "real estate agent", "realtor", "letting agent", "property agent", "real estate agency", "lettings", "property management", "real estate"], ["listing", "valuation", "viewing", "offer", "street", "to let", "floor plan", "asking price"], "homes for sale and to let right now", { scene: "one real listing photographed from the street in good light", shot: "house exterior street listing", directions: ["gallery", "editorial", "signage", "product", "heritage"], heroes: ["catalogue", "form", "photo"], families: ["premium", "calm", "modern", "established"], tags: ["real estate"], actions: { signup: "Arrange a valuation", purchase: "See homes for sale", contact: "Call the office" } }),
  s("consultancy", "a consultancy", "professional", ["consultancy", "consultant", "consulting", "agency", "marketing agency", "pr agency", "seo agency", "advertising agency", "digital agency", "advisory", "recruiter", "recruitment", "staffing", "executive search", "surveyor", "architectural technician", "event planner", "public relations", "translator", "translation agency", "interpreter"], ["engagement", "brief", "audit", "workshop", "retainer", "team", "scope", "shortlist"], "the work taken on and who does it", { shot: "agency team wall work in progress", directions: ["editorial", "gallery", "product", "poster", "ledger"], heroes: ["headline", "index", "letter"], families: ["confident", "editorial", "minimal", "modern"], voices: ["grotesk", "oldstyle", "display"], tags: ["agency", "consulting"] }),

  // Shops.
  s("toys", "a toy shop", "shop", ["toys", "toy shop", "wooden toys", "toy store", "children's toys", "childrens toys", "baby toys", "puzzles", "kids clothes", "baby clothes", "nursery furniture"], ["wooden", "ages", "play", "blocks", "gift", "safe paint", "pieces", "toddler"], "five real toys, each with a photograph, an age and a price", { scene: "a child's hands building with the toys on a plain floor, at child height", shot: "wooden toys child hands playing", directions: ["playroom", "atelier", "organic", "poster", "heritage"], heroes: ["catalogue", "photo", "headline"], families: ["playful", "bright", "friendly", "warm"], voices: ["rounded", "soft-serif", "geometric"], tags: ["children", "education", "consumer"], questions: ["What age is it for?", "What is the paint and finish?", "Can it be gift wrapped?", "When will it arrive?"], own: {kind: "assurance", name: "Wood, paint and small parts", purpose: "Answer what a parent checks before buying.", components: ["the wood and where it comes from", "the paint or finish", "the age it is tested for and the standard"], copy_notes: "Name the standard and the test only if you hold the certificate."} }),
  s("fashion", "a clothing label", "shop", ["clothing", "fashion", "apparel", "boutique", "streetwear", "menswear", "womenswear", "knitwear", "denim", "shoes", "sneakers", "footwear", "t-shirts", "clothing brand", "fashion label"], ["collection", "fit", "fabric", "size guide", "drop", "season", "care", "returns"], "the new collection, worn", { scene: "one garment worn by a person in real light, full length", shot: "fashion editorial full length natural light", directions: ["gallery", "editorial", "poster", "cinematic", "atelier"], heroes: ["photo", "catalogue", "headline"], families: ["minimal", "premium", "editorial", "fashion"], voices: ["didone", "grotesk", "display"], tags: ["fashion"] }),
  s("jewellery", "a jeweller", "shop", ["jewellery", "jewelry", "jeweller", "jeweler", "rings", "engagement rings", "watches", "goldsmith", "silversmith"], ["metal", "stone", "carat", "hallmark", "bespoke", "ring size", "setting", "made to order"], "the pieces, with metal, stone and price", { scene: "one piece on a hand or a plain surface, close, in soft light", shot: "jewellery ring hand close soft light", directions: ["cinematic", "gallery", "atelier", "heritage"], heroes: ["photo", "catalogue", "headline"], families: ["luxury", "elegant", "premium", "soft"], voices: ["didone", "oldstyle"], tags: ["jewelry", "luxury", "fashion"] }),
  s("furniture", "a furniture and homeware shop", "shop", ["furniture", "homeware", "home decor", "interiors shop", "lighting", "sofas", "rugs", "kitchenware", "tableware", "bedding", "mattress"], ["oak", "dimensions", "lead time", "finish", "made to order", "delivery", "room", "fabric"], "the range, with dimensions and prices", { scene: "one piece in a real room, daylight from the side", shot: "furniture chair room daylight", directions: ["gallery", "atelier", "editorial", "organic"], heroes: ["photo", "catalogue", "headline"], families: ["minimal", "warm", "natural", "premium"], voices: ["grotesk", "soft-serif", "geometric"], tags: ["furniture", "lifestyle", "architecture"] }),
  s("skincare", "a skincare brand", "shop", ["skincare", "cosmetics", "beauty brand", "makeup", "fragrance", "perfume", "haircare", "soap", "skin care", "beauty products"], ["ingredients", "routine", "skin type", "formula", "patch test", "refill", "fragrance-free", "bottle"], "the products, with what is in them", { scene: "the product on wet stone or tile, texture visible, no props", shot: "skincare bottle stone texture minimal", directions: ["organic", "gallery", "atelier", "editorial"], heroes: ["photo", "catalogue", "headline"], families: ["soft", "beauty", "natural", "premium"], voices: ["didone", "geometric", "soft-serif"], tags: ["beauty", "wellness"] }),
  s("coffee-roaster", "a coffee roaster", "shop", ["coffee roaster", "roastery", "coffee beans", "coffee subscription", "tea company", "loose leaf tea", "speciality coffee", "specialty coffee"], ["roast", "origin", "washed", "grind", "bag", "subscription", "farm", "tasting notes"], "this month's coffees, with origin, roast date and price", { scene: "beans coming out of the roaster, or bags lined up on the bench", shot: "coffee roaster beans bags bench", directions: ["heritage", "poster", "atelier", "editorial"], heroes: ["catalogue", "photo", "headline"], families: ["earthy", "warm", "retro", "minimal"], voices: ["slab", "condensed", "oldstyle"], tags: ["food", "retail"] }),
  s("bike-shop", "a bike and outdoor shop", "shop", ["bike shop", "bicycle", "bikes", "cycle shop", "bicycle shop", "outdoor gear", "camping gear", "surf shop", "skate shop", "running shop", "sports shop", "fishing tackle"], ["frame", "size", "fit", "service", "spec", "weight", "trail", "workshop"], "what is in stock, with sizes and prices", { scene: "one bike against the shop wall or out on the trail, side on", shot: "bicycle side on shop wall", directions: ["signage", "poster", "blueprint", "gallery"], heroes: ["catalogue", "photo", "headline"], families: ["bold", "energetic", "industrial", "natural"], voices: ["condensed", "grotesk"], tags: ["sports", "hardware"] }),
  s("florist", "a florist", "shop", ["florist", "flower shop", "flowers", "plant shop", "house plants", "plant nursery", "garden centre", "garden center", "bouquets"], ["stems", "bouquet", "seasonal", "delivery day", "care", "pot", "light", "order by"], "this week's bouquets and plants, with prices", { scene: "the bench with buckets of stems, a bouquet being tied", shot: "florist bench stems bouquet", directions: ["organic", "atelier", "gallery", "heritage"], heroes: ["catalogue", "photo", "headline"], families: ["natural", "soft", "fresh", "calm"], voices: ["soft-serif", "didone", "humanist"], tags: ["lifestyle", "retail"] }),
  s("bookshop", "a bookshop", "shop", ["bookshop", "second-hand books", "bookstore", "book shop", "independent bookshop", "comics shop", "record shop", "vinyl"], ["shelf", "new in", "signed", "pre-order", "staff pick", "event", "edition", "order"], "new this week, with covers and prices", { scene: "the shop table of new books, covers readable", shot: "bookshop table new books covers", directions: ["editorial", "heritage", "atelier", "poster"], heroes: ["catalogue", "index", "headline"], families: ["editorial", "literary", "classic", "warm"], voices: ["oldstyle", "slab"], tags: ["publishing", "retail"] }),
  s("pets", "a pet shop", "shop", ["pet shop", "pet supplies", "dog food", "cat food", "pet food", "dog treats", "pet accessories"], ["breed", "size", "ingredients", "chew", "walk", "collar", "subscription", "weight"], "the products, with size, ingredients and price", { scene: "a real dog or cat with the product, on the floor at their level", shot: "dog with toy floor level", directions: ["playroom", "atelier", "organic", "product"], heroes: ["catalogue", "photo", "headline"], families: ["friendly", "playful", "warm", "bright"], voices: ["rounded", "soft-serif", "humanist"], tags: ["pets", "consumer"] }),
  s("food-shop", "a food and drink shop", "shop", ["wine shop", "wine merchant", "bottle shop", "delicatessen", "deli", "cheese shop", "butcher", "fishmonger", "greengrocer", "wine club", "off licence", "farm shop", "chocolate", "chocolatier", "hot sauce", "olive oil", "honey", "preserves", "grocery", "food brand", "snack"], ["producer", "season", "weight", "origin", "batch", "order by", "box", "pairing"], "what is in this week, with producer and price", { scene: "the counter or the shelf as it is today, labels readable", shot: "delicatessen counter produce labels", directions: ["heritage", "atelier", "editorial", "poster"], heroes: ["catalogue", "photo", "menu"], families: ["warm", "earthy", "classic", "handcrafted"], voices: ["oldstyle", "slab", "soft-serif"], tags: ["food", "retail"] }),
  s("electronics", "a hardware product", "shop", ["electronics", "gadgets", "headphones", "speakers", "mechanical keyboard", "camera shop", "phone cases", "smart home", "hardware product", "wearable", "e-bike", "drone", "3d printer"], ["spec", "battery", "ports", "in the box", "warranty", "firmware", "dimensions", "compatibility"], "the product, with its full specification and price", { scene: "the product alone on a plain ground, three-quarter view, every port visible", shot: "product photo headphones plain background", directions: ["product", "blueprint", "kinetic", "gallery"], heroes: ["photo", "catalogue", "headline"], families: ["minimal", "technical", "modern", "premium"], voices: ["grotesk", "geometric", "mono"], tags: ["hardware"] }),
  s("handmade", "a maker's shop", "shop", ["handmade", "candles", "ceramics", "pottery", "prints", "stationery", "art prints", "craft shop", "leather goods", "woodwork", "knitting", "yarn", "gift shop", "greeting cards", "picture framer", "picture framing", "taxidermist", "taxidermy", "woodturner", "potter", "weaver"], ["made by hand", "batch", "small run", "glaze", "paper", "made to order", "studio", "dispatch"], "what is in stock now, with sizes and prices", { scene: "the maker's hands on the piece at the bench", shot: "maker hands workshop bench", directions: ["atelier", "heritage", "gallery", "organic"], heroes: ["catalogue", "letter", "photo"], families: ["handcrafted", "earthy", "warm", "soft"], tags: ["lifestyle", "art", "retail"] }),
  s("online-shop", "an online shop", "shop", ["online shop", "online store", "ecommerce", "e-commerce", "webshop", "shop", "store", "dropshipping", "marketplace", "retailer"], ["product", "price", "delivery", "returns", "basket", "stock", "size", "order"], "real products, each with a photograph and a price", { shot: "product in use lifestyle", heroes: ["catalogue", "photo", "headline"], general: true }),

  // Apps for individuals.
  s("crypto-wallet", "a crypto wallet", "consumer_app", ["crypto", "crypto wallet", "bitcoin", "ethereum", "self-custody", "web3 wallet", "defi", "blockchain", "nft", "stablecoin", "crypto exchange"], ["recovery phrase", "keys", "wallet", "send", "receive", "network fee", "backup", "address"], "the wallet's home screen: balance, send, receive", { shot: "phone in hand app screen", directions: ["civic", "product", "ledger", "kinetic", "atelier"], heroes: ["product", "headline", "demo"], families: ["trustworthy", "clean", "calm", "friendly"], voices: ["humanist", "geometric", "civic"], tags: ["crypto", "fintech", "finance"], facts: ["real screens from the current build, with test balances", "what happens if the phone or the recovery phrase is lost", "networks supported, fees and who holds the keys"], questions: ["What happens if I lose my phone?", "Who can see or move my money?", "What does it cost to send?", "Do I have to give my name?"], own: {kind: "showcase", name: "Backing up, screen by screen", purpose: "Show the one step newcomers fear before they install: writing down the recovery phrase.", components: ["the screen that shows the phrase", "the screen that checks it", "the screen that says it is done"], copy_notes: "One sentence under each screen: what you see, what to write down and who never to show it to."} }),
  s("personal-finance", "a personal finance app", "consumer_app", ["budgeting", "budget app", "personal finance", "expense tracker", "savings app", "investing app", "money app", "spending tracker", "neobank", "banking app", "debit card", "credit card", "money transfer", "payments app", "bank", "fintech app", "finance app"], ["budget", "category", "payday", "balance", "goal", "transaction", "bill", "card"], "one month of spending, sorted by category", { shot: "phone budgeting app kitchen table", directions: ["product", "ledger", "civic", "atelier", "playroom"], families: ["clean", "friendly", "trustworthy", "fresh"], tags: ["fintech", "finance", "consumer"], own: {kind: "showcase", name: "One month, three screens", purpose: "Walk one ordinary month through the app.", components: ["payday", "the middle of the month", "the last day"], copy_notes: "Test data, marked as sample. One sentence per screen."} }),
  s("wellbeing-app", "a wellbeing app", "consumer_app", ["meditation app", "sleep app", "mindfulness", "wellbeing app", "mental health app", "breathing app", "journaling app", "habit tracker", "mood tracker", "self-care"], ["session", "minutes", "streak", "wind-down", "breath", "reminder", "programme", "offline"], "today's session, ready to play", { scene: "the app on a phone on a bedside table, low light", shot: "phone bedside table calm low light", directions: ["organic", "product", "atelier", "playroom"], families: ["calm", "soft", "natural", "gentle"], voices: ["soft-serif", "humanist", "rounded"], tags: ["wellness", "health"] }),
  s("fitness-app", "a fitness app", "consumer_app", ["fitness app", "workout app", "running app", "training app", "nutrition app", "calorie", "step counter", "cycling app", "health app", "period tracker", "fitness tracker"], ["plan", "session", "pace", "rest day", "streak", "log", "week", "personal best"], "this week's training plan", { scene: "the app on a phone propped by a mat, mid-session", shot: "phone workout app mid session", directions: ["kinetic", "product", "poster", "playroom"], families: ["energetic", "bold", "bright", "modern"], voices: ["condensed", "grotesk", "geometric"], tags: ["fitness", "health"] }),
  s("learning-app", "a learning app", "consumer_app", ["language learning", "learn a language", "language app", "kids app", "learning app", "reading app", "maths app", "math app", "flashcards", "quiz app", "educational game", "homework app"], ["lesson", "streak", "level", "practice", "word", "minutes a day", "progress", "review"], "one real lesson, playable", { scene: "a learner mid-lesson on a phone or tablet, screen readable", shot: "child tablet learning app", directions: ["playroom", "product", "civic", "kinetic"], heroes: ["demo", "product", "headline"], families: ["playful", "bright", "friendly", "youthful"], voices: ["rounded", "geometric", "humanist"], tags: ["education", "children", "consumer"] }),
  s("consumer-app", "an app", "consumer_app", ["mobile app", "ios app", "android app", "iphone app", "consumer app", "recipe app", "meal planner", "app", "photo editor", "video editor", "notes app", "to-do app", "todo app", "calendar app", "travel app", "delivery app", "dating app", "social app", "messaging app", "mobile game", "browser extension"], ["screen", "tap", "account", "free", "sync", "offline", "widget", "notification"], "the app's main screen, readable", { shot: "phone app in hand everyday", general: true, screen: "phone" }),

  // Software for teams.
  s("project-tool", "a work management tool", "saas", ["project management", "task management", "kanban", "roadmap tool", "work management", "issue tracker", "team wiki", "knowledge base", "collaboration tool", "productivity tool", "workspace"], ["task", "board", "deadline", "owner", "sprint", "status", "handoff", "backlog"], "one real board with a week of work on it", { tags: ["saas", "productivity"] }),
  s("crm", "a sales tool", "saas", ["crm", "sales tool", "sales software", "lead management", "sales pipeline", "sales engagement", "customer relationship", "outbound", "prospecting", "helpdesk", "help desk", "customer support", "support software", "live chat", "ticketing"], ["deal", "stage", "follow-up", "account", "forecast", "contact", "ticket", "handoff"], "one pipeline with real stages", { tags: ["saas", "b2b"] }),
  s("analytics", "an analytics product", "saas", ["analytics", "business intelligence", "dashboards", "reporting tool", "data platform", "product analytics", "web analytics", "metrics", "data visualization", "data visualisation"], ["query", "chart", "cohort", "event", "funnel", "segment", "source", "export"], "one real chart that answers one question", { directions: ["product", "blueprint", "ledger", "editorial", "kinetic"], families: ["technical", "clean", "professional", "precise"], tags: ["data", "saas"], own: {kind: "showcase", name: "One question, answered", purpose: "Follow one real question from the chart to the rows behind it.", components: ["the question as someone asked it", "the chart that answers it", "the rows behind the chart"], copy_notes: "Use a question the team really asks, with data you are allowed to show."} }),
  s("hr-software", "people software", "saas", ["hr software", "payroll", "hr platform", "people platform", "applicant tracking", "performance reviews", "time tracking", "rota", "shift scheduling", "employee onboarding", "hris", "leave management", "scheduling", "booking software", "appointment software", "booking system", "point of sale"], ["employee", "payslip", "rota", "leave", "review", "contract", "booking", "approval"], "one record and what can be done from it", { directions: ["product", "civic", "atelier", "ledger"], families: ["friendly", "clean", "professional", "calm"], tags: ["saas", "b2b", "enterprise"] }),
  s("accounting-software", "accounting software", "saas", ["invoicing", "accounting software", "invoice", "expenses software", "bookkeeping software", "billing software", "spend management", "accounts payable", "subscription billing", "tax software"], ["invoice", "ledger", "reconcile", "due date", "payment", "vat", "receipt", "statement"], "one invoice, from draft to paid", { directions: ["ledger", "product", "civic", "editorial"], families: ["trustworthy", "clean", "professional", "established"], voices: ["grotesk", "civic", "slab"], tags: ["finance", "fintech", "saas"] }),
  s("marketing-software", "a marketing tool", "saas", ["email marketing", "marketing automation", "newsletter tool", "social media tool", "seo tool", "landing page builder", "ad platform", "marketing platform", "content tool", "link in bio", "survey tool", "form builder"], ["campaign", "list", "send", "open", "segment", "template", "schedule", "draft"], "one campaign, from draft to sent", { directions: ["product", "kinetic", "editorial", "atelier", "playroom"], families: ["bright", "modern", "friendly", "creative"], tags: ["saas", "creator tools"] }),
  s("design-tool", "a design tool", "saas", ["design tool", "design tools", "design system", "prototyping", "ui kit", "font", "typeface", "icon set", "design platform", "whiteboard", "diagram tool", "website builder", "no-code", "nocode", "cms", "site builder", "design taste", "design judgement", "design judgment"], ["frame", "component", "token", "grid", "layer", "export", "handoff", "spec"], "one real file, open, with its layers", { directions: ["editorial", "gallery", "product", "kinetic", "blueprint"], families: ["editorial", "minimal", "creative", "confident"], voices: ["grotesk", "didone", "oldstyle", "display"], tags: ["design tools", "creative tools", "agency"] }),
  s("ai-product", "an AI product", "saas", ["ai assistant", "ai agent", "ai agents", "chatbot", "llm", "generative ai", "copilot", "ai tool", "ai platform", "ai writing", "ai model", "machine learning", "ai app", "gpt", "ai"], ["prompt", "answer", "source", "model", "run", "context", "review", "output"], "one real prompt and the answer it produced", { directions: ["kinetic", "editorial", "product", "terminal", "blueprint"], heroes: ["demo", "product", "headline"], families: ["futuristic", "technical", "modern", "creative"], voices: ["grotesk", "display", "geometric", "mono"], tags: ["ai", "saas"] }),
  s("saas", "a software product", "saas", ["saas", "software", "platform", "web app", "b2b software", "tool for teams", "automation", "workflow", "back office", "dashboard", "portal", "erp"], ["workflow", "team", "account", "role", "report", "import", "integration", "setup"], "the product's main screen with real data in it", { general: true }),

  // Products sold to operations teams.
  s("logistics", "a logistics product", "sales_b2b", ["logistics", "freight", "shipping", "shipment", "shipments", "supply chain", "warehouse", "fleet", "trucking", "haulage", "3pl", "last mile", "freight forwarder", "freight forwarders", "carrier", "transport management"], ["shipment", "lane", "dwell time", "carrier", "dock", "exception", "eta", "manifest"], "one dashboard view: shipments by lane, with the stalled ones flagged", { scene: "a yard or a dock in operation, people in hi-vis, no stock globe", shot: "freight yard containers dock workers", tags: ["logistics", "manufacturing"], own: {kind: "showcase", name: "A morning on the board", purpose: "Show what the person who opens it at seven sees first and does next.", components: ["the exceptions list as it opens", "the shipment behind the first row", "the message that gets sent"], copy_notes: "Real field names, sample data marked as sample."} }),
  s("manufacturing", "an industrial product", "sales_b2b", ["manufacturing", "factory", "industrial", "machining", "cnc", "production line", "plant maintenance", "quality control", "industrial equipment", "robotics", "packaging", "fabrication", "construction software", "construction management", "facilities management", "site management"], ["line", "shift", "downtime", "batch", "tolerance", "work order", "yield", "inspection"], "one shift report, with downtime marked", { scene: "the line running, an operator at the panel", shot: "factory production line operator", tags: ["manufacturing", "hardware", "construction"] }),
  s("energy", "an energy business", "sales_b2b", ["solar", "solar panels", "energy", "renewable", "heat pump", "ev charging", "battery storage", "utility", "energy supplier", "energy management", "smart meter"], ["kwh", "tariff", "install", "survey", "payback", "inverter", "export", "roof"], "what a system costs and what it generates, for a real roof", { scene: "panels on a real roof, or the installer on site", shot: "solar panels roof installer", directions: ["product", "signage", "organic", "blueprint", "civic"], heroes: ["form", "product", "photo", "headline"], families: ["fresh", "natural", "practical", "trustworthy"], tags: ["energy", "hardware"], screen: "photo" }),
  s("health-tech", "healthcare software", "sales_b2b", ["healthcare software", "health tech", "healthtech", "ehr", "emr", "telehealth", "telemedicine", "patient portal", "clinical software", "medical device", "digital health", "care management", "pharma", "biotech", "life sciences", "clinical trial"], ["patient", "record", "referral", "clinician", "consent", "pathway", "appointment", "audit"], "one patient pathway on one screen", { directions: ["civic", "product", "ledger", "blueprint"], families: ["calm", "clean", "trustworthy", "health"], voices: ["humanist", "civic", "grotesk"], tags: ["health", "enterprise", "pharma"] }),
  s("security", "a security product", "sales_b2b", ["cybersecurity", "cyber security", "security platform", "infosec", "endpoint", "siem", "zero trust", "identity management", "sso", "vulnerability", "penetration testing", "compliance automation", "soc 2", "fraud detection", "password manager", "vpn"], ["alert", "finding", "policy", "asset", "severity", "audit log", "control", "incident"], "one finding, from detection to fixed", { directions: ["terminal", "blueprint", "ledger", "product", "kinetic"], families: ["technical", "precise", "serious", "quiet"], voices: ["mono", "grotesk", "slab"], tags: ["security", "infrastructure", "enterprise"] }),
  s("fintech", "financial infrastructure", "sales_b2b", ["payments api", "payment processing", "payments platform", "fintech", "banking as a service", "lending platform", "embedded finance", "treasury", "financial infrastructure", "insurtech", "regtech", "kyc", "payment gateway", "card issuing", "open banking"], ["ledger", "settlement", "payout", "reconciliation", "chargeback", "rail", "limit", "audit"], "one payment, traced from request to settlement", { directions: ["ledger", "product", "blueprint", "editorial", "terminal"], families: ["trustworthy", "technical", "clean", "premium"], tags: ["fintech", "finance"], image: "fintech", scene: "the operations screen where a payment is traced, or a card payment being taken in a real shop", shot: "card payment terminal shop counter" }),
  s("enterprise", "an enterprise product", "sales_b2b", ["enterprise", "procurement", "compliance", "legal tech", "legaltech", "contract management", "e-signature", "document management", "govtech", "public sector", "agritech", "agriculture", "farm management", "field service", "inventory management", "asset management", "telecom", "iot"], ["record", "approval", "audit", "role", "workflow", "report", "site", "contract"], "one real screen that answers one operational question", { general: true }),

  // Tools for developers.
  s("cli", "a command line tool", "devtool", ["cli", "command line", "command-line", "terminal tool", "shell", "terminal app"], ["flag", "stdout", "exit code", "pipe", "install", "config", "run", "log"], "the command and what it prints", { heroes: ["code", "headline", "demo"], own: {kind: "code", name: "When it finds something", purpose: "Show the output for a run with a problem in it, and the line that fixes it.", components: ["the command", "the output for a failing or slow case", "the fix"], copy_notes: "Real output, trimmed. Different output from the hero."} }),
  s("api", "an API", "devtool", ["api", "sdk", "developer platform", "webhooks", "rest api", "graphql", "mcp", "mcp server", "framework", "npm package", "open source", "plugin", "coding agent", "coding agents"], ["endpoint", "request", "response", "key", "rate limit", "schema", "version", "example"], "one request and the response it returns", { heroes: ["code", "demo", "headline", "product"] }),
  s("ci", "a build and test tool", "devtool", ["ci", "ci/cd", "continuous integration", "build tool", "deploy", "deployment", "testing tool", "test runner", "code review", "linter", "git", "feature flags", "devops"], ["build", "job", "cache", "runner", "step", "flaky test", "artifact", "pipeline"], "one slow build, broken down by step", { directions: ["terminal", "blueprint", "ledger", "editorial", "product"], heroes: ["code", "product", "headline"], own: {kind: "code", name: "Before and after", purpose: "Show what a run looks like once the slow step is found and fixed.", components: ["the job list before, with times", "the job list after, with times", "the one change made between them"], copy_notes: "A real run from a real repository, with a link to it. Different output from the hero."} }),
  s("infrastructure", "an infrastructure product", "devtool", ["database", "hosting", "cloud", "serverless", "kubernetes", "infrastructure", "postgres", "object storage", "cdn", "backend", "vector database", "data warehouse", "etl", "data pipeline", "observability", "monitoring", "logging", "tracing", "error tracking", "uptime", "alerting", "status page"], ["region", "query", "replica", "latency", "deploy", "trace", "backup", "migration"], "the first deploy, command by command", { directions: ["blueprint", "terminal", "editorial", "product", "kinetic"], heroes: ["code", "product", "headline"], tags: ["infrastructure", "data"] }),
  s("devtools", "a developer tool", "devtool", ["developer tools", "developer tool", "devtools", "dev tool", "for developers", "for engineers", "ide", "code editor", "programming"], ["install", "config", "repo", "command", "docs", "version", "example", "changelog"], "the install command and its output", { general: true }),

  // Publications.
  s("newsletter", "a newsletter", "editorial", ["newsletter", "substack", "mailing list", "weekly email", "daily email", "digest"], ["issue", "subscriber", "archive", "inbox", "edition", "essay", "link", "reply"], "the latest issue, with its opening paragraph", { heroes: ["index", "letter", "headline"], facts: ["the latest issue, with its real subject line and first paragraph", "who writes it and why they know the subject", "how often it comes out and what it costs"] }),
  s("magazine", "a magazine", "editorial", ["magazine", "blog", "publication", "journal", "journalism", "news site", "newspaper", "media company", "zine", "review site"], ["issue", "story", "byline", "section", "archive", "feature", "editor", "print"], "this week's lead story and the three after it", { heroes: ["index", "headline", "photo"] }),
  s("podcast", "a podcast", "editorial", ["podcast", "video channel", "youtube channel", "radio show", "video series", "audio series", "streamer"], ["episode", "guest", "listen", "season", "show notes", "feed", "runtime", "transcript"], "the newest episode, playable", { shot: "podcast microphone studio host", directions: ["poster", "kinetic", "editorial", "cinematic"], heroes: ["index", "headline", "photo"], families: ["bold", "energetic", "creative", "dramatic"], voices: ["condensed", "display", "grotesk"], tags: ["media", "entertainment"], actions: { signup: "Listen now", purchase: "Support the show", read: "Listen to the latest" } }),
  s("author", "a book", "editorial", ["author", "novel", "book launch", "memoir", "poet", "ebook", "audiobook", "novelist"], ["chapter", "edition", "publisher", "reading", "signed", "extract", "preorder", "cover"], "the cover and the first page", { scene: "the book itself, cover square to the camera", shot: "book cover on table", directions: ["heritage", "editorial", "cinematic", "gallery"], heroes: ["photo", "letter", "headline"], families: ["literary", "classic", "quiet", "elegant"], tags: ["publishing"], actions: { signup: "Read the first chapter", purchase: "Buy the book" } }),

  // Portfolios.
  s("design-studio", "a design studio", "portfolio", ["design studio", "graphic designer", "brand designer", "product designer", "ux designer", "web designer", "branding studio", "creative studio", "freelance designer", "creative director", "portfolio"], ["project", "client", "brief", "identity", "case study", "role", "year", "system"], "selected projects, with client and year", { scene: "one project shown large: the real artefact, not a mockup on a desk", shot: "brand identity printed work flat", heroes: ["photo", "index", "headline"] }),
  s("photographer", "a photographer", "portfolio", ["photographer", "photography", "videographer", "wedding photographer", "filmmaker", "photo studio", "portrait photographer", "cinematographer"], ["shoot", "series", "frame", "commission", "print", "session", "light", "edit"], "one series, full width", { scene: "the photographer's own best frame, uncropped", shot: "portrait photography natural light series", directions: ["gallery", "cinematic", "editorial", "atelier"], heroes: ["photo", "index", "headline"], tags: ["photography", "art"], actions: { signup: "Check a date", contact: "Get in touch" } }),
  s("artist", "an artist", "portfolio", ["illustrator", "artist", "painter", "sculptor", "printmaker", "muralist", "art studio", "ceramicist", "film", "documentary", "production company", "animation studio", "game studio", "record label", "musician", "album", "singer songwriter"], ["piece", "series", "medium", "edition", "commission", "release", "studio", "credits"], "recent work, with medium and year", { scene: "one piece photographed square-on, with its edges", shot: "painting on studio wall square on", directions: ["gallery", "cinematic", "poster", "atelier", "editorial"], heroes: ["photo", "index", "headline"], families: ["creative", "minimal", "dramatic", "editorial"], tags: ["art", "entertainment"] }),
  s("architect", "an architecture practice", "portfolio", ["architect", "architects", "architecture practice", "interior designer", "interior design", "architecture studio"], ["project", "site", "plan", "section", "brief", "planning", "materials", "model"], "selected projects, with place and year", { scene: "one finished building in daylight, photographed straight", shot: "modern house architecture exterior daylight", directions: ["gallery", "editorial", "cinematic", "blueprint"], heroes: ["photo", "index", "headline"], tags: ["architecture"] }),
  s("freelancer", "a freelancer", "portfolio", ["freelancer", "freelance developer", "developer portfolio", "software engineer", "copywriter", "freelance writer", "personal site", "personal website", "resume", "cv", "virtual assistant"], ["project", "client", "role", "stack", "result", "availability", "rate", "contact"], "a short list of projects, with what was done on each", { directions: ["editorial", "terminal", "gallery", "ledger", "product"], heroes: ["index", "headline", "letter"], families: ["minimal", "editorial", "neutral", "confident"] }),

  // Events.
  s("conference", "a conference", "event", ["conference", "summit", "meetup", "hackathon", "webinar", "trade show", "expo", "convention", "symposium", "networking event"], ["speaker", "talk", "track", "ticket", "venue", "schedule", "day", "workshop"], "the date, the city and the venue", { scene: "the room from the back during a talk at a past edition", shot: "conference audience stage talk", heroes: ["headline", "schedule", "photo"] }),
  s("festival", "a festival", "event", ["festival", "concert", "gig", "music festival", "club night", "theatre", "theater", "comedy night", "film festival", "tour dates", "opera", "orchestra", "cinema"], ["line-up", "stage", "doors", "ticket", "set times", "venue", "headliner", "night"], "the dates and the line-up", { scene: "the crowd and the stage from within the crowd, at a past edition", shot: "music festival crowd stage night", directions: ["poster", "kinetic", "cinematic", "heritage"], heroes: ["headline", "schedule", "photo"], families: ["loud", "bold", "energetic", "dramatic"] }),
  s("wedding", "a wedding", "event", ["wedding", "wedding venue", "wedding planner", "wedding invitation", "wedding website", "elopement", "celebrant"], ["date", "venue", "rsvp", "ceremony", "reception", "guests", "schedule", "travel"], "the date, the place and how to reply", { scene: "the venue or the couple, in natural light, unposed", shot: "wedding venue table natural light", directions: ["heritage", "cinematic", "organic", "atelier"], heroes: ["headline", "photo", "letter"], families: ["elegant", "soft", "romantic", "classic"], voices: ["didone", "oldstyle", "soft-serif"], tags: ["weddings", "events"], actions: { signup: "Reply to the invitation", contact: "Ask us a question" } }),
  s("attraction", "a museum or gallery", "place", ["exhibition", "museum", "art gallery", "gallery", "art fair", "heritage site", "visitor attraction", "zoo", "aquarium", "botanic garden", "stately home", "lighthouse", "heritage railway"], ["exhibition", "opening times", "ticket", "on now", "collection", "tour", "family", "access"], "what is on now, with dates", { scene: "one object or room from the current exhibition, lit as it is shown", shot: "museum gallery room exhibit visitors", directions: ["gallery", "editorial", "cinematic", "poster", "civic"], heroes: ["photo", "schedule", "headline"], families: ["minimal", "editorial", "premium", "creative"], tags: ["art", "entertainment"] }),

  // Causes.
  s("charity", "a charity", "cause", ["charity", "nonprofit", "non-profit", "ngo", "foundation", "fundraiser", "fundraising", "donate", "donation", "appeal", "food bank", "hospice", "shelter", "animal rescue", "rehoming", "sanctuary", "conservation"], ["donation", "volunteer", "appeal", "trustee", "project", "report", "gift", "community"], "what one donation pays for", { scene: "one person the work reaches, photographed with their consent and their name", shot: "community volunteers helping candid", heroes: ["headline", "photo", "letter"] }),
  s("community", "a community group", "cause", ["community group", "community organisation", "residents", "residents association", "neighbourhood association", "community centre", "community center", "union", "community project", "community garden", "village hall"], ["members", "meeting", "fixtures", "join", "committee", "hall", "season", "volunteer"], "when and where the group meets next", { scene: "the members together at a real meeting or match", shot: "community club members meeting", directions: ["civic", "signage", "heritage", "poster", "atelier"], heroes: ["headline", "schedule", "photo"], families: ["friendly", "warm", "trustworthy", "bold"] }),
  s("campaign", "a campaign", "cause", ["campaign", "petition", "advocacy", "political", "candidate", "election", "movement", "pressure group"], ["sign", "pledge", "issue", "vote", "volunteer", "event", "share", "demand"], "the one thing being asked for", { scene: "people at a real action, faces visible", shot: "protest march people signs", directions: ["poster", "civic", "signage", "editorial"], heroes: ["headline", "form", "photo"], families: ["bold", "loud", "confident", "plain"], actions: { signup: "Add your name", purchase: "Donate" } }),

  // Education.
  s("school", "a school", "education", ["school", "nursery", "preschool", "pre-school", "kindergarten", "daycare", "childcare", "childminder", "primary school", "secondary school", "academy", "montessori", "after school club", "holiday club", "forest school"], ["term", "class", "teacher", "visit", "admissions", "curriculum", "day", "lunch"], "how to visit and how admissions work", { scene: "children at work in a real classroom, with permission", shot: "primary classroom children working", directions: ["civic", "playroom", "atelier", "heritage", "organic"], heroes: ["photo", "headline", "form"], families: ["friendly", "bright", "warm", "trustworthy"], tags: ["education", "children"], actions: { signup: "Book a visit", contact: "Call the school" } }),
  s("university", "a university", "education", ["university", "college", "faculty", "degree", "masters", "mba", "phd", "business school", "research institute", "research lab", "institute", "think tank"], ["course", "entry requirements", "module", "open day", "fees", "research", "department", "apply"], "the course, its entry requirements and its fees", { scene: "students in a real seminar or lab, mid-discussion", shot: "university seminar students discussion", directions: ["heritage", "editorial", "civic", "gallery"], families: ["academic", "established", "classic", "trustworthy"], voices: ["oldstyle", "slab", "civic"], tags: ["education", "research"] }),
  s("online-course", "a course", "education", ["online course", "course", "bootcamp", "cohort", "masterclass", "training course", "certification", "e-learning", "elearning", "training workshop", "training workshops", "coaching programme", "coaching program"], ["module", "lesson", "cohort", "project", "certificate", "hours", "start date", "syllabus"], "the syllabus, week by week", { scene: "a learner at their own desk with the course open", shot: "online course laptop desk learner", directions: ["product", "editorial", "civic", "kinetic", "atelier"], heroes: ["headline", "product", "form"], actions: { signup: "Join the course", purchase: "Join the course" } }),
  s("tutoring", "a tutoring business", "education", ["tutor", "tutoring", "tuition", "exam prep", "driving school", "driving lessons", "driving instructor", "driving lesson", "language school", "english lessons", "language classes", "test prep"], ["lesson", "level", "exam", "tutor", "hour", "block booking", "progress", "trial lesson"], "lessons, levels and the hourly rate", { scene: "a tutor and one learner at a table, working", shot: "tutor student table working", directions: ["civic", "signage", "product", "atelier"], heroes: ["headline", "form", "photo"], actions: { signup: "Book a first lesson", purchase: "Buy lessons", contact: "Call us" } }),

  // Everyday local businesses, services and groups.
  ...LOCAL_SUBJECTS,
];

export const SUBJECT_BY_ID = new Map<string, SubjectSeed>(SUBJECTS.map((subject) => [subject.id, subject]));
