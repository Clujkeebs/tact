/**
 * Landing layouts for design_page and get_layout_patterns.
 *
 * A landing page is not one shape. Each archetype (a place with a timetable, a
 * place with a menu, a tool with a command) has several real variants: different
 * section orders and a different hero form. The curated page types in
 * `layout-patterns.ts` (pricing, docs, checkout and so on) are unchanged; these
 * variants replace the single SaaS pattern that every landing page used to get.
 */

import type { DesignDirectionId } from "./design-directions";
import type { Archetype, HeroForm } from "./design-subjects";

export type LayoutGoal = "signup" | "purchase" | "waitlist" | "demo" | "read" | "contact" | "visit" | "activation";

export const SECTION_KIND_IDS = [
  "nav",
  "hero",
  "schedule",
  "menu",
  "offer",
  "services",
  "catalogue",
  "collections",
  "gallery",
  "story",
  "people",
  "steps",
  "features",
  "showcase",
  "code",
  "output",
  "pricing",
  "proof",
  "assurance",
  "visit",
  "faq",
  "form",
  "index",
  "programme",
  "problem",
  "cta",
  "footer",
] as const;
export type SectionKind = (typeof SECTION_KIND_IDS)[number];

/** The structural recipe a section is built with. */
export type SectionStructure =
  | "nav"
  | "hero"
  | "table"
  | "ruled"
  | "menu"
  | "list"
  | "products"
  | "tiles"
  | "gallery"
  | "split"
  | "people"
  | "steps"
  | "figure"
  | "code"
  | "output"
  | "pricing"
  | "quote"
  | "faq"
  | "form"
  | "band"
  | "visit"
  | "footer";

export interface SectionKindSeed {
  name: string;
  purpose: string;
  components: string[];
  copy_notes: string;
  conversion_tip: string;
  structure: SectionStructure;
}

