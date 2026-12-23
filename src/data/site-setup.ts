/**
 * The website setup catalogue behind plan_site.
 *
 * Two lists. SITE_SETUP_ITEMS is every task between "we need a website" and the
 * month after launch, each with a pass or fail check and a note on who can do
 * it. SITE_BUSINESS_TYPES says which pages a kind of business needs and which
 * extra needs (payments, bookings, a local profile) it brings.
 *
 * Why data and not prose: plan_site only filters and orders these lists, so the
 * same business always gets the same plan and every line can be tested. Legal
 * items never state what a law requires: they send the owner to a professional.
 * DOMAIN in a check stands for the site's live domain.
 */

import type { PageType } from "./layout-patterns";

/** The 22 areas of a site setup, in the order the work usually happens. */
export const SITE_SETUP_AREAS = [
  { id: "domain", label: "Domain and DNS" },
  { id: "hosting", label: "Hosting and deploy" },
  { id: "security", label: "HTTPS and security headers" },
  { id: "brand", label: "Brand basics" },
  { id: "pages", label: "Pages and navigation" },
  { id: "content", label: "Content and copy" },
  { id: "media", label: "Images and media" },
  { id: "forms", label: "Forms, booking and spam protection" },
  { id: "email", label: "Email" },
  { id: "payments", label: "Payments and checkout" },
  { id: "accounts", label: "Accounts and data" },
  { id: "analytics", label: "Analytics and consent" },
  { id: "legal", label: "Legal pages and compliance" },
  { id: "a11y", label: "Accessibility" },
  { id: "perf", label: "Performance" },
  { id: "seo", label: "SEO base" },
  { id: "aeo", label: "AEO and GEO base" },
  { id: "social", label: "Social and sharing" },
  { id: "local", label: "Local presence" },
  { id: "ops", label: "Backups, monitoring and uptime" },
  { id: "launch", label: "Launch day" },
  { id: "after", label: "After launch" },
] as const;

export type SiteAreaId = (typeof SITE_SETUP_AREAS)[number]["id"];

export const SITE_PHASES = ["before_build", "build", "before_launch", "launch_day", "after_launch"] as const;
export type SitePhase = (typeof SITE_PHASES)[number];

/** What a site has to cope with beyond showing pages. Types imply some; callers override them. */
export const SITE_NEEDS = [
  "sells_online",
  "takes_bookings",
  "collects_personal_data",
  "has_accounts",
  "multi_language",
  "eu_visitors",
  "local",
  "publishes_content",
] as const;
export type SiteNeed = (typeof SITE_NEEDS)[number];

export const SITE_STACKS = ["nextjs", "astro", "static", "wordpress", "shopify", "webflow", "framer", "wix", "squarespace", "unknown"] as const;
export type SiteStack = (typeof SITE_STACKS)[number];

/** Tact tools an item can point at: the tool does the task or checks it. */
export const SITE_TOOLS = [
  "design_page",
  "pick_fonts",
  "pick_colors",
  "optimize_copy",
  "choose_images",
  "audit_page",
  "verify_fix",
  "audit_seo",
  "make_seo_files",
  "plan_post",
  "grade_post",
  "design_logo",
  "make_creatives",
] as const;
export type SiteTool = (typeof SITE_TOOLS)[number];

export const SITE_TYPE_IDS = [
  "saas",
  "mobile_app",
  "developer_tool",
  "ecommerce",
  "marketplace",
  "marketplace_seller",
  "restaurant",
  "cafe_bakery",
  "salon_barber",
  "gym_studio",
  "clinic",
  "law_firm",
  "accountant",
  "real_estate",
  "trades",
  "cleaning_service",
  "coach_consultant",
  "freelancer_portfolio",
  "photographer",
  "wedding_vendor",
  "hotel_rental",
  "tour_operator",
  "course_creator",
  "newsletter",
  "podcast",
  "musician_artist",
  "nonprofit",
  "community_group",
  "local_shop",
  "agency",
  "b2b_manufacturer",
  "event",
  "school_tutor",
  "pet_services",
  "auto_repair",
  "car_dealer",
  "blog_publication",
  "personal_site",
  "small_business",
] as const;
export type SiteTypeId = (typeof SITE_TYPE_IDS)[number];

interface SiteSetupItemBase {
  /** The area id, a dot, then a slug that names the task on its own. */
  id: `${SiteAreaId}.${string}`;
  area: SiteAreaId;
  title: string;
  /** One sentence: what breaks or is lost without it. */
  why: string;
  /** 2 to 5 concrete steps, platform-neutral. */
  how: string[];
  /** A pass or fail test: a command, an address that returns something, a tool result. */
  check: string;
  phase: SitePhase;
  /** Who it applies to. Both filters must pass; inside a filter one match is enough. Empty means everyone. */
  applies: { types?: SiteTypeId[]; needs?: SiteNeed[] };
  tool?: SiteTool;
  effort: "minutes" | "hour" | "day";
  /** On the short list a launch should not skip: these get a card first when the summary is tight. */
  core?: true;
  /** Steps that replace how on one stack, where the platform has its own way. */
  how_on?: Partial<Record<SiteStack, string[]>>;
}

/**
 * Owner means the task needs the person's login, payment, identity or decision.
 * Every such item carries the request to send them, so no ask is ever improvised.
 */
export type SiteSetupItem = SiteSetupItemBase & ({ who: "agent" } | { who: "owner" | "both"; ask: string });

/** Kinds of business that usually run a mailing list: the three list items apply to these. */
const MAILING_LIST_TYPES: SiteTypeId[] = [
  "newsletter",
  "blog_publication",
  "podcast",
  "course_creator",
  "ecommerce",
  "nonprofit",
  "musician_artist",
  "event",
  "community_group",
  "coach_consultant",
  "saas",
  "marketplace",
];

