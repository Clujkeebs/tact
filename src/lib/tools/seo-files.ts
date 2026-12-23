/**
 * make_seo_files: turns facts about a site into the files and tags that search
 * engines and AI tools read to find it. The agent knows the site; this module
 * knows the formats. Every value is escaped for the file it lands in, every URL
 * is absolute, and nothing the caller did not state (a date, a price, a rating)
 * is ever written.
 */
import type { z } from "zod";
import { ApiError } from "../errors";
import { MakeSeoFilesInput, type MakeSeoFilesOutput, normalPath, normalRule, oneLine, parseOpeningHours } from "./schemas-seo-files";

export {
  MAKE_SEO_FILES_DESCRIPTION,
  MAKE_SEO_FILES_EXAMPLE,
  MAKE_SEO_FILES_TITLE,
  MakeSeoFilesInput,
  MakeSeoFilesOutput,
  MakeSeoFilesShape,
} from "./schemas-seo-files";

type Facts = z.output<typeof MakeSeoFilesInput>;
type PageFacts = NonNullable<Facts["pages"]>[number];
type PageType = PageFacts["type"];
type Mode = Facts["ai_crawlers"];
type Stack = NonNullable<Facts["stack"]>;
type Business = NonNullable<Facts["business"]>;
type FileName = "robots.txt" | "sitemap.xml" | "llms.txt" | "llms-full.txt";
type Node = Record<string, unknown>;
type SeoFile = MakeSeoFilesOutput["files"][number];

interface Site {
  name: string;
  origin: string;
  description: string;
  language: string;
  logo?: string;
  social: string[];
  email?: string;
}

interface Page {
  /** The path as the caller wrote it, echoed back so results can be matched to input. */
  path: string;
  url: string;
  /** Path and query as a crawler requests them. */
  route: string;
  type: PageType;
  title: string;
  description: string;
  updated?: string;
  published?: string;
  author: string;
  image?: string;
  offer?: { price: number; currency: string };
  /** A price without a currency, or the reverse: not enough for an offer. */
  halfOffer: boolean;
  questions: { q: string; a: string }[];
  breadcrumb: string[];
  noindex: boolean;
  /** Matched by a Disallow rule, so no crawler may fetch it. */
  blocked: boolean;
}

/** The person or organization behind the site, as schema.org names it. */
interface Owner {
  type: string;
  id: string;
  /** Has a street address customers visit, so hours, price range and coordinates apply. */
  place: boolean;
}

interface Trail {
  items: { name: string; url: string }[];
  /** Links built from the path that are not among the given pages. */
  unlisted: string[];
}

interface Context {
  site: Site;
  business?: Business;
  owner: Owner;
  address?: Node | string;
  pages: Page[];
  homeUrl: string;
  /** Pages by path without a trailing slash, to resolve breadcrumb links. */
  byPath: Map<string, Page>;
}

interface Head {
  page: Page;
  html: string;
  nodes: Node[];
}