export const SECTION_KINDS: Record<Exclude<SectionKind, "hero">, SectionKindSeed> = {
  nav: {
    name: "Nav",
    purpose: "Say where the visitor is and offer the one action that matters.",
    components: ["wordmark", "three to five links", "primary action"],
    copy_notes: "Link labels are nouns a visitor would search for. The action uses the same words as the hero button.",
    conversion_tip: "Keep the primary action visible on a phone without opening a menu.",
    structure: "nav",
  },
  schedule: {
    name: "Timetable",
    purpose: "Let a visitor find a session that fits without leaving the page.",
    components: ["day selector", "rows: time, name, who leads it, level", "spaces left when you know it", "action per row"],
    copy_notes: "Real sessions only, named the way people say them out loud. State the level.",
    conversion_tip: "Put the booking action on every row so nobody scrolls back up.",
    structure: "table",
  },
  menu: {
    name: "Menu",
    purpose: "Show what is offered and what it costs.",
    components: ["headings", "item, one line, price", "dietary or option markers with a key", "the date it was last changed"],
    copy_notes: "Items exactly as sold. One line each, with no adjective the owner would not print.",
    conversion_tip: "Text, not a PDF or a photograph, so it reads on a phone and can be searched.",
    structure: "menu",
  },
  offer: {
    name: "New here",
    purpose: "Make a first visit an easy decision.",
    components: ["the offer in one line", "its exact terms and who qualifies", "what happens when you arrive", "one action"],
    copy_notes: "State the offer and its limits exactly as they are. If there is no offer, say what a first visit costs.",
    conversion_tip: "Answer the first-timer's worry (what to bring, what to wear, where to park) beside the button.",
    structure: "split",
  },
  services: {
    name: "Services",
    purpose: "List what is offered so a visitor can find their own need in it.",
    components: ["service name", "one line on what is included", "price or price from, when one is published"],
    copy_notes: "Use the customer's words for the job, not the trade's.",
    conversion_tip: "Each service leads to the same single action.",
    structure: "list",
  },
  catalogue: {
    name: "Products",
    purpose: "Put real products with prices in front of the visitor.",
    components: ["photograph on a plain ground", "name", "price", "one fact: material, size or age"],
    copy_notes: "Product names and prices exactly as sold.",
    conversion_tip: "Each product is one link; nothing is revealed only on hover.",
    structure: "products",
  },
  collections: {
    name: "Collections",
    purpose: "Offer two to four ways into the range.",
    components: ["collection name", "one photograph each", "one line of description"],
    copy_notes: "Name collections by how people shop: by age, by room, by occasion.",
    conversion_tip: "Unequal tiles: the collection you most want opened is the largest.",
    structure: "tiles",
  },
  gallery: {
    name: "Gallery",
    purpose: "Show the real place or the real work.",
    components: ["four photographs, or seven", "a short caption on each"],
    copy_notes: "Captions say what and where. No photograph without one.",
    conversion_tip: "Use your own photographs; one honest picture does more than six stock ones.",
    structure: "gallery",
  },
  story: {
    name: "About",
    purpose: "Say who is behind this and why it exists, briefly.",
    components: ["two or three short paragraphs", "one photograph of the people or the place", "a name"],
    copy_notes: "First person, concrete details, no founding myth. Only facts the owner can stand behind.",
    conversion_tip: "A named person and a real photograph do more than a paragraph of values.",
    structure: "split",
  },
  people: {
    name: "Team",
    purpose: "Introduce the people a visitor will actually meet.",
    components: ["portrait", "name", "role", "one line"],
    copy_notes: "Real names and roles, with one line each on what they do here.",
    conversion_tip: "Link each person to what they teach, treat or handle.",
    structure: "people",
  },
  steps: {
    name: "How it works",
    purpose: "Explain a real sequence in the order it happens.",
    components: ["three or four numbered steps", "one line each"],
    copy_notes: "Numbers only because the order is real. Each step starts with a verb.",
    conversion_tip: "End the last step on the outcome, then repeat the action.",
    structure: "steps",
  },
  features: {
    name: "What it does",
    purpose: "Show what it does, most used first.",
    components: ["name", "one or two sentences", "a real screen or example where one exists"],
    copy_notes: "Name the job and the person. One idea per item.",
    conversion_tip: "Lead with the capability that answers the hero's promise.",
    structure: "list",
  },
  showcase: {
    name: "The product",
    purpose: "One large, legible view of the real thing.",
    components: ["one real screen or photograph at full width", "three short callouts"],
    copy_notes: "Callouts name what the visitor is looking at, using the product's own labels.",
    conversion_tip: "Use a real capture and blur nothing the visitor needs to read.",
    structure: "figure",
  },
  code: {
    name: "Quick start",
    purpose: "Get a developer from nothing to a first result.",
    components: ["install command", "a minimal example", "the output it produces"],
    copy_notes: "Commands that run as written, with the output they really print.",
    conversion_tip: "A copy control on each block that confirms in text.",
    structure: "code",
  },
  output: {
    name: "When it finds something",
    purpose: "Show a second real run, one with a problem in it, and what to do about it.",
    components: ["the command", "the output for a failing or slow case", "the line that fixes it"],
    copy_notes: "Real output from a real run, trimmed. It must differ from the output in the hero.",
    conversion_tip: "Mark one line: the one the reader should look at.",
    structure: "output",
  },
  pricing: {
    name: "Pricing",
    purpose: "Say what it costs.",
    components: ["plan or item name", "price and its unit", "what is included", "one action each"],
    copy_notes: "Real prices with their unit: per month, per class, per person. If pricing is by quote, say how a quote is made.",
    conversion_tip: "Mark one option as the usual choice only if it is.",
    structure: "pricing",
  },
  proof: {
    name: "Reviews",
    purpose: "Let other people vouch, in their own words.",
    components: ["a quotation", "name and context", "a link to the source"],
    copy_notes: "Real quotations only, each with a name and a source. If there are none yet, leave this section out.",
    conversion_tip: "One specific quotation does more than a row of stars.",
    structure: "quote",
  },
  assurance: {
    name: "Safety",
    purpose: "Answer the worry that stops people acting.",
    components: ["three or four plain statements", "where each one can be checked"],
    copy_notes: "State only what is true and checkable. No badge without the body that issued it.",
    conversion_tip: "Place it before the final action, not in the footer.",
    structure: "ruled",
  },
  visit: {
    name: "Find us",
    purpose: "Make it easy to turn up.",
    components: ["address, set large", "opening hours, a row per day or group of days", "phone as a link", "transport, parking and step-free access", "a link to a map"],
    copy_notes: "Exact address and hours. Say which door and where to park.",
    conversion_tip: "The address is text, the phone number is a link, and today's hours are marked.",
    structure: "visit",
  },
  faq: {
    name: "Questions",
    purpose: "Answer what people ask before they commit.",
    components: ["five to eight questions", "short answers"],
    copy_notes: "Questions customers have really asked, in their words.",
    conversion_tip: "The answer that removes the biggest doubt goes first.",
    structure: "faq",
  },
  form: {
    name: "Enquire",
    purpose: "Take the request with as few fields as will do.",
    components: ["labelled fields", "one submit", "what happens next and how soon"],
    copy_notes: "Labels above fields. Say who replies and when.",
    conversion_tip: "Ask only for what is needed to reply.",
    structure: "form",
  },
  index: {
    name: "Latest",
    purpose: "Show the most recent work, issues or episodes.",
    components: ["title", "date", "one line", "link"],
    copy_notes: "Real titles and dates, newest first.",
    conversion_tip: "The newest item is the largest.",
    structure: "ruled",
  },
  programme: {
    name: "Programme",
    purpose: "Say what happens and when.",
    components: ["time", "title", "who", "where"],
    copy_notes: "Real sessions with real times.",
    conversion_tip: "Let visitors filter by day.",
    structure: "table",
  },
  problem: {
    name: "Why this exists",
    purpose: "Name the problem in the visitor's words, then what changes.",
    components: ["the situation, in one or two sentences", "what is different here"],
    copy_notes: "Describe a situation the visitor recognises. No statistic without a source.",
    conversion_tip: "Keep it to one screen.",
    structure: "split",
  },
  cta: {
    name: "Final CTA",
    purpose: "Ask once more, plainly.",
    components: ["one line", "one action", "one reassurance"],
    copy_notes: "Repeat the hero's action in the same words.",
    conversion_tip: "No new information here.",
    structure: "band",
  },
  footer: {
    name: "Footer",
    purpose: "Close the page with the practical details.",
    components: ["contact details", "key links", "legal lines"],
    copy_notes: "Address, contact and legal names exactly as registered.",
    conversion_tip: "Repeat opening or support hours here if there are any.",
    structure: "footer",
  },
};