export const SITE_SETUP_ITEMS: SiteSetupItem[] = [
  /* ------------------------------ Domain and DNS ------------------------------ */
  {
    id: "domain.register",
    area: "domain",
    title: "Register the domain in the owner's name",
    why: "If someone else holds the domain, the owner can lose the site and the email with it.",
    how: [
      "Agree the name and the ending with the owner.",
      "The owner buys it at a registrar under their own account, with auto renew and the transfer lock on.",
      "The owner invites you to manage DNS, or adds the records you send.",
    ],
    check: "The owner can log in to the registrar and sees DOMAIN with auto renew on, and a test TXT record shows in dig TXT DOMAIN.",
    who: "owner",
    ask: "Buy the domain in your own registrar account, turn on auto renew, and invite me to manage DNS (or add the records I send).",
    phase: "before_build", effort: "minutes", applies: {},
  },
  {
    id: "domain.dns-records",
    area: "domain",
    title: "Point the domain and www at the host, with one main address",
    why: "A missing record leaves an address dead, and two live copies of the site split its links.",
    how: [
      "Add the records the host names for the bare domain and for www, and leave the mail records alone.",
      "Pick one of the two as the main address.",
      "Redirect the other to it with a permanent redirect that keeps the path.",
    ],
    check: "dig +short DOMAIN and dig +short www.DOMAIN both answer, and curl -sI on the second host returns 301 or 308 to the main one.",
    who: "agent", phase: "launch_day", effort: "minutes", core: true, applies: {},
  },
  {
    id: "domain.subdomains",
    area: "domain",
    title: "Decide where the app, docs and status page live",
    why: "Moving a section to another address later means a redirect for every link to it.",
    how: [
      "List each part: marketing site, app, docs, status page, mail.",
      "Give each a folder or a subdomain and write the list down.",
      "Reserve the subdomains in DNS now.",
    ],
    check: "A written list names the address of each part, and each address resolves or is reserved.",
    who: "agent", phase: "before_build", effort: "minutes", applies: { types: ["saas", "mobile_app", "developer_tool", "course_creator"] },
  },

  /* ---------------------------- Hosting and deploy ---------------------------- */
  {
    id: "hosting.account",
    area: "hosting",
    title: "Create the hosting account in the owner's name",
    why: "A site in a helper's account can vanish when the helper moves on.",
    how: [
      "Pick the host or site builder with the owner.",
      "The owner signs up with their own email and payment method.",
      "The owner invites you as a member who can deploy.",
    ],
    check: "The owner is listed as the account owner and you are a member who can deploy.",
    who: "owner",
    ask: "Create the hosting or site builder account under your own email and invite me as a member.",
    phase: "before_build", effort: "minutes", applies: {},
  },
  {
    id: "hosting.deploy-pipeline",
    area: "hosting",
    title: "Set up deploys, with a preview of every change",
    why: "Without previews every change is tested on the live site.",
    how: [
      "Connect the repository to the host.",
      "Make the main branch deploy production and every other branch a preview address.",
      "On a site builder, use its preview or staging mode for every change.",
    ],
    check: "A test change shows on a preview address first, and reaches the main site only when it is merged or published.",
    who: "agent", phase: "build", effort: "hour", core: true, applies: {},
  },
  {
    id: "hosting.preview-noindex",
    area: "hosting",
    title: "Keep preview addresses out of search",
    why: "An indexed preview shows unfinished pages next to the real site.",
    how: [
      "Put previews behind a login, or send X-Robots-Tag: noindex on them.",
      "Do not rely on robots.txt alone: a blocked address can still be listed.",
    ],
    check: "curl -sI on a preview address shows a login or an X-Robots-Tag: noindex header.",
    who: "agent", phase: "build", effort: "minutes", applies: {},
  },
  {
    id: "hosting.env-secrets",
    area: "hosting",
    title: "Keep keys and passwords out of the repository",
    why: "A key in the repository is readable by everyone who can read the code.",
    how: [
      "Store API keys in the host's environment settings.",
      "Add local env files to the ignore list.",
      "Replace any key that was ever committed.",
    ],
    check: "A search of the repository and its history for key names finds no secret value.",
    who: "agent", phase: "build", effort: "minutes",
    applies: { needs: ["collects_personal_data", "sells_online", "has_accounts", "takes_bookings"] },
  },

  /* ------------------------ HTTPS and security headers ------------------------ */
  {
    id: "security.https",
    area: "security",
    title: "Serve every page over HTTPS, with HSTS",
    why: "Browsers warn visitors away from pages without it.",
    how: [
      "Turn on the certificate for the bare domain and www.",
      "Redirect every http address to https with a permanent redirect.",
      "Send Strict-Transport-Security: start with a short max-age, then raise it to max-age=63072000. Add includeSubDomains only when every subdomain works over https.",
      "Fix any image or script still loaded over http.",
    ],
    check: "curl -sI http://DOMAIN returns 301 or 308 to https, and curl -sI https://DOMAIN shows a Strict-Transport-Security header.",
    who: "agent", phase: "launch_day", effort: "minutes", core: true, applies: {},
  },
  {
    id: "security.headers",
    area: "security",
    title: "Set the basic security headers",
    why: "Without them the site can be framed by another site or have files read as the wrong type.",
    how: [
      "Send X-Content-Type-Options: nosniff.",
      "Send Referrer-Policy: strict-origin-when-cross-origin.",
      "Block framing with frame-ancestors 'none' in the CSP, or X-Frame-Options: DENY.",
      "Add a Content-Security-Policy that lists the script sources the site uses.",
    ],
    how_on: {
      nextjs: [
        "Return the headers from the async headers() function in next.config for the source /(.*).",
        "For a CSP with a per-request nonce, set it in proxy.ts (the file named middleware.ts before Next.js 16).",
        "Deploy, then read the headers back with curl -sI.",
      ],
    },
    check: "curl -sI https://DOMAIN shows nosniff, a Referrer-Policy and a framing rule.",
    who: "agent", phase: "build", effort: "hour", applies: {},
  },
  {
    id: "security.account-access",
    area: "security",
    title: "Put every account in the owner's name, with two-step login",
    why: "One stolen password can take the whole site away.",
    how: [
      "List every account: registrar, hosting, mail, analytics, payments, booking.",
      "The owner checks they hold the top role in each.",
      "The owner turns on two-step login for each.",
    ],
    check: "One list names every account, its owner and its members, and the owner confirms two-step login on each.",
    who: "owner",
    ask: "Check you hold the owner role in every account I list, and turn on two-step login for each.",
    phase: "before_launch", effort: "minutes", applies: {},
  },
  {
    id: "security.dependencies",
    area: "security",
    title: "Update dependencies and remove what is unused",
    why: "Old packages and plugins are a known way in.",
    how: [
      "Run the package manager's audit and update what it flags.",
      "Remove packages, plugins and themes the site does not use.",
      "Turn on update alerts.",
    ],
    check: "The audit reports no high severity issue, or each one left has a written reason.",
    who: "agent", phase: "before_launch", effort: "minutes", applies: {},
  },

  /* ------------------------------- Brand basics ------------------------------- */
  {
    id: "brand.facts",
    area: "brand",
    title: "Collect the business facts and assets once",
    why: "Guessed facts end up wrong on the page and in every listing copied from it.",
    how: [
      "Ask for the exact name, address, phone, hours, prices and a one-line description.",
      "Ask for the logo, photos and any reviews the owner may quote.",
      "Save them in one facts file and have the owner confirm it.",
    ],
    check: "One facts file holds the name, address, phone, hours and prices, and the owner has confirmed it.",
    who: "owner",
    ask: "Send me the exact business name, address, phone, hours and prices, plus your logo, photos and reviews I may quote.",
    phase: "before_build", effort: "hour", applies: {},
  },
  {
    id: "brand.logo",
    area: "brand",
    title: "Prepare a logo that works small",
    why: "A logo that blurs at small sizes makes the tab, the header and every profile look careless.",
    how: [
      "Use the owner's logo as SVG if there is one.",
      "If there is none, call design_logo and let the owner pick.",
      "Export a wide mark and a square mark.",
    ],
    check: "The square mark is readable at 32 by 32 pixels on a light and a dark background.",
    who: "agent", phase: "before_build", effort: "hour", tool: "design_logo", applies: {},
  },
  {
    id: "brand.colors",
    area: "brand",
    title: "Pick the colour palette",
    why: "Colours chosen page by page drift, and weak contrast makes text hard to read.",
    how: [
      "Call pick_colors with the business and the mood the owner wants.",
      "Pass the logo colour as base_color if there is one.",
      "Save the palette as named tokens.",
    ],
    check: "Normal text has a contrast ratio of at least 4.5 to 1 on its background, and large text at least 3 to 1.",
    who: "agent", phase: "before_build", effort: "minutes", tool: "pick_colors", applies: {},
  },
  {
    id: "brand.fonts",
    area: "brand",
    title: "Pick the fonts",
    why: "Too many fonts slow the page and make it look unplanned.",
    how: [
      "Call pick_fonts with the business and the mood.",
      "Keep to two families at most.",
      "Check the font licence covers web use.",
    ],
    check: "At most two font families load, each with only the weights the design uses.",
    who: "agent", phase: "before_build", effort: "minutes", tool: "pick_fonts", applies: {},
  },
  {
    id: "brand.favicon",
    area: "brand",
    title: "Add the favicon and app icons",
    why: "Without them the tab and the phone home screen show a blank or the host's icon.",
    how: [
      "Export favicon.ico, an SVG icon and a 180 by 180 apple-touch-icon.",
      "Link them in the head.",
      "Add a web manifest with the name and icons if the site should install.",
    ],
    how_on: {
      nextjs: [
        "Put favicon.ico, icon and apple-icon files at the top level of app/.",
        "Let Next.js write the link tags: do not add them by hand.",
        "Add app/manifest only if the site should install.",
      ],
    },
    check: "curl -sI https://DOMAIN/favicon.ico returns 200, and the browser tab shows the icon.",
    who: "agent", phase: "build", effort: "minutes", applies: {},
  },

  /* ---------------------------- Pages and navigation --------------------------- */
  {
    id: "pages.approve-plan",
    area: "pages",
    title: "Get the owner's yes on the page list and the look",
    why: "Building before the owner agrees means building twice.",
    how: [
      "Send the page list from this plan with the logo, colours and fonts.",
      "Cut any page that has no content yet.",
      "Save the owner's answer.",
    ],
    check: "The owner's approval of the page list and the look is saved in the project notes.",
    who: "owner",
    ask: "Check the page list and the look I send (logo, colours, fonts) and reply yes or tell me what to change.",
    phase: "before_build", effort: "minutes", applies: {},
  },
  {
    id: "pages.design",
    area: "pages",
    title: "Design and build each page from a spec",
    why: "Pages built without a spec miss the sections customers look for.",
    how: [
      "Call design_page with the page_type in design_with for each page.",
      "Build the sections in the order the spec gives.",
      "Put every must_have item on its page, with one primary action.",
    ],
    check: "Each page shows every item in its must_have list and one primary action.",
    who: "agent", phase: "build", effort: "day", core: true, tool: "design_page", applies: {},
  },
  {
    id: "pages.navigation",
    area: "pages",
    title: "Build the header and footer, with contact details",
    why: "A page nobody can reach from the menu, or a business nobody can reach, loses the visitor.",
    how: [
      "Link the main pages in the header, in the same order on every page.",
      "Link the legal pages in the footer.",
      "Show the phone or email on every page as a tel: or mailto: link.",
    ],
    check: "Every page in the plan is linked from the header or the footer, no link returns 404, and every page shows a phone or email link.",
    who: "agent", phase: "build", effort: "hour", applies: {},
  },
  {
    id: "pages.not-found",
    area: "pages",
    title: "Add a helpful 404 page",
    why: "A dead end sends visitors back to the search results.",
    how: ["Return a real 404 status for unknown addresses.", "Link the home page and the main sections from it."],
    check: "curl -sI https://DOMAIN/no-such-page returns 404, and the page links to the home page.",
    who: "agent", phase: "build", effort: "minutes", applies: {},
  },
  {
    id: "pages.mobile",
    area: "pages",
    title: "Check every page at phone width",
    why: "A page that breaks on a phone cannot be used by the visitors who came on one.",
    how: [
      "Open each page at 320, 768 and 1280 pixels wide.",
      "Fix sideways scroll, clipped text and overlapping parts.",
      "Use the menu and every form by touch: targets need at least 24 by 24 CSS pixels.",
    ],
    check: "At 320 pixels wide no page scrolls sideways, and every button and field works by touch.",
    who: "agent", phase: "before_launch", effort: "hour", core: true, applies: {},
  },
  {
    id: "pages.locale-urls",
    area: "pages",
    title: "Give each language its own address",
    why: "Languages that share one address cannot be linked, shared or indexed separately.",
    how: [
      "Use a folder or subdomain per language.",
      "Set the lang attribute on each version.",
      "Do not switch language by IP address alone: offer a choice.",
    ],
    check: "Each language version has its own address with the right lang attribute, and a visitor can switch from any page.",
    who: "agent", phase: "build", effort: "hour", applies: { needs: ["multi_language"] },
  },
  {
    id: "pages.pricing-clear",
    area: "pages",
    title: "Show what each plan costs and includes",
    why: "A visitor who cannot find the price has to ask or guess, and may leave instead.",
    how: [
      "List every plan with its price, billing period and limits.",
      "Say what happens when a trial ends.",
      "Keep the page and the checkout in step.",
    ],
    check: "Wherever the site names a plan, it shows the price, billing period and limits, and they match the checkout or the store listing.",
    who: "agent", phase: "build", effort: "hour",
    applies: { types: ["saas", "mobile_app", "developer_tool", "course_creator", "gym_studio", "coach_consultant"] },
  },
  {
    id: "pages.quickstart",
    area: "pages",
    title: "Write a quickstart that works when copied",
    why: "A new user whose first step fails has no reason to try the second.",
    how: [
      "Write the shortest path from nothing to a first result.",
      "Run every command on a clean machine.",
      "Sign up as a new user and remove any step the first result does not need.",
    ],
    check: "Following the quickstart on a clean machine reaches the first result with no extra step.",
    who: "agent", phase: "build", effort: "hour", applies: { types: ["developer_tool", "saas", "mobile_app"] },
  },
  {
    id: "pages.menu-text",
    area: "pages",
    title: "Publish the menu as text with prices",
    why: "A menu that is only a PDF or a photo is hard to read on a phone and cannot be searched.",
    how: [
      "Type the menu as HTML text with sections and prices.",
      "Say how to ask about allergens, in the owner's words.",
      "Add one clearly labelled button for each ordering or delivery service the owner uses.",
    ],
    check: "The menu is text on the page with prices, it matches the menu the owner sent, and each order button opens this venue.",
    who: "agent", phase: "build", effort: "hour", applies: { types: ["restaurant", "cafe_bakery"] },
  },
  {
    id: "pages.services-prices",
    area: "pages",
    title: "List each service with a price or a from price",
    why: "Visitors compare on price, and a page without one leaves them to ask or to look elsewhere.",
    how: [
      "List each service with what it includes and how long it takes.",
      "Show a price, a from price, or how a quote works.",
      "Link each service to the booking or enquiry form.",
    ],
    check: "Each service has a name, what is included, and a price, a from price or a way to get a quote.",
    who: "agent", phase: "build", effort: "hour",
    applies: { types: ["salon_barber", "gym_studio", "auto_repair", "pet_services", "cleaning_service", "trades", "wedding_vendor", "photographer", "school_tutor"] },
  },
  {
    id: "pages.practitioners",
    area: "pages",
    title: "Give each practitioner a profile",
    why: "People choose a person, and a faceless site gives them nothing to choose.",
    how: [
      "Write a profile for each person from the details the owner sends.",
      "Show the real name, role and qualifications.",
      "Show a registration number only where one exists.",
    ],
    check: "Each profile shows a real name, role and qualifications that the owner confirmed.",
    who: "agent", phase: "build", effort: "hour", applies: { types: ["clinic", "law_firm", "accountant", "real_estate", "salon_barber"] },
  },
  {
    id: "pages.service-pages",
    area: "pages",
    title: "Give each main service its own page",
    why: "One long list of services leaves little room to answer what a visitor asks about each one.",
    how: [
      "Write one page per main service.",
      "Say who it is for, what happens and what it costs or how to get a price.",
      "Link each page from the services overview.",
    ],
    check: "Each main service has its own page that says who it is for, what happens and how to get a price.",
    who: "agent", phase: "build", effort: "day",
    applies: { types: ["law_firm", "accountant", "agency", "coach_consultant", "clinic", "trades", "b2b_manufacturer"] },
  },
  {
    id: "pages.work-examples",
    area: "pages",
    title: "Show real work, with permission",
    why: "Claims without examples do not persuade, and examples without permission cause disputes.",
    how: [
      "Pick the projects with the owner.",
      "Show what was asked, what was done and the result the client confirmed.",
      "Keep each client's permission on file, or remove the names.",
    ],
    check: "Each example says what was done, and has the client's permission on file or is anonymised.",
    who: "agent", phase: "build", effort: "day",
    applies: { types: ["agency", "freelancer_portfolio", "b2b_manufacturer", "coach_consultant", "trades", "photographer", "wedding_vendor"] },
  },
  {
    id: "pages.availability",
    area: "pages",
    title: "Let visitors check a date",
    why: "A visitor who cannot tell whether the date is free moves on to the next result.",
    how: [
      "Show a calendar, or a short form that asks for the date first.",
      "Confirm on screen that the request was sent.",
      "Say when the visitor will hear back, in the owner's words.",
    ],
    check: "A visitor can check or ask about a date from the page, and sees a confirmation that the request was sent.",
    who: "agent", phase: "build", effort: "hour", applies: { types: ["wedding_vendor", "hotel_rental", "tour_operator", "photographer", "event"] },
  },
  {
    id: "pages.course-outline",
    area: "pages",
    title: "Show what each course covers",
    why: "A visitor who cannot see what a course covers has little reason to pay for it.",
    how: [
      "List the lessons or weeks, the level and the time needed.",
      "Say what a student can do at the end, without promising results.",
      "Offer one sample lesson to view.",
    ],
    check: "Each course page shows the outline, the level, the time needed and who teaches it.",
    who: "agent", phase: "build", effort: "hour", applies: { types: ["course_creator", "school_tutor"] },
  },
  {
    id: "pages.archive",
    area: "pages",
    title: "Publish a browsable archive, with a way to follow",
    why: "Past issues and episodes that have no page cannot be found or shared.",
    how: [
      "Give every issue, episode or release its own page, with show notes and a transcript for audio.",
      "List them on an archive page, newest first.",
      "Put the sign-up form or the listen buttons on the first screen and at the end of every page.",
    ],
    check: "Every past issue, episode or release has its own page linked from the archive, and each shows a way to follow.",
    who: "agent", phase: "build", effort: "hour", applies: { types: ["newsletter", "podcast", "blog_publication", "musician_artist"] },
  },

  /* ----------------------------- Content and copy ----------------------------- */
  {
    id: "content.copy",
    area: "content",
    title: "Write the copy for every page from real facts",
    why: "Placeholder, vague or made-up text gives the visitor no reason to act and misleads them.",
    how: [
      "Write each page from the facts file, in the words customers use.",
      "Call optimize_copy for the headline and the main button.",
      "Use only reviews, client names and figures the owner supplied, and mark what you could not confirm.",
    ],
    check: "No page has placeholder text, and every claim, review and number traces to the facts file.",
    who: "agent", phase: "build", effort: "day", core: true, tool: "optimize_copy", applies: {},
  },
  {
    id: "content.proofread",
    area: "content",
    title: "Proofread and check every link",
    why: "Typos and dead links make a careful business look careless.",
    how: ["Run a spell check on every page.", "Run a link checker on the whole site.", "Read each page aloud once."],
    check: "A link checker finds no broken link, and a spell check finds no error.",
    who: "agent", phase: "before_launch", effort: "hour", applies: {},
  },
  {
    id: "content.blog-setup",
    area: "content",
    title: "Set up the article template",
    why: "Articles with no author or date are hard to trust and hard to cite.",
    how: [
      "Show the author, the publish date and a visible update date on every article.",
      "Link each author to a short bio page.",
      "Add Article markup that matches what the page shows.",
    ],
    check: "Each article shows its author and date, links to an author page, and its markup passes the Rich Results Test.",
    who: "agent", phase: "build", effort: "hour", applies: { needs: ["publishes_content"] },
  },
  {
    id: "content.feed",
    area: "content",
    title: "Publish a feed",
    why: "Without a feed, readers and apps that follow sites cannot follow this one.",
    how: ["Publish an RSS or Atom feed of the latest articles.", "Link it in the head of every page.", "Check it in a feed validator."],
    check: "curl -s on the feed address returns valid XML that contains the latest article.",
    who: "agent", phase: "build", effort: "minutes", applies: { needs: ["publishes_content"] },
  },
  {
    id: "content.translations",
    area: "content",
    title: "Have each translation checked by a native speaker",
    why: "A translation that reads wrong costs trust in that whole market.",
    how: [
      "Translate every page, button, error and automatic message.",
      "Translate titles, descriptions and image text as well.",
      "The owner has a native speaker read each language on the preview.",
    ],
    check: "A native speaker has approved each language, and no page mixes two languages.",
    who: "owner",
    ask: "Have a native speaker check each translation on the preview, including the legal pages.",
    phase: "before_launch", effort: "day", applies: { needs: ["multi_language"] },
  },
  {
    id: "content.emergency",
    area: "content",
    title: "Say what to do out of hours and in an emergency",
    why: "A visitor with an urgent problem needs an answer in seconds, not a contact form.",
    how: [
      "Ask the owner for the out-of-hours contact and what they cannot handle.",
      "Put it in the header or at the top of the contact page.",
      "For health or safety risks, say to call the emergency services.",
    ],
    check: "The header or contact page says what to do out of hours and when to call the emergency services.",
    who: "agent", phase: "build", effort: "minutes", applies: { types: ["clinic", "trades", "auto_repair", "pet_services"] },
  },
  {
    id: "content.claims",
    area: "content",
    title: "Remove claims about results you cannot prove",
    why: "Health, income and results claims are regulated in many places and easy to get wrong.",
    how: [
      "List every claim about health, money or results.",
      "Keep only those with a source the owner can show.",
      "Ask the owner to check the rest with their regulator or a lawyer.",
    ],
    check: "No page promises a result, and every health or money claim has a source or has been removed.",
    who: "agent", phase: "before_launch", effort: "hour",
    applies: { types: ["clinic", "coach_consultant", "gym_studio", "course_creator", "pet_services", "school_tutor"] },
  },
  {
    id: "content.menu-facts",
    area: "content",
    title: "Get the menu and food details from the owner",
    why: "A wrong price or a missing allergen note causes complaints at the table.",
    how: [
      "Ask for the current menu with prices.",
      "Ask how allergen questions are handled under the local food rules.",
      "Ask who will send menu changes.",
    ],
    check: "The owner has confirmed the menu text and prices that are on the site.",
    who: "owner",
    ask: "Send me the current menu with prices, and tell me how you handle allergen questions.",
    phase: "before_build", effort: "hour", applies: { types: ["restaurant", "cafe_bakery"] },
  },
  {
    id: "content.service-facts",
    area: "content",
    title: "Get the service list and prices from the owner",
    why: "Services and prices written from guesswork have to be written again.",
    how: [
      "Ask for each service or package with what it includes.",
      "Ask for prices or starting prices.",
      "Ask which areas or kinds of client they serve.",
    ],
    check: "The owner has confirmed the service list and prices that are on the site.",
    who: "owner",
    ask: "Send me your services or packages with prices or starting prices, and the areas or clients you serve.",
    phase: "before_build", effort: "hour",
    applies: {
      types: ["salon_barber", "gym_studio", "auto_repair", "pet_services", "cleaning_service", "trades", "coach_consultant", "wedding_vendor", "photographer", "agency", "freelancer_portfolio", "school_tutor"],
    },
  },
  {
    id: "content.practice-facts",
    area: "content",
    title: "Get practitioner details and regulator rules from the owner",
    why: "Regulated professions have rules about what a website must and must not say.",
    how: [
      "Ask for each practitioner's name, qualifications, registration and photo.",
      "Ask the owner what their regulator says a website must show.",
      "Ask how fees work and what may be published.",
    ],
    check: "The owner has confirmed each profile and has listed what the regulator requires on the site.",
    who: "owner",
    ask: "Send me each practitioner's name, qualifications and registration, and what your regulator says your website must show.",
    phase: "before_build", effort: "hour", applies: { types: ["clinic", "law_firm", "accountant", "real_estate"] },
  },
  {
    id: "content.product-facts",
    area: "content",
    title: "Get plan, price and product facts from the owner",
    why: "A wrong limit or price on the site becomes a refund or a broken promise.",
    how: [
      "Ask for each plan's price, limits and trial terms.",
      "Ask which product claims are true today.",
      "Ask for store links, docs links and a support contact.",
    ],
    check: "The owner has confirmed every price, limit and product claim that is on the site.",
    who: "owner",
    ask: "Confirm each plan's price and limits, what a trial includes, and which product claims are true today.",
    phase: "before_build", effort: "hour", applies: { types: ["saas", "mobile_app", "developer_tool", "marketplace"] },
  },
  {
    id: "content.catalogue-facts",
    area: "content",
    title: "Get the product catalogue from the owner",
    why: "Missing photos, prices or stock turn product pages into dead ends.",
    how: [
      "Ask for each product's name, price, photos, options and stock.",
      "Ask for sizes, materials or spec sheets.",
      "Ask where stock is counted today.",
    ],
    check: "Every product on the site has a name, a price, a photo and a stock state the owner supplied.",
    who: "owner",
    ask: "Send me each product's name, price, photos, options and stock, and any spec sheets.",
    phase: "before_build", effort: "day", applies: { types: ["ecommerce", "local_shop", "marketplace_seller", "b2b_manufacturer", "car_dealer"] },
  },
  {
    id: "content.stay-facts",
    area: "content",
    title: "Get room or tour details from the owner",
    why: "Wrong dates, prices or rules lead to refunds and bad reviews.",
    how: [
      "Ask for each room or tour's details and photos.",
      "Ask for prices by season and what is included.",
      "Ask for the house rules and the cancellation terms.",
    ],
    check: "The owner has confirmed the details, prices and cancellation terms that are on the site.",
    who: "owner",
    ask: "Send me each room or tour's details, prices by season, house rules and cancellation terms.",
    phase: "before_build", effort: "hour", applies: { types: ["hotel_rental", "tour_operator"] },
  },
  {
    id: "content.course-facts",
    area: "content",
    title: "Get the course details from the owner",
    why: "A course page that differs from the course leads to refund requests.",
    how: [
      "Ask for each course's outline, level and length.",
      "Ask for the price and the refund terms.",
      "Ask for one lesson that may be shown as a sample.",
    ],
    check: "The owner has confirmed the outline, price and refund terms that are on the site.",
    who: "owner",
    ask: "Send me each course's outline, level, length, price and refund terms, and one lesson I may show as a sample.",
    phase: "before_build", effort: "hour", applies: { types: ["course_creator"] },
  },
  {
    id: "content.media-facts",
    area: "content",
    title: "Get the back catalogue and bio from the owner",
    why: "An archive with gaps looks abandoned.",
    how: [
      "Ask for past issues, episodes or releases with their dates.",
      "Ask for a short bio and press photos.",
      "Ask which links and mentions are paid, and label each one where the reader sees it.",
    ],
    check: "The owner has confirmed the bio and the list of past work on the site, and every paid link is labelled.",
    who: "owner",
    ask: "Send me your past issues, episodes or releases, a short bio, and a list of paid links or sponsors.",
    phase: "before_build", effort: "hour", applies: { types: ["newsletter", "podcast", "blog_publication", "musician_artist"] },
  },
  {
    id: "content.org-facts",
    area: "content",
    title: "Get the organisation's details from the owner",
    why: "Supporters check who is behind an organisation before they give or join.",
    how: [
      "Ask for the registered name and number, if there is one.",
      "Ask who runs the organisation.",
      "Ask for figures and reports that may be published, with their year.",
    ],
    check: "The owner has confirmed the registered details, and every figure on the site names its source and year.",
    who: "owner",
    ask: "Send me the registered name and number, who runs the organisation, and figures you are happy to publish.",
    phase: "before_build", effort: "hour", applies: { types: ["nonprofit", "community_group"] },
  },
  {
    id: "content.event-facts",
    area: "content",
    title: "Get the event details from the owner",
    why: "A wrong date or venue on the site sends people to the wrong place.",
    how: [
      "Ask for the date, venue, schedule and speakers or acts.",
      "Ask for ticket prices and the refund terms.",
      "Ask who to contact on the day.",
    ],
    check: "The owner has confirmed the date, venue, prices and refund terms that are on the site.",
    who: "owner",
    ask: "Confirm the date, venue, schedule, ticket prices and refund terms.",
    phase: "before_build", effort: "minutes", applies: { types: ["event"] },
  },
  {
    id: "content.personal-facts",
    area: "content",
    title: "Agree which personal details may appear",
    why: "A home address or personal phone on a public page is hard to take back.",
    how: [
      "Ask which details may be public.",
      "Leave out the home address and personal phone unless the owner insists.",
      "Strip location data from photos and personal data from documents.",
    ],
    check: "No page or file shows a personal detail the owner did not approve.",
    who: "owner",
    ask: "Tell me which personal details may appear. I suggest leaving out your home address and personal phone.",
    phase: "before_build", effort: "minutes", applies: { types: ["personal_site"] },
  },

  /* ----------------------------- Images and media ----------------------------- */
  {
    id: "media.images",
    area: "media",
    title: "Choose and place the images",
    why: "Missing or stock-looking photos make a real business look fake.",
    how: [
      "Use the owner's photos first.",
      "Call choose_images for each slot that is still empty.",
      "Keep a note of the licence for every image that is not the owner's.",
    ],
    check: "Every image is the owner's own or has a licence on file, and no page shows a placeholder.",
    who: "agent", phase: "build", effort: "hour", tool: "choose_images", applies: {},
  },
  {
    id: "media.optimize",
    area: "media",
    title: "Compress and size every image",
    why: "Oversized images are a common reason a page loads slowly.",
    how: [
      "Export photos as AVIF or WebP with a fallback.",
      "Serve sizes that match the layout with srcset.",
      "Set width and height so the page does not jump.",
      "Lazy load images below the first screen only.",
    ],
    how_on: {
      nextjs: [
        "Use next/image for every photo and give it a sizes value.",
        "Give the largest first-screen image loading eager or fetchPriority high: the priority prop is deprecated in Next.js 16.",
        "Give width and height, or use fill inside a sized parent.",
      ],
    },
    check: "No image is served larger than the size it is shown at, and the largest first-screen image is not lazy loaded.",
    who: "agent", phase: "build", effort: "hour", applies: {},
  },
  {
    id: "media.alt-text",
    area: "media",
    title: "Write alt text for every meaningful image",
    why: "Without it, screen reader users and image search get nothing from the picture.",
    how: [
      "Describe what the image shows and why it is there.",
      "Give decorative images an empty alt attribute.",
      "Do not stuff keywords into alt text.",
    ],
    check: "Every img has an alt attribute: a description, or empty for decoration.",
    who: "agent", phase: "build", effort: "hour", applies: {},
  },
  {
    id: "media.gallery",
    area: "media",
    title: "Build a fast gallery",
    why: "A gallery that loads every full-size photo at once is slow on a phone.",
    how: [
      "Load small thumbnails first.",
      "Open the large image on tap, with swipe and keyboard controls.",
      "Load any video or audio player only on click, with captions or a transcript.",
    ],
    check: "The gallery loads thumbnails first, opens a large image on tap, and works by keyboard and by swipe.",
    who: "agent", phase: "build", effort: "hour",
    applies: { types: ["photographer", "wedding_vendor", "freelancer_portfolio", "musician_artist", "hotel_rental", "salon_barber", "trades", "real_estate", "car_dealer"] },
  },

  /* -------------------- Forms, booking and spam protection -------------------- */
  {
    id: "forms.contact",
    area: "forms",
    title: "Make the contact form deliver",
    why: "A form that silently drops messages loses customers and nobody notices.",
    how: [
      "Send submissions to a server route or form service, not a mailto link.",
      "Deliver to the inbox the owner named and keep a copy.",
      "Show a clear success message and a clear error message.",
    ],
    check: "A test message arrives in the owner's inbox, and the page shows the success message.",
    who: "agent", phase: "build", effort: "hour", core: true, applies: { needs: ["collects_personal_data"] },
  },
  {
    id: "forms.spam",
    area: "forms",
    title: "Protect forms from spam",
    why: "An open form fills the inbox with junk and can be used to send spam.",
    how: [
      "Add a hidden honeypot field and reject posts that fill it.",
      "Add a challenge such as Turnstile and verify its token on the server.",
      "Rate limit the form route.",
    ],
    check: "A post without a valid token is rejected by the server.",
    who: "agent", phase: "build", effort: "hour", applies: { needs: ["collects_personal_data"] },
  },
  {
    id: "forms.validation",
    area: "forms",
    title: "Label every field and explain every error",
    why: "A form that rejects an entry without saying why gets abandoned.",
    how: [
      "Give each field a visible label, the right input type and an autocomplete value.",
      "Show each error next to its field, say how to fix it, and tie it to the field for screen readers.",
      "Remove every field that nothing uses.",
    ],
    check: "Each field has a visible label, a wrong entry shows what to fix next to the field, and a screen reader reads the error.",
    who: "agent", phase: "build", effort: "hour", applies: { needs: ["collects_personal_data"] },
  },
  {
    id: "forms.booking-setup",
    area: "forms",
    title: "Choose the booking system and set the rules",
    why: "Without the owner's hours and rules, the site takes bookings the business cannot keep.",
    how: [
      "The owner picks the booking system, or names the one in use, and invites you.",
      "Set the bookable hours, the gap between bookings and the notice needed.",
      "Connect the owner's calendar so busy times cannot be booked.",
    ],
    check: "A slot outside the stated hours cannot be booked, and a busy time in the owner's calendar is not offered.",
    who: "both",
    ask: "Pick the booking system (or name the one you use), invite me, and tell me your hours, gaps and cancellation rule.",
    phase: "before_build", effort: "hour", applies: { needs: ["takes_bookings"] },
  },
  {
    id: "forms.booking-messages",
    area: "forms",
    title: "Send booking confirmations and reminders",
    why: "A customer who forgets the booking leaves a slot nobody else can use.",
    how: [
      "Send a confirmation with the time, the place and how to cancel.",
      "Send a reminder before the booking.",
      "Show the cancellation rule before the customer confirms.",
    ],
    check: "A test booking sends a confirmation and a reminder, and both say how to cancel or move it.",
    who: "agent", phase: "build", effort: "hour", applies: { needs: ["takes_bookings"] },
  },
  {
    id: "forms.booking-flow",
    area: "forms",
    title: "Test a full booking",
    why: "A booking flow that fails on a phone loses the customer at the last step.",
    how: [
      "Book a slot as a customer, on a phone.",
      "Check the time zone, the confirmation and the reminder.",
      "Cancel or move the booking and check the owner is told.",
    ],
    check: "A test booking shows in the owner's calendar at the right time, and the confirmation arrives.",
    who: "agent", phase: "before_launch", effort: "hour", core: true, applies: { needs: ["takes_bookings"] },
  },
  {
    id: "forms.quote-upload",
    area: "forms",
    title: "Let people attach photos or files to a quote request",
    why: "A quote without a photo of the job means a second round of messages.",
    how: [
      "Add a file field that accepts photos and PDFs.",
      "Limit the size and type, and say so next to the field.",
      "Store uploads away from the web root.",
    ],
    check: "A test request with a photo arrives with the photo attached, and an oversized file shows a clear error.",
    who: "agent", phase: "build", effort: "hour",
    applies: { types: ["trades", "cleaning_service", "auto_repair", "b2b_manufacturer", "wedding_vendor"] },
  },

  /* ----------------------------------- Email ---------------------------------- */
  {
    id: "email.mailbox",
    area: "email",
    title: "Set up a mailbox on the domain",
    why: "Mail from a free address cannot be authenticated for the domain.",
    how: [
      "The owner picks a mail provider, creates the mailbox and turns on DKIM signing.",
      "The owner sends you the DNS records the provider shows.",
      "The owner says which address gets website enquiries and who answers them.",
    ],
    check: "A message sent to the new address arrives, and a reply comes from the same address.",
    who: "owner",
    ask: "Create a mailbox on your domain with your mail provider, turn on DKIM, and tell me which address gets website enquiries.",
    phase: "before_build", effort: "minutes", applies: {},
  },
  {
    id: "email.spf-dkim-dmarc",
    area: "email",
    title: "Authenticate mail: SPF, DKIM and DMARC",
    why: "Mail without them is more likely to land in spam, and the address is easier to fake.",
    how: [
      "Publish one SPF record that lists every sender and needs no more than 10 DNS lookups.",
      "Publish the DKIM record each sender gives you.",
      "Publish a DMARC record that starts v=DMARC1; p=none, read the reports, then tighten the policy.",
    ],
    check: "dig TXT DOMAIN shows one v=spf1 record, dig TXT _dmarc.DOMAIN starts with v=DMARC1, and a test message shows spf, dkim and dmarc pass.",
    who: "agent", phase: "before_launch", effort: "hour", core: true, applies: {},
  },
  {
    id: "email.transactional",
    area: "email",
    title: "Send automatic mail through a mail service",
    why: "Receipts and reset links sent from the web server often land in spam.",
    how: [
      "Send receipts, confirmations and resets through a transactional mail service.",
      "Use a subdomain for it, with its own SPF and DKIM records.",
      "Put the business name in the sender and write each message in plain words.",
    ],
    check: "Each automatic message arrives in a test inbox, outside spam, and its headers show dkim pass.",
    who: "agent", phase: "build", effort: "hour", applies: { needs: ["has_accounts", "sells_online", "takes_bookings"] },
  },
  {
    id: "email.list",
    area: "email",
    title: "Create the mailing list account",
    why: "A list kept in a helper's account cannot be moved when the helper leaves.",
    how: [
      "The owner creates the list in a mail platform under their own account and invites you.",
      "Connect the sending domain with its own SPF and DKIM records.",
    ],
    check: "The list account is in the owner's name and sends from the domain.",
    who: "owner",
    ask: "Create the mailing list account in your own name and invite me.",
    phase: "build", effort: "minutes", applies: { types: MAILING_LIST_TYPES },
  },
  {
    id: "email.signup",
    area: "email",
    title: "Add a sign-up with confirmed opt-in",
    why: "A list built without confirmation fills with wrong addresses and complaints.",
    how: [
      "Say what the subscriber gets and how often.",
      "Send a confirmation message and add the address only after the click.",
      "Put a working unsubscribe link in every message.",
    ],
    check: "A test sign-up gets a confirmation message, joins only after the click, and can unsubscribe with one click.",
    who: "agent", phase: "build", effort: "hour", applies: { types: MAILING_LIST_TYPES },
  },
  {
    id: "email.bulk-rules",
    area: "email",
    title: "Meet the bulk sender rules",
    why: "Large mailbox providers reject or junk bulk mail that breaks their sender rules.",
    how: [
      "Add List-Unsubscribe headers for one-click unsubscribe: Gmail requires it above 5,000 messages a day.",
      "Keep the spam complaint rate under 0.3%.",
      "Remove addresses that bounce.",
    ],
    check: "Marketing mail carries List-Unsubscribe headers, and the provider's dashboard shows a complaint rate under 0.3%.",
    who: "agent", phase: "after_launch", effort: "minutes", applies: { types: MAILING_LIST_TYPES },
  },

  /* --------------------------- Payments and checkout -------------------------- */
  {
    id: "payments.account",
    area: "payments",
    title: "Open the payment account in the owner's name",
    why: "The provider checks the owner's identity and pays the owner's bank.",
    how: [
      "The owner opens the account and completes the identity checks.",
      "The owner invites you with a developer role.",
      "The owner names who handles refunds and disputes.",
    ],
    check: "The account is approved for live payments, and payouts go to the owner's bank.",
    who: "owner",
    ask: "Open the payment provider account yourself (it needs your ID and bank details) and invite me as a developer.",
    phase: "before_build", effort: "hour", applies: { needs: ["sells_online"] },
  },
  {
    id: "payments.checkout",
    area: "payments",
    title: "Build the checkout on the provider's hosted fields",
    why: "Card numbers that touch your own server put the card security burden on the business.",
    how: [
      "Use the provider's hosted checkout or hosted card fields.",
      "Show the full price with tax and delivery before the customer pays.",
      "Send the customer to a clear confirmation page.",
    ],
    check: "No card number is posted to your own server, and the total on the last step matches the charge.",
    who: "agent", phase: "build", effort: "day", core: true, applies: { needs: ["sells_online"] },
  },
  {
    id: "payments.webhooks",
    area: "payments",
    title: "Fulfil orders from verified webhooks",
    why: "An order fulfilled from the browser redirect can be faked or lost.",
    how: [
      "Fulfil from the provider's webhook, not from the redirect.",
      "Verify the signature on every event.",
      "Make the handler safe to run twice for the same event.",
    ],
    check: "An event with a bad signature is rejected, and a replayed event fulfils the order only once.",
    who: "agent", phase: "build", effort: "hour", applies: { needs: ["sells_online"] },
  },
  {
    id: "payments.receipts",
    area: "payments",
    title: "Send an order confirmation",
    why: "A customer with no confirmation cannot tell whether the order worked, and may pay twice.",
    how: [
      "Send a message with the items, the total and the order number.",
      "Say what happens next and how to get help.",
      "Send it through the domain's mail service.",
    ],
    check: "A test order sends a confirmation with the items, the total and how to get help.",
    who: "agent", phase: "build", effort: "minutes", applies: { needs: ["sells_online"] },
  },
  {
    id: "payments.terms",
    area: "payments",
    title: "Agree delivery, returns, refunds and tax",
    why: "Selling rules differ by country and product, and guesses here are costly to fix.",
    how: [
      "Ask the owner for the delivery, returns and refund rules.",
      "The owner checks with an accountant how tax applies to what they sell and where.",
      "Publish the rules and link them from the footer and the checkout.",
    ],
    check: "Delivery, returns and refund pages are linked from the footer and the checkout, and a test order shows the tax line the owner confirmed.",
    who: "both",
    ask: "Tell me your delivery, returns and refund rules, and ask your accountant how tax applies to what you sell.",
    phase: "before_launch", effort: "hour", applies: { needs: ["sells_online"] },
  },
  {
    id: "payments.test-orders",
    area: "payments",
    title: "Run test orders for success and failure",
    why: "A checkout tested only on the happy path fails on the first declined card.",
    how: [
      "Pay with a test card that succeeds.",
      "Pay with a test card that is declined.",
      "Abandon a payment half way and check nothing is fulfilled.",
    ],
    check: "The paid test order is fulfilled once, and the declined one shows a clear message and fulfils nothing.",
    who: "agent", phase: "before_launch", effort: "hour", core: true, applies: { needs: ["sells_online"] },
  },
  {
    id: "payments.product-pages",
    area: "payments",
    title: "Complete every product page",
    why: "A product page without price, availability or delivery facts cannot close a sale.",
    how: [
      "Show the name, price, currency, availability, options and photos.",
      "Show delivery and returns facts on the page.",
      "Add Product markup with offers.price and priceCurrency that match the page.",
    ],
    check: "Every product page shows price, currency and availability, and its Product markup passes the Rich Results Test.",
    who: "agent", phase: "build", effort: "day",
    applies: { needs: ["sells_online"], types: ["ecommerce", "local_shop", "marketplace_seller", "b2b_manufacturer", "musician_artist", "cafe_bakery"] },
  },
  {
    id: "payments.shipping",
    area: "payments",
    title: "Set delivery zones and rates",
    why: "A delivery cost that changes at the last step gives the customer a reason to abandon the order.",
    how: [
      "Enter the zones, rates and delivery times the owner gave.",
      "Show the delivery cost before the last step.",
      "Say clearly when an address is outside the zones.",
    ],
    check: "An address inside a zone gets the right rate, and one outside is told the shop does not deliver there.",
    who: "agent", phase: "build", effort: "hour",
    applies: { needs: ["sells_online"], types: ["ecommerce", "local_shop", "marketplace_seller", "b2b_manufacturer", "cafe_bakery", "musician_artist"] },
  },
  {
    id: "payments.stock",
    area: "payments",
    title: "Keep stock in step with sales",
    why: "Selling something that is out of stock means a refund and an apology.",
    how: ["Use one place as the source of the stock count.", "Lower the count on each paid order.", "Stop sales or show a notice at zero."],
    check: "An item set to zero stock cannot be bought, and a paid test order lowers the count.",
    who: "agent", phase: "build", effort: "hour",
    applies: { needs: ["sells_online"], types: ["ecommerce", "local_shop", "marketplace_seller"] },
  },
  {
    id: "payments.digital-delivery",
    area: "payments",
    title: "Deliver digital goods only after payment",
    why: "A download link that anyone can guess gives the product away.",
    how: [
      "Grant access from the verified payment event.",
      "Use links that expire or need a login.",
      "Send the access details in the order confirmation.",
    ],
    check: "The access link works after a paid test order and fails for a guessed address.",
    who: "agent", phase: "build", effort: "hour",
    applies: { needs: ["sells_online"], types: ["course_creator", "musician_artist", "photographer", "newsletter", "podcast"] },
  },
  {
    id: "payments.subscriptions",
    area: "payments",
    title: "Let customers manage a recurring payment",
    why: "A subscription that is hard to cancel brings disputes and chargebacks.",
    how: [
      "Add a page where the customer can change plan, update the card and cancel.",
      "Handle failed payments with a retry and a notice.",
      "Send a message before each renewal where the provider supports it.",
    ],
    check: "A test customer can change plan, update the card and cancel without contacting support.",
    who: "agent", phase: "build", effort: "hour",
    applies: { needs: ["sells_online"], types: ["saas", "mobile_app", "developer_tool", "course_creator", "newsletter", "gym_studio", "nonprofit"] },
  },
  {
    id: "payments.payouts",
    area: "payments",
    title: "Pay sellers through the payment provider",
    why: "Money held for other people in your own account is hard to split, refund and account for.",
    how: [
      "Use a payment provider that splits a payment between the site and the seller.",
      "Have each seller finish the provider's own checks before their first payout.",
      "Send refunds through the same payment, so the fee and the seller's share are both corrected.",
    ],
    check: "A test order shows the seller's share and the site's fee as separate amounts in the provider's dashboard, and a test refund corrects both.",
    who: "agent", phase: "build", effort: "day",
    applies: { needs: ["sells_online"], types: ["marketplace"] },
  },

  /* ----------------------------- Accounts and data ---------------------------- */
  {
    id: "accounts.data-map",
    area: "accounts",
    title: "List what personal data the site collects and where it goes",
    why: "Without this list nobody can write an honest privacy policy or answer a data request.",
    how: [
      "List each form, tag and tool that takes personal data.",
      "For each, note what is collected, why, where it is stored and for how long.",
      "Ask the owner to accept the data agreement each tool offers.",
    ],
    check: "One list names each kind of personal data, why it is collected, where it is stored and for how long.",
    who: "agent", phase: "before_build", effort: "hour", applies: { needs: ["collects_personal_data"] },
  },
  {
    id: "accounts.auth",
    area: "accounts",
    title: "Use a proven login system",
    why: "Hand-written password code is where account break-ins start.",
    how: [
      "Use an auth service or a maintained library.",
      "Offer a login that suits the audience: email link, password or a sign-in provider.",
      "Verify the email address before the account can do anything that matters.",
    ],
    check: "Sign up, log out and log in again all work, and an unverified address cannot use the account.",
    who: "agent", phase: "build", effort: "day", core: true, applies: { needs: ["has_accounts"] },
  },
  {
    id: "accounts.sessions",
    area: "accounts",
    title: "Lock down session cookies",
    why: "A session cookie that scripts or other sites can read can be stolen.",
    how: [
      "Set Secure, HttpOnly and SameSite on the session cookie.",
      "End the session on logout and after a period without use.",
      "Slow down repeated failed logins.",
    ],
    check: "The Set-Cookie header shows Secure, HttpOnly and SameSite, and repeated failed logins are slowed or blocked.",
    who: "agent", phase: "build", effort: "hour", applies: { needs: ["has_accounts"] },
  },
  {
    id: "accounts.roles",
    area: "accounts",
    title: "Separate admin and customer access",
    why: "One missing check lets a customer open the admin pages.",
    how: ["Check the role on the server for every admin route.", "Give each staff member their own login.", "Log admin actions."],
    check: "A customer account gets 403 or a redirect on every admin address.",
    who: "agent", phase: "build", effort: "hour", applies: { needs: ["has_accounts"] },
  },
  {
    id: "accounts.delete-export",
    area: "accounts",
    title: "Let people export and delete their account",
    why: "People who cannot leave cleanly complain, and data rights differ by country.",
    how: [
      "Add a way to download the account's data.",
      "Add a way to delete the account, with a confirmation step.",
      "Ask the owner to confirm with a lawyer which data rights apply.",
    ],
    check: "A test user can download their data and delete the account, and the login stops working afterwards.",
    who: "agent", phase: "build", effort: "hour", applies: { needs: ["has_accounts"] },
  },
  {
    id: "accounts.reset",
    area: "accounts",
    title: "Test password reset and recovery",
    why: "A weak reset flow is a second way into every account.",
    how: [
      "Request a reset for a real and for an unknown address.",
      "Use the link, then try it a second time.",
      "Check the old password no longer works.",
    ],
    check: "A reset link works once and then expires, and the page does not reveal whether an address has an account.",
    who: "agent", phase: "before_launch", effort: "minutes", applies: { needs: ["has_accounts"] },
  },
  {
    id: "accounts.retention",
    area: "accounts",
    title: "Delete personal data that is no longer needed",
    why: "Old enquiries and logs are a risk with no benefit.",
    how: [
      "Set a deletion schedule for form entries, logs and backups.",
      "Automate it where the tool allows.",
      "Write the schedule into the personal data list.",
    ],
    check: "Form entries and logs older than the schedule in the personal data list are gone.",
    who: "agent", phase: "after_launch", effort: "minutes", applies: { needs: ["collects_personal_data"] },
  },

  /* --------------------------- Analytics and consent -------------------------- */
  {
    id: "analytics.install",
    area: "analytics",
    title: "Install analytics and record the primary action",
    why: "Without numbers nobody can tell whether the site makes the main thing happen.",
    how: [
      "Ask the owner to create the analytics account and invite you: a cookieless tool needs less consent work.",
      "Add the tag to every page without blocking the page.",
      "Send one event when the primary action completes, from the confirmation step.",
    ],
    check: "A test visit shows in the real-time view, and completing the primary action once shows one event.",
    who: "agent", phase: "build", effort: "hour", core: true, applies: {},
  },
  {
    id: "analytics.consent",
    area: "analytics",
    title: "Ask for consent before optional cookies",
    why: "Rules on cookies and tracking differ by country, and tracking before consent can break them.",
    how: [
      "List every cookie and tag the site sets.",
      "Load analytics and ad tags only after the visitor agrees, where the owner's lawyer says consent is needed.",
      "Make refusing as easy as accepting, and keep a way to change the choice.",
      "If the site uses Google tags, set their consent defaults to denied before they load.",
    ],
    check: "On a first visit with no choice made, the browser stores no analytics or advertising cookie.",
    who: "agent", phase: "before_launch", effort: "hour", core: true, applies: { needs: ["eu_visitors"] },
  },

  /* ------------------------ Legal pages and compliance ------------------------ */
  {
    id: "legal.cookies",
    area: "legal",
    title: "Ask a lawyer about cookies, consent and accessibility duties",
    why: "Cookie and accessibility rules differ by country and by the kind of business.",
    how: [
      "The owner asks a lawyer which cookies need consent in the countries they serve.",
      "The owner asks whether accessibility law applies and whether a statement is needed.",
      "Write the answers into the project notes.",
    ],
    check: "The lawyer's answers on cookies and accessibility are saved in the project notes.",
    who: "owner",
    ask: "Ask a lawyer which cookies need consent where you trade, and whether accessibility law applies to your business.",
    phase: "before_build", effort: "minutes", applies: { needs: ["eu_visitors"] },
  },
  {
    id: "legal.privacy",
    area: "legal",
    title: "Draft and publish the privacy policy",
    why: "Visitors and regulators expect to see what the site collects and why.",
    how: [
      "Draft it from what the site collects: what, why, where it goes, how long it is kept and who to contact.",
      "Mark it as a draft until the owner's lawyer has checked it: confirm with a lawyer for your country.",
      "Link it from the footer and next to every form.",
    ],
    check: "/privacy returns 200, is linked from the footer and next to every form, and names a contact for data requests.",
    who: "agent", phase: "before_launch", effort: "hour", core: true, applies: {},
  },
  {
    id: "legal.terms",
    area: "legal",
    title: "Draft and publish the terms",
    why: "Without terms, every dispute about a sale, a booking or an account starts from nothing.",
    how: [
      "Draft terms that cover what is sold, payment, cancellation and liability.",
      "Mark them as a draft until the owner's lawyer has checked them: confirm with a lawyer for your country.",
      "Show them before a customer pays, books or signs up.",
    ],
    check: "The terms page is linked from the footer and shown before a customer pays, books or signs up.",
    who: "agent", phase: "before_launch", effort: "hour", applies: { needs: ["sells_online", "has_accounts", "takes_bookings"] },
  },
  {
    id: "legal.cookie-page",
    area: "legal",
    title: "Publish a cookie page that matches the site",
    why: "A cookie list that does not match what the browser shows misleads the visitor.",
    how: [
      "List every cookie the site sets, with its purpose and lifetime.",
      "Link the page from the footer and the consent banner.",
      "Check the list again after adding any new tool.",
    ],
    check: "The cookie page lists every cookie the browser shows after accepting, and no others.",
    who: "agent", phase: "before_launch", effort: "minutes", applies: { needs: ["eu_visitors"] },
  },
  {
    id: "legal.review",
    area: "legal",
    title: "Have a lawyer check the legal pages",
    why: "What a website must say differs by country, and a template cannot know the owner's case.",
    how: [
      "Send the owner the drafts of the privacy policy and the other legal pages.",
      "The owner asks a lawyer to check them for the countries they serve.",
      "The owner asks which company details the site must show.",
    ],
    check: "The owner confirms in writing that a lawyer has checked the legal pages, or that they accept them unchecked.",
    who: "owner",
    ask: "Have a lawyer in your country check the legal pages I draft, and tell me which company details to show.",
    phase: "before_launch", effort: "day", applies: {},
  },
  {
    id: "legal.company-details",
    area: "legal",
    title: "Show the company details the owner's adviser lists",
    why: "A missing or guessed company detail can break local rules, and those rules differ by country.",
    how: [
      "Ask the owner for the details their lawyer or accountant says the site must show.",
      "Put them in the footer or on a legal notice page.",
      "Do not guess a registration or tax number.",
    ],
    check: "The footer or a legal notice page shows exactly the details the owner supplied.",
    who: "agent", phase: "before_launch", effort: "minutes", applies: {},
  },
  {
    id: "legal.content-rights",
    area: "legal",
    title: "Use only fonts, images and text you may use",
    why: "An unlicensed photo or font can bring a bill long after launch.",
    how: [
      "List every font, image, icon and quoted text that is not the owner's.",
      "Record the licence or the permission for each.",
      "Replace anything without one.",
    ],
    check: "Every font, image, icon and quoted text has a licence or the owner's permission on file.",
    who: "agent", phase: "before_launch", effort: "hour", applies: {},
  },
  {
    id: "legal.accessibility-statement",
    area: "legal",
    title: "Publish an accessibility statement if one is needed",
    why: "Where a statement is required, leaving it out is itself a failure.",
    how: [
      "Act on the lawyer's answer about accessibility duties.",
      "If a statement is needed, say what was tested, what is known to fail and how to report a problem.",
      "Link it from the footer.",
    ],
    check: "A statement is linked from the footer, or the project notes record that the lawyer said none is needed.",
    who: "agent", phase: "before_launch", effort: "minutes", applies: { needs: ["eu_visitors"] },
  },
  {
    id: "legal.regulator-rules",
    area: "legal",
    title: "Show what the regulator or trade body requires",
    why: "Regulated trades have rules about what a website must show, and they differ by country.",
    how: [
      "Take the list the owner got from their regulator or trade body.",
      "Put each item where the list says: licence numbers, registrations, disclaimers.",
      "Do not add a badge or membership the owner has not confirmed.",
    ],
    check: "Each item on the owner's list from the regulator is on the site where the list says.",
    who: "agent", phase: "before_launch", effort: "hour",
    applies: { types: ["law_firm", "accountant", "clinic", "real_estate", "trades", "auto_repair", "school_tutor", "tour_operator", "nonprofit", "car_dealer"] },
  },

  /* ------------------------------- Accessibility ------------------------------ */
  {
    id: "a11y.keyboard",
    area: "a11y",
    title: "Make everything work by keyboard",
    why: "Visitors who cannot use a mouse are locked out of any control that needs one.",
    how: [
      "Tab through each page: every link, button and field must be reachable in a sensible order.",
      "Keep a visible focus outline.",
      "Add a skip link to the main content, and make menus and dialogs close with Escape.",
    ],
    check: "With the keyboard alone you can reach and use every link, button and form, and the focused element is always visible.",
    who: "agent", phase: "build", effort: "hour", applies: {},
  },
  {
    id: "a11y.structure",
    area: "a11y",
    title: "Use real headings, landmarks and labels",
    why: "Screen readers move by headings and labels, and a page built from plain boxes gives them nothing.",
    how: [
      "Set the page language on the html element.",
      "Mark up headings as headings and wrap the page in header, nav, main and footer.",
      "Give every button and link a name that says what it does.",
    ],
    check: "Each page has a lang attribute, a main landmark and headings that outline its content, and no button or link has an empty name.",
    who: "agent", phase: "build", effort: "hour", applies: {},
  },
  {
    id: "a11y.zoom-motion",
    area: "a11y",
    title: "Support zoom and reduced motion",
    why: "Text that breaks when enlarged, or animation that cannot be stopped, shuts some visitors out.",
    how: [
      "Zoom each page to 200% and fix anything that overlaps or is cut off.",
      "Size text in relative units.",
      "Respect prefers-reduced-motion and give moving content a pause control.",
    ],
    check: "At 200% zoom nothing is cut off or overlaps, and with reduced motion set no animation plays on its own.",
    who: "agent", phase: "before_launch", effort: "hour", applies: {},
  },
  {
    id: "a11y.media",
    area: "a11y",
    title: "Caption video and transcribe audio",
    why: "Without captions or a transcript, deaf visitors and anyone with the sound off miss the content.",
    how: ["Add captions to every video with speech.", "Publish a transcript next to every audio item.", "Do not autoplay sound."],
    check: "Every video with speech has captions, every audio item has a transcript, and nothing plays sound on its own.",
    who: "agent", phase: "build", effort: "hour",
    applies: { types: ["podcast", "musician_artist", "course_creator", "school_tutor", "event", "wedding_vendor", "gym_studio"] },
  },
  {
    id: "a11y.audit",
    area: "a11y",
    title: "Run an accessibility check and fix what it finds",
    why: "Common failures such as missing labels stay invisible to a sighted mouse user until someone is locked out.",
    how: [
      "Run an automated checker such as axe or Lighthouse on one page of each type.",
      "Fix every error it reports.",
      "Complete the primary action once with a screen reader.",
    ],
    check: "An automated checker reports no accessibility error on one page of each type, and a screen reader can complete the primary action.",
    who: "agent", phase: "before_launch", effort: "hour", core: true, applies: {},
  },

  /* -------------------------------- Performance ------------------------------- */
  {
    id: "perf.core-web-vitals",
    area: "perf",
    title: "Meet the Core Web Vitals thresholds",
    why: "On a slow or jumpy page, visitors may leave or tap the wrong thing.",
    how: [
      "Measure one page of each type with PageSpeed Insights or Lighthouse on a phone profile.",
      "Fix the load time of the largest element first, then layout shifts, then slow interactions.",
      "Check the field data after launch, once the site has enough visits to show it.",
    ],
    check: "PageSpeed Insights, or Lighthouse where the preview needs a login, shows LCP at or under 2.5 s and CLS at or under 0.1 for one page of each type, and INP at or under 200 ms once field data exists.",
    who: "agent", phase: "before_launch", effort: "hour", core: true, applies: {},
  },
  {
    id: "perf.fonts",
    area: "perf",
    title: "Load fonts without hiding the text",
    why: "Text that stays invisible while a font loads makes the page look broken on a slow connection.",
    how: [
      "Host the font files with the site as WOFF2, and subset them.",
      "Set font-display: swap and preload only the font used on the first screen.",
      "Pick a fallback font with similar metrics so the text does not jump.",
    ],
    how_on: {
      nextjs: [
        "Load fonts with next/font so the files are hosted with the site.",
        "Apply the font class on the html element in the root layout.",
        "Load only the weights and subsets the design uses.",
      ],
    },
    check: "Text is readable before the web font arrives, and the swap does not move the layout.",
    who: "agent", phase: "build", effort: "minutes", applies: {},
  },
  {
    id: "perf.third-party",
    area: "perf",
    title: "Cut third-party scripts to the ones in use",
    why: "Each chat widget, tag and embed slows every page for every visitor.",
    how: [
      "List every third-party script and who asked for it.",
      "Remove the ones nobody uses.",
      "Load the rest after the page is usable, and load embeds only on click.",
    ],
    check: "Every third-party script on the site is on a written list with a named owner, and none blocks the first render.",
    who: "agent", phase: "before_launch", effort: "hour", applies: {},
  },
  {
    id: "perf.caching",
    area: "perf",
    title: "Cache static files and keep the server fast",
    why: "Without caching, every visit downloads the same files again and waits on the server.",
    how: [
      "Give static files with a hash in the name a long Cache-Control lifetime.",
      "Serve pages through the host's CDN, with compression on.",
      "Measure the time to first byte from the region the customers are in.",
    ],
    check: "curl -sI on a static file shows a Cache-Control max-age, and the time to first byte is at or under 0.8 s from the customers' region.",
    who: "agent", phase: "before_launch", effort: "minutes", applies: {},
  },

  /* ---------------------------------- SEO base -------------------------------- */
  {
    id: "seo.titles",
    area: "seo",
    title: "Give every page its own title and description",
    why: "Pages that share a title look the same in search results and in browser tabs.",
    how: [
      "Write a title that names the page and the business.",
      "Write a description that says what the visitor gets, in plain words.",
      "Make the main heading say the same thing as the title.",
    ],
    how_on: {
      nextjs: [
        "Export metadata or generateMetadata from each page.",
        "Set title.template and title.default in the root layout so the business name is added once.",
        "Read the rendered head of one page of each type.",
      ],
    },
    check: "Every page has a title and a description, and no two pages share either.",
    who: "agent", phase: "build", effort: "hour", core: true, applies: {},
  },
  {
    id: "seo.canonical",
    area: "seo",
    title: "Set a canonical address on every page",
    why: "The same page reachable at several addresses splits its links between the copies.",
    how: [
      "Add a canonical link with the page's own full https address.",
      "Pick one form for trailing slashes and letter case, and redirect the other.",
      "Keep tracking parameters out of canonical addresses.",
    ],
    check: "Every page has one canonical link, and it points to the page's own https address on the main host.",
    who: "agent", phase: "build", effort: "minutes", applies: {},
  },
  {
    id: "seo.robots-txt",
    area: "seo",
    title: "Publish robots.txt",
    why: "A wrong robots.txt can hide the whole site, and a missing one gives crawlers no pointer to the sitemap.",
    how: [
      "Call make_seo_files with the owner's AI crawler choice as ai_crawlers, and serve the robots.txt it returns at the root of the main host.",
      "Allow the public pages and disallow only what should not be crawled, such as the admin area.",
      "Add a Sitemap line with the full address of the sitemap.",
    ],
    how_on: {
      nextjs: [
        "Add app/robots.ts, or a static app/robots.txt.",
        "Return the rules, the owner's AI crawler choice and the sitemap address from it.",
        "Open /robots.txt on the deployed site and read it.",
      ],
    },
    check: "curl -s https://DOMAIN/robots.txt returns 200 with a Sitemap line, no rule blocks a public page from search, and the AI crawler rules match the owner's choice.",
    who: "agent", phase: "before_launch", effort: "minutes", tool: "make_seo_files", applies: {},
  },
  {
    id: "seo.sitemap",
    area: "seo",
    title: "Publish an XML sitemap",
    why: "A new site has few links pointing at it, so crawlers may not find its deeper pages without a sitemap.",
    how: [
      "Call make_seo_files with the site facts and the page list: it returns sitemap.xml and the commands that prove it is live.",
      "List only canonical, indexable addresses that return 200.",
      "Write it again whenever pages are added or removed.",
    ],
    how_on: {
      nextjs: [
        "Add app/sitemap.ts that returns every public address.",
        "Call make_seo_files with stack nextjs for the contents.",
        "Open /sitemap.xml on the deployed site and check each address returns 200.",
      ],
    },
    check: "https://DOMAIN/sitemap.xml returns 200, and every address in it returns 200 and is its own canonical.",
    who: "agent", phase: "before_launch", effort: "minutes", core: true, tool: "make_seo_files", applies: {},
  },
  {
    id: "seo.structured-data",
    area: "seo",
    title: "Add structured data that matches the page",
    why: "Markup that disagrees with the visible page misleads search engines and assistants about the business.",
    how: [
      "Add the JSON-LD types listed under schema for each page in this plan: make_seo_files writes the blocks.",
      "Fill them only with facts that are visible on the page.",
      "Test one page of each type in the Rich Results Test.",
    ],
    check: "One page of each type passes the Rich Results Test or the Schema Markup Validator with no error, and its values match the visible page.",
    who: "agent", phase: "build", effort: "hour", tool: "make_seo_files", applies: {},
  },
  {
    id: "seo.internal-links",
    area: "seo",
    title: "Link every page from another page",
    why: "A page with no link pointing to it is hard for visitors and crawlers to find.",
    how: [
      "Crawl the site and list the pages with no inbound link.",
      "Link each one from a related page, with text that says what it is.",
      "Replace link text such as click here with the name of the target.",
    ],
    check: "A crawl of the site finds no page in the sitemap without an inbound link.",
    who: "agent", phase: "before_launch", effort: "hour", applies: {},
  },
  {
    id: "seo.hreflang",
    area: "seo",
    title: "Add hreflang links between language versions",
    why: "Without them a search engine may show a visitor the wrong language version.",
    how: [
      "On each page, list every language version including the page itself.",
      "Make sure each version links back to the others.",
      "Add an x-default entry for visitors whose language is not covered.",
    ],
    check: "Each page lists itself and every other language version in hreflang, each of those links back, and an x-default entry exists.",
    who: "agent", phase: "build", effort: "hour", applies: { needs: ["multi_language"] },
  },
  {
    id: "seo.redirects",
    area: "seo",
    title: "Redirect every address of the old site",
    why: "When a site replaces an old one, each old address that returns 404 throws away its visitors and links.",
    how: [
      "List the old site's addresses from its sitemap, analytics and search data.",
      "Map each one to the closest new page with a permanent redirect.",
      "Test the whole list after the switch.",
    ],
    check: "Every address on the old site's list returns 301 or 308 to a live page, or there was no earlier site.",
    who: "agent", phase: "before_launch", effort: "hour", applies: {},
  },
  {
    id: "seo.audit",
    area: "seo",
    title: "Run an SEO audit on the built pages",
    why: "Small faults such as a missing description or a blocked page stay invisible until a crawler meets them.",
    how: [
      "Call audit_seo on the home page and one page of each type.",
      "Apply its fix_first list in order.",
      "Call it again to confirm.",
    ],
    check: "audit_seo returns grade A or B with no critical or high finding for the home page and one page of each type.",
    who: "agent", phase: "before_launch", effort: "hour", tool: "audit_seo", applies: {},
  },
  {
    id: "seo.noindex-leftovers",
    area: "seo",
    title: "Remove noindex and staging leftovers",
    why: "A noindex tag carried over from staging keeps the live site out of search.",
    how: [
      "Search the built pages and the response headers for noindex.",
      "Remove staging passwords, test banners and links to preview addresses.",
      "Check the canonical links point at the live domain, not the preview.",
    ],
    check: "curl -s https://DOMAIN | grep -i noindex finds nothing, and curl -sI https://DOMAIN shows no X-Robots-Tag: noindex.",
    who: "agent", phase: "launch_day", effort: "minutes", core: true, applies: {},
  },
  {
    id: "seo.search-console",
    area: "seo",
    title: "Verify the site in the webmaster tools",
    why: "Without them nobody sees crawl errors or which pages are indexed.",
    how: [
      "The owner adds the domain to Google Search Console and Bing Webmaster Tools under their own account.",
      "Add the DNS record each one asks for.",
      "The owner invites you as a user, then you submit the sitemap in both.",
    ],
    check: "Both tools show the domain as verified, and the sitemap is submitted with no error.",
    who: "both",
    ask: "Add the site to Google Search Console and Bing Webmaster Tools under your own account and invite me as a user.",
    phase: "launch_day", effort: "minutes", applies: {},
  },

  /* ------------------------------ AEO and GEO base ---------------------------- */
  {
    id: "aeo.answer-first",
    area: "aeo",
    title: "Answer the main questions in plain text on the page",
    why: "Assistants and search engines quote what they can read, and text locked in images or scripts is not readable to them.",
    how: [
      "List the questions customers ask: what it is, who it is for, the price, where, how to start.",
      "Answer each in a short paragraph under a heading that states the question.",
      "Make sure the answers are in the HTML the server sends.",
    ],
    check: "curl -s on each key page returns the answers as text in the HTML, before any script runs.",
    who: "agent", phase: "build", effort: "hour", applies: {},
  },
  {
    id: "aeo.entity",
    area: "aeo",
    title: "Describe the business the same way everywhere",
    why: "When the name and details differ from place to place, search engines and assistants may treat them as different businesses.",
    how: [
      "Use the exact same business name and one-line description on the site and on every profile.",
      "Add the business markup to the home page, with sameAs links to the real profiles.",
      "Put the same facts on the about page as plain text.",
    ],
    check: "The home page markup validates, its name matches the visible name, and every sameAs link opens a real profile of this business.",
    who: "agent", phase: "build", effort: "minutes", applies: {},
  },
  {
    id: "aeo.sources",
    area: "aeo",
    title: "Back facts with sources and dates",
    why: "A figure with no source or date cannot be checked by a reader.",
    how: ["Link each figure and quote to its original source.", "Show the date each page was last updated.", "Remove figures you cannot trace."],
    check: "Every figure and quote links to its source, and each article shows an update date.",
    who: "agent", phase: "build", effort: "hour", applies: { needs: ["publishes_content"] },
  },
  {
    id: "aeo.crawler-policy",
    area: "aeo",
    title: "Decide which AI crawlers may read the site",
    why: "Whether AI crawlers may read the site is the owner's choice, not a default.",
    how: [
      "Explain the two kinds: crawlers for AI search answers and crawlers that collect training data.",
      "The owner chooses allow or block for each kind.",
      "Save the choice in the project notes: seo.robots-txt writes it into the file.",
    ],
    check: "The project notes hold the owner's choice, allow or block, for each of the two kinds.",
    who: "both",
    ask: "Tell me whether AI search crawlers and AI training crawlers may read your site: yes or no for each.",
    phase: "before_build", effort: "minutes", applies: {},
  },
  {
    id: "aeo.llms-txt",
    area: "aeo",
    title: "Add an llms.txt file if the owner wants one",
    why: "Nothing breaks without it: llms.txt is a proposal, not a standard, and it only offers AI tools a short map of the site.",
    how: [
      "Call make_seo_files to draft it from the page list.",
      "Serve it at /llms.txt as plain text.",
      "Treat it as optional: it is not a ranking factor.",
    ],
    check: "https://DOMAIN/llms.txt returns 200 as plain text and lists the main pages, or the owner chose to skip it.",
    who: "agent", phase: "before_launch", effort: "minutes", tool: "make_seo_files", applies: {},
  },
  {
    id: "aeo.check-answers",
    area: "aeo",
    title: "Check what assistants say about the business",
    why: "Wrong facts in AI answers go unnoticed unless someone asks.",
    how: [
      "Ask two or three assistants what the business does, where it is and what it costs.",
      "Note every wrong or missing fact.",
      "Fix the source: the page, profile or listing the wrong fact came from.",
    ],
    check: "A dated note lists the questions asked, the answers given, and the fixes made to the site or its listings.",
    who: "agent", phase: "after_launch", effort: "hour", applies: {},
  },

  /* ----------------------------- Social and sharing --------------------------- */
  {
    id: "social.og-tags",
    area: "social",
    title: "Add share tags and a share image",
    why: "A link shared without them shows a bare address or a random image.",
    how: [
      "Add og:title, og:description, og:url and og:image to every page.",
      "Make the share image at least 1200 by 630 pixels, with the name readable when small.",
      "Use full https addresses in the tags.",
    ],
    how_on: {
      nextjs: [
        "Set openGraph in the metadata export of the root layout and of each page that differs.",
        "Add an opengraph-image file next to the page for the share image.",
        "Set metadataBase so relative addresses resolve to the live domain.",
      ],
    },
    check: "One page of each type has og:title, og:description and an og:image of at least 1200 by 630 pixels that returns 200.",
    who: "agent", phase: "build", effort: "minutes", applies: {},
  },
  {
    id: "social.profiles",
    area: "social",
    title: "Claim the social profiles and link them",
    why: "An unclaimed name can be taken by someone else.",
    how: [
      "The owner claims the business name on the networks their customers use.",
      "Use the same name, logo and description on each.",
      "Link the profiles from the footer, and the site from each profile.",
    ],
    check: "Each profile link in the footer opens the business's own page, and each profile links back to DOMAIN.",
    who: "both",
    ask: "Claim your business name on the social networks your customers use and send me the links.",
    phase: "before_launch", effort: "minutes", applies: {},
  },
  {
    id: "social.launch-post",
    area: "social",
    title: "Prepare the launch announcement",
    why: "Existing customers will not know the site exists unless someone tells them.",
    how: [
      "Call make_creatives for the announcement images in each network's size.",
      "Draft the post text from real facts for the owner to approve.",
      "The owner posts it and tells existing customers.",
    ],
    check: "The owner has approved the announcement text and images, and the post is scheduled or published.",
    who: "both",
    ask: "Approve the launch announcement I draft, then post it and tell your existing customers.",
    phase: "launch_day", effort: "hour", tool: "make_creatives", applies: {},
  },
  {
    id: "social.preview-test",
    area: "social",
    title: "Test how links look when shared",
    why: "Networks cache share previews, so a wrong first preview keeps showing after the page is fixed.",
    how: [
      "Paste the home page and one inner page into a message app and into a network's post preview.",
      "Fix a wrong title, description or image.",
      "Ask the network to fetch the page again.",
    ],
    check: "A link to the home page and to one inner page shows the right title, description and image when shared.",
    who: "agent", phase: "launch_day", effort: "minutes", applies: {},
  },

  /* -------------------------------- Local presence ---------------------------- */
  {
    id: "local.business-profile",
    area: "local",
    title: "Claim and verify the Google Business Profile",
    why: "Without it the business may be missing from the map, or show details someone else entered.",
    how: [
      "The owner claims or creates the profile under their own account and completes verification.",
      "Set the category, hours, phone, website and photos from the facts file.",
      "The owner adds you as a manager.",
    ],
    check: "The profile shows as verified, and its name, address, phone and hours match the website exactly.",
    who: "owner",
    ask: "Claim and verify your Google Business Profile under your own account and add me as a manager.",
    phase: "before_launch", effort: "hour", applies: { needs: ["local"] },
  },
  {
    id: "local.nap",
    area: "local",
    title: "Show the name, address and phone the same way everywhere",
    why: "Small differences between the site and the listings leave customers and machines unsure which details are right.",
    how: [
      "Put the name, address and phone in the footer and on the contact page as text.",
      "Copy them exactly from the facts file.",
      "Use the same spelling and format in every profile and listing.",
    ],
    check: "The name, address and phone on the site match the facts file and the business profile character for character.",
    who: "agent", phase: "build", effort: "minutes", core: true, applies: { needs: ["local"] },
  },
  {
    id: "local.markup",
    area: "local",
    title: "Add LocalBusiness markup",
    why: "Without it machines have to guess the address, hours and area from loose text.",
    how: [
      "Add JSON-LD with the most specific business type that fits.",
      "Include the name, address, phone and opening hours from the facts file.",
      "Test it in the Rich Results Test.",
    ],
    check: "The home or contact page passes the Rich Results Test for local business with no error, and its values match the page.",
    who: "agent", phase: "build", effort: "minutes", tool: "make_seo_files", applies: { needs: ["local"] },
  },
  {
    id: "local.hours-map",
    area: "local",
    title: "Show hours, a map and directions",
    why: "A visitor who cannot tell whether the place is open, or how to get there, goes elsewhere.",
    how: [
      "Show opening hours as text, including holiday changes.",
      "Add a map, or a link that opens directions in the visitor's map app.",
      "Say where to park and how to get in if it is not obvious.",
    ],
    check: "The contact page shows the hours as text, and its directions link opens the right place in a map app.",
    who: "agent", phase: "build", effort: "minutes", applies: { needs: ["local"] },
  },
  {
    id: "local.service-area",
    area: "local",
    title: "Name the areas you serve",
    why: "A business that travels to customers gets enquiries from places it cannot reach unless the site says where it works.",
    how: ["List the towns or districts the owner named.", "Say what happens outside them.", "Set the same service area in the business profile."],
    check: "The site lists the areas served, and they match the service area in the business profile.",
    who: "agent", phase: "build", effort: "minutes",
    applies: { needs: ["local"], types: ["trades", "cleaning_service", "pet_services", "photographer", "wedding_vendor", "auto_repair", "school_tutor", "real_estate"] },
  },
  {
    id: "local.listings",
    area: "local",
    title: "Claim the other listings that matter",
    why: "A listing with an old phone or address sends customers to the wrong place.",
    how: [
      "The owner claims each profile under listings in this plan.",
      "Enter the same name, address, phone and hours as the website.",
      "Ask each site to remove duplicates.",
    ],
    check: "Each profile under listings in this plan is claimed by the owner and shows the same name, address and phone as the website.",
    who: "owner",
    ask: "Claim the listings I name, starting with Apple Business and Bing Places, or give me access to do it.",
    phase: "after_launch", effort: "hour", applies: { needs: ["local"] },
  },
  {
    id: "local.reviews",
    area: "local",
    title: "Make it easy to leave an honest review",
    why: "Customers who would leave a review often do not know where to do it.",
    how: [
      "Get the review link from the business profile.",
      "Give the owner a short message and a printed code that open it.",
      "Never offer a reward for a review, and never write one for a customer.",
    ],
    check: "The review link opens the review form for this business, and the owner has the message to send.",
    who: "agent", phase: "after_launch", effort: "minutes", applies: { needs: ["local"] },
  },

  /* ------------------------ Backups, monitoring and uptime -------------------- */
  {
    id: "ops.backups",
    area: "ops",
    title: "Back up the site and test a restore",
    why: "Without a tested backup, one bad update or a closed account can erase the site for good.",
    how: [
      "Keep the code in a repository, and export content and databases on a schedule.",
      "Keep 3 copies on 2 kinds of storage, with 1 of them away from the host.",
      "Restore a backup to a test site once.",
    ],
    check: "A backup less than a week old exists away from the host, and a test restore from it produced a working copy.",
    who: "agent", phase: "before_launch", effort: "hour", core: true, applies: {},
  },
  {
    id: "ops.errors",
    area: "ops",
    title: "Collect errors from the live site",
    why: "Errors that only visitors see stay broken until someone complains.",
    how: [
      "Turn on error logging at the host, or add an error tracker.",
      "Keep personal data out of the logs.",
      "Send new errors to the person who maintains the site.",
    ],
    check: "A test error thrown on the site shows up in the log or the tracker.",
    who: "agent", phase: "before_launch", effort: "minutes",
    applies: { needs: ["sells_online", "has_accounts", "takes_bookings", "collects_personal_data"] },
  },
  {
    id: "ops.uptime",
    area: "ops",
    title: "Monitor uptime and alert a person",
    why: "Without a monitor the owner learns the site is down from a customer.",
    how: [
      "Add an uptime monitor for the home page and the page with the primary action.",
      "Send alerts to the owner and to whoever maintains the site.",
      "Trigger a test alert.",
    ],
    check: "The monitor shows the site as up, and a test alert reached the owner.",
    who: "agent", phase: "launch_day", effort: "minutes", core: true, applies: {},
  },
  {
    id: "ops.status-page",
    area: "ops",
    title: "Publish a status page",
    why: "During an outage customers have nowhere to check what is happening.",
    how: ["Host the status page away from the product.", "Link it from the footer and the support page.", "Post a test notice, then remove it."],
    check: "The status page is on a different host from the product, is linked from the footer, and a test notice appeared on it.",
    who: "agent", phase: "before_launch", effort: "hour", applies: { types: ["saas", "developer_tool", "mobile_app", "marketplace"] },
  },
  {
    id: "ops.expiry-alerts",
    area: "ops",
    title: "Set reminders for renewals",
    why: "An expired domain, certificate or payment card takes the site and the email down together.",
    how: [
      "Note the renewal dates of the domain, hosting, mail and every paid tool.",
      "Check the certificate renews on its own.",
      "Add calendar reminders for the owner ahead of each date.",
    ],
    check: "The owner's calendar has a reminder before each renewal date, and the certificate is set to renew automatically.",
    who: "agent", phase: "after_launch", effort: "minutes", applies: {},
  },
  {
    id: "ops.handover",
    area: "ops",
    title: "Write the handover note",
    why: "If nobody wrote down where things are, the next person starts by guessing.",
    how: [
      "List every account, what it is for and who owns it. Never write a password in the note.",
      "Explain how to change text, add a page and roll back a bad change.",
      "Say who applies updates and how often, and who to call when something breaks.",
    ],
    check: "The owner has one note that lists every account and explains how to edit a page, undo a change and who applies updates.",
    who: "agent", phase: "after_launch", effort: "hour", applies: {},
  },

  /* --------------------------------- Launch day ------------------------------- */
  {
    id: "launch.audit",
    area: "launch",
    title: "Audit one page of each type before launch",
    why: "Faults that are not found before launch are found by customers.",
    how: [
      "Call audit_page on the home page and one page of each type.",
      "Fix every finding, most severe first.",
      "Save each page as it was before the fixes: verify_fix needs it.",
    ],
    check: "audit_page returns no critical or high finding for the home page and one page of each type.",
    who: "agent", phase: "before_launch", effort: "hour", core: true, tool: "audit_page", applies: {},
  },
  {
    id: "launch.verify-fixes",
    area: "launch",
    title: "Verify the fixes",
    why: "Without a second check, a fix that missed its target ships as if it worked.",
    how: [
      "Call verify_fix with each page before the fixes and after them.",
      "Fix anything it lists as persisting or introduced.",
    ],
    check: "verify_fix returns the verdict improved for each fixed page, with no introduced finding.",
    who: "agent", phase: "before_launch", effort: "minutes", tool: "verify_fix", applies: {},
  },
  {
    id: "launch.browsers",
    area: "launch",
    title: "Test in the browsers customers use",
    why: "A layout that works in one browser can break in another, and phone browsers differ most.",
    how: [
      "Open one page of each type in Chrome, Safari and Firefox, and on an iPhone and an Android phone.",
      "Complete the primary action in each.",
      "Fix what breaks.",
    ],
    check: "The primary action completes in Chrome, Safari and Firefox on a computer, and on an iPhone and an Android phone.",
    who: "agent", phase: "before_launch", effort: "hour", applies: {},
  },
  {
    id: "launch.rollback",
    area: "launch",
    title: "Write down how to undo the launch",
    why: "If the switch goes wrong, hunting for the old settings keeps the site down longer.",
    how: [
      "Save a copy of every DNS record as it is now.",
      "If the domain already serves a site, lower the lifetime of its web records to 300 seconds at least a day ahead.",
      "Write the steps back: the old records, and how the host restores the previous version.",
      "Restore the previous version on the host once, then put the new one back.",
    ],
    check: "The project notes hold today's DNS records and the steps back, and one restore of a previous version has worked.",
    who: "agent", phase: "before_launch", effort: "minutes", applies: {},
  },
  {
    id: "launch.go",
    area: "launch",
    title: "Get the owner's go",
    why: "Only the owner can say the facts, prices and wording are right.",
    how: [
      "Send the preview link with a short list of what to check.",
      "Collect the corrections in one message and apply them.",
      "Save the owner's go before the switch.",
    ],
    check: "The owner's written go for launch is saved in the project notes.",
    who: "owner",
    ask: "Read every page on the preview link, then reply go or send me your corrections in one message.",
    phase: "before_launch", effort: "hour", applies: {},
  },
  {
    id: "launch.switch",
    area: "launch",
    title: "Point the domain at the new site",
    why: "A rushed switch can take the site or the email offline.",
    how: [
      "Point the web records at the new host, and leave the mail records untouched.",
      "Keep the old site reachable until the new one is confirmed.",
      "If the check fails, follow the steps saved in launch.rollback.",
    ],
    check: "https://DOMAIN returns 200 from the new host, and a test email to the domain still arrives.",
    who: "agent", phase: "launch_day", effort: "minutes", core: true, applies: {},
  },
  {
    id: "launch.test-data",
    area: "launch",
    title: "Switch to live keys and remove test data",
    why: "Test keys on the live site take no real payments, and test records confuse the owner's numbers.",
    how: [
      "Replace test API keys with live ones in the host's settings.",
      "Delete test orders, bookings, accounts and form entries.",
      "Exclude your own visits from analytics.",
    ],
    check: "The live site uses live keys, and the owner's dashboards show no test order, booking or account.",
    who: "agent", phase: "launch_day", effort: "minutes", applies: { needs: ["sells_online", "has_accounts", "takes_bookings"] },
  },
  {
    id: "launch.smoke-test",
    area: "launch",
    title: "Test the live site end to end",
    why: "The live domain can fail in ways the preview never showed: keys, redirects and mail all change.",
    how: [
      "Open every page on the live domain.",
      "Complete the primary action as a customer would, on a phone.",
      "Confirm the message, booking or order arrived where the owner expects it.",
    ],
    check: "On the live domain every page returns 200, and one real run of the primary action reaches the owner.",
    who: "agent", phase: "launch_day", effort: "hour", core: true, applies: {},
  },

  /* -------------------------------- After launch ------------------------------ */
  {
    id: "after.indexing",
    area: "after",
    title: "Check the site is being indexed",
    why: "A crawl block or a stray noindex can go unseen while the site stays out of search.",
    how: [
      "A few days after launch, open the page indexing report in Search Console.",
      "Inspect the home page and one inner page with the URL inspection tool.",
      "Fix the reason given for any page excluded by mistake. If the report only says the page is waiting, look again each week: indexing can take weeks.",
    ],
    check: "Search Console shows the home page as indexed, and no public page is excluded by noindex or robots.txt.",
    who: "agent", phase: "after_launch", effort: "minutes", core: true, applies: {},
  },
  {
    id: "after.logs",
    area: "after",
    title: "Read the first week's errors and 404s",
    why: "The first real visitors find the broken links and edge cases that testing missed.",
    how: [
      "Read the host's logs and the error tracker each day for a week.",
      "Redirect or fix every address that returns 404 more than once.",
      "Check the form, booking or order flow is still delivering.",
    ],
    check: "After a week, every address with repeated 404s has a redirect or a fix, and no error is unread.",
    who: "agent", phase: "after_launch", effort: "hour", applies: {},
  },
  {
    id: "after.feedback",
    area: "after",
    title: "Collect feedback and keep the facts current",
    why: "Out-of-date hours or prices make the whole site look abandoned.",
    how: [
      "After a week, ask the owner what customers said about the site.",
      "Ask whether any price, hour or service changed.",
      "Agree who sends changes from now on.",
    ],
    check: "The owner's feedback is saved, and the prices and hours on the site match what the owner confirmed this week.",
    who: "owner",
    ask: "After a week, tell me what customers said about the site and whether any price, hour or service has changed.",
    phase: "after_launch", effort: "minutes", applies: {},
  },
  {
    id: "after.month-review",
    area: "after",
    title: "Review the first month's numbers",
    why: "Without a review nobody learns whether the site makes the primary action happen.",
    how: [
      "Count the visits, the primary action and where visitors came from.",
      "Read the search queries in Search Console.",
      "Check the Core Web Vitals field data once it exists, and pick the one change most worth making.",
    ],
    check: "A one-page note gives the month's visits, the count of the primary action and one change to make next.",
    who: "agent", phase: "after_launch", effort: "hour", applies: {},
  },
  {
    id: "after.content-plan",
    area: "after",
    title: "Plan the first articles",
    why: "A blog with one post from launch week looks abandoned.",
    how: [
      "Call plan_post for each question customers ask most.",
      "Agree a pace the owner can keep.",
      "Write each post from its plan, with facts the owner supplied.",
    ],
    check: "plan_post has returned a plan for each of the next three articles, and the owner agreed the dates.",
    who: "agent", phase: "after_launch", effort: "hour", tool: "plan_post", applies: { needs: ["publishes_content"] },
  },
  {
    id: "after.grade-posts",
    area: "after",
    title: "Grade each article before it goes out",
    why: "An article published unchecked can carry thin sections or claims with no source.",
    how: ["Call grade_post on the draft.", "Fix what it flags.", "Grade it again before publishing."],
    check: "grade_post returns grade A or B with no critical or high finding for each article before it is published.",
    who: "agent", phase: "after_launch", effort: "minutes", tool: "grade_post", applies: { needs: ["publishes_content"] },
  },
];