const text = (value: string | undefined): string | undefined => oneLine(value ?? "") || undefined;
const nonEmpty = <T>(list: T[]): T[] | undefined => (list.length > 0 ? list : undefined);
/** Length in code points of the composed text, so an accented letter or a simple emoji counts once. */
const chars = (value: string): number => Array.from(value.normalize("NFC")).length;
const pathOnly = (route: string): string => route.split("?")[0];
const withoutSlash = (path: string): string => path.replace(/\/$/, "");

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Escapes text for HTML and XML alike, in element content and in quoted attributes. */
function esc(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

const JSON_ESCAPES: Record<string, string> = { "<": "\\u003c", ">": "\\u003e", "&": "\\u0026" };

/**
 * Serialises one schema.org node as a script block. The three escapes keep text
 * such as "</script>" inside a JSON string from ending the block early, and the
 * result is still the same JSON.
 */
function ldScript(node: Node): string {
  const json = JSON.stringify({ "@context": "https://schema.org", ...node }).replace(/[<>&]/g, (char) => JSON_ESCAPES[char]);
  return `<script type="application/ld+json">${json}</script>`;
}

/** Quotes a value for a POSIX shell, so a URL with a quote or an ampersand cannot change the command. */
function sh(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

/** Keeps caller text literal in markdown: a backslash can no longer escape and angle brackets can no longer open a tag. */
function md(value: string): string {
  return value.replace(/[\\<>]/g, "\\$&");
}

/** Link text for llms.txt. Square brackets become round ones because the simple parsers that read llms.txt stop at the first "]". */
function mdLinkText(value: string): string {
  return md(value).replace(/\[/g, "(").replace(/\]/g, ")");
}

/** A paragraph line. A leading "#", ">", list marker, code fence, rule or "1." would otherwise turn the summary into another kind of block. */
function mdLine(value: string): string {
  return md(value)
    .replace(/^([#*+_`~-])/, "\\$1")
    .replace(/^(\d{1,9})([.)])/, "$1\\$2");
}

/** A link target. Round brackets are percent-encoded so the URL cannot close the markdown link early. */
function mdUrl(url: string): string {
  return url.replace(/\(/g, "%28").replace(/\)/g, "%29");
}

/** Makes an image or logo reference absolute. A site path is joined to the origin as text, so it can never point at another host. */
function absoluteUrl(origin: string, value: string): string {
  return value.startsWith("/") ? origin + normalPath(value) : new URL(value).href;
}

/** Prices arrive as floats. Four decimals is finer than any currency and drops binary noise such as 0.30000000000000004. */
function roundPrice(price: number): number {
  return Math.round(price * 1e4) / 1e4;
}

/**
 * Matches a path against one robots.txt rule: a prefix match where "*" stands
 * for any run of characters and a final "$" pins the end. It walks the literal
 * pieces with indexOf instead of building a regex from caller text.
 */
function robotsMatch(rule: string, path: string): boolean {
  const pinned = rule.endsWith("$");
  const pieces = (pinned ? rule.slice(0, -1) : rule).split("*");
  if (!path.startsWith(pieces[0])) return false;
  let at = pieces[0].length;
  if (pieces.length === 1) return !pinned || at === path.length;
  for (let index = 1; index < pieces.length; index += 1) {
    const piece = pieces[index];
    if (pinned && index === pieces.length - 1) return path.length - piece.length >= at && path.endsWith(piece);
    const found = path.indexOf(piece, at);
    if (found < 0) return false;
    at = found + piece.length;
  }
  return true;
}

function toPage(facts: PageFacts, origin: string, rules: string[]): Page {
  const route = normalPath(facts.path);
  const currency = facts.currency?.toUpperCase();
  return {
    path: facts.path,
    url: origin + route,
    route,
    type: facts.type,
    title: oneLine(facts.title),
    description: oneLine(facts.description ?? ""),
    updated: facts.updated,
    published: facts.published,
    author: oneLine(facts.author ?? ""),
    image: facts.image === undefined ? undefined : absoluteUrl(origin, facts.image),
    offer: facts.price !== undefined && currency !== undefined ? { price: roundPrice(facts.price), currency } : undefined,
    halfOffer: (facts.price === undefined) !== (currency === undefined),
    questions: (facts.questions ?? []).map(({ q, a }) => ({ q: oneLine(q), a: oneLine(a) })),
    breadcrumb: (facts.breadcrumb ?? []).map(oneLine),
    noindex: facts.noindex === true,
    blocked: rules.some((rule) => robotsMatch(rule, route)),
  };
}

/** The description a page shows. Only the home page may borrow the site summary: on any other page it would be a duplicate. */
function metaDescription(page: Page, site: Site): string {
  return page.description || (page.type === "home" ? site.description : "");
}

/* ------------------------------ robots.txt ------------------------------ */

/**
 * The crawler tokens each AI vendor documents, split by what the crawler is
 * for. The split is what lets allow_search_block_training keep a site visible
 * to AI search while opting out of model training.
 */
const AI_GROUPS = [
  {
    key: "search",
    note: "AI search crawlers: they index pages so AI search can link to them",
    agents: ["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "DuckAssistBot", "Meta-WebIndexer", "Amzn-SearchBot", "MistralAI-Index"],
  },
  {
    key: "user",
    note: "User-triggered fetchers: they load a page when a person asks about it",
    agents: ["ChatGPT-User", "Claude-User", "Perplexity-User", "Meta-ExternalFetcher", "Amzn-User", "MistralAI-User"],
  },
  {
    key: "training",
    note: "Training crawlers and training control tokens",
    agents: ["GPTBot", "ClaudeBot", "Google-Extended", "Applebot-Extended", "Meta-ExternalAgent", "Amazonbot", "MistralAI-Training", "CCBot", "__usage_ai-training"],
  },
] as const;

type GroupKey = (typeof AI_GROUPS)[number]["key"];

const BLOCKED_GROUPS: Record<Mode, readonly GroupKey[]> = {
  allow_all: [],
  allow_search_block_training: ["training"],
  block_all: ["search", "user", "training"],
};

/**
 * A crawler that finds a group naming it ignores the "*" group, so every
 * allowed group repeats the Disallow lines. Disallow comes before Allow so that
 * parsers using the first matching rule and parsers using the longest one agree.
 */
function robotsTxt(origin: string, mode: Mode, rules: string[]): string {
  const allowed = [...rules.map((rule) => `Disallow: ${rule}`), "Allow: /"];
  const groups = AI_GROUPS.map((group) =>
    [`# ${group.note}`, ...group.agents.map((agent) => `User-agent: ${agent}`), ...(BLOCKED_GROUPS[mode].includes(group.key) ? ["Disallow: /"] : allowed)].join("\n"),
  );
  const everyoneElse = ["# Every other crawler, Googlebot and Bingbot included", "User-agent: *", ...allowed].join("\n");
  return `${[...groups, everyoneElse, `Sitemap: ${origin}/sitemap.xml`].join("\n\n")}\n`;
}

const ROBOTS_WHY: Record<Mode, string> = {
  allow_all: "Every crawler may fetch the site: AI search crawlers, user-triggered fetchers and training crawlers included.",
  allow_search_block_training:
    "AI search crawlers and user-triggered fetchers stay allowed, so AI search can still link to the pages. Training crawlers and training control tokens are disallowed.",
  block_all:
    "AI search crawlers, user-triggered fetchers and training crawlers are all disallowed. Googlebot and Bingbot stay allowed, so classic search keeps working. AI answers that Google and Bing build from their own search indexes are not controlled here: use nosnippet or max-snippet on the page for that.",
};

/* ------------------------ sitemap.xml and llms.txt ------------------------ */

function sitemapXml(pages: Page[]): string {
  const urls = pages.flatMap((page) => {
    const lastmod = page.updated ?? page.published;
    return ["  <url>", `    <loc>${esc(page.url)}</loc>`, ...(lastmod ? [`    <lastmod>${esc(lastmod)}</lastmod>`] : []), "  </url>"];
  });
  return `${['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...urls, "</urlset>"].join("\n")}\n`;
}

const LLMS_SECTIONS: { title: string; types: PageType[] }[] = [
  { title: "Main pages", types: ["home", "landing", "pricing", "faq"] },
  { title: "Docs", types: ["docs"] },
  { title: "Products", types: ["category", "product"] },
  { title: "Articles", types: ["article"] },
  { title: "Company", types: ["about", "contact"] },
  { title: "Legal", types: ["legal"] },
];

/** The opening every llms file shares: the one required H1, then the summary as a blockquote. */
function llmsHeader(site: Site): string[] {
  return [`# ${md(site.name)}`, `> ${mdLine(site.description)}`];
}

function llmsTxt(site: Site, pages: Page[]): string {
  const sections = LLMS_SECTIONS.flatMap(({ title, types }) => {
    const links = pages
      .filter((page) => types.includes(page.type))
      .map((page) => `- [${mdLinkText(page.title)}](${mdUrl(page.url)})${page.description ? `: ${md(page.description)}` : ""}`);
    return links.length > 0 ? [[`## ${title}`, "", ...links].join("\n")] : [];
  });
  return `${[...llmsHeader(site), ...sections].join("\n\n")}\n`;
}

/** Marks where page text goes in the llms-full.txt outline. The verify step greps for it, so an unfinished outline cannot ship unnoticed. */
const FULL_TEXT_MARK = "REPLACE_WITH_PAGE_TEXT";

function llmsFullOutline(site: Site, pages: Page[]): string {
  const sections = pages.map((page) => [`## ${md(page.title)}`, "", `Source: ${page.url}`, "", `${FULL_TEXT_MARK}: paste the full text of this page here as markdown.`].join("\n"));
  return `${[...llmsHeader(site), ...sections].join("\n\n")}\n`;
}

/* ------------------------- where each file goes ------------------------- */

const WHERE: Partial<Record<Stack, Record<FileName, string>>> = {
  nextjs: {
    "robots.txt":
      "public/robots.txt, or app/robots.txt. To build it in code instead, move the same groups into app/robots.ts, where each rule takes a list of user agents. Use one of the two, never both.",
    "sitemap.xml": "public/sitemap.xml, or app/sitemap.xml. To build it in code instead, return the same URLs from app/sitemap.ts. Use one of the two, never both.",
    "llms.txt": "public/llms.txt",
    "llms-full.txt": "public/llms-full.txt",
  },
  astro: {
    "robots.txt": "public/robots.txt",
    "sitemap.xml":
      "public/sitemap.xml. If the @astrojs/sitemap integration is on, it already writes sitemap-index.xml at build time. Keep one of the two: remove the integration, or skip this file and put the sitemap-index.xml URL in the Sitemap line of robots.txt and in the verify commands.",
    "llms.txt": "public/llms.txt",
    "llms-full.txt": "public/llms-full.txt",
  },
  wordpress: {
    "robots.txt":
      "robots.txt in the WordPress root folder, next to wp-config.php. A real file there replaces the one WordPress generates. If an SEO plugin manages robots.txt, paste the content into the editor of that plugin instead.",
    "sitemap.xml":
      "WordPress already serves a sitemap at /wp-sitemap.xml, and SEO plugins serve their own. Keep one of the two: upload this file to the WordPress root as sitemap.xml, or keep the generated one and put its URL in the Sitemap line of robots.txt and in the verify commands.",
    "llms.txt": "llms.txt in the WordPress root folder, next to wp-config.php.",
    "llms-full.txt": "llms-full.txt in the WordPress root folder, next to wp-config.php.",
  },
  shopify: {
    "robots.txt":
      "Shopify writes robots.txt itself. In the admin open Online Store, Themes, Edit code and add a new template of type robots, which creates robots.txt.liquid. Below the default rules, paste only the AI crawler groups that this file blocks from the whole site. Leave the allowed groups out: a named group would lift the default Shopify rules for those crawlers, and without one they follow the * group. Shopify already writes the * group and the Sitemap line: keep them, add any extra Disallow path to that group, and do not add a second Sitemap line. If this file has no Disallow line, change nothing.",
    "sitemap.xml":
      "Shopify generates sitemap.xml itself and themes have no template for it. Do not upload this file: use it as the list of URLs the generated sitemap should contain.",
    "llms.txt":
      "Shopify already serves /llms.txt, which by default mirrors the agents.md file it writes for the store. To serve this file instead, open Online Store, Themes, Edit code and add a file named llms.txt.liquid to the Templates folder with this content. Shopify reads the template as Liquid: if the content has {{ or {%, wrap it in {% raw %} and {% endraw %}. From then on you keep it current by hand.",
    "llms-full.txt":
      "Shopify already serves /llms-full.txt, which by default mirrors the agents.md file it writes for the store. To serve this file instead, open Online Store, Themes, Edit code and add a file named llms-full.txt.liquid to the Templates folder with this content. Shopify reads the template as Liquid: if the content has {{ or {%, wrap it in {% raw %} and {% endraw %}. From then on you keep it current by hand.",
  },
  webflow: {
    "robots.txt":
      "Site settings, SEO tab, Indexing: paste the content into the robots.txt field without its Sitemap line, then save and publish the site. Webflow adds the Sitemap line itself once the site has a sitemap, so a pasted one would appear twice.",
    "sitemap.xml":
      "Webflow generates sitemap.xml when the sitemap setting in Site settings, SEO tab is on. Turn it on and use this file as the list of URLs it should contain, or switch to a custom sitemap there and paste this file.",
    "llms.txt": "Site settings, SEO tab, LLMs.txt: upload the file, then save and publish the site. Webflow takes a UTF-8 file under 100 KB.",
    "llms-full.txt": "Webflow has an upload for llms.txt only. Publish llms-full.txt only if you can serve it at the site root another way, for example through a reverse proxy.",
  },
};

function whereFor(file: FileName, stack: Stack | undefined, origin: string): string {
  return (stack && WHERE[stack]?.[file]) ?? `${file} in the web root, so that it answers at ${origin}/${file}`;
}

const HEAD_HOW: Partial<Record<Stack, string>> = {
  nextjs:
    "In Next.js, return the head tags from each route through the metadata export or generateMetadata (title, description, alternates.canonical, robots, openGraph, twitter), and print the JSON inside each json_ld block, unchanged, in a script tag of type application/ld+json in the page, through dangerouslySetInnerHTML: as a normal child React would escape the quotes and break the JSON.",
  astro: "In Astro, put the head tags in the head of each page or its layout and print each json_ld block there with set:html.",
  wordpress:
    "In WordPress, an SEO plugin usually writes these tags: enter the title, description, canonical and social image for each page there, and add only the JSON-LD blocks the plugin does not already write, so that no tag appears twice.",
  shopify:
    "In Shopify, the theme already prints a title, description and canonical in theme.liquid: change those in the theme code instead of adding a second copy. Add each json_ld block to the matching template unless the theme already prints that type.",
  webflow:
    "In Webflow, set the title, description and Open Graph fields in the settings of each page, and paste the json_ld blocks into the custom code of the page, inside the head tag.",
};

/* ------------------------------- head tags ------------------------------- */

function headHtml(page: Page, site: Site): string {
  const description = metaDescription(page, site);
  return [
    `<title>${esc(page.title)}</title>`,
    description && `<meta name="description" content="${esc(description)}">`,
    `<link rel="canonical" href="${esc(page.url)}">`,
    page.noindex && '<meta name="robots" content="noindex">',
    `<meta property="og:title" content="${esc(page.title)}">`,
    description && `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:url" content="${esc(page.url)}">`,
    `<meta property="og:type" content="${page.type === "article" ? "article" : "website"}">`,
    page.image && `<meta property="og:image" content="${esc(page.image)}">`,
    `<meta name="twitter:card" content="${page.image ? "summary_large_image" : "summary"}">`,
  ]
    .filter((tag): tag is string => Boolean(tag))
    .join("\n");
}

/* -------------------------------- JSON-LD -------------------------------- */

/**
 * Picks the schema.org type for whoever is behind the site. A store is a Store
 * only with an address, because Store is a kind of local business and Google
 * expects an address on those; without one it is an OnlineStore.
 */
function ownerOf(origin: string, business: Business | undefined, hasAddress: boolean): Owner {
  const id = `${origin}/#organization`;
  switch (business?.type) {
    case "person":
      return { type: "Person", id: `${origin}/#person`, place: false };
    case "local_business":
      return { type: "LocalBusiness", id, place: true };
    case "store":
      return hasAddress ? { type: "Store", id, place: true } : { type: "OnlineStore", id, place: false };
    case "publication":
      return { type: "NewsMediaOrganization", id, place: false };
    default:
      return { type: "Organization", id, place: false };
  }
}

function addressNode(address: Business["address"]): Node | string | undefined {
  if (address === undefined || typeof address === "string") return text(address);
  return {
    "@type": "PostalAddress",
    streetAddress: text(address.street),
    addressLocality: text(address.city),
    addressRegion: text(address.region),
    postalCode: text(address.postal_code),
    addressCountry: text(address.country),
  };
}

const websiteId = (site: Site): string => `${site.origin}/#website`;

/**
 * A short copy of the owner for pages that do not carry the full node, so the
 * reference never points at nothing. A place keeps its address here too:
 * Google and audit_seo read each page alone and ask a LocalBusiness for one.
 */
function ownerRef(ctx: Context): Node {
  return { "@type": ctx.owner.type, "@id": ctx.owner.id, name: ctx.site.name, url: ctx.homeUrl, address: ctx.owner.place ? ctx.address : undefined };
}

function websiteRef(ctx: Context): Node {
  return { "@type": "WebSite", "@id": websiteId(ctx.site), name: ctx.site.name, url: ctx.homeUrl };
}

function websiteNode(ctx: Context): Node {
  const { site } = ctx;
  return { "@type": "WebSite", "@id": websiteId(site), url: ctx.homeUrl, name: site.name, description: site.description, inLanguage: site.language, publisher: { "@id": ctx.owner.id } };
}

function ownerNode(ctx: Context): Node {
  const { site, business, owner } = ctx;
  const hours = owner.place ? (business?.opening_hours ?? []).flatMap((entry) => parseOpeningHours(entry) ?? []) : [];
  const hasGeo = owner.place && business?.latitude !== undefined && business.longitude !== undefined;
  return {
    "@type": owner.type,
    "@id": owner.id,
    name: site.name,
    url: ctx.homeUrl,
    description: site.description,
    [owner.type === "Person" ? "image" : "logo"]: site.logo,
    sameAs: nonEmpty(site.social),
    email: site.email,
    telephone: text(business?.phone),
    address: ctx.address,
    openingHoursSpecification: nonEmpty(hours.map((entry) => ({ "@type": "OpeningHoursSpecification", ...entry }))),
    priceRange: owner.place ? text(business?.price_range) : undefined,
    geo: hasGeo ? { "@type": "GeoCoordinates", latitude: business?.latitude, longitude: business?.longitude } : undefined,
  };
}

function offerNode(page: Page): Node | undefined {
  return page.offer && { "@type": "Offer", price: page.offer.price, priceCurrency: page.offer.currency, url: page.url };
}

/** The page that states the price of a software product: the home page first, then the first pricing page that has one. */
function softwareOffer(ctx: Context): Page | undefined {
  return ctx.pages.filter((page) => page.type === "home").concat(ctx.pages.filter((page) => page.type === "pricing")).find((page) => page.offer);
}

function softwareNode(ctx: Context): Node {
  const { site } = ctx;
  const priced = softwareOffer(ctx);
  return {
    "@type": "SoftwareApplication",
    "@id": `${site.origin}/#software`,
    name: site.name,
    url: ctx.homeUrl,
    description: site.description,
    publisher: { "@id": ctx.owner.id },
    offers: priced && offerNode(priced),
  };
}

/** Article, BlogPosting and TechArticle share one shape. Dates and author appear only when given: a guessed byline is worse than none. */
function articleNode(page: Page, ctx: Context, type: string): Node {
  return {
    "@type": type,
    headline: page.title,
    description: text(page.description),
    url: page.url,
    mainEntityOfPage: { "@type": "WebPage", "@id": page.url },
    datePublished: page.published,
    dateModified: page.updated ?? page.published,
    author: page.author ? { "@type": "Person", name: page.author } : undefined,
    image: page.image,
    inLanguage: ctx.site.language,
    publisher: ownerRef(ctx),
    isPartOf: websiteRef(ctx),
  };
}

function productNode(page: Page): Node {
  return { "@type": "Product", name: page.title, description: text(page.description), url: page.url, image: page.image, offers: offerNode(page) };
}

function webPageNode(page: Page, ctx: Context, type: string): Node {
  return {
    "@type": type,
    "@id": page.url,
    url: page.url,
    name: page.title,
    description: text(page.description),
    inLanguage: ctx.site.language,
    isPartOf: websiteRef(ctx),
    datePublished: page.published,
    dateModified: page.updated,
    image: page.image,
  };
}

function questionNodes(page: Page): Node[] {
  return page.questions.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } }));
}

/** An article under a /blog/ path is a BlogPosting; anywhere else the broader Article is the honest type. */
function articleType(page: Page): string {
  return pathOnly(page.route).toLowerCase().split("/").includes("blog") ? "BlogPosting" : "Article";
}

const PAGE_SCHEMA: Partial<Record<PageType, string>> = { about: "AboutPage", contact: "ContactPage", category: "CollectionPage" };

function primaryNodes(page: Page, ctx: Context): Node[] {
  switch (page.type) {
    case "home":
      return [websiteNode(ctx), ownerNode(ctx), ...(ctx.business?.type === "software" ? [softwareNode(ctx)] : [])];
    case "article":
      return [articleNode(page, ctx, articleType(page))];
    case "docs":
      return [articleNode(page, ctx, "TechArticle")];
    case "product":
      return [productNode(page)];
    case "faq":
      return [page.questions.length > 0 ? { ...webPageNode(page, ctx, "FAQPage"), mainEntity: questionNodes(page) } : webPageNode(page, ctx, "WebPage")];
    case "about":
    case "contact":
      return [{ ...webPageNode(page, ctx, PAGE_SCHEMA[page.type] ?? "WebPage"), mainEntity: ownerRef(ctx) }];
    default:
      return [webPageNode(page, ctx, PAGE_SCHEMA[page.type] ?? "WebPage")];
  }
}

/**
 * Pairs breadcrumb labels with URLs: one label per path level, optionally led
 * by the home page. Returns null when the two do not line up, because a trail
 * with guessed links is worse than no trail.
 */
function breadcrumbTrail(page: Page, ctx: Context): Trail | null {
  const path = pathOnly(page.route);
  const segments = path.split("/").filter(Boolean);
  const lead = page.breadcrumb.length - segments.length;
  if (page.breadcrumb.length < 2 || lead < 0 || lead > 1) return null;
  const unlisted: string[] = [];
  const items = page.breadcrumb.map((name, index) => {
    const depth = index + 1 - lead;
    if (depth === 0) return { name, url: ctx.homeUrl };
    if (depth === segments.length) return { name, url: page.url };
    const prefix = `/${segments.slice(0, depth).join("/")}`;
    const known = ctx.byPath.get(prefix);
    if (known) return { name, url: known.url };
    const url = ctx.site.origin + prefix + (path.endsWith("/") ? "/" : "");
    unlisted.push(url);
    return { name, url };
  });
  return { items, unlisted };
}

function breadcrumbNode(trail: Trail): Node {
  return { "@type": "BreadcrumbList", itemListElement: trail.items.map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, item: item.url })) };
}

