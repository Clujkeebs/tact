/**
 * Contract for make_seo_files: the facts about a site that go in, and the
 * discovery files, head tags and checks that come out. Kept apart from the
 * generator so the registry, the docs and the tests read one schema.
 *
 * Every string and list is capped, and every check is linear in its input, so a
 * hostile 400,000 character field is rejected quickly instead of being parsed.
 */
import { z } from "zod";

export const MAX_PAGES = 200;
/** Four files and a page at a time is the most parts an input can have. */
const MAX_PARTS = MAX_PAGES + 4;

const MAX_URL = 2048;
const MAX_PATH = 200;

/** One leading slash, then no spaces, backslashes, fragments, control characters or broken surrogates. */
const SITE_PATH = /^\/(?!\/)[^\s\\#\p{Cc}\p{Cs}]*$/u;

/** A path on the site. "//host" is refused because browsers read it as another host. */
export function isSitePath(value: string): boolean {
  return value.length <= MAX_PATH && SITE_PATH.test(value);
}

/**
 * The path and query a crawler would request, percent-encoded the way a URL
 * parser encodes them. Pages and Disallow rules both pass through here so that
 * "/a/../b" and "/b", or "/über" and "/%c3%bcber", compare as the same path.
 */
export function normalPath(path: string): string {
  const url = new URL(`https://site.invalid${path}`);
  return (url.pathname + url.search).replace(/%[0-9a-f]{2}/gi, (code) => code.toUpperCase());
}

/**
 * A Disallow rule in the encoding normalPath gives pages. A bare "?" at the end
 * is kept, because "/*?" (every URL with a query) is not the same rule as "/*".
 */
export function normalRule(rule: string): string {
  const normal = normalPath(rule);
  return rule.includes("?") && !normal.includes("?") ? `${normal}?` : normal;
}

/** Parses an absolute http or https URL, or returns null. A URL with a login is refused: it would publish the password. The length is checked first so a huge string is never parsed. */
function parseHttpUrl(value: string): URL | null {
  if (value.length > MAX_URL) return null;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && url.hostname !== "" && url.username === "" && url.password === "" ? url : null;
  } catch {
    return null;
  }
}

/** Reads site.url as an https origin, or returns null: https only, with no login, path, query or fragment. */
export function httpsOrigin(value: string): string | null {
  const url = parseHttpUrl(value);
  if (!url || url.protocol !== "https:") return null;
  return url.pathname === "/" && url.search === "" && url.hash === "" ? url.origin : null;
}

const isHttpUrl = (value: string): boolean => parseHttpUrl(value) !== null;
const isUrlOrSitePath = (value: string): boolean => (value.startsWith("/") ? isSitePath(value) : isHttpUrl(value));

/**
 * Folds line breaks, tabs, control characters and broken surrogates into single
 * spaces. Text from the caller then stays on one line in every file, where a
 * stray newline could otherwise start a new robots.txt rule or markdown block.
 */
export function oneLine(value: string): string {
  return value.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
}

/** True when a reader would see something. Zero-width characters (Cf) alone are an empty title. */
const hasText = (value: string): boolean => /[^\s\p{Cc}\p{Cf}\p{Cs}]/u.test(value);

const ISO_DATE =
  /^(\d{4})-(\d{2})-(\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d))?$/;

/**
 * True for a real calendar day in ISO 8601: a date, or a date and time with a
 * timezone. Those are the two forms both the sitemap protocol and schema.org
 * accept, so one check serves lastmod, datePublished and dateModified.
 */
export function isIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (month < 1 || month > 12 || day < 1) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return day <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

