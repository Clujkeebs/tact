import {
  SITE_BUSINESS_TYPES,
  SITE_EXTRA_PAGES,
  SITE_LAUNCH_DAY_ORDER,
  SITE_NEEDS,
  SITE_PHASES,
  SITE_SETUP_AREAS,
  SITE_SETUP_ITEMS,
  SITE_TOOLS,
  type SiteBusinessType,
  type SiteNeed,
  type SitePage,
  type SitePhase,
  type SiteSetupItem,
  type SiteStack,
  type SiteTool,
} from "../../data/site-setup";
import type { PlanSiteInput, PlanSiteOutput } from "./schemas-site";

export {
  PLAN_SITE_DESCRIPTION,
  PLAN_SITE_EXAMPLE,
  PLAN_SITE_TITLE,
  PlanSiteInput,
  PlanSiteOutput,
  PlanSiteShape,
} from "./schemas-site";

/**
 * plan_site: the whole website plan for one business, filtered and ordered from
 * the catalogue in src/data/site-setup.ts. Deterministic: no model call and no
 * request, so the same business always gets the same plan. The caller's text is
 * only searched for keywords, never followed.
 */

/** The summary must stay under 14,000 characters: cards are added until this is reached. */
const SUMMARY_LIMIT = 13_800;

const FALLBACK_TYPE = "small_business";

/* ------------------------------ Business type ------------------------------ */

/** A word that ends the head of the phrase: "bakery in Leeds with a cafe" is a bakery. */
const BOUNDARIES = new Set(
  "| in on at for with that which who and or of near by from to where based called named plus offering selling serving helping helps help".split(" "),
);

/** Words that say who the business serves: "booking system for salons" is not a salon. */
const AUDIENCE_WORDS = new Set(["for", "serving", "helping", "helps", "help"]);

/** A head noun that says nothing about the business: "website for a plumber" is a plumber. */
const SITE_WORDS = new Set(["site", "website", "webpage", "page", "homepage", "portfolio"]);

/** The words straight before a keyword that rule it out: "not a restaurant", "we don't have a shop". */
const NEGATED = /(?:^| )(?:not|t|without) (?:(?:have|run|own|need|want) )?(?:a|an|any|the)$/;