function pageNodes(page: Page, ctx: Context, trail: Trail | null): Node[] {
  return [
    ...primaryNodes(page, ctx),
    ...(page.questions.length > 0 && page.type !== "faq" ? [{ "@type": "FAQPage", mainEntity: questionNodes(page) }] : []),
    ...(trail ? [breadcrumbNode(trail)] : []),
  ];
}

/** Every schema.org type a node names, in order of appearance, for the verify step. Values left undefined are skipped as JSON.stringify skips them. */
function typesIn(value: unknown, found: string[] = []): string[] {
  if (Array.isArray(value)) value.forEach((item) => typesIn(item, found));
  else if (value !== null && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      if (key !== "@type") typesIn(child, found);
      else if (typeof child === "string" && !found.includes(child)) found.push(child);
    }
  }
  return found;
}

/* ------------------------------- warnings ------------------------------- */

/** Names up to eight items and counts the rest, so one warning stays readable on a 200 page site. */
function listed(items: string[], limit = 8): string {
  const shown = items.slice(0, limit).join(", ");
  return items.length > limit ? `${shown} and ${items.length - limit} more` : shown;
}

/** Pages whose value for a key is shared with another page. Empty values are not duplicates of each other. */
function repeated(pages: Page[], key: (page: Page) => string): Page[] {
  const counts = new Map<string, number>();
  for (const page of pages) counts.set(key(page), (counts.get(key(page)) ?? 0) + 1);
  return pages.filter((page) => key(page) !== "" && (counts.get(key(page)) ?? 0) > 1);
}