/**
 * Launch day in working order. Every other phase runs in catalogue order, but on
 * this day the switch has to come before the checks that read the live domain.
 */
export const SITE_LAUNCH_DAY_ORDER: string[] = [
  "launch.test-data",
  "launch.switch",
  "domain.dns-records",
  "security.https",
  "seo.noindex-leftovers",
  "launch.smoke-test",
  "ops.uptime",
  "seo.search-console",
  "social.preview-test",
  "social.launch-post",
];

/** A page a kind of business needs, tied to the layout pattern design_page should start from. */
export interface SitePage {
  page_type: PageType;
  path: string;
  title: string;
  purpose: string;
  /** Specific content this kind of business needs on this page. */
  must_have: string[];
  /** The page exists only while this need is on. */
  needs?: SiteNeed;
  /** schema.org types for the page, where the default for its page type does not fit. */
  schema?: string[];
}

export interface SiteBusinessType {
  id: SiteTypeId;
  label: string;
  /** Kinds of business it covers, lower case. plan_site looks for these words in the business text. */
  examples: string[];
  /** The one thing the site should make happen. */
  primary_action: string;
  /** schema.org type for the business itself, used on the home page. */
  entity: string;
  pages: SitePage[];
  /** The needs this kind of business implies. A caller can switch each one on or off. */
  flags: SiteNeed[];
  /** The profiles and directories that matter for it. */
  listings: string[];
}