export interface HeroFormSeed {
  label: string;
  /** What the direction's signature move is applied to. */
  object: string;
  /** `{object}`, `{Object}`, `{scene}` and `{label}` are filled from the subject. */
  concept: string;
  components: string[];
  copy_notes: string;
  conversion_tip: string;
  /** A photograph belongs in this hero. */
  imagery: boolean;
}

export const HERO_FORMS: Record<HeroForm, HeroFormSeed> = {
  headline: {
    label: "Headline-led",
    object: "the headline",
    concept:
      "Type only. One short statement at display size that says what {label} offers in the brief's own words, one sentence under it and one action. No image: the headline is the picture.",
    components: ["one statement at display size", "one supporting sentence", "primary action", "one practical fact: hours, price from or area"],
    copy_notes: "Write the statement from the brief's own nouns. No tagline and no wordplay that hides what this is.",
    conversion_tip: "Put one practical fact directly under the button so the visitor can act without scrolling.",
    imagery: false,
  },
  photo: {
    label: "Photo-led",
    object: "the photograph",
    concept:
      "One photograph carries the hero: {scene}. The headline sits beside or under it, never across a busy part of it.",
    components: ["one photograph", "headline", "one sentence", "primary action"],
    copy_notes: "The headline says what the photograph cannot: what this is, where it is and what to do next.",
    conversion_tip: "Use the owner's photograph. A stock stand-in is a placeholder to replace before launch.",
    imagery: true,
  },
  product: {
    label: "Product-led",
    object: "the product screen",
    concept:
      "The real product is the hero: {object}, shown as one legible frame with a short headline and one action beside it.",
    components: ["one real capture, large enough to read", "headline", "one sentence", "primary action"],
    copy_notes: "Name the job the screen does. Do not describe the interface.",
    conversion_tip: "Capture the product with data you are allowed to show. Never mock numbers.",
    imagery: false,
  },
  demo: {
    label: "Demo-led",
    object: "the live demo",
    concept:
      "A working input is the hero: {object}. The visitor acts and sees a real result in place, before any sign-up.",
    components: ["headline", "one labelled input or choice", "submit", "the result, shown in place"],
    copy_notes: "Label the input with the task, not the feature. Mark sample output as sample.",
    conversion_tip: "Prefill a good example so the demo works on the first click.",
    imagery: false,
  },
  proof: {
    label: "Proof-led",
    object: "the quotation",
    concept:
      "One real, attributable piece of proof about {label} opens the page, set large, with the action under it. If there is none yet, use another variation; never write one.",
    components: ["one quotation, or one figure with its source", "name and context", "primary action"],
    copy_notes: "Quote exactly, with a name and a source the visitor can check.",
    conversion_tip: "Link the source.",
    imagery: false,
  },
  schedule: {
    label: "Timetable-led",
    object: "the timetable",
    concept:
      "{Object} is the hero: a real table directly under a one-line headline, with the action in each row.",
    components: ["one-line headline", "day selector", "rows: time, name, who, level or place", "action per row"],
    copy_notes: "Real entries only, in the words people use. If it changes weekly, say when it was last updated.",
    conversion_tip: "Today is selected by default and the next session is marked.",
    imagery: false,
  },
  menu: {
    label: "Menu-led",
    object: "the menu",
    concept:
      "{Object} is the hero, set like a printed card: headings, items, prices. One line above it says where and when.",
    components: ["name with one line of place and hours", "headings", "item, one line, price", "booking or ordering action"],
    copy_notes: "Items exactly as sold, with prices. Mark dietary information with a key.",
    conversion_tip: "Keep it as text so it reads on a phone and can be searched.",
    imagery: false,
  },
  code: {
    label: "Code-led",
    object: "the command and its output",
    concept:
      "{Object} is the hero: a copyable block with the real command and what it prints, beside one line that says what it does.",
    components: ["one-line statement", "copyable command", "its real output", "link to the docs"],
    copy_notes: "Commands that run exactly as written. Real output, trimmed, never invented.",
    conversion_tip: "The copy control confirms in text, and the block can be selected without it.",
    imagery: false,
  },
  catalogue: {
    label: "Product-grid-led",
    object: "the lead product",
    concept:
      "Products open the page: {object}, on a plain ground, under a single line of headline. The first product is larger than the rest.",
    components: ["one-line headline", "five products, or nine: photograph, name, price", "link to the full range"],
    copy_notes: "Product names and prices exactly as sold, with one fact under each.",
    conversion_tip: "Every product is one link and its price shows without hovering.",
    imagery: true,
  },
  form: {
    label: "Form-led",
    object: "the form",
    concept:
      "The ask is the hero: a short form to {object}, beside a headline that says what happens after it is sent.",
    components: ["headline", "two to four labelled fields", "submit", "who replies and how soon"],
    copy_notes: "Labels above fields. Say what happens next in one sentence.",
    conversion_tip: "Ask only for what is needed to reply.",
    imagery: false,
  },
  letter: {
    label: "Letter-led",
    object: "the opening note",
    concept:
      "A short first-person note opens the page: who is writing, what this is and why it exists, signed with a real name. No image above it.",
    components: ["three or four sentences in the first person", "a signature and a role", "primary action"],
    copy_notes: "Written by the real person, in their own words. No founding myth and no claim they cannot stand behind.",
    conversion_tip: "A real name under the note does more than any badge.",
    imagery: false,
  },
  index: {
    label: "Index-led",
    object: "the list",
    concept:
      "The work is the hero: {object}, each title a link and the newest one largest. One line above says whose it is.",
    components: ["one line of introduction", "a list of titles with dates", "link to the archive"],
    copy_notes: "Real titles and dates, newest first.",
    conversion_tip: "The first item is big enough to read as the headline.",
    imagery: false,
  },
};