const EMAIL_LOCAL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}$/;
const EMAIL_DOMAIN = /^(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;

/** Checks an address in two halves around its one "@". A single pattern for the whole address backtracks badly on long input. */
function isEmail(value: string): boolean {
  if (value.length > 254) return false;
  const at = value.indexOf("@");
  if (at < 1 || at !== value.lastIndexOf("@")) return false;
  return EMAIL_LOCAL.test(value.slice(0, at)) && EMAIL_DOMAIN.test(value.slice(at + 1));
}

const PHONE = /^[0-9+() ./-]{5,32}$/;

/** A phone number as printed: digits with the usual separators, and at least five digits. */
function isPhone(value: string): boolean {
  return PHONE.test(value) && value.replace(/[^0-9]/g, "").length >= 5;
}

const DAY_CODES = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const HOURS = /^(\S{2,40}) ((?:[01]\d|2[0-3]):[0-5]\d)-((?:[01]\d|2[0-3]):[0-5]\d)$/;

export interface OpeningHours {
  dayOfWeek: string[];
  opens: string;
  closes: string;
}

/**
 * Reads one schema.org opening hours entry such as "Mo-Fr 09:00-17:00" into the
 * days and times Google's openingHoursSpecification wants. Returns null for any
 * other wording, so free text is rejected at the door instead of being printed
 * as markup no parser can read.
 */
export function parseOpeningHours(value: string): OpeningHours | null {
  if (value.length > 60) return null;
  const match = HOURS.exec(value.trim().replace(/\s+/g, " ").replace(/\u2013/g, "-"));
  if (!match) return null;
  const days: string[] = [];
  for (const part of match[1].split(",")) {
    const [from, to, extra] = part.split("-");
    const start = DAY_CODES.indexOf(from);
    const end = to === undefined ? start : DAY_CODES.indexOf(to);
    if (start < 0 || end < 0 || extra !== undefined) return null;
    for (let day = start; ; day = (day + 1) % 7) {
      days.push(DAY_NAMES[day]);
      if (day === end) break;
    }
  }
  return { dayOfWeek: [...new Set(days)], opens: match[2], closes: match[3] };
}

/** "/" alone or followed only by wildcards. With a wildcard, a final "$" still matches every URL, while "/$" is just the home page. */
const EVERY_PATH = /^\/(?:\**|\*+\$)$/;

/**
 * True when a Disallow rule matches every URL, such as "/" or "/*". Blocking
 * crawlers wholesale is what ai_crawlers is for, so it is refused here. The
 * rule is normalised first because "/.." also resolves to "/".
 */
function blocksEverything(rule: string): boolean {
  return isSitePath(rule) && EVERY_PATH.test(normalRule(rule));
}

const PAGE_TYPES = ["home", "landing", "article", "product", "pricing", "faq", "docs", "about", "contact", "legal", "category"] as const;
const BUSINESS_TYPES = ["organization", "local_business", "software", "store", "person", "publication"] as const;
const AI_CRAWLER_MODES = ["allow_all", "allow_search_block_training", "block_all"] as const;
const STACKS = ["nextjs", "astro", "static", "wordpress", "shopify", "webflow", "other"] as const;

const URL_OR_PATH_MESSAGE = 'Use an absolute http or https URL, or a path on the site that starts with one "/"';
const DATE_MESSAGE = 'Use an ISO 8601 date such as "2026-03-02", or a date and time with a timezone such as "2026-03-02T09:30:00+00:00"';

const PostalAddress = z.object({
  street: z.string().max(120).refine(hasText, "Give the street and number").describe('Street and number, for example "12 Mill Lane".'),
  city: z.string().max(80).refine(hasText, "Give the city or town").describe("City or town."),
  region: z.string().max(80).optional().describe("State, province or region."),
  postal_code: z.string().max(20).optional().describe("Postal or ZIP code."),
  country: z.string().max(60).optional().describe('Country, best as a two letter ISO 3166 code such as "US".'),
});

const Site = z.object({
  name: z
    .string()
    .max(80)
    .refine(hasText, "Give the site or brand name")
    .describe('Site or brand name as people write it, for example "Northwind Bikes".'),
  url: z
    .string()
    .max(MAX_URL)
    .refine((value) => httpsOrigin(value) !== null, "Use an absolute https origin such as https://example.com: https only, with no path, query or fragment")
    .describe(
      'The https origin of the site with no path, for example "https://northwind.example". Every URL in the output starts with it. An http URL, a path, a query or a fragment is rejected.',
    ),
  description: z
    .string()
    .max(300)
    .refine(hasText, "Say in a sentence or two what the site offers")
    .describe(
      "One or two plain sentences on what the site offers and for whom. Used as the llms.txt summary, in the JSON-LD, and as the home page description when that page has none.",
    ),
  language: z
    .string()
    .max(35)
    .regex(/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3}$/, 'Use a BCP 47 language tag such as "en" or "pt-BR"')
    .default("en")
    .describe('BCP 47 language tag of the content, for example "en" or "pt-BR".'),
  logo_url: z
    .string()
    .max(MAX_URL)
    .refine(isUrlOrSitePath, URL_OR_PATH_MESSAGE)
    .optional()
    .describe('Logo image: an absolute URL or a path on the site such as "/logo.png". Goes into the JSON-LD on the home page. Google asks for at least 112 by 112 pixels.'),
  social: z
    .array(z.string().max(MAX_URL).refine(isHttpUrl, "Use an absolute http or https URL"))
    .max(8)
    .optional()
    .describe("Up to 8 profile URLs of the same brand on other sites, for example LinkedIn or GitHub. They become sameAs in the JSON-LD. Only profiles the brand owns."),
  contact_email: z
    .string()
    .max(254)
    .refine(isEmail, "Use a plain email address such as hello@example.com")
    .optional()
    .describe("Public contact address shown on the site. Added to the JSON-LD on the home page."),
});