const hasTime = (date: string | undefined): boolean => date === undefined || date.includes("T");

/** True when updated is before published. A bare date is compared by day, so a timezone on the other value cannot fake a conflict. */
function datesReversed(published: string, updated: string): boolean {
  return hasTime(published) && hasTime(updated) ? Date.parse(updated) < Date.parse(published) : updated.slice(0, 10) < published.slice(0, 10);
}

/** Titles that name no page: what a template ships with. */
const GENERIC_TITLE = /^(?:home|home ?page|index|untitled|untitled page|new page|page|welcome)$/i;

const decimals = (value: number): number => String(value).split(".")[1]?.length ?? 0;

/**
 * Each warning names the pages, says what was left out because of the gap and
 * what to pass to close it. Checks about how a page looks in search skip
 * noindex pages, which never appear there.
 */
function findWarnings(ctx: Context, trails: Map<Page, Trail | null>): string[] {
  const { site, business, owner, pages } = ctx;
  const out: string[] = [];
  const warn = (matches: Page[], message: (paths: string) => string): void => {
    if (matches.length > 0) out.push(message(listed(matches.map((page) => page.path))));
  };
  const visible = pages.filter((page) => !page.noindex);
  const homes = pages.filter((page) => page.type === "home");
  const articles = pages.filter((page) => page.type === "article");
  const products = pages.filter((page) => page.type === "product");

  if (homes.length === 0) out.push(`No page has type home, so no WebSite or ${owner.type} JSON-LD was written. Add the home page with type "home".`);
  if (homes.length > 1) warn(homes, (paths) => `More than one page has type home: ${paths}. Keep one, because WebSite and ${owner.type} belong on a single page.`);

  warn(
    homes.filter((page) => page.noindex),
    (paths) => `The home page ${paths} is marked noindex, so search engines will leave it out. Remove noindex unless the whole site should stay hidden.`,
  );
  warn(
    pages.filter((page) => page.noindex && page.blocked),
    (paths) => `${paths}: marked noindex and also matched by a Disallow rule. A crawler that may not fetch a page never sees its noindex tag: remove the path from disallow.`,
  );
  warn(
    pages.filter((page) => page.blocked && !page.noindex),
    (paths) => `${paths}: matched by a Disallow rule, so left out of sitemap.xml and llms.txt. Remove the rule if the page should be found.`,
  );
  if (pages.every((page) => page.noindex || page.blocked)) out.push("Every page is noindex or disallowed, so sitemap.xml and llms.txt list no pages.");

  warn(
    visible.filter((page) => chars(page.title) > 60),
    (paths) => `Title over 60 characters on ${paths}. Google sets no limit but cuts long titles in results: shorten them.`,
  );
  warn(
    visible.filter((page) => GENERIC_TITLE.test(page.title)),
    (paths) => `The title on ${paths} is a placeholder. Write one that names the page and the site, for example "${site.name}: what it offers".`,
  );
  warn(
    repeated(visible, (page) => page.title.toLowerCase()),
    (paths) => `The same title is used on ${paths}. Give each page its own title.`,
  );
  warn(
    visible.filter((page) => metaDescription(page, site) === ""),
    (paths) => `No description for ${paths}, so no meta description or og:description was written there. Pass a description of 70 to 160 characters.`,
  );
  warn(
    visible.filter((page) => {
      const size = chars(metaDescription(page, site));
      return size > 0 && (size < 70 || size > 160);
    }),
    (paths) => `Description outside 70 to 160 characters on ${paths}. The range is a rule of thumb, not a Google limit: shorter says little and longer gets cut.`,
  );
  warn(
    repeated(visible, (page) => page.description.toLowerCase()),
    (paths) => `The same description is used on ${paths}. Write one for each page.`,
  );
  warn(
    visible.filter((page) => !page.image),
    (paths) => `No image for ${paths}, so og:image was left out. The Open Graph protocol lists og:image as required: pass an image of 1200 by 630 pixels.`,
  );

  warn(
    articles.filter((page) => !page.author),
    (paths) => `No author on ${paths}, so the article JSON-LD names no author. Pass author as shown on the page.`,
  );
  warn(
    pages.filter((page) => (page.type === "article" || page.type === "docs") && /^by\s/i.test(page.author)),
    (paths) => `author on ${paths} starts with "By". Pass the name alone: Google asks for nothing but the name in author.name.`,
  );
  warn(
    articles.filter((page) => !page.published),
    (paths) => `No published date on ${paths}, so datePublished was left out. Pass published, and updated when the page has changed since.`,
  );
  warn(
    articles.filter((page) => !hasTime(page.published) || !hasTime(page.updated)),
    (paths) => `Article dates on ${paths} have no time or timezone. Google recommends the full form, for example 2026-03-02T09:00:00+01:00.`,
  );
  warn(
    pages.filter((page) => page.published !== undefined && page.updated !== undefined && datesReversed(page.published, page.updated)),
    (paths) => `updated is earlier than published on ${paths}. Fix the dates: a page cannot change before it exists.`,
  );

  warn(
    products.filter((page) => !page.offer),
    (paths) => `No price with currency on ${paths}, so Product was written without offers. Pass price and currency as shown on the page.`,
  );
  warn(
    products.filter((page) => page.offer?.price === 0),
    (paths) => `Price 0 on ${paths}. Google merchant listings need a price above 0: check the value.`,
  );
  warn(
    pages.filter((page) => page.halfOffer),
    (paths) => `price and currency must come together. ${paths} has only one of them, so no offer was written.`,
  );
  // The one page whose price went into SoftwareApplication, when that node was written at all.
  const softwarePriced = business?.type === "software" && homes.length > 0 ? softwareOffer(ctx) : undefined;
  warn(
    pages.filter((page) => page.offer && page.type !== "product" && page !== softwarePriced),
    (paths) =>
      `price on ${paths} was left out of the JSON-LD. A product page gets an offer. When business.type is software the home page gets one too, from its own price or else from the first pricing page with a price. Use type product for a page that sells one product, or leave price out.`,
  );
  if (business?.type === "software" && homes.length > 0 && !softwarePriced) {
    out.push("No price on the home or pricing page, so SoftwareApplication was written without offers. Pass price and currency there, with price 0 when the product is free.");
  }

  warn(
    pages.filter((page) => page.type === "faq" && page.questions.length === 0),
    (paths) => `No questions on ${paths}, so WebPage was written instead of FAQPage. Pass the questions and answers the page shows.`,
  );
  warn(
    pages.filter((page) => page.questions.length > 0),
    (paths) => `FAQPage JSON-LD was written for ${paths}. Google no longer shows a FAQ rich result, so expect no visual change in Google results. Keep it only if the questions are visible on the page.`,
  );

  warn(
    // The home page is the top of every trail, so labels there have nothing to link and nothing to fix.
    pages.filter((page) => page.type !== "home" && page.breadcrumb.length > 0 && !trails.get(page)),
    (paths) => `Breadcrumb on ${paths} was not written as BreadcrumbList. Give at least two labels, one per path level, optionally starting with the home page.`,
  );
  const unlisted = [...new Set(pages.flatMap((page) => trails.get(page)?.unlisted ?? []))];
  if (unlisted.length > 0) out.push(`BreadcrumbList links to ${listed(unlisted)}, which is not among pages. Check that each URL exists, or pass it as a page.`);

  if (homes.length > 0) {
    if (owner.type === "LocalBusiness" && ctx.address === undefined) {
      out.push("business.type local_business has no address. LocalBusiness needs one: pass business.address with street, city, region, postal_code and country.");
    }
    if (typeof ctx.address === "string") {
      out.push("business.address is one line of text. Pass it as an object with street, city, region, postal_code and country so the JSON-LD carries a full PostalAddress.");
    }
    const placeFacts = [business?.opening_hours?.length ? "opening_hours" : "", text(business?.price_range) ? "price_range" : "", business?.latitude !== undefined ? "latitude and longitude" : ""].filter(Boolean);
    if (!owner.place && placeFacts.length > 0) {
      out.push(`${placeFacts.join(", ")} left out of the JSON-LD: they apply to local_business and to a store with an address, not to ${owner.type}.`);
    }
    if (owner.place && business?.latitude !== undefined && business.longitude !== undefined && Math.min(decimals(business.latitude), decimals(business.longitude)) < 5) {
      out.push("latitude and longitude have fewer than 5 decimal places. Google asks for at least 5: pass more exact coordinates.");
    }
    if (!site.logo && owner.type !== "Person") out.push(`No logo_url, so the ${owner.type} JSON-LD has no logo. Pass a logo of at least 112 by 112 pixels.`);
    if (owner.type === "NewsMediaOrganization") out.push("business.type publication is written as NewsMediaOrganization. Use organization instead if the site does not publish news.");
  }
  return out;
}