/** Hero forms each direction carries well, best first. An empty list means no preference. */
export const DIRECTION_HEROES: Record<DesignDirectionId, HeroForm[]> = {
  editorial: ["headline", "index", "letter", "menu", "photo", "schedule"],
  kinetic: ["product", "demo", "headline", "catalogue"],
  product: ["product", "demo", "form", "catalogue", "headline", "photo"],
  poster: ["headline", "schedule", "menu", "catalogue", "form"],
  organic: ["photo", "letter", "headline", "schedule"],
  blueprint: ["product", "code", "schedule", "headline", "form"],
  cinematic: ["photo", "headline", "index"],
  atelier: ["photo", "catalogue", "letter", "menu", "schedule", "form"],
  ledger: ["headline", "schedule", "menu", "form", "product", "index"],
  signage: ["headline", "form", "schedule", "menu"],
  gallery: ["photo", "index", "catalogue", "headline"],
  playroom: ["catalogue", "product", "photo", "demo", "headline"],
  terminal: ["code", "demo", "headline", "product"],
  civic: ["headline", "form", "schedule", "product", "letter"],
  heritage: ["menu", "headline", "letter", "photo", "schedule", "index"],
  neutral: [],
};

export interface LayoutVariant {
  id: string;
  name: string;
  hero: HeroForm;
  /** Section kinds in order; "kind:Name" renames a section for this variant. */
  sections: string[];
  /** Goals this variant serves best. */
  goals?: LayoutGoal[];
  /** Why this order, for this kind of subject. */
  reason: string;
  /** Only for these subjects: listings need something to list. */
  only?: string[];
  /** Use the curated SaaS pattern from `layout-patterns.ts` unchanged. */
  classic?: true;
}

export const CLASSIC_SAAS_ID = "saas-hero-proof-cta";

const CLASSIC: LayoutVariant = {
  id: CLASSIC_SAAS_ID,
  name: "Hero, proof, features, CTA",
  hero: "product",
  sections: [],
  goals: ["signup", "demo"],
  reason: "The long-form software page: promise, proof, the problem, features in order of use, objections, one ask.",
  classic: true,
};