const Business = z.object({
  type: z
    .enum(BUSINESS_TYPES)
    .describe(
      "organization: a company or project. local_business: serves customers at a place. software: an app or developer tool, adds SoftwareApplication. store: sells goods, Store with an address and OnlineStore without. person: a personal site. publication: a news site or magazine.",
    ),
  address: z
    .union([z.string().max(200), PostalAddress])
    .optional()
    .describe("Postal address shown on the site. Pass the parts as an object so the JSON-LD carries a full PostalAddress. One line of text is accepted but is weaker markup. Needed for local_business."),
  phone: z
    .string()
    .max(32)
    .refine(isPhone, 'Use digits with a country code, for example "+1 512 555 0100"')
    .optional()
    .describe('Public phone number with country code, for example "+1 512 555 0100".'),
  opening_hours: z
    .array(z.string().max(60).refine((value) => parseOpeningHours(value) !== null, 'Use the schema.org form, for example "Mo-Fr 09:00-17:00" or "Sa,Su 10:00-14:00"'))
    .max(14)
    .optional()
    .describe(
      'Opening hours, one entry per time range, in the schema.org form: "Mo-Fr 09:00-17:00", "Sa,Su 10:00-14:00". Days are Mo Tu We Th Fr Sa Su. Used for local_business and for a store with an address.',
    ),
  price_range: z
    .string()
    .max(99)
    .optional()
    .describe('Price level as shown to customers, for example "$$" or "10 to 40 EUR". Used for local_business and for a store with an address.'),
  latitude: z.number().min(-90).max(90).optional().describe("Latitude of the location in decimal degrees with at least 5 decimal places. Give longitude too."),
  longitude: z.number().min(-180).max(180).optional().describe("Longitude of the location in decimal degrees with at least 5 decimal places. Give latitude too."),
});

const Question = z.object({
  q: z.string().max(200).refine(hasText, "Give the question").describe("The question as shown on the page."),
  a: z.string().max(1000).refine(hasText, "Give the answer").describe("The answer as shown on the page, as plain text."),
});

const Page = z.object({
  path: z
    .string()
    .max(MAX_PATH)
    .refine(isSitePath, 'Use a path that starts with one "/" and has no spaces, backslashes or "#", for example "/pricing"')
    .describe('Path on the site starting with "/", for example "/" or "/pricing". Use the exact form the site serves, with or without a trailing slash.'),
  title: z
    .string()
    .max(200)
    .refine(hasText, "Give the page title")
    .describe("The text for the title tag of the page. Aim for 60 characters or fewer and make it unique on the site."),
  description: z
    .string()
    .max(500)
    .optional()
    .describe("The meta description: what the page gives the reader, in 70 to 160 characters. When missing the tag is left out and a warning says so. Nothing is invented."),
  type: z
    .enum(PAGE_TYPES)
    .describe(
      "What the page is. It picks the JSON-LD: home (WebSite and the business), article (Article, or BlogPosting under /blog), product (Product), faq (FAQPage), docs (TechArticle), about (AboutPage), contact (ContactPage), category (CollectionPage), landing, pricing and legal (WebPage).",
    ),
  updated: z
    .string()
    .max(40)
    .refine(isIsoDate, DATE_MESSAGE)
    .optional()
    .describe('When the page content last changed, ISO 8601: "2026-03-02" or "2026-03-02T09:30:00+00:00". Becomes lastmod and dateModified. Leave out when unknown: no date is made up.'),
  published: z
    .string()
    .max(40)
    .refine(isIsoDate, DATE_MESSAGE)
    .optional()
    .describe("When the page was first published, ISO 8601. Becomes datePublished on articles and docs, and lastmod when updated is missing."),
  author: z.string().max(80).optional().describe("Name of the person who wrote the page, as shown on it. Expected on articles."),
  image: z
    .string()
    .max(MAX_URL)
    .refine(isUrlOrSitePath, URL_OR_PATH_MESSAGE)
    .optional()
    .describe("Social sharing image for the page: an absolute URL or a path on the site. 1200 by 630 pixels suits large cards. Becomes og:image and the JSON-LD image."),
  price: z
    .number()
    .min(0)
    .max(1_000_000_000)
    .optional()
    .describe(
      "Price shown on the page, as a number. On a product page it is the product price. On the home or pricing page of a software site it is the starting price, 0 when free. On any other page it is left out of the JSON-LD and a warning says so. Needs currency.",
    ),
  currency: z
    .string()
    .max(3)
    .regex(/^[A-Za-z]{3}$/, 'Use a three letter ISO 4217 code such as "USD"')
    .optional()
    .describe('ISO 4217 code for price, for example "USD".'),
  questions: z
    .array(Question)
    .max(12)
    .optional()
    .describe("Up to 12 questions and answers that are visible on the page, word for word. They become FAQPage JSON-LD. Never add ones the page does not show."),
  breadcrumb: z
    .array(z.string().max(80).refine(hasText, "Give the breadcrumb label"))
    .max(8)
    .optional()
    .describe('Breadcrumb labels from the top of the site down to this page, for example ["Home", "Bikes", "City 8"]: one label per path level, optionally starting with the home page.'),
  noindex: z
    .boolean()
    .optional()
    .describe("true keeps the page out of search: it gets a robots noindex tag and is left out of sitemap.xml and llms.txt."),
});