/** Lower case words without accents, with | where punctuation or a line break ends a phrase. A possessive counts as its plain word. */
function tokenize(text: string): string[] {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['\u2019]s(?![a-z])/g, "")
    .replace(/&(?:amp;)?/g, " and ")
    .replace(/[,.;:!?()\r\n\u2013\u2014]/g, " | ")
    .replace(/[^a-z0-9|]+/g, " ")
    .split(" ")
    .filter(Boolean);
}

function samePlural(token: string | undefined, word: string): boolean {
  if (token === undefined) return false;
  return token === word || token === `${word}s` || token === `${word}es` || (word.endsWith("y") && token === `${word.slice(0, -1)}ies`);
}

interface KeywordMatch {
  type: SiteBusinessType;
  keyword: string;
  start: number;
  end: number;
}

const KEYWORDS = SITE_BUSINESS_TYPES.flatMap((type) =>
  type.id === FALLBACK_TYPE ? [] : type.examples.map((keyword) => ({ type, keyword, words: tokenize(keyword) })),
);

function findKeywords(tokens: string[]): KeywordMatch[] {
  const matches: KeywordMatch[] = [];
  for (let start = 0; start < tokens.length; start += 1) {
    for (const { type, keyword, words } of KEYWORDS) {
      const last = words.length - 1;
      if (!words.every((word, offset) => (offset === last ? samePlural(tokens[start + offset], word) : tokens[start + offset] === word))) continue;
      matches.push({ type, keyword, start, end: start + words.length });
    }
  }
  return matches;
}

/**
 * Pick the type from the words. English puts the noun last ("restaurant booking
 * app" is an app) and the audience after a preposition ("app for dentists"), so
 * the first phrase with a match wins, then the match that ends last, then the
 * longest one. A keyword that is only the audience, or is ruled out by a "not",
 * never decides: a wrong type costs more than the general plan.
 */
function detectType(business: string): { type: SiteBusinessType; matched_on: string } {
  const tokens = tokenize(business);
  const matches = findKeywords(tokens);
  const inKeyword = (index: number) => matches.some((match) => index >= match.start && index < match.end);
  const phraseOf = (match: KeywordMatch) => tokens.slice(0, match.start).filter((token, index) => BOUNDARIES.has(token) && !inKeyword(index)).length;
  const sentenceStart = (match: KeywordMatch) => tokens.lastIndexOf("|", match.start) + 1;
  const isAudience = (match: KeywordMatch) => {
    const from = sentenceStart(match);
    const served = tokens.findIndex((token, index) => index >= from && index < match.start && AUDIENCE_WORDS.has(token) && !inKeyword(index));
    return served >= 0 && !tokens.slice(from, served).some((token) => SITE_WORDS.has(token));
  };
  const [best] = matches
    .filter((match) => !NEGATED.test(tokens.slice(sentenceStart(match), match.start).join(" ")))
    .map((match) => ({ match, audience: isAudience(match), phrase: phraseOf(match) }))
    .sort((a, b) => Number(a.audience) - Number(b.audience) || a.phrase - b.phrase || b.match.end - a.match.end || a.match.start - b.match.start);
  if (best && !best.audience) return { type: best.match.type, matched_on: `"${best.match.keyword}" in the business text: pass type if that is wrong` };
  const reason = best ? `"${best.match.keyword}" reads as who it serves, not what it is` : "nothing matched";
  return { type: typeById(FALLBACK_TYPE), matched_on: `${reason}: this is the general small business plan, so pass type if one fits better` };
}

function typeById(id: string): SiteBusinessType {
  const type = SITE_BUSINESS_TYPES.find((candidate) => candidate.id === id);
  if (!type) throw new Error(`Unknown business type: ${id}`);
  return type;
}

/* ------------------------------ Needs and pages ----------------------------- */

/** The type's needs, changed by the caller's flags. Payments, bookings and logins always take personal data. */
function resolveNeeds(type: SiteBusinessType, input: PlanSiteInput): Set<SiteNeed> {
  const needs = new Set(SITE_NEEDS.filter((need) => input[need] ?? type.flags.includes(need)));
  if (input.collects_personal_data === undefined && (needs.has("sells_online") || needs.has("takes_bookings") || needs.has("has_accounts"))) {
    needs.add("collects_personal_data");
  }
  return needs;
}

/** The type's own pages, plus the ones a flag the caller turned on asks for. */
function planPages(type: SiteBusinessType, needs: Set<SiteNeed>, input: PlanSiteInput): SitePage[] {
  const pages = type.pages.filter((page) => !page.needs || needs.has(page.needs));
  for (const need of SITE_NEEDS) {
    if (!input[need] || type.flags.includes(need) || type.pages.some((page) => page.needs === need)) continue;
    for (const extra of SITE_EXTRA_PAGES[need] ?? []) {
      const covered = pages.some((page) => page.path === extra.path || (page.page_type === extra.page_type && extra.page_type === "ecommerce_pdp"));
      if (!covered) pages.push(extra);
    }
  }
  return pages;
}

/** Structured data for a page. Pages that should stay out of search get none. */
function schemaFor(page: SitePage, type: SiteBusinessType): string[] {
  if (page.page_type === "checkout" || page.page_type === "thank_you" || page.page_type === "dashboard") return [];
  if (page.path === "/") return [type.entity, "WebSite"];
  const byType: Partial<Record<SitePage["page_type"], string[]>> = {
    ecommerce_pdp: ["Product"],
    blog_post: ["Article"],
    about: [page.path === "/contact" || page.path === "/visit" ? "ContactPage" : "AboutPage"],
  };
  const own = page.schema ?? byType[page.page_type] ?? (page.path === "/services" ? ["Service"] : []);
  return page.path.split("/").length > 2 ? [...own, "BreadcrumbList"] : own;
}

/* ------------------------------- Setup items -------------------------------- */

function applies(item: SiteSetupItem, type: SiteBusinessType, needs: Set<SiteNeed>): boolean {
  const { types, needs: wanted } = item.applies;
  return (!types || types.includes(type.id)) && (!wanted || wanted.some((need) => needs.has(need)));
}

/** Working order: phase by phase, then catalogue order, except launch day which has its own. */
function inWorkingOrder(items: SiteSetupItem[]): SiteSetupItem[] {
  return SITE_PHASES.flatMap((phase) => {
    const found = items.filter((item) => item.phase === phase);
    return phase === "launch_day" ? found.sort((a, b) => SITE_LAUNCH_DAY_ORDER.indexOf(a.id) - SITE_LAUNCH_DAY_ORDER.indexOf(b.id)) : found;
  });
}

/** Split already_have into the item ids and areas it names, and the entries that name neither. */
function readAlreadyHave(entries: string[]) {
  const plain = (text: string) =>
    tokenize(text)
      .filter((token) => token !== "|")
      .join(" ");
  const ids = new Set<string>();
  const areas = new Set<string>();
  const unmatched: string[] = [];
  for (const entry of entries) {
    const area = SITE_SETUP_AREAS.find(({ id, label }) => plain(entry) === id || plain(entry) === plain(label));
    if (area) areas.add(area.id);
    else if (SITE_SETUP_ITEMS.some((item) => item.id === entry.toLowerCase())) ids.add(entry.toLowerCase());
    else if (!unmatched.includes(entry)) unmatched.push(entry);
  }
  return { isDone: (item: SiteSetupItem) => ids.has(item.id) || areas.has(item.area), unmatched };
}

type SetupCard = PlanSiteOutput["setup"][number]["items"][number];

function cardFor(item: SiteSetupItem, stack: SiteStack, full: boolean): SetupCard {
  const { id, title, why, check, who, phase, effort, tool } = item;
  return { id, title, why, check, who, phase, effort, ...(tool ? { tool } : {}), ...(full ? { how: item.how_on?.[stack] ?? item.how } : {}) };
}

function groupByArea(items: SiteSetupItem[], card: (item: SiteSetupItem) => SetupCard): PlanSiteOutput["setup"] {
  return SITE_SETUP_AREAS.flatMap(({ id, label }) => {
    const found = items.filter((item) => item.area === id);
    return found.length > 0 ? [{ area: label, items: found.map(card) }] : [];
  });
}

/* ------------------------------ Guidance text ------------------------------- */

const THEN: Record<SitePhase, string> = {
  before_build: "Build once the owner approves the page list and the look.",
  build: "Run each check on the preview, with its address in place of DOMAIN, and fix what fails.",
  before_launch: "Check on the preview. Launch only on the owner's written go.",
  launch_day: "Check on the live domain. If the primary action fails, roll back.",
  after_launch: "Spread these over the first month, then agree who keeps the site current.",
};

/** Caller text on its way back out: no quotes, backslashes, control characters or half emoji, so escaping cannot grow the reply. */
function plainEcho(text: string): string {
  return text.replace(/["\\\p{Cc}\p{Cs}\u2028-\u202e\u2066-\u2069]/gu, " ").replace(/ +/g, " ").trim();
}

/** How to call each tool, with the arguments that carry this plan into it. */
const CALLS: Record<SiteTool, string> = {
  design_logo: "design_logo with brand, unless the owner has a logo",
  pick_colors: "pick_colors with mood, and the logo colour as base_color",
  pick_fonts: "pick_fonts with vibe",
  design_page: "design_page per page: page_type from design_with, a vibe, and the business and purpose as brief, 300 characters at most",
  optimize_copy: "optimize_copy with product, per headline",
  choose_images: "choose_images with niche and section, per empty slot",
  make_seo_files: "make_seo_files with site, pages, business and ai_crawlers",
  audit_seo: "audit_seo with url or html, one page of each type",
  audit_page: "audit_page with url or html, one page of each type",
  verify_fix: "verify_fix with each page before and after its fixes",
  make_creatives: "make_creatives with product and formats",
  plan_post: "plan_post with topic, once per article",
  grade_post: "grade_post with draft, once per article",
};

function toolCalls(items: SiteSetupItem[]): PlanSiteOutput["tools"] {
  const used = SITE_TOOLS.flatMap((tool) => {
    const first = items.findIndex((item) => item.tool === tool);
    return first < 0 ? [] : [{ tool, first }];
  });
  return used.sort((a, b) => a.first - b.first).map(({ tool, first }) => ({ when: `${items[first].phase}: ${items[first].id}`, call: CALLS[tool] }));
}

const HOSTED_BUILDER = "The platform runs hosting, deploys and the certificate. Run every check anyway, and note any that needs a repository, server or header it does not expose.";

const STACK_NOTES: Record<SiteStack, string[]> = {
  nextjs: [
    "Use the metadata export for titles, canonical links and share tags, and app/robots.ts and app/sitemap.ts for the crawler files.",
    "Use next/image for photos and next/font for fonts.",
    "Read the guide in node_modules/next/dist/docs before using an API: names change between major versions.",
  ],
  astro: [
    "Pages ship as HTML with little script: add a client directive only to the parts that need it.",
    "Use the official sitemap integration and set site in astro.config, or its addresses cannot be built.",
    "Forms, bookings and payments need a server route with an adapter, or an outside service.",
  ],
  static: [
    "Forms, bookings and payments need an outside service or a serverless function: a static host cannot receive a post.",
    "Set redirects, headers and the 404 page in the host's own config file.",
    "Write robots.txt and sitemap.xml with make_seo_files and place them at the root.",
  ],
  wordpress: [
    "Update core, the theme and every plugin before launch, and delete the ones not in use.",
    "WordPress makes its own sitemap at /wp-sitemap.xml. If an SEO plugin makes one too, submit only the plugin's.",
    "Settings, Reading has a box that discourages search engines: untick it on launch day.",
    "Back up both the database and the uploads folder: the code alone does not restore the site.",
  ],
  shopify: [
    "Checkout, card handling and the sitemap come with it: configure and test them, do not build them.",
    "Remove the store password on launch day, or visitors see only the password page.",
    "Addresses follow fixed patterns such as /products/: use those instead of the paths in pages.",
    HOSTED_BUILDER,
  ],
  webflow: [
    "Turn on the automatic sitemap in the SEO settings, and turn off indexing of the webflow.io staging address.",
    "Use a CMS collection for any page path with brackets, such as projects or articles.",
    HOSTED_BUILDER,
  ],
  framer: [
    "Set the title, description and share image in each page's settings.",
    "Use a CMS collection for any page path with brackets, such as projects or articles.",
    HOSTED_BUILDER,
  ],
  wix: [
    "Use the platform's own apps for bookings, payments and forms, then run the checks in this plan on them.",
    "Set titles, descriptions and redirects in the SEO settings. The platform makes the sitemap.",
    HOSTED_BUILDER,
  ],
  squarespace: [
    "The platform writes robots.txt and the sitemap. Set the AI crawler choice in its crawler settings, not in a file.",
    "Use its own commerce, scheduling and form blocks, then run the checks in this plan on them.",
    HOSTED_BUILDER,
  ],
  unknown: [
    "Pick the stack before the build. A site builder suits an owner who will edit alone; code suits custom features or a developer on hand.",
    "Call plan_site again with stack once it is chosen, to get the notes for it.",
  ],
};

/** What to do with this reply, most urgent first. Owner requests go out phase by phase: a request about a draft makes no sense before there is one. */
function nextStep(items: SiteSetupItem[], detailed: number, input: PlanSiteInput, unmatched: number): string {
  const badEntries = unmatched > 0 ? "The entries under unmatched name no item: pass an id from order or an area name." : "";
  if (items.length === 0) return ["Every item that applies is marked done. Run the checks you have not run yet, then build each page with design_page.", badEntries].filter(Boolean).join(" ");
  const asks = items.filter((item) => item.who !== "agent");
  const asksNow = asks.filter((item) => item.phase === "before_build").length;
  const later = asks.length > asksNow ? "Send each later one when its phase starts." : "";
  const rest = items.length - detailed;
  return [
    asksNow > 0 ? `Send the first ${asksNow} owner_actions to the person now, in one message, and keep them under waiting_on_user.` : "",
    later,
    (input.stack ?? "unknown") === "unknown" ? "Agree the stack with them." : "",
    "Then build each page with design_page and work through order, running each check.",
    rest > 0 ? `${rest} items are listed by id only: at the start of each phase, call plan_site with detail full and that phase for their checks and steps.` : "",
    badEntries,
    input.eu_visitors === undefined ? "If the site serves the EU or the UK, pass eu_visitors true to add the consent items." : "",
    "This is not legal advice: a lawyer checks the legal drafts.",
  ]
    .filter(Boolean)
    .join(" ");
}

/* ----------------------------------- Run ------------------------------------ */

export function planSite(input: PlanSiteInput): PlanSiteOutput {
  const full = input.detail === "full";
  const stack = input.stack ?? "unknown";
  const { type, matched_on } = input.type ? { type: typeById(input.type), matched_on: "the type argument" } : detectType(input.business);
  const needs = resolveNeeds(type, input);
  const { isDone, unmatched } = readAlreadyHave(input.already_have ?? []);
  const fitting = inWorkingOrder(SITE_SETUP_ITEMS.filter((item) => applies(item, type, needs)));
  const items = fitting.filter((item) => !isDone(item));
  const pages = planPages(type, needs, input);
  const inPhase = (phase: SitePhase) => items.filter((item) => item.phase === phase);

  const build = (carded: SiteSetupItem[]): PlanSiteOutput => ({
    type: { id: type.id, label: type.label, matched_on },
    needs: SITE_NEEDS.filter((need) => needs.has(need)),
    primary_action: plainEcho(input.goal ?? "") || type.primary_action,
    pages: pages.map((page) => ({
      path: page.path,
      page_type: page.page_type,
      title: page.title,
      purpose: page.purpose,
      must_have: page.must_have,
      design_with: { tool: "design_page", page_type: page.page_type },
      schema: schemaFor(page, type),
    })),
    setup: groupByArea(carded, (item) => cardFor(item, stack, full)),
    done: fitting.filter(isDone).map((item) => item.id),
    ...(unmatched.length > 0 ? { unmatched: unmatched.slice(0, 3).map((entry) => [...plainEcho(entry)].slice(0, 30).join("")) } : {}),
    owner_actions: items.flatMap((item) => (item.who === "agent" ? [] : [{ id: item.id, what: item.ask, why: item.why }])),
    order: SITE_PHASES.flatMap((phase) => {
      const ids = inPhase(phase).map((item) => item.id);
      return ids.length > 0 ? [{ phase, do: ids, then: THEN[phase] }] : [];
    }),
    tools: toolCalls(items),
    listings: type.listings,
    counts: {
      pages: pages.length,
      items: items.length,
      detailed: carded.length,
      agent_items: items.filter((item) => item.who === "agent").length,
      owner_items: items.filter((item) => item.who !== "agent").length,
      by_phase: {
        before_build: inPhase("before_build").length,
        build: inPhase("build").length,
        before_launch: inPhase("before_launch").length,
        launch_day: inPhase("launch_day").length,
        after_launch: inPhase("after_launch").length,
      },
    },
    stack_notes: STACK_NOTES[stack],
    next: nextStep(items, carded.length, input, unmatched.length),
  });

  const wanted = input.phase ? inPhase(input.phase) : items;
  if (full) return build(wanted);

  // Owner items already carry their request and reason in owner_actions, so the agent's core items get a card first.
  const ranked = [...wanted].sort((a, b) => rank(a) - rank(b));
  let carded: SiteSetupItem[] = [];
  for (const item of ranked) {
    const more = [...carded, item];
    if (JSON.stringify(build(more)).length > SUMMARY_LIMIT) break;
    carded = more;
  }
  return build(carded);
}

function rank(item: SiteSetupItem): number {
  if (item.core) return 0;
  return item.who === "agent" ? 1 : 2;
}