/** Pages added when a caller or the business text turns on a need the type did not plan for. */
export const SITE_EXTRA_PAGES: Partial<Record<SiteNeed, SitePage[]>> = {
  sells_online: [
    {
      page_type: "ecommerce_pdp", path: "/shop/[product]", title: "Product page",
      purpose: "Give one product everything a buyer needs to decide.",
      must_have: ["Name, price and availability", "Photos of the real product", "Delivery cost and returns before the buy button"],
    },
    {
      page_type: "checkout", path: "/checkout", title: "Checkout",
      purpose: "Take the payment with no surprise at the last step.",
      must_have: ["Every cost before payment", "Payment fields hosted by the provider", "Links to the terms and the returns rules"],
    },
  ],
  takes_bookings: [
    {
      page_type: "checkout", path: "/book", title: "Book",
      purpose: "Let a visitor pick a time and confirm it.",
      must_have: ["Service, date and time", "The cancellation rule before confirming", "A phone number as a fallback"],
    },
  ],
  publishes_content: [
    {
      page_type: "blog_post", path: "/blog/[slug]", title: "Article",
      purpose: "Answer one question a customer asks.",
      must_have: ["Author and date", "A direct answer in the first paragraph", "One next step at the end"],
    },
  ],
  has_accounts: [
    {
      page_type: "dashboard", path: "/account", title: "Account area",
      purpose: "Let a signed-in customer see and manage what is theirs.",
      must_have: ["Their orders, bookings or plan", "Profile and login settings", "A way to delete the account"],
    },
  ],
  collects_personal_data: [
    {
      page_type: "about", path: "/contact", title: "Contact",
      purpose: "Give visitors a way to reach the owner.",
      must_have: ["A short form", "An email link", "When to expect a reply, in the owner's words"],
    },
  ],
};