export const MakeSeoFilesShape = {
  site: Site.optional().describe("The site the files are for. Required, unless you pass a token."),
  business: Business.optional().describe("What stands behind the site. It decides the JSON-LD type on the home page. Leave out for a plain organization."),
  pages: z
    .array(Page)
    .min(1)
    .max(MAX_PAGES)
    .optional()
    .describe(
      "Required, unless you pass a token. The pages to cover, 1 to 200, in the order they should be listed. sitemap.xml and llms.txt cover all of them, and every page gets head tags and JSON-LD. A larger site comes back in parts: see part.",
    ),
  ai_crawlers: z
    .enum(AI_CRAWLER_MODES)
    .default("allow_all")
    .describe(
      "allow_all: every crawler may fetch the site. allow_search_block_training: AI search indexes and user-triggered fetchers stay allowed, training crawlers are blocked. block_all: all three AI groups are blocked. Googlebot and Bingbot are never blocked by this setting.",
    ),
  disallow: z
    .array(
      z
        .string()
        .max(MAX_PATH)
        .refine(isSitePath, 'Use a path that starts with one "/" and has no spaces, backslashes or "#", for example "/admin"')
        .refine((value) => !blocksEverything(value), 'A Disallow of "/" blocks the whole site. List the paths to hide, and use ai_crawlers to block AI crawlers'),
    )
    .max(30)
    .optional()
    .describe(
      'Up to 30 paths no crawler should fetch, for example "/admin" or "/cart". Robots.txt patterns with * and a final $ work. Do not list noindex pages here: a crawler that cannot fetch a page never sees its noindex tag.',
    ),
  stack: z
    .enum(STACKS)
    .optional()
    .describe("What the site is built with. It only changes the text that says where each file and tag goes."),
  part: z
    .number()
    .int()
    .min(1)
    .max(MAX_PARTS)
    .default(1)
    .describe("Which part of the reply to return. Leave it out on the first call. When part.of in the reply is above 1, call again with only token and part 2, then 3, up to part.of."),
  token: z
    .string()
    .regex(/^[0-9a-f]{24}$/, "Pass part.token exactly as part 1 gave it")
    .optional()
    .describe("part.token from part 1. Send it with part and nothing else to get a later part, free and without the whole input again. It works for your account only, for 24 hours."),
};

export const MakeSeoFilesInput = z.object(MakeSeoFilesShape).superRefine((input, ctx) => {
  if (input.token !== undefined) {
    // ai_crawlers has a default that some clients fill in, so only a changed value counts as a fact.
    const facts = [input.site, input.pages, input.business, input.disallow, input.stack].some((value) => value !== undefined) || input.ai_crawlers !== "allow_all";
    if (facts) ctx.addIssue({ code: "custom", path: ["token"], message: "Send the token with part and nothing else. To change a fact, send the whole input without a token" });
    return;
  }
  for (const name of ["site", "pages"] as const) {
    if (input[name] === undefined) ctx.addIssue({ code: "custom", path: [name], message: `Give the ${name}, or a token from part 1` });
  }
  const business = input.business;
  if (business && (business.latitude === undefined) !== (business.longitude === undefined)) {
    ctx.addIssue({ code: "custom", path: ["business", "longitude"], message: "Give latitude and longitude together, or neither" });
  }
  // Field checks that fail do not stop this one from running, so it only reads paths that already passed theirs.
  const seen = new Map<string, string>();
  input.pages?.slice(0, MAX_PAGES).forEach((page, index) => {
    if (!isSitePath(page.path)) return;
    const route = normalPath(page.path);
    const first = seen.get(route);
    if (first === undefined) seen.set(route, page.path);
    else ctx.addIssue({ code: "custom", path: ["pages", index, "path"], message: `Two pages point at the same URL (${first}). List each page once` });
  });
});
type RawInput = z.input<typeof MakeSeoFilesInput>;
/** A whole input. The call that sends a token instead is answered from the cache, in execute.ts. */
export type MakeSeoFilesInput = RawInput & Required<Pick<RawInput, "site" | "pages">>;