export const LAYOUT_VARIANTS: Record<Archetype, LayoutVariant[]> = {
  classes: [
    { id: "classes-timetable-first", name: "Timetable first", hero: "schedule", sections: ["nav", "hero", "offer", "people:Teachers", "pricing:Passes and prices", "visit", "faq", "cta", "footer"], goals: ["signup", "demo", "read"], reason: "People open a studio page to find a class that fits their week, so the timetable is the first thing on it." },
    { id: "classes-room-first", name: "The room first", hero: "photo", sections: ["nav", "hero", "schedule", "offer", "story:The studio", "people:Teachers", "visit", "cta", "footer"], reason: "A first-timer decides on feel: one honest photograph of a class, then the timetable straight after." },
    { id: "classes-first-visit", name: "First visit", hero: "headline", sections: ["nav", "hero", "offer:Your first class", "steps:What happens when you arrive", "schedule", "pricing:Passes and prices", "faq", "cta", "footer"], goals: ["waitlist", "purchase"], reason: "Built around the new-student decision: the offer, what a first visit is like, then the timetable." },
    { id: "classes-note", name: "A note from the teacher", hero: "letter", sections: ["nav", "hero", "schedule", "gallery:The room", "pricing:Passes and prices", "visit:Find us and book", "footer"], reason: "A small studio is one person's room; a short signed note opens, the timetable follows." },
  ],
  venue: [
    { id: "venue-menu-first", name: "Menu first", hero: "menu", sections: ["nav", "hero", "story:The kitchen", "gallery:The room", "visit:Find us and book", "footer"], goals: ["purchase", "read"], reason: "The menu is what people come for, so it opens the page as text with prices." },
    { id: "venue-room-first", name: "The room first", hero: "photo", sections: ["nav", "hero", "menu", "story:The kitchen", "visit:Find us and book", "footer"], goals: ["signup", "demo"], reason: "One photograph of the room in service sets the evening; the menu and how to book follow at once." },
    { id: "venue-card", name: "Printed card", hero: "headline", sections: ["nav", "hero", "visit:Hours and booking", "menu", "gallery:The room", "story:The kitchen", "footer"], reason: "Name, hours and a booking line set like a printed card, then the menu." },
    { id: "venue-note", name: "A note from the family", hero: "letter", sections: ["nav", "hero", "menu", "gallery:The room", "visit:Find us and book", "footer"], reason: "A family place is its people: a short signed note opens and the menu follows." },
  ],
  stay: [
    { id: "stay-place-first", name: "The place first", hero: "photo", sections: ["nav", "hero", "collections:Rooms", "gallery:The place", "story:Your hosts", "visit:Getting here", "faq", "cta", "footer"], reason: "Guests choose with their eyes: one photograph of the real place, then the rooms." },
    { id: "stay-dates-first", name: "Dates first", hero: "form", sections: ["nav", "hero", "collections:Rooms", "pricing:Rates", "gallery:The place", "visit:Getting here", "cta", "footer"], goals: ["purchase", "signup"], reason: "Most guests arrive with dates in mind, so checking them is the first thing they can do." },
    { id: "stay-quiet", name: "A quiet welcome", hero: "headline", sections: ["nav", "hero", "gallery:The place", "collections:Rooms", "story:Your hosts", "visit:Getting here", "cta", "footer"], reason: "One line of welcome, then the place shown at length before any ask." },
    { id: "stay-hosts", name: "A note from the hosts", hero: "letter", sections: ["nav", "hero", "gallery:The place", "collections:Rooms", "pricing:Rates", "visit:Getting here", "cta", "footer"], reason: "People stay with people: a short note from the hosts opens, then the place and the rooms." },
  ],
  trade: [
    { id: "trade-quote-first", name: "Quote first", hero: "form", sections: ["nav", "hero", "services", "steps:How a job runs", "assurance:Licences and guarantees", "visit:Area we cover", "faq", "footer"], goals: ["signup", "demo", "purchase", "contact"], reason: "Someone with a job to be done wants a price: the quote form is the hero and everything after it removes a doubt." },
    { id: "trade-sign", name: "The sign on the van", hero: "headline", sections: ["nav", "hero", "menu:Typical prices", "gallery:Recent jobs", "steps:How a job runs", "assurance:Licences and guarantees", "visit:Area we cover", "footer"], reason: "Like the side of the van: the job, the area and the number, as large as they will go." },
    { id: "trade-jobs-first", name: "Recent jobs first", hero: "photo", sections: ["nav", "hero", "gallery:Recent jobs", "services", "steps:How a job runs", "form:Get a quote", "footer"], goals: ["read"], reason: "Finished work is the best evidence: a real job opens the page and the quote form closes it." },
    { id: "trade-price-list", name: "Prices first", hero: "menu", sections: ["nav", "hero", "steps:How a job runs", "gallery:Recent jobs", "assurance:Licences and guarantees", "visit:Area we cover", "form:Ask for a price", "footer"], reason: "Typical prices in the open answer the question everyone asks first; the rest shows the work is sound." },
  ],
  clinic: [
    { id: "clinic-plain-first", name: "Plain answers first", hero: "headline", sections: ["nav", "hero", "services:Treatments", "people:Who you will see", "steps:Your first appointment", "pricing:Fees", "visit", "faq", "cta", "footer"], reason: "A nervous visitor wants plain answers in order: what you treat, who they will see, what happens, what it costs." },
    { id: "clinic-book-first", name: "Booking first", hero: "form", sections: ["nav", "hero", "services:Treatments", "people:Who you will see", "pricing:Fees", "assurance:Registration and standards", "visit", "footer"], goals: ["signup", "purchase", "demo", "contact"], reason: "For returning and referred patients the job is to book, so the request form is the hero." },
    { id: "clinic-people-first", name: "The people first", hero: "photo", sections: ["nav", "hero", "people:Who you will see", "services:Treatments", "steps:Your first appointment", "visit", "faq", "cta", "footer"], reason: "Care is personal: the real room and the real practitioner open the page." },
    { id: "clinic-note", name: "A note from the practitioner", hero: "letter", sections: ["nav", "hero", "services:Treatments", "steps:Your first appointment", "pricing:Fees", "assurance:Registration and standards", "visit", "cta", "footer"], reason: "A short signed note from the person who will see you, then plain answers." },
  ],
  salon: [
    { id: "salon-work-first", name: "The work first", hero: "photo", sections: ["nav", "hero", "menu:Services and prices", "gallery:Recent work", "people:The team", "visit:Find us and book", "footer"], reason: "People choose a salon by the work: one real result opens, the price list follows." },
    { id: "salon-price-list", name: "Price list first", hero: "menu", sections: ["nav", "hero", "gallery:Recent work", "people:The team", "visit:Find us and book", "footer"], goals: ["purchase", "signup"], reason: "Regulars and comparers want the price list, so it is the hero, set like a printed card." },
    { id: "salon-quiet", name: "A quiet welcome", hero: "headline", sections: ["nav", "hero", "gallery:Recent work", "menu:Services and prices", "story", "visit:Find us and book", "footer"], reason: "One line, then the work at length before any ask." },
    { id: "salon-book-first", name: "Booking first", hero: "form", sections: ["nav", "hero", "menu:Services and prices", "people:The team", "gallery:Recent work", "visit:Find us and book", "footer"], reason: "For someone who has already decided, a treatment and a time come first." },
  ],
  professional: [
    { id: "practice-statement", name: "Plain statement", hero: "headline", sections: ["nav", "hero", "services:What we do", "people:Who you will work with", "steps:How we work", "pricing:Fees", "faq", "form:Arrange a consultation", "footer"], reason: "A client wants to know what you handle, who handles it and what it costs, in that order." },
    { id: "practice-note", name: "A note from the partner", hero: "letter", sections: ["nav", "hero", "services:What we do", "people:Who you will work with", "pricing:Fees", "assurance:Regulation", "cta", "footer"], goals: ["read"], reason: "Advice is bought from a person: a short signed note opens and the detail follows." },
    { id: "practice-enquiry", name: "Enquiry first", hero: "form", sections: ["nav", "hero", "services:What we do", "people:Who you will work with", "pricing:Fees", "assurance:Regulation", "faq", "footer"], goals: ["demo", "signup", "contact"], reason: "For someone ready to talk, the first conversation is one short form away." },
    { id: "practice-listings", name: "Listings first", hero: "catalogue", sections: ["nav", "hero", "services:What we do", "people:Who you will work with", "form:Arrange a valuation", "footer"], goals: ["purchase"], only: ["estate-agent"], reason: "When the stock is the draw, real listings with prices open the page." },
    { id: "practice-fees", name: "Fees first", hero: "menu", sections: ["nav", "hero", "steps:How we work", "people:Who you will work with", "assurance:Regulation", "faq", "form:Arrange a consultation", "footer"], reason: "The question people are shy of asking is what it costs: a plain fee list answers it before anything else." },
  ],
  shop: [
    { id: "shop-products-first", name: "Products first", hero: "catalogue", sections: ["nav", "hero", "collections:Ways to shop", "assurance:Materials and safety", "story:Who makes them", "assurance:Delivery and returns", "cta", "footer"], goals: ["purchase", "signup"], reason: "A shopper wants to see things with prices: real products are above the fold and the reassurance follows." },
    { id: "shop-one-photo", name: "One photograph", hero: "photo", sections: ["nav", "hero", "catalogue:The range", "collections:Ways to shop", "story:Who makes them", "assurance:Delivery and returns", "faq", "cta", "footer"], reason: "One photograph of the product in real use sets the tone; the range follows straight after." },
    { id: "shop-guide", name: "Gift guide", hero: "headline", sections: ["nav", "hero", "collections:Ways to shop", "catalogue:The range", "assurance:Materials and safety", "assurance:Delivery and returns", "cta", "footer"], goals: ["read"], reason: "For buyers who are choosing for someone else: a line of guidance, then ways into the range." },
    { id: "shop-maker-note", name: "A note from the maker", hero: "letter", sections: ["nav", "hero", "catalogue:The range", "gallery:In the workshop", "assurance:Delivery and returns", "cta", "footer"], reason: "Small-batch goods are bought from a person: a signed note opens and the range follows." },
  ],
  consumer_app: [
    { id: "app-screen-first", name: "The screen first", hero: "product", sections: ["nav", "hero", "features:What you can do", "showcase:The app", "assurance:Safety and privacy", "pricing", "faq", "cta", "footer"], goals: ["signup", "purchase"], reason: "People judge an app by its first screen, so the real one is the hero." },
    { id: "app-plain-answer", name: "A plain answer", hero: "headline", sections: ["nav", "hero", "showcase:The app", "assurance:Safety and privacy", "steps:Getting started", "faq", "cta", "footer"], reason: "For newcomers the first job is to say what this is in plain words; the app itself comes second." },
    { id: "app-try-it", name: "Try it here", hero: "demo", sections: ["nav", "hero", "features:What you can do", "assurance:Safety and privacy", "pricing", "cta", "footer"], goals: ["demo"], reason: "Letting someone do one real thing in the page says more than a description." },
    { id: "app-early-access", name: "Early access", hero: "form", sections: ["nav", "hero", "showcase:The app", "features:What you can do", "faq", "footer"], goals: ["waitlist"], reason: "Before launch there is one ask: a single field, with the app shown underneath it." },
  ],
  saas: [
    { id: "saas-product-stage", name: "Product on stage", hero: "product", sections: ["nav", "hero", "problem", "features", "showcase", "pricing", "faq", "cta", "footer"], goals: ["signup", "purchase"], reason: "Buyers want to see the thing: one real screen, the problem it answers, then what it does in order of use." },
    CLASSIC,
    { id: "saas-statement", name: "Statement", hero: "headline", sections: ["nav", "hero", "showcase", "features", "steps:Getting set up", "pricing", "faq", "cta", "footer"], goals: ["read"], reason: "A confident line of type first, then the product at full width." },
    { id: "saas-try-it", name: "Try it here", hero: "demo", sections: ["nav", "hero", "features", "showcase", "pricing", "cta", "footer"], goals: ["demo", "waitlist"], reason: "One real task done in the page is the strongest claim the product can make." },
  ],
  sales_b2b: [
    { id: "ops-screen-first", name: "The screen first", hero: "product", sections: ["nav", "hero", "problem:Where it goes wrong today", "features:What you can see", "showcase:One real screen", "assurance:Data, security and rollout", "form:Book a demo", "footer"], goals: ["demo", "signup"], reason: "An operations buyer wants the screen that answers their question, then how it gets its data, then a demo." },
    { id: "ops-demo-first", name: "Demo request first", hero: "form", sections: ["nav", "hero", "showcase:One real screen", "features:What you can see", "steps:Rollout", "assurance:Data, security and rollout", "faq", "footer"], goals: ["demo"], reason: "When the visitor already knows the category, the demo request is the first thing they can do." },
    { id: "ops-statement", name: "Statement", hero: "headline", sections: ["nav", "hero", "showcase:One real screen", "features:What you can see", "assurance:Data, security and rollout", "form:Book a demo", "footer"], goals: ["read"], reason: "One plain operational claim, then the evidence at full width." },
    CLASSIC,
  ],
  devtool: [
    { id: "devtool-code-first", name: "Code first", hero: "code", sections: ["nav", "hero", "code", "output", "features", "pricing", "faq", "cta", "footer"], goals: ["signup", "read"], reason: "Developers trust what they can run: the command and its output open the page and the quick start follows." },
    CLASSIC,
    { id: "devtool-statement", name: "Statement", hero: "headline", sections: ["nav", "hero", "code", "steps:How it fits your pipeline", "output", "features", "pricing", "cta", "footer"], goals: ["purchase"], reason: "One exact sentence about what it does, then the quick start." },
    { id: "devtool-try-it", name: "Try it here", hero: "demo", sections: ["nav", "hero", "code", "output", "features", "faq", "cta", "footer"], goals: ["demo", "waitlist"], reason: "A real call the visitor can run in the page, then how to install it." },
  ],
  editorial: [
    { id: "editorial-latest-first", name: "Latest first", hero: "index", sections: ["nav", "hero", "story:What this is", "people:Who makes it", "form:Subscribe", "footer"], goals: ["read", "signup"], reason: "The work sells the subscription, so the latest pieces are the hero." },
    { id: "editorial-statement", name: "Statement", hero: "headline", sections: ["nav", "hero", "index", "story:What this is", "pricing:Subscriptions", "form:Subscribe", "footer"], goals: ["purchase"], reason: "One line on what it is and who it is for, then proof in the form of recent pieces." },
    { id: "editorial-note", name: "A note from the editor", hero: "letter", sections: ["nav", "hero", "index", "form:Subscribe", "footer"], goals: ["waitlist"], reason: "A signed note sets the voice before the reader meets the archive." },
    { id: "editorial-cover", name: "The cover", hero: "photo", sections: ["nav", "hero", "index", "story:What this is", "form:Subscribe", "footer"], reason: "A cover or a portrait opens, the way the thing looks on a shelf." },
  ],
  portfolio: [
    { id: "portfolio-work-first", name: "Work first", hero: "photo", sections: ["nav", "hero", "gallery:Selected work", "story:About", "services:What I take on", "form:Get in touch", "footer"], reason: "The work is the argument: one project opens at full size and the rest follow." },
    { id: "portfolio-index", name: "Index", hero: "index", sections: ["nav", "hero", "gallery:Selected work", "story:About", "cta", "footer"], goals: ["read"], reason: "A plain list of projects is fast to scan for a client who knows what they need." },
    { id: "portfolio-statement", name: "Statement", hero: "headline", sections: ["nav", "hero", "gallery:Selected work", "services:What I take on", "story:About", "cta", "footer"], goals: ["demo", "signup"], reason: "One line on what you do and for whom, then the work." },
    { id: "portfolio-note", name: "A short introduction", hero: "letter", sections: ["nav", "hero", "gallery:Selected work", "services:What I take on", "form:Get in touch", "footer"], reason: "A few signed sentences in the maker's own voice, then the work." },
  ],
  event: [
    { id: "event-poster", name: "Poster", hero: "headline", sections: ["nav", "hero", "programme", "people:Line-up", "pricing:Tickets", "visit:Venue and travel", "faq", "cta", "footer"], goals: ["purchase", "signup"], reason: "An event is a date and a place: both set as large as a poster, then who is on." },
    { id: "event-programme-first", name: "Programme first", hero: "schedule", sections: ["nav", "hero", "people:Line-up", "pricing:Tickets", "visit:Venue and travel", "cta", "footer"], goals: ["read"], reason: "For people deciding whether it is worth the day, the programme is the hero." },
    { id: "event-photo", name: "Last time", hero: "photo", sections: ["nav", "hero", "story:What it is", "programme", "pricing:Tickets", "visit:Venue and travel", "faq", "cta", "footer"], reason: "A photograph from a past edition shows what being there is like." },
    { id: "event-host-note", name: "A note from the hosts", hero: "letter", sections: ["nav", "hero", "programme", "visit:Venue and travel", "faq", "form:Tell us you are coming", "footer"], reason: "An invitation reads best in the hosts' own words; the day and the place follow." },
  ],
  cause: [
    { id: "cause-plain-ask", name: "A plain ask", hero: "headline", sections: ["nav", "hero", "story:What we do", "assurance:Where the money goes", "steps:Ways to help", "people:Who runs it", "cta", "footer"], goals: ["purchase", "signup"], reason: "Say what is needed and what it does, then show where the money goes." },
    { id: "cause-one-story", name: "One story", hero: "photo", sections: ["nav", "hero", "story:One story", "assurance:Where the money goes", "steps:Ways to help", "cta", "footer"], goals: ["read"], reason: "One named person or place makes the work concrete before any ask." },
    { id: "cause-meetings", name: "When we meet", hero: "schedule", sections: ["nav", "hero", "story:What we do", "people:Who runs it", "visit", "cta", "footer"], reason: "For a group people join in person, the next meeting is the most useful thing on the page." },
    { id: "cause-note", name: "A note from the organiser", hero: "letter", sections: ["nav", "hero", "assurance:Where the money goes", "index:Recent work", "cta", "footer"], goals: ["waitlist"], reason: "A signed note from the person who runs it, then the evidence." },
  ],
  group: [
    { id: "group-next-meeting", name: "The next meeting", hero: "schedule", sections: ["nav", "hero", "steps:Your first evening", "people:Who leads it", "gallery:Us", "pricing:What it costs", "visit:Where we meet", "footer"], goals: ["signup", "visit"], reason: "Someone thinking of joining needs one thing first: when and where to turn up." },
    { id: "group-invitation", name: "An invitation", hero: "letter", sections: ["nav", "hero", "schedule:When and where", "gallery:Us", "steps:Your first evening", "faq", "footer"], goals: ["contact", "read"], reason: "A few signed lines from the person who will meet them at the door, then the date." },
    { id: "group-in-the-room", name: "In the room", hero: "photo", sections: ["nav", "hero", "schedule:When and where", "steps:Your first evening", "index:What is coming up", "pricing:What it costs", "faq", "footer"], reason: "One photograph of the members together shows a newcomer who they would be sitting next to." },
    { id: "group-come-along", name: "Come along", hero: "headline", sections: ["nav", "hero", "schedule:When and where", "story:Who we are", "gallery:Us", "visit:Where we meet", "form:Say you are coming", "footer"], goals: ["waitlist", "demo", "purchase"], reason: "The day, the time and the place set as large as a poster on a noticeboard." },
  ],
  place: [
    { id: "place-on-now", name: "On now", hero: "photo", sections: ["nav", "hero", "index:What is on", "menu:Prices", "gallery:Inside", "visit:Opening times and getting here", "faq", "footer"], goals: ["read", "signup"], reason: "People go to see something: one picture of it opens, then the dates, the price and the way there." },
    { id: "place-open-today", name: "Open today", hero: "schedule", sections: ["nav", "hero", "gallery:Inside", "menu:Prices", "steps:Your visit", "visit:Getting here", "footer"], goals: ["visit", "contact"], reason: "The most common question is whether it is open, so the times are the hero." },
    { id: "place-prices", name: "Prices first", hero: "menu", sections: ["nav", "hero", "gallery:Inside", "assurance:Before you come", "visit:Opening times and getting here", "faq", "footer"], goals: ["purchase"], reason: "What it costs, by person or by session, is the first thing on the page; what it looks like is next." },
    { id: "place-sign", name: "The sign outside", hero: "headline", sections: ["nav", "hero", "visit:Opening times and getting here", "menu:Prices", "story:The place", "gallery:Inside", "footer"], goals: ["demo", "waitlist"], reason: "Name, hours and price as plain as the board outside the door, then the inside." },
  ],
  education: [
    { id: "learn-course-first", name: "The course first", hero: "headline", sections: ["nav", "hero", "features:What you will learn", "programme:Dates and format", "people:Who teaches", "pricing:Fees", "faq", "form:Apply", "footer"], reason: "A learner asks what they will be able to do, when it runs, who teaches and what it costs." },
    { id: "learn-visit", name: "A day here", hero: "photo", sections: ["nav", "hero", "story:A day here", "people:Who teaches", "programme:Dates and format", "pricing:Fees", "visit", "cta", "footer"], goals: ["demo", "read"], reason: "For a place you attend, one photograph of real learners at work opens the page." },
    { id: "learn-apply", name: "Apply first", hero: "form", sections: ["nav", "hero", "features:What you will learn", "people:Who teaches", "pricing:Fees", "faq", "footer"], goals: ["signup", "waitlist", "purchase"], reason: "When places are limited, applying is the first thing a visitor can do." },
    { id: "learn-timetable", name: "Timetable first", hero: "schedule", sections: ["nav", "hero", "features:What you will learn", "people:Who teaches", "pricing:Fees", "visit", "cta", "footer"], reason: "Whether the times work decides it for most learners, so the timetable opens the page." },
  ],
  general: [
    { id: "plain-landing", name: "Plain landing", hero: "headline", sections: ["nav", "hero", "services:What you get", "story:Who is behind it", "faq", "form:Get in touch", "footer"], reason: "With no subject recognised, the page says what it is, what you get and what to do next, and nothing else." },
    { id: "plain-photo", name: "One photograph", hero: "photo", sections: ["nav", "hero", "services:What you get", "story:Who is behind it", "faq", "cta", "footer"], reason: "One photograph of the real thing, then what you get." },
    { id: "plain-form", name: "Ask first", hero: "form", sections: ["nav", "hero", "story:What it is", "services:What you get", "faq", "footer"], goals: ["demo", "waitlist"], reason: "When the only job is to collect a request, the form is the hero." },
    { id: "plain-prices", name: "Prices and a way to reach you", hero: "menu", sections: ["nav", "hero", "steps:How it works", "people:Who you will deal with", "faq", "form:Get in touch", "footer"], goals: ["contact", "purchase"], reason: "When little is known, the two things every visitor wants are what it costs and who to call, so those open the page." },
    { id: "plain-people", name: "The people first", hero: "letter", sections: ["nav", "hero", "people:Who you will deal with", "services:What you get", "visit:Find us", "footer"], goals: ["visit", "contact"], reason: "A small business is its people: a short signed note opens, then who they are and where to find them." },
  ],
};

export const LANDING_CHECKLIST = [
  "The hero object is real: it uses content the owner supplied, not placeholder data.",
  "There is one primary action and it is worded the same everywhere it appears.",
  "Every price, time, name and claim on the page came from the owner.",
  "A section with no real content yet is left out, not filled.",
  "At 390px wide nothing scrolls sideways and body lines stay under 75 characters.",
];

export const VARIANT_BY_ID = new Map<string, { archetype: Archetype; variant: LayoutVariant }>(
  (Object.entries(LAYOUT_VARIANTS) as [Archetype, LayoutVariant[]][]).flatMap(([archetype, variants]) =>
    variants.filter((variant) => !variant.classic).map((variant) => [variant.id, { archetype, variant }] as const),
  ),
);