export const SITE_BUSINESS_TYPES: SiteBusinessType[] = [
  {
    id: "saas",
    label: "SaaS or web app",
    examples: ["booking system", "platform", "browser extension", "chrome extension", "ai agent", "tech startup", "fintech", "saas", "software as a service", "web app", "software", "software platform", "software startup", "b2b software", "crm", "online tool", "ai tool", "ai assistant", "ai startup", "ai product", "analytics platform", "shopify app", "wordpress plugin", "web based tool", "data platform"],
    primary_action: "Start a free trial or sign up",
    entity: "SoftwareApplication",
    flags: ["has_accounts", "sells_online", "collects_personal_data", "publishes_content"],
    listings: ["G2", "Capterra", "Product Hunt"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Say what the product does and get the visitor to sign up.",
        must_have: ["One sentence on what it does and for whom", "A real screenshot or a short demo", "The sign-up button, repeated at the end", "Customer proof only if the owner supplied it"],
      },
      {
        page_type: "features", path: "/features", title: "Features",
        purpose: "Show what the product does, task by task.",
        must_have: ["Each feature as a job the user gets done", "A screenshot for each main feature", "What it connects to"],
      },
      {
        page_type: "pricing", path: "/pricing", title: "Pricing",
        purpose: "Let the visitor pick a plan without asking sales.",
        must_have: ["Every plan with price, billing period and limits", "What happens when a trial ends", "Answers on billing, cancelling and refunds"],
      },
      {
        page_type: "docs", path: "/docs", title: "Docs",
        purpose: "Get a new user to a first result.",
        must_have: ["A quickstart that works when copied", "Search or a clear contents list", "How to get support"],
      },
      {
        page_type: "blog_post", path: "/blog/[slug]", title: "Article", needs: "publishes_content",
        purpose: "Answer one question a buyer asks before signing up.",
        must_have: ["Author and date", "A direct answer in the first paragraph", "A link to sign up"],
      },
      {
        page_type: "about", path: "/about", title: "About",
        purpose: "Show who is behind the product.",
        must_have: ["The team or the founder, with real names", "A way to contact the company", "Company details the owner confirmed"],
      },
    ],
  },
  {
    id: "mobile_app",
    label: "Mobile app",
    examples: ["mobile app", "ios app", "android app", "iphone app", "app", "mobile game"],
    primary_action: "Download the app",
    entity: "MobileApplication",
    flags: ["collects_personal_data"],
    listings: ["App Store", "Google Play", "Product Hunt"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Show the app and send the visitor to the store.",
        must_have: ["What the app does, in one sentence", "Real screenshots from the app", "Store buttons that open the listing", "The devices and system versions it runs on"],
      },
      {
        page_type: "features", path: "/features", title: "Features",
        purpose: "Show what the app does, screen by screen.",
        must_have: ["Each feature with a screenshot", "What works offline and what needs an account", "What is free and what is paid"],
      },
      {
        page_type: "pricing", path: "/pricing", title: "Pricing", needs: "sells_online",
        purpose: "Say what the app costs before the visitor opens the store.",
        must_have: ["Every plan or licence with its price, billing period and limits", "What stays free, if anything", "How to cancel or get a refund"],
      },
      {
        page_type: "docs", path: "/support", title: "Support",
        purpose: "Answer questions without a support ticket.",
        must_have: ["Answers to the common questions", "How to contact support", "How to delete an account and its data"],
      },
      {
        page_type: "about", path: "/press", title: "About and press",
        purpose: "Give press and partners what they need.",
        must_have: ["Who makes the app", "Logo and screenshots to download", "A contact for press"],
      },
    ],
  },
  {
    id: "developer_tool",
    label: "Developer tool or API",
    examples: ["developer tool", "dev tool", "devtool", "api", "sdk", "cli", "command line tool", "code library", "npm package", "python package", "developer platform", "mcp server", "vs code extension", "github app"],
    primary_action: "Install it or get an API key",
    entity: "SoftwareApplication",
    flags: ["publishes_content"],
    listings: ["GitHub", "The package registry for its language", "Product Hunt"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Show a developer what it does and how to start.",
        must_have: ["What it does, in the words a developer would use", "The install command or a code sample on the first screen", "Links to the docs and the source"],
      },
      {
        page_type: "docs", path: "/docs", title: "Docs",
        purpose: "Get a developer from install to a first result.",
        must_have: ["A quickstart that runs when copied", "Reference for every command or endpoint", "Search"],
      },
      {
        page_type: "pricing", path: "/pricing", title: "Pricing", needs: "sells_online",
        purpose: "Let a developer see what it costs before installing it.",
        must_have: ["Every plan or licence with its price, billing period and limits", "What stays free, if anything", "How to cancel or get a refund"],
      },
      {
        page_type: "changelog", path: "/changelog", title: "Changelog",
        purpose: "Show the tool is maintained and what changed.",
        must_have: ["Each release with its date and version", "Breaking changes marked clearly", "A feed to follow"],
      },
      {
        page_type: "blog_post", path: "/blog/[slug]", title: "Article", needs: "publishes_content",
        purpose: "Explain one problem the tool solves, with code.",
        must_have: ["Author and date", "Code that runs when copied", "A link to the docs"],
      },
    ],
  },
  {
    id: "ecommerce",
    label: "Online shop",
    examples: ["clothing brand", "skincare brand", "clothing line", "subscription box", "online store", "online shop", "ecommerce", "e commerce", "webshop", "web shop", "dtc brand", "direct to consumer", "online boutique", "dropshipping", "brand", "coffee subscription", "flower subscription", "meal kit", "print on demand", "online retailer", "fashion label"],
    primary_action: "Buy a product",
    entity: "OnlineStore",
    flags: ["sells_online", "collects_personal_data", "has_accounts"],
    listings: ["Google Merchant Center", "The review site your customers use"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Show what the shop sells and lead into the catalogue.",
        must_have: ["What the shop sells and for whom", "Best sellers or new arrivals with prices", "Delivery and returns in one line", "A link to every category"],
      },
      {
        page_type: "features", path: "/collections/[category]", title: "Category page",
        purpose: "Help a shopper narrow down to a product.",
        must_have: ["Products with photo, name and price", "Filters or sorting that fit the catalogue", "A short text on the category"],
      },
      {
        page_type: "ecommerce_pdp", path: "/products/[product]", title: "Product page",
        purpose: "Give one product everything a buyer needs to decide.",
        must_have: ["Name, price and availability", "Photos from several angles", "Size, material or spec details", "Delivery cost and returns before the buy button"],
      },
      {
        page_type: "checkout", path: "/checkout", title: "Cart and checkout", needs: "sells_online",
        purpose: "Take the order with no surprise at the last step.",
        must_have: ["Every cost before payment: items, delivery, tax", "Guest checkout", "The payment methods customers expect", "Links to the returns rules and the terms"],
      },
      {
        page_type: "thank_you", path: "/order/thanks", title: "Order confirmation", needs: "sells_online",
        purpose: "Confirm the order and say what happens next.",
        must_have: ["Order number and what was bought", "When it will arrive", "How to get help"],
      },
      {
        page_type: "dashboard", path: "/account", title: "Account area", needs: "has_accounts",
        purpose: "Let a returning customer see and manage their orders.",
        must_have: ["Orders with their status", "Saved addresses and login settings", "A way to delete the account"],
      },
      {
        page_type: "about", path: "/about", title: "About and contact",
        purpose: "Show there are real people behind the shop.",
        must_have: ["Who runs the shop", "Contact details", "The returns address, if there is one"],
      },
    ],
  },
  {
    id: "marketplace",
    label: "Marketplace or listings site",
    examples: ["marketplace", "online marketplace", "peer to peer", "peer to peer marketplace", "two sided marketplace", "rental marketplace", "rental platform", "sharing platform", "airbnb for", "uber for", "etsy for", "ebay for", "platform connecting", "platform that connects", "platform to connect", "website connecting", "website that connects", "site connecting", "site that connects", "job board", "jobs board", "classifieds", "classifieds site", "listings site", "directory", "online directory", "business directory"],
    primary_action: "Search the listings",
    entity: "Organization",
    flags: ["has_accounts", "sells_online", "collects_personal_data"],
    listings: ["The directories and forums where your sellers already are", "The social profiles your buyers use"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Say what people can find here and get them to search.",
        must_have: ["What is listed and for whom, in one sentence", "A search box on the first screen", "Real listings, not samples", "A second button for people who want to list something"],
      },
      {
        page_type: "features", path: "/browse/[category]", title: "Browse and search",
        purpose: "Help a visitor narrow down to a listing.",
        must_have: ["Each listing with photo, title, price and place", "Filters that fit what is listed"],
      },
      {
        page_type: "ecommerce_pdp", path: "/listings/[listing]", title: "Listing page",
        purpose: "Give one listing everything a buyer needs to decide.",
        must_have: ["Photos, price and what is included", "Who offers it, with a way to ask", "Every fee, and the cancellation or returns rule"],
      },
      {
        page_type: "checkout", path: "/checkout", title: "Checkout", needs: "sells_online",
        purpose: "Take the payment for one listing with no surprise at the last step.",
        must_have: ["The price and the site's fee as separate lines", "Payment fields hosted by the provider", "What happens if the seller cancels"],
      },
      {
        page_type: "features", path: "/list", title: "List with us",
        purpose: "Get a seller to add a first listing.",
        must_have: ["Who can list and what is not allowed", "The fee and when the seller is paid, as the owner confirmed", "A button to create a listing"],
      },
      {
        page_type: "docs", path: "/how-it-works", title: "How it works and safety",
        purpose: "Answer what people ask before they trust a stranger.",
        must_have: ["The steps for a buyer and for a seller", "How to report a listing, and what happens then"],
      },
      {
        page_type: "dashboard", path: "/account", title: "Account area", needs: "has_accounts",
        purpose: "Let a buyer or a seller manage what is theirs.",
        must_have: ["Orders and messages, and listings and payouts for sellers", "A way to delete the account"],
      },
      {
        page_type: "about", path: "/about", title: "About and contact",
        purpose: "Show who runs the site.",
        must_have: ["Who runs it, with real names", "A way to contact support", "Company details the owner confirmed"],
      },
    ],
  },
  {
    id: "marketplace_seller",
    label: "Marketplace seller (Etsy, Amazon, eBay)",
    examples: ["etsy", "etsy shop", "shop on etsy", "store on etsy", "shop on ebay", "store on amazon", "etsy seller", "amazon seller", "amazon fba", "ebay", "ebay seller", "marketplace seller", "handmade seller", "vinted", "depop"],
    primary_action: "Open the marketplace listing and buy",
    entity: "Organization",
    flags: ["collects_personal_data"],
    listings: ["Your shop page on each marketplace", "Pinterest", "Instagram"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Show what you make and send buyers to the listing.",
        must_have: ["What you make or sell", "Best sellers, each with a button to its listing", "Why buy from this seller: materials, process, origin"],
      },
      {
        page_type: "portfolio", path: "/products", title: "Product gallery",
        purpose: "Show the range in one place.",
        must_have: ["Each product with photo, name and price range", "A button to the listing where it is sold", "What can be customised"],
      },
      {
        page_type: "about", path: "/about", title: "About the maker",
        purpose: "Show who is behind the products.",
        must_have: ["Who makes the products and where", "Photos of the process", "A contact for custom or wholesale orders"],
      },
      {
        page_type: "docs", path: "/help", title: "Delivery and returns",
        purpose: "Answer the questions buyers ask before ordering.",
        must_have: ["Delivery times by region, as the owner confirmed", "Returns and exchanges", "Care instructions"],
      },
    ],
  },
  {
    id: "restaurant",
    label: "Restaurant or takeaway",
    examples: ["restaurant", "bistro", "pizzeria", "diner", "steakhouse", "trattoria", "brasserie", "gastropub", "pub", "bar", "takeaway", "take away", "sushi bar", "tapas bar", "food truck", "eatery", "grill", "cocktail bar", "wine bar", "sports bar", "bar and grill", "bar and restaurant", "beer bar", "rooftop bar", "pizza place"],
    primary_action: "Book a table or order",
    entity: "Restaurant",
    flags: ["local", "takes_bookings", "collects_personal_data"],
    listings: ["Google Business Profile", "Apple Business", "Tripadvisor", "The booking and delivery apps you use"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Show the food and get a booking or an order.",
        must_have: ["Cuisine, area and opening hours on the first screen", "A button to book and a button to order", "Photos of the real food and room", "Address with a directions link"],
      },
      {
        page_type: "features", path: "/menu", title: "Menu", schema: ["Menu"],
        purpose: "Let a visitor read the menu on a phone.",
        must_have: ["The menu as text with prices", "How to ask about allergens", "Dietary marks the owner confirmed"],
      },
      {
        page_type: "checkout", path: "/book", title: "Book a table", needs: "takes_bookings",
        purpose: "Take a booking without a phone call.",
        must_have: ["Date, time and party size", "The rule for large groups and no-shows", "The phone number as a fallback"],
      },
      {
        page_type: "about", path: "/visit", title: "Visit and contact",
        purpose: "Get the visitor to the door.",
        must_have: ["Address, phone and hours as text", "Map and parking", "The story of the place in a few lines"],
      },
    ],
  },
  {
    id: "cafe_bakery",
    label: "Cafe or bakery",
    examples: ["roastery", "cafe", "coffee shop", "coffee house", "bakery", "tea room", "patisserie", "coffee roaster", "juice bar", "ice cream shop", "ice cream parlour", "deli", "bagel shop", "cake shop", "donut shop", "baker", "home baker", "cake maker", "cake decorator", "chocolatier", "tea shop"],
    primary_action: "Visit the shop or order ahead",
    entity: "FoodEstablishment",
    flags: ["local", "collects_personal_data"],
    listings: ["Google Business Profile", "Apple Business", "Tripadvisor"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Show what you make and get people through the door.",
        must_have: ["What you bake or serve, and where", "Opening hours and address on the first screen", "Photos of real products", "How to order ahead"],
      },
      {
        page_type: "features", path: "/menu", title: "Menu", schema: ["Menu"],
        purpose: "Show what is on offer and what it costs.",
        must_have: ["Products as text with prices", "How to ask about allergens", "What sells out early or needs ordering ahead"],
      },
      {
        page_type: "checkout", path: "/order", title: "Order ahead", needs: "collects_personal_data",
        purpose: "Take orders for cakes, catering or collection.",
        must_have: ["What can be ordered and the notice needed", "Collection or delivery options", "How payment works"],
      },
      {
        page_type: "about", path: "/visit", title: "Visit and contact",
        purpose: "Get the visitor to the door.",
        must_have: ["Address, phone and hours as text", "Map and parking", "Who is behind the counter"],
      },
    ],
  },
  {
    id: "salon_barber",
    label: "Salon, barber or spa",
    examples: ["nail technician", "salon", "hair salon", "barber", "barbershop", "barber shop", "hairdresser", "nail salon", "nail bar", "beauty salon", "beautician", "spa", "day spa", "med spa", "tattoo studio", "lash studio", "brow bar", "massage therapist"],
    primary_action: "Book an appointment",
    entity: "HealthAndBeautyBusiness",
    flags: ["local", "takes_bookings", "collects_personal_data"],
    listings: ["Google Business Profile", "Apple Business", "The booking app you use", "Instagram"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Show the work and get a booking.",
        must_have: ["What you do and where", "A book button on the first screen", "Opening hours and address", "Photos of real work"],
      },
      {
        page_type: "pricing", path: "/services", title: "Services and prices",
        purpose: "Let a visitor pick a service and see the cost.",
        must_have: ["Each service with price and duration", "What needs a consultation or a patch test", "A book button for each service"],
      },
      {
        page_type: "portfolio", path: "/gallery", title: "Gallery",
        purpose: "Show results a new client can expect to see.",
        must_have: ["Photos of real work, with the client's permission", "The service shown in each photo"],
      },
      {
        page_type: "about", path: "/team", title: "Team and contact",
        purpose: "Let a client choose a person and find the place.",
        must_have: ["Each stylist or therapist with a photo and specialities", "Address, phone and hours as text", "Map and parking"],
      },
      {
        page_type: "checkout", path: "/book", title: "Book", needs: "takes_bookings",
        purpose: "Take the booking without a phone call.",
        must_have: ["Service, person, date and time", "The cancellation rule before confirming", "The phone number as a fallback"],
      },
    ],
  },
  {
    id: "gym_studio",
    label: "Gym or fitness studio",
    examples: ["gym", "fitness studio", "fitness club", "yoga studio", "yoga", "pilates studio", "pilates", "crossfit", "martial arts", "dojo", "dance studio", "boxing gym", "climbing gym", "personal trainer", "spin studio", "golf club", "golf course", "barre studio", "barre", "bootcamp gym"],
    primary_action: "Book a trial or join",
    entity: "SportsActivityLocation",
    flags: ["local", "takes_bookings", "collects_personal_data"],
    listings: ["Google Business Profile", "Apple Business", "The class booking app you use"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Show the place and get a trial booked.",
        must_have: ["What you offer and who it suits", "A button to book a trial", "Address and opening hours", "Photos of the real space"],
      },
      {
        page_type: "features", path: "/classes", title: "Classes and timetable",
        purpose: "Let a visitor find a class that fits their week.",
        must_have: ["The timetable as text", "Level and length of each class", "Who teaches it"],
      },
      {
        page_type: "pricing", path: "/pricing", title: "Membership and prices",
        purpose: "Show what joining costs and how to stop.",
        must_have: ["Every membership and pass with its price", "Contract length and how to cancel", "What a trial includes"],
      },
      {
        page_type: "about", path: "/about", title: "Coaches and contact",
        purpose: "Show who teaches and how to find the place.",
        must_have: ["Each coach with a photo and qualifications the owner confirmed", "Address, map and parking", "Phone and email"],
      },
      {
        page_type: "checkout", path: "/book", title: "Book a class", needs: "takes_bookings",
        purpose: "Take the booking in a few taps.",
        must_have: ["Class, date and time", "The cancellation rule", "What to bring"],
      },
    ],
  },
  {
    id: "clinic",
    label: "Clinic or health practice",
    examples: ["dentistry", "physiotherapy", "clinic", "dentist", "dental practice", "dental clinic", "doctor", "gp practice", "medical practice", "physiotherapist", "physio", "chiropractor", "optician", "optometrist", "dermatologist", "therapist", "psychologist", "counsellor", "counselor", "osteopath", "podiatrist", "orthodontist", "fertility clinic", "surgeon", "speech therapy", "gp surgery", "skin clinic"],
    primary_action: "Book an appointment",
    entity: "MedicalBusiness",
    flags: ["local", "takes_bookings", "collects_personal_data"],
    listings: ["Google Business Profile", "Apple Business", "The health directory patients use in your country", "Your professional register"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Say what you treat and get an appointment booked.",
        must_have: ["What you treat and who you see", "A book button and the phone number", "Opening hours and address", "What to do in an emergency"],
      },
      {
        page_type: "features", path: "/treatments", title: "Treatments",
        purpose: "Explain each treatment in plain words.",
        must_have: ["Each treatment and who it is for", "What to expect at a visit", "Price or how fees work, as the owner confirmed"],
      },
      {
        page_type: "about", path: "/team", title: "Practitioners",
        purpose: "Let a patient see who will treat them.",
        must_have: ["Name, role and qualifications", "Registration number where one exists", "Languages spoken"],
      },
      {
        page_type: "docs", path: "/patients", title: "Patient information",
        purpose: "Answer the questions patients ask before a first visit.",
        must_have: ["What to bring to a first visit", "Fees and insurance, as the owner confirmed", "How to give feedback or complain"],
      },
      {
        page_type: "checkout", path: "/book", title: "Book", needs: "takes_bookings",
        purpose: "Take the booking without asking for medical details.",
        must_have: ["Kind of appointment, date and time", "A note not to put medical details in the form", "The cancellation rule"],
      },
      {
        page_type: "about", path: "/contact", title: "Contact",
        purpose: "Get the patient to the right door.",
        must_have: ["Address, phone and hours as text", "Map, parking and step-free access", "The out-of-hours contact"],
      },
    ],
  },
  {
    id: "law_firm",
    label: "Law firm or solicitor",
    examples: ["law firm", "law office", "lawyer", "attorney", "solicitor", "barrister", "legal practice", "legal services", "notary", "immigration lawyer", "family lawyer"],
    primary_action: "Request a consultation",
    entity: "LegalService",
    flags: ["local", "collects_personal_data"],
    listings: ["Google Business Profile", "Your bar or law society directory", "The legal directories clients use in your country"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Say which problems you handle and get an enquiry.",
        must_have: ["The kinds of case you take and for whom", "A button to request a consultation", "Office location and phone", "Regulatory details the owner supplied"],
      },
      {
        page_type: "features", path: "/practice-areas", title: "Practice areas",
        purpose: "Let a visitor find their problem in plain words.",
        must_have: ["Each area of law as the problem it solves", "What the first step looks like", "Who to contact for each"],
      },
      {
        page_type: "about", path: "/team", title: "Lawyers",
        purpose: "Show who will handle the case.",
        must_have: ["Name, role and admission details", "Areas of practice", "Direct contact"],
      },
      {
        page_type: "pricing", path: "/fees", title: "Fees",
        purpose: "Say how fees work before the first call.",
        must_have: ["How fees work: fixed, hourly or other", "What a first consultation costs", "Any price details the regulator asks for, from the owner"],
      },
      {
        page_type: "about", path: "/contact", title: "Contact",
        purpose: "Take an enquiry safely.",
        must_have: ["A short form that says not to send confidential details", "Phone, email and office address", "Opening hours"],
      },
    ],
  },
  {
    id: "accountant",
    label: "Accountant or bookkeeper",
    examples: ["accountant", "accounting firm", "accountancy", "bookkeeper", "bookkeeping", "tax advisor", "tax adviser", "tax preparer", "tax consultant", "cpa", "financial advisor", "financial adviser", "financial planner", "payroll service", "accounting"],
    primary_action: "Book a first call",
    entity: "AccountingService",
    flags: ["local", "collects_personal_data"],
    listings: ["Google Business Profile", "Your professional body's directory", "The partner directories of the accounting software you use"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Say who you work with and get a first call.",
        must_have: ["Who you work with and what you take off their hands", "A button to book a first call", "Professional body membership the owner confirmed", "Office location or areas served"],
      },
      {
        page_type: "features", path: "/services", title: "Services",
        purpose: "Show what you do for each kind of client.",
        must_have: ["Each service and who it is for", "What the client needs to provide", "The deadlines you handle"],
      },
      {
        page_type: "pricing", path: "/fees", title: "Fees",
        purpose: "Give a price or a clear way to get one.",
        must_have: ["Fixed fees or starting prices where you can", "What is included each month or year", "How to get a quote"],
      },
      {
        page_type: "about", path: "/about", title: "About and contact",
        purpose: "Show who the client will deal with.",
        must_have: ["Who the accountants are, with qualifications", "The software you work with", "Phone, email and address"],
      },
    ],
  },
  {
    id: "real_estate",
    label: "Estate agent or property manager",
    examples: ["real estate", "real estate agent", "real estate broker", "estate agent", "estate agency", "realtor", "letting agent", "lettings", "property management", "property manager", "property developer", "mortgage broker", "letting agency", "lettings agency", "real estate agency"],
    primary_action: "Book a valuation or a viewing",
    entity: "RealEstateAgent",
    flags: ["local", "collects_personal_data"],
    listings: ["Google Business Profile", "The property portals used in your country", "Apple Business"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Show the area you cover and get a valuation or viewing request.",
        must_have: ["The areas and kinds of property you cover", "A button to book a valuation", "Current listings or a link to them", "Office address and phone"],
      },
      {
        page_type: "portfolio", path: "/properties", title: "Listings",
        purpose: "Let a visitor browse what is available.",
        must_have: ["Each property with photos, price and location", "Status: for sale, to let, sold or let", "A button to request a viewing"],
      },
      {
        page_type: "ecommerce_pdp", path: "/properties/[property]", title: "Property page", schema: ["RealEstateListing"],
        purpose: "Give one property everything a buyer or tenant needs.",
        must_have: ["Photos, floor plan and key facts", "Price and what it includes", "A viewing request form", "The energy and legal details your country asks for, from the owner"],
      },
      {
        page_type: "features", path: "/sell", title: "Selling or letting with us",
        purpose: "Win the instruction from an owner.",
        must_have: ["How the process works, step by step", "Fees, as the owner confirmed", "A valuation request form"],
      },
      {
        page_type: "about", path: "/about", title: "Team and contact",
        purpose: "Show who the client will deal with.",
        must_have: ["The agents with photos and direct contact", "Office address, map and hours", "Memberships the owner confirmed"],
      },
    ],
  },
  {
    id: "trades",
    label: "Trades (plumber, electrician, builder)",
    examples: ["movers", "electrical services", "plumber", "plumbing", "electrician", "builder", "roofer", "roofing", "carpenter", "joiner", "house painter", "painter and decorator", "decorator", "handyman", "landscaper", "landscaping", "gardener", "hvac", "heating engineer", "locksmith", "tiler", "plasterer", "contractor", "general contractor", "construction company", "bricklayer", "glazier", "pest control", "removals", "moving company", "kitchen fitter", "bathroom fitter", "solar installer", "tree surgeon", "installer", "garage door installer", "window fitter", "floor fitter", "flooring company", "fencing company"],
    primary_action: "Request a quote or call",
    entity: "HomeAndConstructionBusiness",
    flags: ["local", "collects_personal_data"],
    listings: ["Google Business Profile", "Apple Business", "Bing Places", "The trade directories used in your area"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Say what you do and where, and get a call or a quote request.",
        must_have: ["The trade and the area served on the first screen", "A phone number that dials on tap", "A quote button", "Licences and insurance the owner confirmed"],
      },
      {
        page_type: "features", path: "/services", title: "Services",
        purpose: "Show the jobs you take on.",
        must_have: ["Each kind of job", "Emergency and out-of-hours work, if offered", "A price guide or how quotes work"],
      },
      {
        page_type: "portfolio", path: "/work", title: "Past work",
        purpose: "Prove the quality with real jobs.",
        must_have: ["Photos of finished jobs, before and after", "The kind of job and the area", "Customer words, with permission"],
      },
      {
        page_type: "checkout", path: "/quote", title: "Get a quote", needs: "collects_personal_data",
        purpose: "Collect what you need to price the job.",
        must_have: ["What the job is and where", "Photo upload", "When you will reply, in the owner's words"],
      },
      {
        page_type: "about", path: "/about", title: "About and contact",
        purpose: "Show who turns up at the door.",
        must_have: ["Who does the work", "Phone, email and hours", "Areas covered"],
      },
    ],
  },
  {
    id: "cleaning_service",
    label: "Cleaning service",
    examples: ["laundromat", "cleaning service", "cleaning company", "cleaner", "house cleaning", "domestic cleaning", "office cleaning", "commercial cleaning", "carpet cleaning", "window cleaner", "window cleaning", "maid service", "janitorial", "pressure washing", "end of tenancy cleaning", "laundry service", "dry cleaner", "cleaning agency"],
    primary_action: "Request a quote or book a clean",
    entity: "LocalBusiness",
    flags: ["local", "collects_personal_data"],
    listings: ["Google Business Profile", "Apple Business", "Bing Places", "The home service directories used in your area"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Say what you clean and where, and get a quote request.",
        must_have: ["What you clean and the area served", "A quote button and the phone number", "Insurance and staff checks the owner confirmed"],
      },
      {
        page_type: "pricing", path: "/services", title: "Services and prices",
        purpose: "Show what each clean includes and costs.",
        must_have: ["Each service with what is included", "Prices or how a quote is worked out", "What the customer needs to provide"],
      },
      {
        page_type: "checkout", path: "/quote", title: "Get a quote", needs: "collects_personal_data",
        purpose: "Collect what you need to price the clean.",
        must_have: ["Kind of property and its size", "How often and when", "Postcode or area"],
      },
      {
        page_type: "about", path: "/about", title: "About and contact",
        purpose: "Show who is let into the home or office.",
        must_have: ["Who the cleaners are and how they are checked", "Phone, email and hours", "Areas covered"],
      },
    ],
  },
  {
    id: "coach_consultant",
    label: "Coach or consultant",
    examples: ["coach", "coaching", "life coach", "business coach", "executive coach", "career coach", "health coach", "consultant", "consulting", "consultancy", "management consultant", "mentor", "advisor", "adviser", "nutritionist", "dietitian", "public speaker", "keynote speaker", "motivational speaker"],
    primary_action: "Book a first call",
    entity: "ProfessionalService",
    flags: ["takes_bookings", "collects_personal_data"],
    listings: ["LinkedIn", "The directory of your professional body, if you belong to one"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Say who you help and get a first call booked.",
        must_have: ["Who you help and with what problem", "A button to book a first call", "How you work, in a few steps", "Client words with permission, and no promised results"],
      },
      {
        page_type: "pricing", path: "/services", title: "Services and packages",
        purpose: "Show what a client can buy.",
        must_have: ["Each package with what is included", "Price or starting price", "Who it is not for"],
      },
      {
        page_type: "portfolio", path: "/stories", title: "Client stories",
        purpose: "Show real work with real clients.",
        must_have: ["The situation, what you did and what changed", "The client's own words, with permission"],
      },
      {
        page_type: "about", path: "/about", title: "About",
        purpose: "Show who the client will work with.",
        must_have: ["Your background and qualifications", "A real photo", "How to reach you"],
      },
      {
        page_type: "checkout", path: "/book", title: "Book a call", needs: "takes_bookings",
        purpose: "Let a visitor pick a time.",
        must_have: ["A calendar with free slots", "How long the call is and what happens in it", "What to prepare"],
      },
    ],
  },
  {
    id: "freelancer_portfolio",
    label: "Freelancer portfolio",
    examples: ["freelancer", "freelance", "freelance designer", "freelance developer", "freelance writer", "copywriter", "illustrator", "graphic designer", "web designer", "web developer", "ux designer", "interior designer", "translator", "virtual assistant", "videographer", "animator", "portfolio", "designer", "developer", "writer", "editor"],
    primary_action: "Send an enquiry",
    entity: "Person",
    flags: ["collects_personal_data"],
    listings: ["LinkedIn", "The portfolio site for your field, such as Behance, Dribbble or GitHub"],
    pages: [
      {
        page_type: "portfolio", path: "/", title: "Home and selected work",
        purpose: "Show what you do and your strongest work.",
        must_have: ["What you do and for whom, in one line", "A few of your strongest projects, not all of them", "A contact button"],
      },
      {
        page_type: "portfolio", path: "/work/[project]", title: "Project page",
        purpose: "Tell the story of one project.",
        must_have: ["The brief, your role and the result", "Images or links to the live work", "Credit for collaborators"],
      },
      {
        page_type: "about", path: "/about", title: "About",
        purpose: "Show who the client will work with.",
        must_have: ["A short bio and a real photo", "Services and how you work", "Availability"],
      },
      {
        page_type: "about", path: "/contact", title: "Contact", needs: "collects_personal_data",
        purpose: "Take an enquiry.",
        must_have: ["A short enquiry form", "Your email address as a link", "When to expect a reply, in your words"],
      },
    ],
  },
  {
    id: "photographer",
    label: "Photographer",
    examples: ["photographer", "photography", "photo studio", "photography studio", "portrait photographer", "headshot photographer", "newborn photographer", "family photographer", "product photographer"],
    primary_action: "Check a date or send an enquiry",
    entity: "ProfessionalService",
    flags: ["local", "collects_personal_data"],
    listings: ["Google Business Profile", "Instagram", "The photography directories used in your field"],
    pages: [
      {
        page_type: "portfolio", path: "/", title: "Home",
        purpose: "Show the work and get an enquiry.",
        must_have: ["The kind of photography and the area", "Your strongest images, large", "An enquiry button"],
      },
      {
        page_type: "portfolio", path: "/portfolio", title: "Galleries",
        purpose: "Let a client see whole sets, not single shots.",
        must_have: ["One gallery per kind of work", "Full sets, not only highlights", "Images that load fast on a phone"],
      },
      {
        page_type: "pricing", path: "/packages", title: "Packages",
        purpose: "Show what a shoot includes and costs.",
        must_have: ["Packages with what is included", "Starting prices", "How booking and deposits work"],
      },
      {
        page_type: "about", path: "/about", title: "About",
        purpose: "Show who will be behind the camera.",
        must_have: ["A short bio and a real photo", "How a shoot runs", "Where you work"],
      },
      {
        page_type: "checkout", path: "/enquire", title: "Enquire", needs: "collects_personal_data",
        purpose: "Collect what you need to check the date and quote.",
        must_have: ["Date, location and kind of shoot", "A short form", "When you will reply, in your words"],
      },
    ],
  },
  {
    id: "wedding_vendor",
    label: "Wedding or event supplier",
    examples: ["wedding planner", "wedding photographer", "wedding videographer", "wedding venue", "wedding florist", "wedding dj", "wedding band", "wedding caterer", "wedding stylist", "wedding celebrant", "bridal shop", "bridal boutique", "bridal", "caterer", "catering", "event planner", "marquee hire", "wedding cake maker", "wedding cakes", "wedding cake designer"],
    primary_action: "Check a date",
    entity: "LocalBusiness",
    flags: ["local", "collects_personal_data"],
    listings: ["Google Business Profile", "The wedding directories couples use in your country", "Instagram", "Pinterest"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Show real weddings and get a date enquiry.",
        must_have: ["What you do and the area you cover", "A button to check a date", "Photos of real weddings", "Words from couples, with permission"],
      },
      {
        page_type: "portfolio", path: "/gallery", title: "Gallery",
        purpose: "Let a couple picture their own day.",
        must_have: ["Real events, each named by venue or style", "Enough photos to show a whole day"],
      },
      {
        page_type: "pricing", path: "/packages", title: "Packages",
        purpose: "Show what is included and from what price.",
        must_have: ["Packages with what is included", "Starting prices", "How deposits and payments work"],
      },
      {
        page_type: "checkout", path: "/enquire", title: "Check a date", needs: "collects_personal_data",
        purpose: "Collect what you need to answer a date enquiry.",
        must_have: ["Wedding date and venue", "Guest numbers or scale", "When you will reply, in the owner's words"],
      },
      {
        page_type: "about", path: "/about", title: "About",
        purpose: "Show who the couple will trust with the day.",
        must_have: ["Who you are, with a real photo", "How you work with a couple", "Contact details"],
      },
    ],
  },
  {
    id: "hotel_rental",
    label: "Hotel, B&B or holiday rental",
    examples: ["hotel", "boutique hotel", "bed and breakfast", "b&b", "b and b", "guesthouse", "guest house", "holiday rental", "vacation rental", "holiday cottage", "holiday home", "holiday let", "airbnb", "hostel", "inn", "motel", "resort", "glamping", "campsite", "villa", "lodge", "cabin", "serviced apartment"],
    primary_action: "Book a stay",
    entity: "LodgingBusiness",
    flags: ["local", "takes_bookings", "sells_online", "collects_personal_data"],
    listings: ["Google Business Profile", "Tripadvisor", "The booking sites you list on", "Apple Business"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Show the place and get a direct booking.",
        must_have: ["Where it is and what kind of stay", "A date picker or a book button on the first screen", "Photos of the rooms and the surroundings", "The reason to book direct, if the owner offers one"],
      },
      {
        page_type: "ecommerce_pdp", path: "/rooms/[room]", title: "Room or property page", schema: ["Accommodation"],
        purpose: "Give one room everything a guest needs to decide.",
        must_have: ["Photos, beds and how many it sleeps", "Price by season and what is included", "Facilities and accessibility details", "House rules and cancellation terms"],
      },
      {
        page_type: "checkout", path: "/book", title: "Book", needs: "takes_bookings",
        purpose: "Take the booking with the full price in view.",
        must_have: ["Dates, guests and the full price with fees", "Cancellation terms before payment", "Payment hosted by the provider, or a clear deposit rule"],
      },
      {
        page_type: "about", path: "/location", title: "Location and contact",
        purpose: "Help a guest arrive.",
        must_have: ["Address and map", "How to arrive by car and by public transport", "Phone and email", "Check-in and check-out times"],
      },
    ],
  },
  {
    id: "tour_operator",
    label: "Tour or activity operator",
    examples: ["coach hire", "tour operator", "tour company", "tour guide", "guided tour", "tours", "walking tour", "boat tour", "bike tour", "food tour", "travel agency", "travel agent", "safari", "excursion", "day trip", "sightseeing", "kayak hire", "boat hire", "adventure company", "dive centre", "dive center", "surf school", "ski school"],
    primary_action: "Book a tour",
    entity: "TravelAgency",
    flags: ["local", "takes_bookings", "sells_online", "collects_personal_data"],
    listings: ["Google Business Profile", "Tripadvisor", "The activity marketplaces you list on"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Show the tours and get a booking.",
        must_have: ["What the tours are and where they start", "A book button", "Photos from real tours", "Languages offered"],
      },
      {
        page_type: "ecommerce_pdp", path: "/tours/[tour]", title: "Tour page", schema: ["TouristTrip"],
        purpose: "Give one tour everything a guest needs to decide.",
        must_have: ["Route, length and difficulty", "Price and what is included", "Meeting point with a map", "Cancellation and weather rules"],
      },
      {
        page_type: "checkout", path: "/book", title: "Book", needs: "takes_bookings",
        purpose: "Take the booking with the full price in view.",
        must_have: ["Date, time and number of people", "The full price before payment", "What to bring"],
      },
      {
        page_type: "docs", path: "/faq", title: "Questions",
        purpose: "Answer what guests ask before booking.",
        must_have: ["Age and fitness limits", "What happens in bad weather", "How refunds work"],
      },
      {
        page_type: "about", path: "/about", title: "About and contact",
        purpose: "Show who leads the tours.",
        must_have: ["Who the guides are", "Licences and insurance the owner confirmed", "Phone and email"],
      },
    ],
  },
  {
    id: "course_creator",
    label: "Online course or academy",
    examples: ["online course", "course creator", "course", "online academy", "online school", "online class", "online training", "online workshop", "e learning", "elearning", "masterclass", "bootcamp", "cohort course", "membership site", "training provider", "training company"],
    primary_action: "Enrol in a course",
    entity: "Organization",
    flags: ["sells_online", "has_accounts", "collects_personal_data", "publishes_content"],
    listings: ["YouTube", "LinkedIn", "The community where your students are"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Say what students learn and get an enrolment.",
        must_have: ["What students learn and who it is for", "An enrol button", "The teacher, with real credentials", "A sample lesson"],
      },
      {
        page_type: "ecommerce_pdp", path: "/courses/[course]", title: "Course page", schema: ["Course"],
        purpose: "Give one course everything a student needs to decide.",
        must_have: ["The outline, lesson by lesson", "Level, time needed and format", "Price and refund terms", "What a student can do at the end, with no promised results"],
      },
      {
        page_type: "checkout", path: "/checkout", title: "Checkout", needs: "sells_online",
        purpose: "Take the payment and hand over access.",
        must_have: ["Price, tax and what is included", "Refund terms before payment", "How access arrives after payment"],
      },
      {
        page_type: "dashboard", path: "/account", title: "Student area", needs: "has_accounts",
        purpose: "Let a student pick up where they stopped.",
        must_have: ["The courses bought, with progress", "Receipts", "How to get help"],
      },
      {
        page_type: "blog_post", path: "/blog/[slug]", title: "Article", needs: "publishes_content",
        purpose: "Teach one small thing and point to the course.",
        must_have: ["Author and date", "One complete, useful lesson", "A link to the matching course"],
      },
      {
        page_type: "about", path: "/about", title: "About the teacher",
        purpose: "Show why this teacher can teach this.",
        must_have: ["Background the owner can prove", "A real photo", "Contact details"],
      },
    ],
  },
  {
    id: "newsletter",
    label: "Newsletter",
    examples: ["newsletter", "email newsletter", "weekly newsletter", "paid newsletter", "substack", "beehiiv", "mailing list", "weekly email", "daily email", "monthly email", "email digest"],
    primary_action: "Subscribe",
    entity: "Organization",
    flags: ["collects_personal_data", "publishes_content"],
    listings: ["The directory of your newsletter platform", "The social profiles where your readers are"],
    pages: [
      {
        page_type: "waitlist", path: "/", title: "Home",
        purpose: "Say what the newsletter is and get a sign-up.",
        must_have: ["What it covers and how often it arrives", "The sign-up form on the first screen", "A link to a recent issue", "Who writes it"],
      },
      {
        page_type: "changelog", path: "/archive", title: "Archive",
        purpose: "Let a visitor judge the writing before subscribing.",
        must_have: ["Every public issue, newest first", "Title and date for each", "A sign-up form"],
      },
      {
        page_type: "blog_post", path: "/issues/[slug]", title: "Issue page", needs: "publishes_content",
        purpose: "Give each issue a page that can be shared and found.",
        must_have: ["The full issue as text", "Date and author", "A sign-up form at the end"],
      },
      {
        page_type: "pricing", path: "/plans", title: "Paid plans", needs: "sells_online",
        purpose: "Show what paying readers get and take the subscription.",
        must_have: ["Each plan with its price and billing period", "What stays free", "How to cancel"],
      },
      {
        page_type: "thank_you", path: "/subscribed", title: "Confirmation",
        purpose: "Get the new subscriber to confirm.",
        must_have: ["A request to check the inbox and confirm", "What arrives next and when", "A link to the latest issue"],
      },
      {
        page_type: "about", path: "/about", title: "About",
        purpose: "Show who writes it and how it is paid for.",
        must_have: ["Who writes it and why", "How it makes money: sponsors, a paid tier or neither", "A contact address"],
      },
    ],
  },
  {
    id: "podcast",
    label: "Podcast",
    examples: ["podcast", "podcaster", "podcast network", "radio show", "audio show"],
    primary_action: "Listen and follow the show",
    entity: "PodcastSeries",
    flags: ["publishes_content", "collects_personal_data"],
    listings: ["Apple Podcasts", "Spotify", "YouTube", "The podcast directories your listeners use"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Say what the show is and get a listen or a follow.",
        must_have: ["What the show is about and who hosts it", "The latest episode with a player", "Follow buttons for each app"],
      },
      {
        page_type: "changelog", path: "/episodes", title: "Episodes",
        purpose: "Let a listener find an episode.",
        must_have: ["Every episode, newest first", "Title, date and length", "Search or topics"],
      },
      {
        page_type: "blog_post", path: "/episodes/[slug]", title: "Episode page", needs: "publishes_content", schema: ["PodcastEpisode"],
        purpose: "Give each episode a page that can be shared and found.",
        must_have: ["A player that loads on click", "Show notes with links", "A transcript"],
      },
      {
        page_type: "about", path: "/about", title: "About",
        purpose: "Show who makes the show and how to reach them.",
        must_have: ["The hosts", "How to suggest a guest or a topic", "A sponsor contact"],
      },
    ],
  },
  {
    id: "musician_artist",
    label: "Musician, artist or author",
    examples: ["musician", "band", "singer", "songwriter", "dj", "rapper", "composer", "music producer", "orchestra", "choir", "artist", "painter", "sculptor", "ceramicist", "potter", "art studio", "art gallery", "gallery", "author", "novelist", "poet", "comedian", "actor", "record label"],
    primary_action: "Listen, see the work or buy",
    entity: "Person",
    flags: ["collects_personal_data"],
    listings: ["The streaming and store profiles for your work", "YouTube", "Instagram", "Bandsintown or the listings your audience uses"],
    pages: [
      {
        page_type: "portfolio", path: "/", title: "Home",
        purpose: "Show the latest work and where to get it.",
        must_have: ["Who you are and what you make", "The latest release, show or piece", "Buttons to listen, watch or buy"],
      },
      {
        page_type: "portfolio", path: "/work", title: "Music or work",
        purpose: "Show the body of work in one place.",
        must_have: ["Each release or piece with its year", "Players or images that load fast", "Where to buy or stream each one"],
      },
      {
        page_type: "features", path: "/shows", title: "Shows and dates", schema: ["Event"],
        purpose: "Get people to the next date.",
        must_have: ["Upcoming dates with venue and city", "A ticket link for each", "Past dates below"],
      },
      {
        page_type: "about", path: "/about", title: "About and press",
        purpose: "Give bookers and press what they need.",
        must_have: ["A short bio and a long bio", "Press photos to download", "A booking and press contact"],
      },
    ],
  },
  {
    id: "nonprofit",
    label: "Charity or nonprofit",
    examples: ["nonprofit", "non profit", "not for profit", "charity", "charitable trust", "ngo", "foundation", "food bank", "animal shelter", "animal rescue", "social enterprise", "hospice", "fundraiser", "animal rescue charity", "animal sanctuary", "homeless shelter", "food pantry"],
    primary_action: "Donate or get involved",
    entity: "NGO",
    flags: ["sells_online", "collects_personal_data", "publishes_content"],
    listings: ["Your charity regulator's register", "The giving platforms you use", "Google Business Profile if you have premises"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Say what you do and get a donation or a volunteer.",
        must_have: ["What you do and who it helps, in one sentence", "A donate button on every screen", "One real story, told with consent", "Registered charity details the owner supplied"],
      },
      {
        page_type: "features", path: "/our-work", title: "Our work",
        purpose: "Show where the money and time go.",
        must_have: ["Each programme and who it reaches", "Figures with their source and year", "What a donation pays for, as the owner confirmed"],
      },
      {
        page_type: "checkout", path: "/donate", title: "Donate", needs: "sells_online",
        purpose: "Take a gift in as few steps as possible.",
        must_have: ["One-off and regular giving", "Suggested amounts tied to real costs", "Tax relief wording only as the owner's adviser confirmed", "Payment hosted by the provider"],
      },
      {
        page_type: "careers", path: "/get-involved", title: "Volunteer and get involved", schema: [],
        purpose: "Turn goodwill into a sign-up.",
        must_have: ["Current volunteer roles", "What each role asks for", "How to apply"],
      },
      {
        page_type: "blog_post", path: "/news/[slug]", title: "News story", needs: "publishes_content",
        purpose: "Show supporters what their help did.",
        must_have: ["Date and author", "What happened, with real names only with consent", "A way to help at the end"],
      },
      {
        page_type: "about", path: "/about", title: "About and governance",
        purpose: "Show who is accountable.",
        must_have: ["Trustees or board", "Annual report and accounts, linked", "Contact and registered address"],
      },
    ],
  },
  {
    id: "community_group",
    label: "Club or community group",
    examples: ["community group", "community centre", "community center", "club", "sports club", "football club", "cricket club", "rugby club", "tennis club", "running club", "book club", "society", "association", "residents association", "church", "mosque", "temple", "synagogue", "parish", "scout group", "youth group", "village hall", "allotment", "pta", "alumni", "film club"],
    primary_action: "Join or come to the next meeting",
    entity: "Organization",
    flags: ["local", "collects_personal_data"],
    listings: ["Local council and community directories", "The social group your members use", "Google Business Profile if you have a venue"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Say what the group does and how to take part.",
        must_have: ["What the group does and who can join", "When and where it meets next", "A join or contact button"],
      },
      {
        page_type: "features", path: "/events", title: "Events and calendar", schema: ["Event"],
        purpose: "Get people to the next date.",
        must_have: ["Upcoming dates with time and place", "Whether newcomers can just turn up", "The cost, if any"],
      },
      {
        page_type: "checkout", path: "/join", title: "Join", needs: "collects_personal_data",
        purpose: "Take a membership request.",
        must_have: ["Membership kinds and fees", "A short joining form", "What happens after you apply"],
      },
      {
        page_type: "about", path: "/about", title: "About and contact",
        purpose: "Show who runs the group.",
        must_have: ["Who runs the group", "Rules or constitution, linked", "Contact and venue address"],
      },
    ],
  },
  {
    id: "local_shop",
    label: "Local shop",
    examples: ["shop", "store", "boutique", "bookshop", "bookstore", "florist", "gift shop", "bike shop", "hardware store", "pharmacy", "butcher", "greengrocer", "grocer", "grocery", "jeweller", "jeweler", "pet shop", "toy shop", "record shop", "garden centre", "garden center", "farm shop", "convenience store", "furniture store", "clothing store", "thrift store", "charity shop", "liquor store", "market stall", "antique shop", "phone repair", "computer repair", "retailer", "showroom", "plant nursery", "garden nursery"],
    primary_action: "Visit the shop",
    entity: "Store",
    flags: ["local", "collects_personal_data"],
    listings: ["Google Business Profile", "Apple Business", "Bing Places", "Local shopping and high street directories"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Show what the shop sells and get people through the door.",
        must_have: ["What the shop sells and where it is", "Opening hours on the first screen", "Photos of the shop and the stock", "Phone number and a directions link"],
      },
      {
        page_type: "features", path: "/products", title: "What we sell",
        purpose: "Show the range without a full catalogue.",
        must_have: ["The main ranges and brands", "A price guide or sample prices", "How to check stock or reserve an item"],
      },
      {
        page_type: "about", path: "/visit", title: "Visit us",
        purpose: "Get the visitor to the door.",
        must_have: ["Address, map and parking", "Hours, including holidays", "Step-free access details"],
      },
      {
        page_type: "about", path: "/about", title: "About and contact",
        purpose: "Show who runs the shop.",
        must_have: ["Who runs the shop", "What it is known for locally, in the owner's words", "Phone and email as links"],
      },
    ],
  },
  {
    id: "agency",
    label: "Agency or studio",
    examples: ["recruiter", "video production", "agency", "marketing agency", "design agency", "digital agency", "web agency", "creative agency", "advertising agency", "pr agency", "seo agency", "branding agency", "software agency", "development agency", "recruitment agency", "staffing agency", "design studio", "architect", "architecture firm", "production company", "consulting firm"],
    primary_action: "Start a project conversation",
    entity: "Organization",
    flags: ["collects_personal_data", "publishes_content"],
    listings: ["The agency directory for your field", "LinkedIn", "Google Business Profile if clients visit"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Say what you do for whom and get a project enquiry.",
        must_have: ["What you do and for which kind of client", "A few named pieces of work", "A contact button", "Client names only with permission"],
      },
      {
        page_type: "portfolio", path: "/work", title: "Work",
        purpose: "Prove the claims with real projects.",
        must_have: ["Case studies with the brief, the work and the result", "Results only as the client confirmed them", "The team's role in each"],
      },
      {
        page_type: "features", path: "/services", title: "Services",
        purpose: "Show what a client can buy.",
        must_have: ["Each service and what the client gets", "How a project runs, step by step", "Typical budgets or how pricing works"],
      },
      {
        page_type: "blog_post", path: "/blog/[slug]", title: "Article", needs: "publishes_content",
        purpose: "Show how the team thinks, on one topic.",
        must_have: ["Author and date", "One clear point with an example from real work", "A way to get in touch"],
      },
      {
        page_type: "about", path: "/about", title: "About and contact",
        purpose: "Show who the client will work with.",
        must_have: ["The team, with real photos", "Where you are based", "A short project form, email and phone"],
      },
    ],
  },
  {
    id: "b2b_manufacturer",
    label: "Manufacturer or B2B supplier",
    examples: ["manufacturer", "manufacturing", "factory", "industrial supplier", "industrial", "wholesaler", "wholesale", "distributor", "supplier", "fabrication", "fabricator", "machine shop", "engineering company", "oem", "foundry", "toolmaker", "cnc machining", "injection moulding", "injection molding", "b2b"],
    primary_action: "Request a quote",
    entity: "Organization",
    flags: ["collects_personal_data"],
    listings: ["The supplier directories for your industry", "LinkedIn", "Google Business Profile"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Say what you make for whom and get a quote request.",
        must_have: ["What you make and for which industries", "A button to request a quote", "Certifications the owner confirmed", "Where you ship or operate"],
      },
      {
        page_type: "features", path: "/products", title: "Products",
        purpose: "Let a buyer find the right product line.",
        must_have: ["Each product line with key specs", "Data sheets to download", "Minimum order and lead time, as the owner confirmed"],
      },
      {
        page_type: "ecommerce_pdp", path: "/products/[product]", title: "Product page",
        purpose: "Give an engineer the facts to specify the product.",
        must_have: ["Specifications in a table", "Drawings or a data sheet", "A quote button"],
      },
      {
        page_type: "features", path: "/capabilities", title: "Capabilities",
        purpose: "Show what the plant can do.",
        must_have: ["Processes, materials and tolerances", "Capacity and quality checks", "Photos of the real plant"],
      },
      {
        page_type: "checkout", path: "/quote", title: "Request a quote", needs: "collects_personal_data",
        purpose: "Collect what sales needs to price the order.",
        must_have: ["Product, quantity and delivery place", "File upload for drawings", "When sales will reply, in the owner's words"],
      },
      {
        page_type: "about", path: "/about", title: "About and contact",
        purpose: "Show the company behind the product.",
        must_have: ["Company history and sites", "Certificates, linked", "Sales contacts by region"],
      },
    ],
  },
  {
    id: "event",
    label: "Event, conference or festival",
    examples: ["event", "conference", "festival", "summit", "meetup", "concert", "exhibition", "trade show", "expo", "hackathon", "webinar", "retreat", "gala", "tournament", "marathon", "fun run"],
    primary_action: "Buy a ticket or register",
    entity: "Event",
    flags: ["sells_online", "collects_personal_data"],
    listings: ["Your page on the ticketing platform", "Local event calendars", "Social event pages"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Say what, when and where, and sell a ticket.",
        must_have: ["Name, date, city and venue on the first screen", "A ticket button", "Who it is for and what happens", "Speakers or acts, confirmed ones only"],
      },
      {
        page_type: "features", path: "/schedule", title: "Schedule",
        purpose: "Let a visitor plan their day.",
        must_have: ["Sessions with time and place", "Speakers or acts with a short bio", "A note that times can change"],
      },
      {
        page_type: "pricing", path: "/tickets", title: "Tickets",
        purpose: "Show every ticket and its full price.",
        must_have: ["Each ticket kind with its price and what it includes", "Fees shown before payment", "Refund and transfer terms"],
      },
      {
        page_type: "about", path: "/venue", title: "Venue and travel",
        purpose: "Help people arrive.",
        must_have: ["Address and map", "How to get there and where to stay", "Accessibility details"],
      },
      {
        page_type: "docs", path: "/faq", title: "Questions",
        purpose: "Answer what ticket buyers ask.",
        must_have: ["Age limits and what you can bring", "Refunds and transfers", "A contact for accessibility needs"],
      },
    ],
  },
  {
    id: "school_tutor",
    label: "School, nursery or tutor",
    examples: ["tutor", "tutoring", "school", "private school", "nursery", "preschool", "kindergarten", "daycare", "childminder", "montessori", "language school", "music school", "music teacher", "piano teacher", "driving school", "driving instructor", "swim school", "dance school", "academy", "college", "music lessons", "piano lessons", "swimming lessons", "guitar teacher", "violin teacher", "language teacher", "singing teacher", "art classes", "law school"],
    primary_action: "Book a trial lesson or a visit",
    entity: "EducationalOrganization",
    flags: ["local", "takes_bookings", "collects_personal_data"],
    listings: ["Google Business Profile", "The school or childcare register in your country", "The tutor directories used in your area"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Say what you teach and get a trial or a visit booked.",
        must_have: ["What you teach, the ages and the area", "A button to book a trial or a visit", "Results or inspection reports only as officially published", "Contact details"],
      },
      {
        page_type: "features", path: "/classes", title: "Subjects or classes",
        purpose: "Let a parent or student find the right class.",
        must_have: ["Each subject or class with level and length", "Group size", "Who teaches it"],
      },
      {
        page_type: "pricing", path: "/fees", title: "Fees",
        purpose: "Show what it costs and what is included.",
        must_have: ["Prices per lesson, term or month", "What is included", "The cancellation rule"],
      },
      {
        page_type: "checkout", path: "/book", title: "Book", needs: "takes_bookings",
        purpose: "Take the booking with as little data as possible.",
        must_have: ["Age or level, and the subject", "Preferred times", "Only the details about a child that the booking needs"],
      },
      {
        page_type: "about", path: "/about", title: "About and contact",
        purpose: "Show who will teach and how children are kept safe.",
        must_have: ["The teachers, with qualifications the owner confirmed", "The safeguarding policy, linked", "Address, phone and hours"],
      },
    ],
  },
  {
    id: "pet_services",
    label: "Pet services (groomer, walker, vet)",
    examples: ["veterinary practice", "dog groomer", "dog grooming", "pet groomer", "dog walker", "dog walking", "dog trainer", "dog daycare", "pet sitter", "pet sitting", "pet boarding", "pet care", "kennel", "cattery", "vet", "veterinarian", "veterinary clinic", "animal hospital", "vet clinic", "vet practice"],
    primary_action: "Book an appointment",
    entity: "LocalBusiness",
    flags: ["local", "takes_bookings", "collects_personal_data"],
    listings: ["Google Business Profile", "Apple Business", "The pet service directories used in your area"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Say what you do for which animals and get a booking.",
        must_have: ["What you do, for which animals, and where", "A book button and the phone number", "Opening hours", "Insurance and qualifications the owner confirmed"],
      },
      {
        page_type: "pricing", path: "/services", title: "Services and prices",
        purpose: "Show what each service includes and costs.",
        must_have: ["Each service with price by size or breed", "How long it takes", "What is needed first: vaccinations or a first meeting"],
      },
      {
        page_type: "checkout", path: "/book", title: "Book", needs: "takes_bookings",
        purpose: "Collect what you need to look after the animal.",
        must_have: ["The pet's kind, size and needs", "Date and time", "An emergency contact and the pet's vet"],
      },
      {
        page_type: "about", path: "/about", title: "About and contact",
        purpose: "Show who looks after the animals and where.",
        must_have: ["Who looks after the animals", "Photos of the real premises", "Address, map and hours"],
      },
    ],
  },
  {
    id: "auto_repair",
    label: "Garage or auto repair",
    examples: ["auto repair", "car repair", "vehicle repair", "garage", "mechanic", "body shop", "auto shop", "auto body", "tyre shop", "tire shop", "mot centre", "mot", "car wash", "car detailing", "auto detailing", "valeting", "motorcycle repair", "windscreen repair", "oil change", "car repair garage"],
    primary_action: "Book a service or call",
    entity: "AutoRepair",
    flags: ["local", "takes_bookings", "collects_personal_data"],
    listings: ["Google Business Profile", "Apple Business", "Bing Places", "The garage directories used in your country"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Say what you fix and get a booking or a call.",
        must_have: ["What you fix and which makes", "A phone number that dials on tap and a book button", "Address and opening hours", "Approvals and warranties the owner confirmed"],
      },
      {
        page_type: "pricing", path: "/services", title: "Services and prices",
        purpose: "Show what each job costs or how it is priced.",
        must_have: ["Each service with a price or a from price", "What a quote includes", "How long the car is usually needed, in the owner's words"],
      },
      {
        page_type: "checkout", path: "/book", title: "Book", needs: "takes_bookings",
        purpose: "Collect what the workshop needs before the car arrives.",
        must_have: ["Registration, or make and model", "What is wrong or which service", "Drop-off time"],
      },
      {
        page_type: "about", path: "/about", title: "About and contact",
        purpose: "Show who works on the cars and where.",
        must_have: ["Who works on the cars and their qualifications", "Address, map and parking", "Hours and the out-of-hours contact"],
      },
    ],
  },
  {
    id: "car_dealer",
    label: "Car or vehicle dealer",
    examples: ["car dealer", "car dealership", "used car dealer", "used car dealership", "used cars", "used car", "second hand car", "pre owned car", "cars for sale", "car sales", "used car sales", "car showroom", "auto dealer", "auto dealership", "auto sales", "vehicle dealer", "vehicle sales", "van dealer", "van sales", "used vans", "truck dealer", "used trucks", "motorcycle dealer", "motorcycle dealership", "motorbike dealer", "used motorcycles", "caravan dealer", "caravan dealership", "motorhome dealer", "motorhome dealership", "rv dealer", "boat dealer", "tractor dealer", "dealership"],
    primary_action: "Ask about a vehicle or book a viewing",
    entity: "AutoDealer",
    flags: ["local", "collects_personal_data"],
    listings: ["Google Business Profile", "Apple Business", "Bing Places", "The vehicle listing sites used in your country"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Show what is in stock and get an enquiry or a visit.",
        must_have: ["The kinds of vehicle you sell and where you are", "A search or a link into the current stock", "Newest arrivals with photo and price", "Phone number and opening hours"],
      },
      {
        page_type: "portfolio", path: "/stock", title: "Vehicles in stock",
        purpose: "Let a buyer narrow down to a vehicle.",
        must_have: ["Each vehicle with photo, price, year and mileage", "Filters for make, price and fuel or gearbox", "Sold vehicles removed or marked as sold"],
      },
      {
        page_type: "ecommerce_pdp", path: "/stock/[vehicle]", title: "Vehicle page", schema: ["Vehicle"],
        purpose: "Give one vehicle everything a buyer needs to come and see it.",
        must_have: ["Photos of the actual vehicle, inside and out", "Price, year, mileage, fuel and gearbox", "History, known faults and warranty, as the owner confirmed", "Buttons to call, to ask a question and to book a viewing"],
      },
      {
        page_type: "features", path: "/buying", title: "Buying from us",
        purpose: "Answer what a buyer asks before a visit.",
        must_have: ["How a viewing, a deposit and collection work", "Part exchange and finance only if you offer them, in wording the owner supplied", "What the warranty covers and for how long"],
      },
      {
        page_type: "checkout", path: "/enquire", title: "Enquire or book a viewing", needs: "collects_personal_data",
        purpose: "Take an enquiry about one vehicle.",
        must_have: ["The vehicle it is about, filled in from its page", "Name, phone or email, and a time that suits", "When to expect a reply, in the owner's words"],
      },
      {
        page_type: "about", path: "/visit", title: "Visit and contact",
        purpose: "Get the buyer to the forecourt.",
        must_have: ["Address, map and hours", "Who runs the business", "Phone and email as links"],
      },
    ],
  },
  {
    id: "blog_publication",
    label: "Blog or online publication",
    examples: ["blog", "blogger", "magazine", "online magazine", "digital magazine", "publication", "journal", "news site", "news website", "local news", "review site", "media outlet", "zine", "newspaper", "local newspaper"],
    primary_action: "Read and subscribe",
    entity: "Organization",
    flags: ["publishes_content", "collects_personal_data"],
    listings: ["The news directories and aggregators in your field", "The feed readers and social profiles your readers use"],
    pages: [
      {
        page_type: "portfolio", path: "/", title: "Home",
        purpose: "Show the latest writing and get a reader to subscribe.",
        must_have: ["The latest articles with title, date and image", "Sections or topics", "A sign-up form for email updates"],
      },
      {
        page_type: "blog_post", path: "/articles/[slug]", title: "Article", needs: "publishes_content",
        purpose: "Give one article a page that reads well and can be cited.",
        must_have: ["Headline, author and date", "A summary or direct answer at the top", "Sources, linked", "Related articles at the end"],
      },
      {
        page_type: "about", path: "/authors/[author]", title: "Author page", schema: ["ProfilePage"],
        purpose: "Show who wrote the article.",
        must_have: ["A short bio and a photo", "Their articles", "A way to contact them"],
      },
      {
        page_type: "waitlist", path: "/subscribe", title: "Subscribe",
        purpose: "Turn a reader into a subscriber.",
        must_have: ["What subscribers get and how often", "The sign-up form", "A link to the privacy policy"],
      },
      {
        page_type: "about", path: "/about", title: "About",
        purpose: "Show who is behind the publication.",
        must_have: ["Who writes and edits", "How the site is funded", "How to send a correction"],
      },
    ],
  },
  {
    id: "personal_site",
    label: "Personal site",
    examples: ["personal site", "personal website", "personal homepage", "personal page", "personal brand", "cv", "resume", "online cv", "link in bio", "about me"],
    primary_action: "Get in touch or read more",
    entity: "Person",
    flags: [],
    listings: ["LinkedIn", "GitHub or the profile site for your field"],
    pages: [
      {
        page_type: "portfolio", path: "/", title: "Home",
        purpose: "Say who you are and point to your work.",
        must_have: ["Your name and what you do, in one line", "A real photo", "Links to your work and profiles"],
      },
      {
        page_type: "about", path: "/about", title: "About",
        purpose: "Tell your story in your own words.",
        must_have: ["A short bio", "What you are working on now", "How to reach you"],
      },
      {
        page_type: "portfolio", path: "/projects", title: "Projects or writing",
        purpose: "Show what you have made.",
        must_have: ["Each project with a line on what it is", "A link to the live thing", "The year"],
      },
      {
        page_type: "about", path: "/cv", title: "CV",
        purpose: "Give a recruiter or client the facts fast.",
        must_have: ["Roles with dates", "A PDF to download", "No home address or personal phone"],
      },
      {
        page_type: "about", path: "/contact", title: "Contact", needs: "collects_personal_data",
        purpose: "Give visitors a way to reach you.",
        must_have: ["A short form or an email link", "When to expect a reply, in your words"],
      },
    ],
  },
  {
    id: "small_business",
    label: "Small business (general)",
    examples: ["small business", "local business", "family business", "service business", "company"],
    primary_action: "Get in touch",
    entity: "Organization",
    flags: ["collects_personal_data"],
    listings: ["Google Business Profile if customers visit or you serve an area", "LinkedIn", "The directory for your trade"],
    pages: [
      {
        page_type: "saas_landing", path: "/", title: "Home",
        purpose: "Say what the business does and get the visitor to act.",
        must_have: ["What the business does and for whom, in one sentence", "One main button for the one thing a visitor should do", "Proof the owner supplied: photos, clients or reviews", "Contact details"],
      },
      {
        page_type: "features", path: "/services", title: "Services or products",
        purpose: "Show what a customer can buy.",
        must_have: ["Each service or product with what is included", "Prices or how to get a price", "Who it is for"],
      },
      {
        page_type: "about", path: "/about", title: "About",
        purpose: "Show who is behind the business.",
        must_have: ["Who runs the business", "A real photo", "Where it is based"],
      },
      {
        page_type: "about", path: "/contact", title: "Contact", needs: "collects_personal_data",
        purpose: "Give visitors a way to reach the business.",
        must_have: ["A short form", "Phone and email as links", "Opening or reply hours"],
      },
    ],
  },
];