export const MakeSeoFilesOutput = z.object({
  files: z
    .array(
      z.object({
        path: z.string().describe("File name as it should answer at the site root."),
        content: z.string().describe("The complete file, ready to save."),
        where: z.string().describe("Where the file goes for the given stack."),
        why: z.string().describe("What the file does and what it does not do."),
      }),
    )
    .describe("The files in this part. Part 1 starts with robots.txt."),
  head: z
    .array(
      z.object({
        path: z.string().describe("The page path as given."),
        html: z.string().describe("Tags for the head of the page, one per line."),
        json_ld: z.array(z.string()).min(1).describe('Complete <script type="application/ld+json"> blocks for the page.'),
      }),
    )
    .max(MAX_PAGES)
    .describe("The pages in this part, in input order."),
  warnings: z.array(z.string()).describe("Weak or missing facts on the whole site. In part 1 only."),
  verify: z.array(z.object({ what: z.string(), command: z.string(), expect: z.string() })).describe("Checks on the files in part 1, and in every part checks on its pages."),
  submit: z.array(z.object({ where: z.string(), how: z.string(), owner: z.enum(["user", "agent"]) })).describe("Where to submit the sitemap. In part 1 only."),
  part: z
    .object({
      number: z.number().int().describe("The part this reply is."),
      of: z.number().int().describe("How many parts there are."),
      left: z.string().describe('What the parts after this one hold, or "nothing".'),
      token: z.string().optional().describe("Send this with the next part number, and nothing else, to get the next part. It works for 24 hours."),
    })
    .describe("A reply is kept small, so a larger site comes in parts. One call is billed for all of them."),
  next: z.string(),
});
export type MakeSeoFilesOutput = z.infer<typeof MakeSeoFilesOutput>;

export const MAKE_SEO_FILES_TITLE = "Write robots.txt, sitemap, llms.txt and page head tags";

export const MAKE_SEO_FILES_DESCRIPTION =
  "Use when a site is about to launch, gained pages, or is hard to find in search or AI answers, and you know its facts: name, https origin and what each page is. Returns robots.txt, sitemap.xml and llms.txt ready to save (plus an llms-full.txt outline when there are docs or articles), head tags and JSON-LD script blocks for every page, warnings on weak titles, descriptions and missing facts, curl checks for each file and tag, and where to submit the sitemap. A larger site comes in parts, billed as one call. Then act on the warnings, get each part left with part.token, save each file where its where text says, put each page's html and json_ld into that page, deploy, run every verify command, and pass the submit steps marked user to the site owner. It writes files and tags from the facts you give. It never invents ratings, dates or prices and it does not promise rankings or traffic.";

export const MAKE_SEO_FILES_EXAMPLE: MakeSeoFilesInput = {
  site: {
    name: "Northwind Bikes",
    url: "https://northwind.example",
    description: "Northwind Bikes builds commuter bikes to order and ships them assembled, with lights, mudguards and a rack fitted.",
    logo_url: "/logo.png",
  },
  business: { type: "store" },
  pages: [
    { path: "/", title: "Northwind Bikes: commuter bikes built to order", type: "home", image: "/og/home.png" },
    { path: "/bikes", title: "Commuter bikes", description: "Every Northwind commuter bike: belt drive and chain models, each built to order and shipped assembled.", type: "category", image: "/og/bikes.png" },
    {
      path: "/bikes/city-8",
      title: "City 8 commuter bike with belt drive",
      description: "An eight speed commuter bike with a belt drive, hub gears and full mudguards, built to order and shipped assembled.",
      type: "product",
      price: 890,
      currency: "USD",
      image: "/og/city-8.png",
      breadcrumb: ["Home", "Bikes", "City 8"],
    },
    {
      path: "/blog/fit-a-rear-rack",
      title: "How to fit a rear rack to a commuter bike",
      description: "A step by step guide to fitting a rear rack: the tools, the mounting points and the checks to make before the first loaded ride.",
      type: "article",
      published: "2026-03-02T09:00:00+00:00",
      author: "Ada Okafor",
      image: "/og/rear-rack.png",
    },
  ],
  ai_crawlers: "allow_search_block_training",
  disallow: ["/cart"],
  stack: "nextjs",
};