/* --------------------------- verify and submit --------------------------- */

const HEAD_TAG_PATTERN =
  '<title>[^<]*</title>|<link[^>]+rel="?canonical"?[^>]*>|<meta[^>]+(name|property)="(description|robots|twitter:card|og:(title|description|url|type|image))"[^>]*>';

const ROBOTS_CHECK: Record<Mode, string> = {
  allow_all: "robots.txt blocks none of the three AI crawler groups",
  allow_search_block_training: "robots.txt blocks the training group and leaves the search and user-triggered groups open",
  block_all: "robots.txt blocks all three AI crawler groups",
};

/**
 * Platforms that serve their own version of a file. What answers at the URL may
 * then not be this file, so a count taken from this file can differ.
 */
const PLATFORM_SERVES: Partial<Record<Stack, Partial<Record<FileName, string>>>> = {
  shopify: {
    "sitemap.xml": "Shopify serves its own sitemap, which links to child sitemaps, so the number will differ: check that each URL in this file is listed in one of them",
    "llms.txt": "Without an llms.txt.liquid template Shopify serves its own text here and the number will differ",
  },
  webflow: {
    "sitemap.xml": "With the Webflow sitemap setting on, Webflow writes the file and the number can differ: check that each URL in this file is listed",
  },
};

/** One page per page type, in input order: enough to prove each kind of tag without reading every page twice. Types checked in an earlier part are left out. */
function samples(heads: Head[], earlier: Head[]): Head[] {
  const seen = new Set<PageType>(earlier.map(({ page }) => page.type));
  return heads.filter(({ page }) => {
    if (seen.has(page.type)) return false;
    seen.add(page.type);
    return true;
  });
}