/**
 * Keywords that also mean something else, or that say little on their own. They
 * count only when they name the business ("bar in Leeds", not "bar exams"), and
 * the reply calls the type a guess.
 */
export const SITE_AMBIGUOUS_WORDS = new Set([
  "accounting", "actor", "adviser", "advisor", "agency", "animator", "api", "app", "artist", "association", "author", "b2b", "band", "bar", "barre", "boutique",
  "brand", "builder", "cabin", "cleaner", "cli", "club", "coach", "coaching", "college", "academy", "composer", "contractor", "course", "bootcamp", "crossfit",
  "cv", "dealership", "decorator", "deli", "designer", "developer", "diner", "directory", "distributor", "dj", "doctor", "editor", "event", "exhibition",
  "factory", "foundation", "foundry", "freelance", "gallery", "garage", "grill", "industrial", "inn", "installer", "joiner", "journal", "kennel", "lodge", "manufacturing",
  "marathon", "mechanic", "mentor", "mot", "movers", "nursery", "painter", "parish", "peer to peer", "pilates", "platform", "portfolio", "pub", "publication",
  "removals", "resort", "resume", "retailer", "retreat", "school", "sdk", "shop", "showroom", "singer", "society", "software", "spa", "store", "supplier", "temple",
  "tournament", "tours", "vet", "villa", "wholesale", "writer", "yoga",
]);

/** Words straight before a keyword that give it another meaning: "app builder" is not a building firm. */
export const SITE_OTHER_MEANINGS: Record<string, string[]> = {
  agency: ["insurance", "government", "news", "adoption", "care", "nanny", "dating", "credit", "collection", "collections"],
  app: ["the"],
  band: ["rubber", "resistance", "watch", "elastic"],
  bar: ["soap", "salad", "protein", "energy", "granola", "cereal", "snack", "candy", "chocolate", "gold", "steel", "pull", "the"],
  builder: ["boat", "app", "web", "website", "site", "page", "form", "resume", "cv", "body", "team", "model", "pc", "chatbot", "store"],
  contractor: ["defense", "defence", "military"],
  course: ["race", "obstacle", "assault"],
  developer: ["film"],
  doctor: ["phone", "computer", "script", "spin"],
  gallery: ["shooting"],
  garage: ["parking"],
  installer: ["software", "app"],
  mechanic: ["quantum", "game"],
  platform: ["oil", "gas", "offshore", "drilling", "train", "work", "lifting", "aerial", "access"],
  resume: ["to"],
  store: ["app"],
};