/**
 * The fetch for a file at the site root. -g stops curl from reading brackets in
 * a URL as a pattern, and -L follows redirects the way crawlers do for these files.
 */
function fetchFile(origin: string, file: FileName): string {
  return `curl -sgL ${sh(`${origin}/${file}`)}`;
}

/**
 * One shell loop over several pages: print a label for the URL, then run a grep
 * on what the page returns. Redirects are not followed, because a canonical URL
 * that redirects is a fault the check should show.
 */
function eachPage(heads: Head[], label: string, grep: string): string {
  return `for u in ${heads.map(({ page }) => sh(page.url)).join(" ")}; do ${label}; curl -sg "$u" | ${grep}; done`;
}

/**
 * Asks, for the first token of each AI group, whether a whole-site Disallow
 * sits in the lines under it. Reading the group instead of counting Disallow
 * lines keeps the answer right when a platform adds rules of its own. Twelve
 * lines reach past the longest group and stop short of the next group's rules.
 */
function robotsPolicyStep(origin: string, mode: Mode): MakeSeoFilesOutput["verify"][number] {
  const firsts = AI_GROUPS.map((group) => ({ agent: group.agents[0], blocked: BLOCKED_GROUPS[mode].includes(group.key) }));
  return {
    what: ROBOTS_CHECK[mode],
    command: `for a in ${firsts.map(({ agent }) => agent).join(" ")}; do printf '%s ' "$a"; ${fetchFile(origin, "robots.txt")} | grep -iA12 "^User-agent: $a\\$" | grep -c '^Disallow: /$'; done`,
    expect: `${firsts.map(({ agent, blocked }) => `${agent} ${blocked ? 1 : 0}`).join(", ")}. 1 means the group is blocked from the whole site, 0 means it is not`,
  };
}

/** Checks on the files. They come in part 1 with the facts about the whole site. */
function verifyFiles(ctx: Context, mode: Mode, stack: Stack | undefined, inSitemap: Page[], hasFullOutline: boolean): MakeSeoFilesOutput["verify"] {
  const { origin } = ctx.site;
  const hidden = ctx.pages.find((page) => page.noindex);
  /** The count this file gives, with a note when the platform may serve a different file at that URL. */
  const counted = (count: string, file: FileName): string => [count, stack && PLATFORM_SERVES[stack]?.[file]].filter(Boolean).join(". ");
  return [
    { what: "robots.txt is live and names the sitemap", command: `${fetchFile(origin, "robots.txt")} | grep -cF ${sh(`Sitemap: ${origin}/sitemap.xml`)}`, expect: "1" },
    robotsPolicyStep(origin, mode),
    {
      what: "sitemap.xml lists every indexable page",
      command: `${fetchFile(origin, "sitemap.xml")} | grep -o '<loc>' | wc -l`,
      expect: counted(String(inSitemap.length), "sitemap.xml"),
    },
    ...(hidden
      ? [{ what: `sitemap.xml leaves out the noindex page ${hidden.path}`, command: `${fetchFile(origin, "sitemap.xml")} | grep -cF ${sh(`<loc>${esc(hidden.url)}</loc>`)}`, expect: "0" }]
      : []),
    {
      what: "llms.txt has one H1 and one link per indexable page",
      command: `${fetchFile(origin, "llms.txt")} | grep -cE '^(# |- \\[)'`,
      expect: counted(`${inSitemap.length + 1}: the H1 line plus ${inSitemap.length} links`, "llms.txt"),
    },
    ...(hasFullOutline
      ? [{ what: "llms-full.txt has no placeholder left", command: `${fetchFile(origin, "llms-full.txt")} | grep -c ${sh(FULL_TEXT_MARK)}`, expect: "0: every placeholder was replaced with page text" }]
      : []),
  ];
}

/** Checks on the tags of the pages in one part, so that no command repeats a URL list from another part. */
function verifyHeads(heads: Head[], earlier: Head[]): MakeSeoFilesOutput["verify"] {
  if (heads.length === 0) return [];
  const sampled = samples(heads, earlier);
  const noindexHead = earlier.some(({ page }) => page.noindex) ? undefined : heads.find(({ page }) => page.noindex);
  return [
    {
      what: "Every page carries exactly one canonical tag",
      command: eachPage(heads, "printf '%s ' \"$u\"", "grep -oiE 'rel=\"?canonical' | wc -l"),
      expect: "Every line ends with 1. A 0 means the tag is missing or the URL redirects, which this check does not follow: pass the path in the form the site serves",
    },
    ...(sampled.length > 0
      ? [
          {
            what: "Head tags are live on one page of each type",
            command: eachPage(sampled, "printf '== %s\\n' \"$u\"", `grep -oiE ${sh(HEAD_TAG_PATTERN)}`),
            expect: `The tags from head html for each page. ${sampled.map(({ page, html }) => `${page.path}: ${html.split("\n").length} tags`).join("; ")}`,
          },
          {
            what: "JSON-LD is live on one page of each type",
            command: eachPage(sampled, "printf '== %s\\n' \"$u\"", `grep -oE '"@type": ?"[A-Za-z]+"' | sort -u`),
            expect: `At least these types. ${sampled.map(({ page, nodes }) => `${page.path}: ${typesIn(nodes).join(", ")}`).join("; ")}`,
          },
        ]
      : []),
    ...(noindexHead
      ? [{ what: `noindex tag on ${noindexHead.page.path}`, command: `curl -sg ${sh(noindexHead.page.url)} | grep -ciE '<meta[^>]+name="robots"[^>]+noindex'`, expect: "1" }]
      : []),
  ];
}

/** Steps that need a signed-in owner are marked user. IndexNow needs no account, so the agent can do it. */
function submitSteps(origin: string): MakeSeoFilesOutput["submit"] {
  const sitemap = `${origin}/sitemap.xml`;
  return [
    {
      where: "Google Search Console",
      how: `Add ${origin} as a property and verify it with a DNS TXT record or the google-site-verification meta tag. Then open Sitemaps, enter ${sitemap} and submit. The report there shows when Google has read it.`,
      owner: "user",
    },
    { where: "Bing Webmaster Tools", how: `Add and verify ${origin}, then open Sitemaps and submit ${sitemap}.`, owner: "user" },
    {
      where: "IndexNow",
      how: `Choose a key of 8 to 128 characters, using letters, digits and hyphens only. Serve it as a UTF-8 text file at ${origin}/KEY.txt whose only content is the key. Then POST JSON with host "${new URL(origin).host}", key, keyLocation and urlList (the URLs from sitemap.xml, up to 10,000) to https://api.indexnow.org/indexnow with Content-Type application/json; charset=utf-8. A 200 or 202 answer means the URLs were received. This reaches Bing, Yandex, Naver, Seznam, Yep and Amazon. Google is not on the list. Send it again when pages change.`,
      owner: "agent",
    },
  ];
}

/**
 * Warnings come first because they can change the files. Some only inform, so
 * the wording ends the loop once no fact changes. The software line stops an
 * agent from inventing the rating that the Google test asks for.
 */
function nextSteps(stack: Stack | undefined, part: MakeSeoFilesOutput["part"], hasWarnings: boolean, hasSoftware: boolean): string {
  const more = part.number < part.of;
  return [
    hasWarnings && "First act on each warning you have the facts for, and call again if any input changed.",
    more && `This is part ${part.number} of ${part.of}. ${part.of === 2 ? "Part 2 is" : `Parts 2 to ${part.of} are`} free. Still to come: ${part.left}. Call again with only the token in part.token and part ${part.number + 1}, not the whole input, and go on until part ${part.of}. If you change the input, start again at part 1.`,
    "Save each file where its where text says.",
    (stack && HEAD_HOW[stack]) ?? "Paste html inside the head of each page and the json_ld blocks right after it.",
    part.of > 1 ? "After the last part, deploy, then run the verify commands from every part and compare the output with expect." : "Deploy, then run every verify command and compare the output with expect.",
    "Check one page of each type in the Google Rich Results Test. It reports nothing for types that have no Google rich result, such as WebPage.",
    hasSoftware && "For SoftwareApplication it asks for a rating or review: leave that open unless the page shows real ones.",
    "Pass the submit steps marked user to the site owner.",
    "The JSON-LD takes each name and headline from the page title: make them match the heading the page shows, and never add ratings, reviews, prices or dates it does not show.",
  ]
    .filter((step): step is string => Boolean(step))
    .join(" ");
}

/** What a later part says: the reader has part 1, so only what changed. */
function nextInLaterPart(part: MakeSeoFilesOutput["part"]): string {
  return part.number < part.of
    ? `Use these the way part 1 says. This is part ${part.number} of ${part.of}. Still to come: ${part.left}. Call again with only the token from part 1 and part ${part.number + 1}.`
    : "This is the last part. Use these the way part 1 says, then deploy, run the verify commands from every part and compare the output with expect. The warnings and the submit steps are in part 1.";
}

/* -------------------------------- parts -------------------------------- */

/**
 * The most one reply may weigh, in bytes of JSON. Clients cut or refuse long
 * tool results, and a cut reply loses pages without a word, so a larger site is
 * handed over in parts. The room up to 20,000 is for what the server adds.
 */
const PART_BYTES = 18_500;

const bytes = (value: unknown): number => Buffer.byteLength(JSON.stringify(value));

interface Slice {
  files: SeoFile[];
  heads: Head[];
  /** Index of the first page in heads. */
  from: number;
}

/**
 * Splits files, then pages, into parts under the limit, in order. A part always
 * takes at least one item, so a single file over the limit stands alone and is
 * still whole. The same input always splits the same way.
 */
function split(files: SeoFile[], heads: Head[], firstPart: number, laterPart: number): Slice[] {
  const out: Slice[] = [{ files: [], heads: [], from: 0 }];
  let room = PART_BYTES - firstPart;
  const place = (size: number, from: number): Slice => {
    const slice = out[out.length - 1];
    if (size <= room || slice.files.length + slice.heads.length === 0) {
      room -= size;
      return slice;
    }
    const next: Slice = { files: [], heads: [], from };
    out.push(next);
    room = PART_BYTES - laterPart - size;
    return next;
  };
  for (const file of files) place(bytes(file) + 1, 0).files.push(file);
  heads.forEach((head, index) => {
    // The checks repeat the URL three times and, for the first page of a type, its path and types.
    const checks = verifyHeads([head], heads.slice(0, index)).reduce((sum, step) => sum + bytes(step.expect) + bytes(head.page.url), 0);
    place(bytes(headEntry(head)) + 1 + checks, index).heads.push(head);
  });
  return out;
}

function headEntry({ page, html, nodes }: Head): MakeSeoFilesOutput["head"][number] {
  return { path: page.path, html, json_ld: nodes.map(ldScript) };
}

/** Names what the parts after this one hold: each file by name, the pages by their place in the input. */
function leftAfter(slices: Slice[], index: number, heads: Head[]): string {
  const files = slices.slice(index + 1).flatMap((slice) => slice.files.map((file) => file.path));
  const from = slices[index].from + slices[index].heads.length;
  const total = heads.length;
  const range = from + 1 === total ? `page ${total} of ${total} (${heads[from].page.path})` : `pages ${from + 1} to ${total} of ${total} (${heads[from]?.page.path} to ${heads[total - 1].page.path})`;
  const left = [...files, ...(from < total ? [`head tags and JSON-LD for ${range}`] : [])];
  return left.length === 0 ? "nothing" : left.join(", ");
}

/* --------------------------------- run --------------------------------- */

export const SEO_TOKEN_EXPIRED =
  "This token was not found for this account. A token works for 24 hours after part 1. Call again with the whole input, without token and part, to get part 1 and a new token. Nothing was billed for this call.";

export function noSuchPart(count: number): ApiError {
  return new ApiError(400, "seo_files_no_such_part", count === 1 ? "This input has 1 part. Leave part out." : `This input has ${count} parts. Pass a part from 1 to ${count}.`);
}

export function makeSeoFiles(raw: z.input<typeof MakeSeoFilesInput>): MakeSeoFilesOutput {
  const all = makeAllSeoParts(raw);
  const out = all[(raw.part ?? 1) - 1];
  if (!out) throw noSuchPart(all.length);
  return out;
}

/** Every part of the reply to one input, in order. */
export function makeAllSeoParts(raw: z.input<typeof MakeSeoFilesInput>): MakeSeoFilesOutput[] {
  const parsed = MakeSeoFilesInput.parse(raw);
  if (!parsed.site || !parsed.pages) throw new ApiError(400, "seo_files_token_expired", SEO_TOKEN_EXPIRED);
  const facts = { ...parsed, site: parsed.site, pages: parsed.pages };
  const origin = new URL(facts.site.url).origin;
  const site: Site = {
    name: oneLine(facts.site.name),
    origin,
    description: oneLine(facts.site.description),
    language: facts.site.language,
    logo: facts.site.logo_url === undefined ? undefined : absoluteUrl(origin, facts.site.logo_url),
    social: [...new Set((facts.site.social ?? []).map((url) => new URL(url).href))],
    email: facts.site.contact_email,
  };
  const rules = [...new Set((facts.disallow ?? []).map(normalRule))];
  const pages = facts.pages.map((page) => toPage(page, origin, rules));
  const address = addressNode(facts.business?.address);
  const ctx: Context = {
    site,
    business: facts.business,
    owner: ownerOf(origin, facts.business, address !== undefined),
    address,
    pages,
    homeUrl: pages.find((page) => page.type === "home")?.url ?? `${origin}/`,
    // Reversed so that the first page listed wins when two share a path.
    byPath: new Map([...pages].reverse().map((page): [string, Page] => [withoutSlash(pathOnly(page.route)), page])),
  };

  const inSitemap = pages.filter((page) => !page.noindex && !page.blocked);
  const longForm = inSitemap.filter((page) => page.type === "docs" || page.type === "article");
  const trails = new Map(pages.map((page): [Page, Trail | null] => [page, breadcrumbTrail(page, ctx)]));
  const heads: Head[] = pages.map((page) => ({ page, html: headHtml(page, site), nodes: pageNodes(page, ctx, trails.get(page) ?? null) }));
  const warnings = findWarnings(ctx, trails);

  const files: SeoFile[] = [
    {
      path: "robots.txt",
      content: robotsTxt(origin, facts.ai_crawlers, rules),
      where: whereFor("robots.txt", facts.stack, origin),
      why: `Crawlers read this file before they fetch anything else. A crawler follows only the most specific group that names it, so each named group repeats the Disallow lines. ${ROBOTS_WHY[facts.ai_crawlers]} robots.txt is a request, not a lock: some user-triggered fetchers (ChatGPT-User, Perplexity-User, Meta-ExternalFetcher) may load a page a person asked for anyway. The Sitemap line tells every crawler where the page list is.`,
    },
    {
      path: "sitemap.xml",
      content: sitemapXml(inSitemap),
      where: whereFor("sitemap.xml", facts.stack, origin),
      why: "Lists every indexable page with an absolute URL, so crawlers find pages without following links. lastmod appears only where you gave a date. Pages marked noindex or matched by a Disallow rule are left out. priority and changefreq are left out because Google ignores them.",
    },
    {
      path: "llms.txt",
      content: llmsTxt(site, inSitemap),
      where: whereFor("llms.txt", facts.stack, origin),
      why: "llms.txt is a proposal, not a standard: a short markdown index that some AI tools and coding agents read to find the main pages of a site. It is not a ranking factor, and Google says it does not use it. Publish it as an optional extra and keep it in step with the sitemap.",
    },
    ...(longForm.length > 0
      ? [
          {
            path: "llms-full.txt",
            content: llmsFullOutline(site, longForm),
            where: whereFor("llms-full.txt", facts.stack, origin),
            why: `Some documentation sites also publish llms-full.txt: one markdown file with the full text of their docs, so an AI tool can load it in one request. It is a convention, not a standard and not a ranking factor. Only the titles are known here, so this is an outline: replace every ${FULL_TEXT_MARK} line with the text of that page before you publish it.`,
          },
        ]
      : []),
  ];

  const verify = verifyFiles(ctx, facts.ai_crawlers, facts.stack, inSitemap, longForm.length > 0);
  const submit = submitSteps(origin);
  const hasSoftware = heads.some(({ nodes }) => nodes.some((node) => node["@type"] === "SoftwareApplication"));
  const reply = (slices: Slice[], index: number): MakeSeoFilesOutput => {
    const slice = slices[index];
    const part = { number: index + 1, of: slices.length, left: leftAfter(slices, index, heads) };
    const checks = verifyHeads(slice.heads, heads.slice(0, slice.from));
    const first = index === 0;
    return {
      files: slice.files,
      head: slice.heads.map(headEntry),
      warnings: first ? warnings : [],
      verify: first ? [...verify, ...checks] : checks,
      submit: first ? submit : [],
      part,
      next: first ? nextSteps(facts.stack, part, warnings.length > 0, hasSoftware) : nextInLaterPart(part),
    };
  };

  // What a part weighs before any file or page is in it, with the fixed text of the page checks.
  const empty: Slice = { files: [], heads: [], from: 0 };
  const fixed = bytes(verifyHeads(heads.slice(0, 1), []));
  const slices = split(files, heads, bytes(reply([empty, { files, heads, from: 0 }], 0)) + fixed, bytes(reply([empty, empty, { files, heads, from: 0 }], 1)) + fixed);
  return slices.map((_, index) => reply(slices, index));
}
