import { craftEvidence, type CraftEvidence } from "./audit-craft";
import { auditDiscovery } from "./discovery";
import * as cheerio from "cheerio";
import { safeFetchHtml, UnsafeUrlError } from "../fetch-safe";
import { ApiError } from "../errors";
import { words } from "../text";
import type { z } from "zod";
import { AUDIT_PAGE_KINDS, toPageUrl, type AuditPageInput, type AuditPageOutput } from "./schemas";

type Input = z.infer<typeof AuditPageInput>;
type Output = z.infer<typeof AuditPageOutput>;
type Finding = Output["findings"][number];
type Category = Finding["category"];

/**
 * audit_page — a deterministic CRO + design audit.
 *
 * 53 rules over parsed HTML: 35 on hierarchy, CTA placement and wording, trust
 * signals, clarity, mobile readiness and page weight, and 18 on craft (see
 * audit-craft.ts), which read the page's CSS for contrast, focus, motion and
 * the habits that make a design look generated. No LLM, so it is fast, cheap, reproducible, and safe
 * to run unlimited at the Builder tier.
 *
 * It is honest about its limits: it does not render the page. Contrast is
 * measured only where text and background are plain colours in the CSS. For a
 * URL it loads the page's own stylesheets; any it could not load, and every
 * linked one for pasted HTML, leaves the rules that need CSS skipped, not passed.
 * Proof is never worth points on its own: a number or a quote nobody can check
 * costs more than leaving it out.
 */

const CTA_PATTERN =
  /\b(get started|start free|start now|sign up|signup|try (it )?free|try now|book (a )?(demo|call)|buy now|add to cart|subscribe|join (the )?waitlist|request access|download|talk to|contact (us|sales)|get access|get (my|your) |shop now|claim|install|create account|see pricing|view pricing|start building|get a demo)\b/i;

/** What a venue, a trade, a shop or a charity asks for. Matched at the start of a short label, so prose links do not count. */
const PLAIN_CTA =
  /^(?:book|reserve|order|donate|give|buy|shop|call|ring|phone|email|message|write to|visit|volunteer|claim|get (?:the|your|our|an?|directions|tickets|in touch|involved)|request|enquire|inquire|apply|join|register|rent|hire|schedule|arrange|plan (?:a|your)|see (?:how|(?:the|tonight\S*|today\S*|our) (?:menu|timetable|dates|rooms|prices))|add to|start|try|become a|find a)\b/i;
/** Actions that end in a visit, a call or a sale, where an email signup form would be a detour. */
const DIRECT_CTA = /^(?:book|reserve|order|donate|give|buy|shop|call|ring|phone|email|message|visit|enquire|inquire|apply|rent|hire|schedule|arrange|get (?:directions|tickets|in touch|a quote)|request a)\b/i;
/** Actions a "no card, cancel anytime" line can truthfully sit under. */
const ACCOUNT_CTA = /\b(?:sign ?up|start|try|trial|get started|subscribe|create (?:an )?account|check ?out|upgrade|choose|buy now|install)\b/i;

const VAGUE_CTA = new Set([
  "submit",
  "click here",
  "learn more",
  "read more",
  "more info",
  "more",
  "go",
  "continue",
  "send",
  "next",
  "details",
]);

const TRUST_TERMS = [
  "testimonial",
  "trusted by",
  "customers",
  "reviews",
  "rated",
  "case study",
  "guarantee",
  "money back",
  "money-back",
  "refund",
  "soc 2",
  "soc2",
  "iso 27001",
  "gdpr",
  "hipaa",
  "secure checkout",
  "privacy policy",
  "terms of service",
  "as seen in",
  "used by",
  "stars",
  "verified",
  "award",
];

const SOCIAL_PROOF_PATTERN =
  /\b(\d[\d,.]*\s*(?:(?:k|m|bn|million|billion|thousand)\b)?\s*\+?\s*(?:[a-z-]+\s+)?(customers|users|teams|companies|developers|businesses|reviews|ratings|stars|subscribers|members|people|accounts|organi[sz]ations|households|families))\b/i;

const TESTIMONIAL_PATTERN = /\b(testimonial|review|customers? say|case study|trusted by|rating|stars|what .* say)\b/i;

type PageKind = (typeof AUDIT_PAGE_KINDS)[number];

interface Facts {
  discovery: ReturnType<typeof auditDiscovery>;
  goal: string;
  path: string;
  /** Signs that the page is an article; one alone is not enough. */
  articleSigns: string[];
  /** The page says it is a site's front door: the root of a URL, or og:type website. */
  frontDoor: boolean;
  codeBlocks: number;
  passwordInput: boolean;
  title: string;
  metaDescription: string;
  lang: string;
  h1: string[];
  h2: string[];
  h3: string[];
  images: { hasAlt: boolean; hasDimensions: boolean; lazy: boolean; inline: boolean }[];
  /** Bytes the document spends on code, styles and pictures written into it, largest first. */
  weight: { part: string; bytes: number }[];
  /** Pictures marked as decoration in places where a picture usually says something. */
  emptyAltToCheck: string[];
  /** `inMain` is false in menus, headers, footers, dialogs and consent banners. */
  ctas: { text: string; vague: boolean; leaves: boolean; inMain: boolean; names: boolean }[];
  links: number;
  firstCtaOffset: number | null;
  /** A phone or email link, which is the primary action of many small businesses. */
  directContact: boolean;
  forms: number;
  /** Fields in the longest signup form. Contact, checkout and booking forms need theirs. */
  maxFormFields: number;
  viewport: string;
  canonical: boolean;
  ogTags: number;
  inlineStyles: number;
  fixedWidths: string[];
  smallFonts: number;
  stylesheets: number;
  scripts: number;
  blockingScripts: number;
  text: string;
  wordCount: number;
  bytes: number;
  hasFooter: boolean;
  hasNav: boolean;
  trustSignals: string[];
  socialProof: boolean;
  testimonial: boolean;
  riskReducer: boolean;
  contactLink: boolean;
  iconLinksWithoutLabel: number;
  craft: CraftEvidence;
  ttfbMs: number | null;
  status: number | null;
}

/** Findings whose evidence only exists for a fetched URL; `verify_fix` excludes them. */
const SLOW_TTFB_RULE_ID = "slow-ttfb";
export const URL_ONLY_FINDING_IDS: ReadonlySet<string> = new Set([SLOW_TTFB_RULE_ID]);

/** Proof on the page that cannot be checked; `verify_fix` says what adding or removing it means. */
export const PROOF_UNCHECKED_IDS: ReadonlySet<string> = new Set(["craft-unsourced-numbers", "craft-unsourced-quotes"]);

interface Rule {
  id: string;
  category: Category;
  /** The title once it holds, for `passed`. */
  ok: string;
  /** Reads CSS: with an external stylesheet and nothing found, the check is skipped rather than passed. */
  css?: true;
  /** Page kinds this check does not apply to, and why; the reason is returned in page.skipped. */
  notFor?: { kinds: PageKind[]; why: string };
  title: string;
  fix: string;
  impact: number;
  effort: number;
  /** A case of this fault that matters less than the rule usually does. */
  impactOf?: (facts: Facts) => number;
  /** Something the page does not have, which is only a fault if the owner has it and left it out. Listed under page.skipped, never scored. */
  absence?: true;
  /** Why the check could not be made on this page, when it could not. */
  unread?: (facts: Facts) => string | null;
  test: (facts: Facts) => string | null;
}

const BLOCKS = "p,div,li,h1,h2,h3,h4,h5,h6,section,article,header,footer,td,th,dt,dd,a,button,label,option,figcaption,blockquote,address,br";

function textOf($: cheerio.CheerioAPI): string {
  const body = $("body").clone();
  body.find("script,style,noscript,svg,template").remove();
  // Two blocks are two phrases: "<div>4 million</div><div>people</div>" must not read "4 millionpeople".
  body.find(BLOCKS).after(" ");
  return body.text().replace(/\s+/g, " ").trim();
}

const HIDDEN = "[hidden],[aria-hidden='true'],[inert],template,noscript";
function isHidden(node: cheerio.Cheerio<never>): boolean {
  return node.closest(HIDDEN).length > 0 || node.parents().addBack().toArray().some((el) => /display\s*:\s*none|visibility\s*:\s*hidden/i.test((el as { attribs?: Record<string, string> }).attribs?.style ?? ""));
}

/** What a screen reader would call a link: labels first, then its text, its pictures' alt text and any label inside it. */
function accessibleName($: cheerio.CheerioAPI, node: cheerio.Cheerio<never>): string {
  const by = (node.attr("aria-labelledby") ?? "").split(/\s+/).filter(Boolean).map((id) => $("[id]").filter((_, el) => $(el).attr("id") === id).first().text()).join(" ").trim();
  if (by) return by;
  const own = (node.attr("aria-label") || "").trim();
  if (own) return own;
  const inside = [
    node.text().trim(),
    ...node.find("img[alt], [aria-label], svg title").toArray().map((el) => ($(el).attr("alt") ?? $(el).attr("aria-label") ?? $(el).text()).trim()),
  ].filter(Boolean);
  return inside.join(" ") || (node.attr("title") ?? "").trim();
}

/** Where a button is part of the site's frame, not an action the page asks for. */
const FRAME = "nav,header,footer,dialog,[role=navigation],[role=banner],[role=contentinfo],[role=dialog],[role=alertdialog],[role=menu],[aria-modal=true]";
const CONSENT = /cookie|consent|gdpr|onetrust|privacy-(?:banner|popup)/i;

/** An SVG written into the src attribute can carry its own width and height. */
function svgHasSize(src: string | undefined): boolean {
  if (!src || !/^\s*data:image\/svg\+xml/i.test(src)) return false;
  const [head = "", ...rest] = src.split(",");
  let svg = rest.join(",");
  try {
    svg = /;base64/i.test(head) ? Buffer.from(svg, "base64").toString("utf8") : decodeURIComponent(svg);
  } catch {
    return false;
  }
  const open = /<svg\b[^>]*>/i.exec(svg)?.[0] ?? "";
  return /\swidth\s*=/i.test(open) && /\sheight\s*=/i.test(open);
}

function extractFacts(html: string, meta: { goal: string; path: string; fetched: boolean; ttfbMs: number | null; status: number | null; bytes: number; sheets: Map<string, string> }): Facts {
  const $ = cheerio.load(html);
  const stylesheets = $('link[rel="stylesheet"]').length;
  // Stylesheets that were loaded take the place of their link, in order, so the cascade holds.
  $('link[rel~="stylesheet"][href]').each((_, el) => {
    const css = meta.sheets.get($(el).attr("href") ?? "");
    if (css === undefined) return;
    const media = ($(el).attr("media") ?? "").trim();
    $(el).replaceWith($("<style>").text(media && media !== "all" ? `@media ${media}{${css}}` : css));
  });

  const title = ($("title").first().text() || $('meta[property="og:title"]').attr("content") || "").trim();
  const metaDescription = (
    $('meta[name="description"]').attr("content") ||
    $('meta[property="og:description"]').attr("content") ||
    ""
  ).trim();

  // One headline written twice for two screen sizes, or kept hidden, is still one headline.
  const h1 = [
    ...new Set(
      $("h1")
        .toArray()
        .filter((el) => !isHidden($(el) as never))
        .map((el) => ($(el).text().trim() || $(el).find("img[alt],svg[aria-label]").first().attr("alt") || $(el).find("[aria-label]").first().attr("aria-label") || "").replace(/\s+/g, " ").trim())
        .filter(Boolean),
    ),
  ];
  const h2 = $("h2").map((_, el) => $(el).text().trim()).get().filter(Boolean);
  const h3 = $("h3").map((_, el) => $(el).text().trim()).get().filter(Boolean);

  const images = $("img")
    .map((_, el) => {
      const node = $(el);
      const style = node.attr("style") ?? "";
      const width = node.attr("width") ?? (/(?:^|;)\s*width\s*:\s*[^;]+/i.test(style) ? "style" : undefined);
      const height = node.attr("height") ?? (/(?:^|;)\s*height\s*:\s*[^;]+/i.test(style) ? "style" : undefined);
      return {
        // alt="" is an answer: it says the picture is decoration.
        hasAlt: node.attr("alt") !== undefined || /^(?:presentation|none)$/.test(node.attr("role") ?? "") || isHidden(node as never),
        hasDimensions: Boolean(width && height) || svgHasSize(node.attr("src")),
        lazy: (node.attr("loading") ?? "").toLowerCase() === "lazy",
        // A data: picture arrives with the HTML: there is nothing left to load later.
        inline: /^\s*data:/i.test(node.attr("src") ?? ""),
      };
    })
    .get();

  const total = (parts: string[]) => parts.reduce((sum, part) => sum + Buffer.byteLength(part, "utf8"), 0);
  const weight = [
    { part: "inline scripts", bytes: total($("script").map((_, el) => $(el).html() ?? "").get()) },
    { part: "inline styles", bytes: total($("style").map((_, el) => $(el).html() ?? "").get()) },
    { part: "inline images", bytes: total($("img").map((_, el) => $(el).attr("src") ?? "").get().filter((src) => /^\s*data:/i.test(src))) + total($("svg").map((_, el) => $.html(el)).get()) },
  ].sort((a, z) => z.bytes - a.bytes);

  const emptyAltToCheck = $("img[alt]")
    .toArray()
    .filter((el) => ($(el).attr("alt") ?? "").trim() === "" && !isHidden($(el) as never))
    .filter((el) => /logo/i.test(`${$(el).attr("src") ?? ""} ${$(el).attr("class") ?? ""}`) || ($(el).closest("figure").length > 0 && $(el).closest("figure").find("figcaption").length === 0))
    .map((el) => ($(el).attr("src") ?? "").split(/[?#]/)[0].split("/").pop() || "an image");

  const ctas: Facts["ctas"] = [];
  $("a, button, input[type=submit], input[type=button], [role=button]").each((_, el) => {
    const node = $(el);
    const text = (node.text() || node.attr("value") || node.attr("aria-label") || "").replace(/\s+/g, " ").trim();
    if (!text || isHidden(node as never)) return;
    const consent = node.parents().toArray().some((up) => up.type === "tag" && !/^(?:body|html|main)$/.test(up.tagName) && CONSENT.test(`${up.attribs.id ?? ""} ${up.attribs.class ?? ""} ${up.attribs["aria-label"] ?? ""}`));
    // A hero is often built inside <header>, so a header counts as frame only when it holds no h1.
    const inMain = !consent && !node.parents(FRAME).toArray().some((up) => $(up).find("h1").length === 0);
    const names = CTA_PATTERN.test(text) || (text.length <= 48 && PLAIN_CTA.test(text));
    if (consent) return;
    if (names || (inMain && node.is("button, input[type=submit], input[type=button]"))) {
      ctas.push({ text, vague: VAGUE_CTA.has(text.toLowerCase()), leaves: /^[^#]/.test(node.attr("href") ?? ""), inMain, names });
    }
  });

  const bodyText = textOf($);
  const links = $("a[href]").length;
  const directLinks = $('a[href^="tel:"], a[href^="mailto:"]');
  const offsets = [ctas[0]?.text, directLinks.first().text().replace(/\s+/g, " ").trim()]
    .filter((label): label is string => Boolean(label))
    .map((label) => Math.max(0, bodyText.toLowerCase().indexOf(label.toLowerCase())) / Math.max(1, bodyText.length));
  const firstCtaOffset = ctas.length > 0 && bodyText.length > 0 ? Math.min(...offsets) : null;

  const forms = $("form").length;
  let maxFormFields = 0;
  $("form").each((_, el) => {
    // Fields hidden from people (spam honeypots, hidden or aria-hidden controls)
    // are not part of what a visitor fills in.
    const form = $(el);
    const label = `${form.find("button, input[type=submit]").map((_, b) => $(b).text() || $(b).attr("value") || "").get().join(" ")} ${form.attr("action") ?? ""} ${form.attr("id") ?? ""}`;
    const password = form.find('input[type="password"]').length > 0;
    const asksMore = form.find("textarea, select, [autocomplete^='cc-'], [autocomplete*='address'], [autocomplete='postal-code'], input[type=date], input[type=tel]").length > 0;
    if (!password && (asksMore || !/sign.?up|create|join|register|get started|start|subscribe|waitlist|trial|early access/i.test(label))) return;
    const count = form
      .find("input:not([type=hidden]), select, textarea")
      .filter((_, field) => $(field).closest("[hidden], [aria-hidden='true']").length === 0)
      .length;
    if (count > maxFormFields) maxFormFields = count;
  });

  const viewport = $('meta[name="viewport"]').attr("content") ?? "";
  const fixedWidths: string[] = [];
  let smallFonts = 0;
  let inlineStyles = 0;
  $("[style]").each((_, el) => {
    const style = $(el).attr("style") ?? "";
    inlineStyles += 1;
    // `width` only: max-width and min-width are the fluid constraints the fix asks for.
    const widthMatch = style.match(/(?:^|;)\s*width\s*:\s*(\d{3,})px/i);
    if (widthMatch && Number(widthMatch[1]) > 600) fixedWidths.push(`${widthMatch[1]}px on <${el.tagName}>`);
    const fontSize = style.match(/font-size\s*:\s*(\d+)px/i);
    if (fontSize && Number(fontSize[1]) < 12) smallFonts += 1;
  });

  const lowerText = bodyText.toLowerCase();
  const trustSignals = TRUST_TERMS.filter((term) => lowerText.includes(term));
  const socialProof = SOCIAL_PROOF_PATTERN.test(bodyText);
  if ($("address").length > 0 || /"@type"\s*:\s*"PostalAddress"/.test($('script[type="application/ld+json"]').text())) trustSignals.push("address");
  if (directLinks.filter('[href^="tel:"]').length > 0) trustSignals.push("phone number");
  if (/\b(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\b.{0,40}\b\d{1,2}(?:[:.]\d\d|\s?[ap]m)/i.test(bodyText)) trustSignals.push("opening hours");
  const craft = craftEvidence($, title);
  fixedWidths.push(...craft.fixedCss);
  const jsonLd = $('script[type="application/ld+json"]').text();
  const ogType = ($('meta[property="og:type"]').attr("content") ?? "").toLowerCase();
  const articleSigns = [
    // One card or section marked up as <article> does not make the page one: the article has to hold the page's title and most of its words.
    $("article").toArray().some((el) => $(el).find("h1").length > 0 && $(el).text().replace(/\s+/g, " ").length > bodyText.length * 0.5) && "an article element around the page",
    ogType === "article" && "og:type article",
    /"@type"\s*:\s*"(?:BlogPosting|Article|NewsArticle|TechArticle)"/.test(jsonLd) && "article structured data",
    ($('meta[property="article:published_time"]').length > 0 || $("article time[datetime], main time[datetime]").length === 1) && "a published date",
    ($('meta[name="author"], [rel="author"], [itemprop="author"]').length > 0 || $("[class*='byline']").length > 0) && "a byline",
  ].filter((sign): sign is string => Boolean(sign));
  const lastBlock = $("body").children().not("script,style,noscript,template,dialog").last();
  const footer = $("footer,[role='contentinfo']").length > 0 || /footer/i.test(`${lastBlock.attr("class") ?? ""} ${lastBlock.attr("id") ?? ""}`) || lastBlock.find("[class*='footer'],[id*='footer']").length > 0;
  const testimonial = craft.hasQuote || TESTIMONIAL_PATTERN.test(lowerText);
  const riskReducer = /\b(no card|no credit card|free|cancel anytime|refund|money.?back|guarantee|trial)\b/i.test(lowerText);
  const contactLink = $('a[href^="mailto"], a[href^="tel"]').length > 0 || lowerText.includes("contact");
  const iconLinksWithoutLabel = $("a[href]").filter((_, el) => {
    const node = $(el) as never as cheerio.Cheerio<never>;
    return node.find("svg, img, i").length > 0 && !isHidden(node) && accessibleName($, node) === "";
  }).length;

  return {
    discovery: auditDiscovery($),
    goal: meta.goal,
    path: meta.path,
    articleSigns,
    frontDoor: meta.path === "/" && meta.fetched ? true : ogType === "website",
    codeBlocks: $("pre").length,
    passwordInput: $('input[type="password"]').length > 0,
    title,
    metaDescription,
    lang: $("html").attr("lang") ?? "",
    h1,
    h2,
    h3,
    images,
    emptyAltToCheck,
    ctas,
    links,
    firstCtaOffset,
    directContact: directLinks.length > 0,
    forms,
    maxFormFields,
    viewport,
    canonical: $('link[rel="canonical"]').length > 0,
    ogTags: $('meta[property^="og:"]').length,
    inlineStyles,
    fixedWidths,
    smallFonts,
    stylesheets,
    scripts: $("script").length,
    blockingScripts: $("script[src]").filter((_, el) => $(el).attr("async") === undefined && $(el).attr("defer") === undefined && !/module|json/i.test($(el).attr("type") ?? "")).length,
    text: bodyText,
    wordCount: words(bodyText),
    bytes: meta.bytes,
    weight,
    hasFooter: footer,
    hasNav: $("nav, header").length > 0,
    trustSignals,
    socialProof,
    testimonial,
    riskReducer,
    contactLink,
    iconLinksWithoutLabel,
    craft,
    ttfbMs: meta.ttfbMs,
    status: meta.status,
  };
}

const RULES: Rule[] = [
  {
    id: "h1-missing",
    category: "hierarchy",
    title: "No H1",
    ok: "Has an H1",
    fix: "Add one H1 that states the page's single promise, and nothing else.",
    impact: 5,
    effort: 1,
    test: (f) => (f.h1.length === 0 ? "The document contains no <h1> element." : null),
  },
  {
    id: "h1-multiple",
    category: "hierarchy",
    title: "Multiple H1s compete",
    ok: "One H1",
    fix: "Keep one H1; demote the others to H2 so the outline has a single top.",
    impact: 3,
    effort: 1,
    test: (f) => (f.h1.length > 1 ? `Found ${f.h1.length} H1s: ${f.h1.slice(0, 3).map((t) => `"${t}"`).join(", ")}.` : null),
  },
  {
    id: "h2-missing",
    category: "hierarchy",
    title: "No section structure",
    ok: "Copy is broken into sections",
    fix: "Break the page into H2 sections, one per idea, so it can be scanned in ten seconds.",
    impact: 3,
    effort: 2,
    test: (f) => (f.h2.length === 0 && f.wordCount > 150 ? `${f.wordCount} words with no <h2> sections.` : null),
  },
  {
    id: "heading-skip",
    category: "hierarchy",
    title: "Heading levels skip",
    ok: "Heading levels run in order",
    fix: "Insert H2 headings before any H3 so the outline never jumps a level.",
    impact: 2,
    effort: 2,
    test: (f) => (f.h3.length > 0 && f.h2.length === 0 ? `${f.h3.length} H3s with no H2 above them.` : null),
  },
  {
    id: "image-alt-missing",
    category: "hierarchy",
    title: "Images missing alt text",
    ok: "Images have alt text",
    fix: "Write descriptive alt text for content images and alt=\"\" for decoration.",
    impact: 3,
    effort: 1,
    test: (f) => {
      const missing = f.images.filter((image) => !image.hasAlt).length;
      return missing > 0 ? `${missing} of ${f.images.length} images have no alt attribute.` : null;
    },
  },
  {
    id: "image-alt-empty",
    category: "hierarchy",
    title: "Check these empty alt texts",
    ok: "Logos and figures say what they show",
    fix: "If the picture carries meaning, such as a company's logo or a figure the text refers to, say what it shows in alt. If it is decoration, leave alt empty.",
    impact: 1,
    effort: 1,
    test: (f) => (f.emptyAltToCheck.length > 0 ? `alt is empty on ${f.emptyAltToCheck.length} ${f.emptyAltToCheck.length === 1 ? "picture that usually says" : "pictures that usually say"} something: ${f.emptyAltToCheck.slice(0, 3).join(", ")}.` : null),
  },
  {
    id: "cta-missing",
    notFor: { kinds: ["docs", "app"], why: "A docs page or app screen is not selling anything." },
    category: "cta",
    title: "No identifiable call to action",
    ok: "Has a clear action",
    fix: "Add one primary CTA with an outcome-led label, repeated in the hero and at the end.",
    impact: 5,
    effort: 2,
    test: (f) => (f.ctas.length === 0 && !f.directContact ? "No button, no link that names an action (book, order, start, call) and no phone or email link." : null),
  },
  {
    id: "cta-below-fold",
    notFor: { kinds: ["article", "docs", "app"], why: "Readers come for the content; the next step belongs after it, not beside the H1." },
    category: "cta",
    title: "First CTA is buried",
    ok: "The first action comes early",
    fix: "Move the primary CTA into the first screen of copy, next to the H1.",
    impact: 4,
    effort: 2,
    test: (f) => {
      if (f.firstCtaOffset === null) return null;
      return f.firstCtaOffset > 0.35
        ? `The first CTA appears ${Math.round(f.firstCtaOffset * 100)}% of the way down the page copy.`
        : null;
    },
  },
  {
    id: "cta-vague",
    category: "cta",
    title: "Vague CTA labels",
    ok: "Action labels are specific",
    fix: "Name the action and the value: 'Start free', 'Get the audit', 'Book a 15-min demo'.",
    impact: 3,
    effort: 1,
    test: (f) => {
      const vague = f.ctas.filter((cta) => cta.vague && cta.inMain);
      return vague.length > 0 ? `Vague labels: ${vague.slice(0, 4).map((c) => `"${c.text}"`).join(", ")}.` : null;
    },
  },
  {
    id: "cta-too-many",
    notFor: { kinds: ["docs", "app"], why: "Docs and app screens are made of actions and links by design." },
    category: "cta",
    title: "Too many competing actions",
    ok: "Actions do not compete",
    fix: "Reduce to one primary action per screen; make secondary actions text links.",
    impact: 2,
    effort: 2,
    // The same action offered twice is one choice, so labels are counted, not elements.
    test: (f) => {
      const labels = [...new Set(f.ctas.filter((cta) => cta.inMain && cta.names).map((cta) => cta.text.toLowerCase()))];
      return labels.length > 6 ? `${labels.length} different actions on one page, among them ${labels.slice(0, 4).map((label) => `"${label.slice(0, 40)}"`).join(", ")}.` : null;
    },
  },
  {
    id: "form-missing",
    notFor: { kinds: ["article", "docs", "app"], why: "Only a landing page needs a signup form." },
    category: "cta",
    title: "No conversion form",
    ok: "Has a form, or does not need one",
    fix: "Add an inline email capture or signup form above the fold; one field is enough to start.",
    impact: 4,
    effort: 3,
    test: (f) => (["signup", "waitlist"].includes(f.goal) && f.forms === 0 && !f.ctas.some((cta) => cta.leaves || DIRECT_CTA.test(cta.text)) ? `Goal is ${f.goal} but the page has no form and no action that leads to one.` : null),
  },
  {
    id: "form-too-long",
    category: "cta",
    title: "Form asks for too much",
    ok: "Forms are short",
    fix: "Cut to email only (or email + password). Ask for everything else after the account exists.",
    impact: 3,
    effort: 1,
    test: (f) => (f.maxFormFields > 4 ? `The signup form has ${f.maxFormFields} fields.` : null),
  },
  {
    id: "risk-reducer-missing",
    notFor: { kinds: ["article", "docs", "app"], why: "No purchase decision is being made on this page." },
    category: "cta",
    title: "No risk reducer near the action",
    ok: "The risk of acting is answered, or there is none",
    fix: "Under the CTA, say what the visitor risks, if it is true: no card needed, cancel any time, the refund terms, or what happens next.",
    impact: 2,
    effort: 1,
    test: (f) => (!f.riskReducer && f.ctas.some((cta) => ACCOUNT_CTA.test(cta.text)) ? "The page asks for an account or a payment with no risk-reducing language anywhere on it." : null),
  },
  {
    id: "trust-none",
    notFor: { kinds: ["article", "docs", "app"], why: "Customer proof belongs on landing and pricing pages, not here." },
    category: "trust",
    title: "No trust signals",
    ok: "Has something a visitor can check",
    fix: "Show something a visitor can check: who runs this and where, a phone number, a policy page, or a customer who agreed to be named and linked. Do not make any of it up.",
    impact: 3,
    effort: 2,
    test: (f) =>
      f.trustSignals.length === 0 && !f.socialProof
        ? "No address, phone number, opening hours, policy link, guarantee or named customer detected."
        : null,
  },
  {
    id: "social-proof-missing",
    notFor: { kinds: ["article", "docs", "app"], why: "Customer counts belong on landing and pricing pages, not here." },
    category: "trust",
    title: "No quantifiable proof",
    ok: "States a number of customers",
    fix: "If you have a real number, state it with its unit, its date and a link to where it comes from. If you do not, leave this open: an invented one costs more.",
    impact: 1,
    effort: 3,
    absence: true,
    test: (f) => (!f.socialProof ? "No 'X customers/users/teams' style proof found." : null),
  },
  {
    id: "testimonials-missing",
    notFor: { kinds: ["article", "docs", "app"], why: "Testimonials belong on landing and pricing pages, not here." },
    category: "trust",
    title: "No customer voice",
    ok: "Has a customer's voice",
    fix: "If a customer has agreed to be quoted, add their words with a full name and a link to them. If nobody has, leave this open rather than write one.",
    impact: 1,
    effort: 3,
    absence: true,
    test: (f) => (!f.testimonial ? "No testimonial, review or 'trusted by' section detected." : null),
  },
  {
    id: "footer-missing",
    category: "trust",
    title: "No footer or legal links",
    ok: "Has a footer",
    fix: "Add a footer with privacy, terms and a contact path.",
    impact: 2,
    effort: 1,
    test: (f) => (!f.hasFooter ? "No <footer>, contentinfo landmark or closing block named footer found." : null),
  },
  {
    id: "contact-missing",
    notFor: { kinds: ["app"], why: "The app's own help menu covers this." },
    category: "trust",
    title: "No way to reach a human",
    ok: "Has a way to reach a human",
    fix: "Add a contact link (mailto or /contact) in the header or footer.",
    impact: 2,
    effort: 1,
    test: (f) => (!f.contactLink ? "No mailto:, tel: or contact link detected." : null),
  },
  {
    id: "title-missing",
    category: "clarity",
    title: "Missing page title",
    ok: "Has a page title",
    fix: "Write a <title> that states the outcome and the brand: 'Design intelligence for AI agents | Tact'.",
    impact: 4,
    effort: 1,
    test: (f) => (!f.title ? "No <title> or og:title found." : null),
  },
  {
    id: "title-length",
    category: "clarity",
    title: "Title length is off",
    ok: "Title fits search results",
    fix: "Keep the title between 30 and 65 characters so it is not truncated in search results.",
    impact: 2,
    effort: 1,
    // A brand name alone wastes space in a search result; a title cut off mid-sentence loses its point.
    impactOf: (f) => (f.title.length < 30 ? 1 : 2),
    test: (f) =>
      f.title && (f.title.length < 30 || f.title.length > 65) ? `Title is ${f.title.length} characters: "${f.title}".` : null,
  },
  {
    id: "meta-description",
    category: "clarity",
    title: "Meta description missing or weak",
    ok: "Meta description is a good length",
    fix: "Write a 120-155 character description with the outcome and the audience.",
    impact: 2,
    effort: 1,
    test: (f) =>
      !f.metaDescription
        ? "No meta description."
        : f.metaDescription.length < 50 || f.metaDescription.length > 170
          ? `Meta description is ${f.metaDescription.length} characters.`
          : null,
  },
  {
    id: "thin-content",
    notFor: { kinds: ["app"], why: "App screens are short by design." },
    category: "clarity",
    title: "Not enough content to evaluate",
    ok: "Enough copy to judge",
    fix: "Explain the offer in at least 150 words: who it is for, what changes, and what it costs.",
    impact: 3,
    effort: 3,
    test: (f) => (f.wordCount < 120 ? `Only ${f.wordCount} words of visible copy.` : null),
  },
  {
    id: "lang-missing",
    category: "clarity",
    title: "No language attribute",
    ok: "Language is declared",
    fix: 'Set lang="en" (or the correct locale) on the <html> element.',
    impact: 1,
    effort: 1,
    test: (f) => (!f.lang ? "The <html> element has no lang attribute." : null),
  },
  {
    id: "social-meta-missing",
    notFor: { kinds: ["app"], why: "App screens behind a sign-in are not shared as links." },
    category: "clarity",
    title: "No canonical or social metadata",
    ok: "Has canonical or social metadata",
    fix: "Add rel=canonical and OG/Twitter tags so shares and duplicates resolve correctly.",
    impact: 1,
    effort: 1,
    test: (f) => (!f.canonical && f.ogTags < 2 ? `canonical: ${f.canonical}, og tags: ${f.ogTags}.` : null),
  },
  {
    id: "viewport-missing",
    category: "mobile",
    title: "Not mobile-ready",
    ok: "Viewport is set for phones",
    fix: 'Add <meta name="viewport" content="width=device-width, initial-scale=1">.',
    impact: 5,
    effort: 1,
    test: (f) =>
      !/width\s*=\s*device-width/i.test(f.viewport) ? `viewport is "${f.viewport || "(missing)"}".` : null,
  },
  {
    id: "fixed-width",
    category: "mobile",
    title: "Fixed pixel widths break small screens",
    ok: "Widths adapt to small screens",
    fix: "Replace fixed widths with max-width and fluid grids.",
    impact: 4,
    effort: 2,
    test: (f) =>
      f.fixedWidths.length > 0 ? `Fixed widths found: ${f.fixedWidths.slice(0, 3).join("; ")}.` : null,
  },
  {
    id: "small-text",
    category: "mobile",
    title: "Text below 12px",
    ok: "No inline text under 12px",
    fix: "Keep body text at 16px minimum and labels at 12px minimum.",
    impact: 3,
    effort: 2,
    test: (f) => (f.smallFonts > 0 ? `${f.smallFonts} element(s) set font-size below 12px inline.` : null),
  },
  {
    id: "icon-link-no-label",
    category: "mobile",
    title: "Icon-only links without labels",
    ok: "Icon links are labelled",
    fix: "Add aria-label to icon-only links so screen readers and small tap targets stay usable.",
    impact: 3,
    effort: 2,
    test: (f) =>
      f.iconLinksWithoutLabel > 0 ? `${f.iconLinksWithoutLabel} icon-only link(s) with no aria-label or title.` : null,
  },
  {
    id: "heavy-html",
    category: "speed",
    title: "HTML document is heavy",
    ok: "HTML is a reasonable size",
    fix: "Start with the largest part the evidence names: send less data into the page, keep large pictures in their own files and split long lists.",
    impact: 3,
    effort: 2,
    test: (f) => {
      if (f.bytes <= 500_000) return null;
      const parts = f.weight.filter((entry) => entry.bytes >= 20_000).map((entry) => `${entry.part} ${Math.round(entry.bytes / 1024)}KB`);
      return `HTML is ${Math.round(f.bytes / 1024)}KB${parts.length > 0 ? `: ${parts.join(", ")}` : ""}.`;
    },
  },
  {
    id: "scripts-heavy",
    category: "speed",
    title: "Scripts hold up the page",
    ok: "Few scripts hold up the page",
    fix: "Add defer or async to scripts the first screen does not need, and drop tags nobody reads.",
    impact: 3,
    effort: 2,
    test: (f) => (f.blockingScripts > 5 ? `${f.blockingScripts} scripts load without async, defer or type=module, so the browser stops for each one.` : null),
  },
  {
    id: "stylesheets-many",
    category: "speed",
    title: "Many stylesheets",
    ok: "Few stylesheets",
    fix: "Consolidate CSS into one file and inline critical styles.",
    impact: 2,
    effort: 1,
    test: (f) => (f.stylesheets > 5 ? `${f.stylesheets} stylesheet links.` : null),
  },
  {
    id: "images-no-dimensions",
    category: "speed",
    title: "Images without dimensions cause layout shift",
    ok: "Images reserve their space",
    fix: "Set width and height (or aspect-ratio) on every image to reserve space.",
    impact: 3,
    effort: 2,
    test: (f) => {
      const missing = f.images.filter((image) => !image.hasDimensions).length;
      return missing > 0 ? `${missing} of ${f.images.length} images have no width/height.` : null;
    },
  },
  {
    id: "images-no-lazy",
    category: "speed",
    title: "Below-fold images are not lazy",
    ok: "Images below the fold are lazy",
    fix: 'Add loading="lazy" to every image below the first screen.',
    impact: 2,
    effort: 1,
    test: (f) => {
      const files = f.images.filter((image) => !image.inline);
      return files.length > 3 && !files.some((image) => image.lazy) ? `${files.length} images, none lazy-loaded.` : null;
    },
  },
  {
    id: SLOW_TTFB_RULE_ID,
    category: "speed",
    title: "Slow server response",
    ok: "Server responded quickly",
    fix: "Cache the HTML at the edge and cut blocking database work from the request path.",
    impact: 4,
    effort: 2,
    test: (f) => (f.ttfbMs !== null && f.ttfbMs > 800 ? `Time to first byte was ${f.ttfbMs}ms.` : null),
  },
  {
    id: "inline-styles",
    category: "speed",
    title: "Heavy inline styling",
    ok: "Little inline styling",
    fix: "Move repeated inline styles into utility classes or CSS variables.",
    impact: 1,
    effort: 3,
    test: (f) => (f.inlineStyles > 25 ? `${f.inlineStyles} elements carry inline styles.` : null),
  },
  {
    id: "craft-eyebrows",
    category: "hierarchy",
    css: true,
    notFor: { kinds: ["docs", "app"], why: "Reference pages and app screens use category labels to orient." },
    title: "Every heading wears a small capitals label",
    ok: "Headings stand without a label above each one",
    fix: "Delete the labels that repeat the heading or name the section type (Features, About). Keep one only where it adds a fact the heading lacks, such as a date, a place or a step. Let size and space mark the section instead.",
    impact: 3,
    effort: 1,
    test: (f) => f.craft.eyebrows,
  },
  {
    id: "craft-card-grids",
    category: "hierarchy",
    css: true,
    notFor: { kinds: ["article", "docs", "app"], why: "Index pages and app screens repeat one container by design." },
    title: "One card grid repeated down the page",
    ok: "Sections differ in form",
    fix: "Give each section the form its content already has: a sequence as a numbered list, a comparison as a table, hours as a timetable, one strong point as a wide statement or a photograph. Keep the card for things a visitor picks between.",
    impact: 4,
    effort: 3,
    test: (f) => f.craft.cardGrids,
  },
  {
    id: "craft-icon-cards",
    category: "hierarchy",
    css: true,
    notFor: { kinds: ["article", "docs", "app"], why: "An icon beside a label helps people find their way around these pages." },
    title: "Equal icon cards stand in for showing the subject",
    ok: "The page shows its subject, not a row of icon cards",
    fix: "Replace the row with the thing it describes: a photograph, the real menu or price list, a screenshot, a worked example. If the points matter, rank them, give the first one most of the space, and drop the icons.",
    impact: 3,
    effort: 3,
    test: (f) => f.craft.iconCards,
  },
  {
    id: "craft-gradients",
    category: "hierarchy",
    css: true,
    notFor: { kinds: ["app"], why: "Judged on pages that present something, not on app screens." },
    title: "Gradients used as decoration",
    ok: "Colour is used flat and on purpose",
    fix: "Set headings in one solid colour and give backgrounds a flat one. Spend the accent on a single thing, usually the main button. Keep a gradient only where it depicts something, such as light or depth in a picture.",
    impact: 3,
    effort: 1,
    test: (f) => f.craft.gradients,
  },
  {
    id: "craft-headline-accent",
    category: "hierarchy",
    css: true,
    notFor: { kinds: ["article", "docs", "app"], why: "Titles here may carry a work's name or a code term in its own style." },
    title: "Part of the headline is dressed up",
    ok: "The headline is set in one voice",
    fix: "Set the whole h1 in one colour and one style. If a phrase needs stressing, rewrite the line so that phrase comes first or last.",
    impact: 2,
    effort: 1,
    test: (f) => f.craft.headlineAccent,
  },
  {
    id: "craft-centred",
    category: "hierarchy",
    css: true,
    notFor: { kinds: ["app"], why: "A sign-in screen or a dialog is centred by convention." },
    title: "Everything is centred",
    ok: "Text has an edge to read from",
    fix: "Align headings and copy to one left edge and let pictures, tables and forms use the other side. Keep centring for a single short moment, such as the closing line.",
    impact: 4,
    effort: 2,
    test: (f) => f.craft.centred,
  },
  {
    id: "craft-typefaces",
    category: "hierarchy",
    css: true,
    title: "More than two typefaces",
    ok: "One or two typefaces, with clear jobs",
    fix: "Keep one face for headings and one for text. Make labels, captions and numbers from the text face at another size or weight.",
    impact: 2,
    effort: 1,
    test: (f) => f.craft.families,
  },
  {
    id: "craft-cta-arrows",
    category: "cta",
    css: true,
    notFor: { kinds: ["docs", "app"], why: "Arrows mark direction in page-to-page and step navigation." },
    title: "An arrow on every button",
    ok: "Button labels do the work without arrows",
    fix: "Remove the arrows and let the label say what happens: 'Book a table', 'Download the price list'. Keep an arrow only where it means leaving the site or moving to the next item.",
    impact: 3,
    effort: 1,
    test: (f) => f.craft.ctaArrows,
  },
  {
    id: "craft-unsourced-numbers",
    category: "trust",
    notFor: { kinds: ["docs", "app"], why: "Numbers on a dashboard or in a reference are the content." },
    title: "Impressive numbers with no source",
    ok: "Numbers can be checked, or are not claimed",
    fix: "Next to each number say what was counted, when, and link to where it comes from. Delete any number you cannot source and use a plain fact about the product or place instead.",
    impact: 4,
    effort: 1,
    test: (f) => f.craft.claims,
  },
  {
    id: "craft-unsourced-quotes",
    category: "trust",
    notFor: { kinds: ["article", "docs", "app"], why: "Articles quote people in running text and cite them there." },
    title: "Customer quotes nobody can check",
    ok: "Quotes lead back to a real person, or there are none",
    fix: "Link each quote to its source: the public review, the case study, the person's company page. If a quote is a stand-in, delete the section. A page without testimonials is better than one with invented ones.",
    impact: 3,
    effort: 1,
    test: (f) => f.craft.quotes,
  },
  {
    id: "craft-placeholder",
    category: "clarity",
    notFor: { kinds: ["docs"], why: "Docs show placeholder values and sample companies on purpose." },
    title: "Placeholder content left in",
    ok: "No placeholder copy, names or images",
    fix: "Write the real words, or remove the block until you have them. Never fill a logo row with made-up companies: name real customers who agreed, or cut the row.",
    impact: 5,
    effort: 2,
    test: (f) => f.craft.placeholder,
  },
  {
    id: "craft-line-length",
    category: "clarity",
    css: true,
    notFor: { kinds: ["app"], why: "App screens hold little running text." },
    title: "Lines too long to read",
    ok: "Paragraphs keep a readable width",
    fix: "Put max-width: 65ch on paragraphs. Let pictures and tables use the full width, not text.",
    impact: 2,
    effort: 1,
    test: (f) => f.craft.lineLength,
  },
  {
    id: "craft-low-contrast",
    category: "clarity",
    css: true,
    title: "Text too faint to read",
    ok: "Text on plain colours passes WCAG AA",
    fix: "Darken the text, or lighten it on a dark background, until each pair reaches 4.5:1, or 3:1 for text of 24px and up. Muted text is where this usually fails.",
    impact: 4,
    effort: 1,
    unread: (f) => f.craft.contrastUnread,
    test: (f) => f.craft.contrast,
  },
  {
    id: "craft-stock-look",
    category: "hierarchy",
    css: true,
    notFor: { kinds: ["docs", "app"], why: "Judged on pages that present something, not on reference pages or app screens." },
    title: "The colour scheme every generator picks",
    ok: "The colours are not a known default",
    fix: "Take the ground and the accent from the subject: its material, its place, its packaging, its season. Keep this scheme only if the brand already owns it.",
    impact: 3,
    effort: 2,
    test: (f) => f.craft.stockLook,
  },
  {
    id: "craft-dot-metas",
    category: "hierarchy",
    notFor: { kinds: ["article", "docs", "app"], why: "A line of small facts under a title is a convention in lists and articles." },
    title: "Facts strung together with dots",
    ok: "Facts have a place of their own",
    fix: "Write the one fact that matters as a phrase and drop the rest, or set them as a small table or list where each has a label.",
    impact: 2,
    effort: 1,
    test: (f) => f.craft.dotMetas,
  },
  {
    id: "craft-vague-headline",
    category: "clarity",
    notFor: { kinds: ["article", "docs", "app"], why: "Titles here are read in the context of the site." },
    title: "The headline could belong to anyone",
    ok: "The headline names something real",
    fix: "Name the thing: what is sold, for whom, where, or what number changes. Read the line without the logo. If a competitor could use it, rewrite it.",
    impact: 4,
    effort: 1,
    test: (f) => f.craft.vagueHeadline,
  },
  {
    id: "craft-focus-removed",
    category: "mobile",
    css: true,
    title: "Keyboard focus is invisible",
    ok: "Keyboard focus stays visible",
    fix: "Delete the rule that removes the outline and add :focus-visible { outline: 2px solid currentColor; outline-offset: 3px }.",
    impact: 4,
    effort: 1,
    test: (f) => f.craft.focus,
  },
  {
    id: "craft-motion",
    category: "speed",
    css: true,
    title: "Animation ignores reduced motion",
    ok: "Motion respects the visitor's setting, or there is none",
    fix: "Drop the entrance effect from every section and keep at most one movement that shows something. Put it inside @media (prefers-reduced-motion: no-preference), with content visible when it does not run.",
    impact: 3,
    effort: 1,
    test: (f) => f.craft.motion,
  },
];

/** Exposed so the marketing site and docs can quote the real number. */
export const AUDIT_RULE_COUNT = RULES.length;

const CATEGORY_WEIGHTS: Record<Category, number> = {
  cta: 0.25,
  hierarchy: 0.2,
  trust: 0.2,
  clarity: 0.15,
  mobile: 0.1,
  speed: 0.1,
};

function severityFor(impact: number): Finding["severity"] {
  if (impact >= 5) return "critical";
  if (impact === 4) return "high";
  if (impact === 3) return "medium";
  return "low";
}

function categoryScore(findings: Finding[], category: Category): number {
  // Quadratic in impact: a missing CTA (5) costs far more than three nits (1),
  // which is how a human reviewer would rank them.
  const penalty = findings
    .filter((finding) => finding.category === category)
    .reduce((sum, finding) => sum + finding.impact ** 2 * 1.6, 0);
  return Math.max(0, Math.round(100 - penalty));
}

/**
 * What the page is for, from what it says about itself. A caller's `kind`
 * wins; otherwise path, article markup, code blocks and sign-in forms decide,
 * and goal "read" means an article. Everything else is graded as a landing page.
 */
export function detectPageKind(facts: Facts, explicit?: PageKind): { kind: PageKind; from: string } {
  if (explicit) return { kind: explicit, from: "the kind you passed" };
  const path = facts.path.toLowerCase();
  if (/(^|\/)(docs?|changelog|release-notes|reference|api-reference|guides?\/api)(\/|$)/.test(path)) return { kind: "docs", from: `the path ${facts.path}` };
  if (/(^|\/)(dashboard|app|settings|account|admin)(\/|$)/.test(path) || (facts.passwordInput && facts.wordCount < 250))
    return { kind: "app", from: facts.passwordInput ? "a sign-in form on a short page" : `the path ${facts.path}` };
  if (/(^|\/)(blog|posts?|articles?|news|journal)(\/|$)/.test(path)) return { kind: "article", from: `the path ${facts.path}` };
  // A company's front page may carry one article tag; it takes two signs, and never on a front page.
  if (!facts.frontDoor && facts.articleSigns.length >= 2 && facts.wordCount >= 300) return { kind: "article", from: facts.articleSigns.slice(0, 2).join(" and ") };
  if (facts.codeBlocks >= 3 && facts.ctas.length <= 2) return { kind: "docs", from: `${facts.codeBlocks} code blocks` };
  if (facts.goal === "read") return { kind: "article", from: 'goal "read"' };
  return { kind: "landing", from: facts.frontDoor ? "the front page of a site" : "no article, docs or app signals" };
}

function gradeFor(score: number): Output["grade"] {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  return "F";
}

/** Habits of generated pages. Any one may be a choice; several together are a default. */
const HABITS = new Set(["craft-eyebrows", "craft-card-grids", "craft-icon-cards", "craft-gradients", "craft-headline-accent", "craft-centred", "craft-typefaces", "craft-cta-arrows", "craft-stock-look", "craft-dot-metas", "craft-vague-headline"]);

/**
 * An average hides the finding that matters: made-up customers beside perfect
 * metadata still averaged a B. A critical finding holds the page at a C, and
 * so do five habits of generated design. Three or four hold it at a B, and so
 * does proof that cannot be checked on both counts, numbers and quotes.
 */
function scoreCap(findings: Finding[], facts: Facts): { at: number; why: string } | null {
  // A missing h1 is a serious markup fault, but the page may still say its promise loudly; it costs its points and no more.
  const critical = findings.filter((finding) => finding.severity === "critical" && finding.id !== "h1-missing");
  if (critical.length > 0) return { at: 79, why: `fix the critical ${critical.length === 1 ? "finding" : "findings"} first (${critical.map((finding) => finding.id).join(", ")}).` };
  if (facts.craft.contrastBody && findings.some((finding) => finding.id === "craft-low-contrast")) return { at: 79, why: "running text is too faint to read, and nothing else on the page makes up for that." };
  const habits = findings.filter((finding) => HABITS.has(finding.id)).length;
  if (habits >= 3) return { at: habits >= 5 ? 79 : 89, why: `${habits} habits of generated pages appear together, so the design reads as a default rather than a choice.` };
  if (findings.some((finding) => finding.id === "craft-unsourced-numbers") && findings.some((finding) => finding.id === "craft-unsourced-quotes")) {
    return { at: 89, why: "numbers and quotes nobody can check appear together, which reads as invented proof." };
  }
  // Every other box can be ticked and the page still be the one everybody else was given.
  if (findings.some((finding) => finding.id === "craft-stock-look")) return { at: 89, why: "the colour scheme is a known default. If the brand already owns it, ignore this." };
  return null;
}

/** Only the follow-ups this page's findings call for. */
function nextSteps(grade: Output["grade"], findings: Finding[], ranked: number, cap: ReturnType<typeof scoreCap>): string[] {
  const has = (...ids: string[]) => findings.some((finding) => ids.includes(finding.id));
  const next: string[] = [];
  if (ranked > 0) {
    next.push(`Fix the top ${ranked === 1 ? "priority" : `${Math.min(3, ranked)} priorities`}, then verify_fix with the old and new page to see what cleared`);
  }
  if (cap) next.push(`The score is held at ${cap.at}: ${cap.why}`);
  if (has("craft-card-grids", "craft-icon-cards", "craft-centred", "h2-missing")) next.push("get_layout_patterns for a section order and forms that suit this kind of page");
  if (has("craft-gradients", "craft-headline-accent", "craft-stock-look", "craft-low-contrast")) next.push("pick_colors for a palette with one accent and checked contrast");
  if (has("craft-typefaces")) next.push("pick_fonts for one pair with clear roles");
  if (has("cta-missing", "cta-vague", "craft-placeholder", "h1-missing", "craft-vague-headline")) next.push("optimize_copy for the headline and the main action, from facts the user supplied");
  if (grade === "A") next.push("An A means no known faults were found. It does not mean the page is well designed: nobody has looked at it yet");
  next.push("Screenshot the page at 390px and 1440px and look: this audit reads markup and CSS, not pixels, so it cannot judge whether the design suits the subject");
  return next;
}

const MAX_SHEETS = 6;
/** Above the 500 KB where "HTML document is heavy" starts, so a heavy page gets that finding and not a refusal. */
export const MAX_PAGE_BYTES = 3_000_000;

/** The page's own stylesheets, by the href that links them. One that fails or times out is left out, and the rules that need it are skipped. */
async function loadStylesheets(html: string, pageUrl: string): Promise<Map<string, string>> {
  const $ = cheerio.load(html);
  const hrefs = [...new Set($('link[rel~="stylesheet"][href]').map((_, el) => $(el).attr("href") ?? "").get())].filter((href) => href && !/fonts\.googleapis\.com|use\.typekit\.net/i.test(href)).slice(0, MAX_SHEETS);
  const loaded = await Promise.all(
    hrefs.map(async (href): Promise<[string, string] | null> => {
      try {
        const sheet = await safeFetchHtml(new URL(href, pageUrl).toString(), { allowCss: true, timeoutMs: 4000, maxBytes: 500_000 });
        return /text\/css/i.test(sheet.contentType) ? [href, sheet.html] : null;
      } catch {
        return null;
      }
    }),
  );
  return new Map(loaded.filter((entry): entry is [string, string] => entry !== null));
}

export async function auditPage(input: Input): Promise<Output> {
  let html: string;
  let source: Output["source"];
  let ttfbMs: number | null = null;
  let status: number | null = null;

  if (input.url) {
    try {
      const fetched = await safeFetchHtml(toPageUrl(input.url) ?? input.url, { maxBytes: MAX_PAGE_BYTES });
      html = fetched.html;
      ttfbMs = fetched.ttfbMs;
      status = fetched.status;
      source = {
        type: "url",
        value: fetched.finalUrl,
        status: fetched.status,
        bytes: fetched.bytes,
        ttfb_ms: fetched.ttfbMs,
      };
    } catch (error) {
      if (error instanceof UnsafeUrlError) {
        // Only transient failures are worth another metered call: a timeout or
        // an upstream 429/5xx. Bad input (private IP, http downgrade, a PDF)
        // is permanent, and calling it retryable sends agents into a loop.
        const retryable =
          /^Timed out after /.test(error.message) ||
          /^The page returned HTTP (?:429|5\d\d)\.$/.test(error.message);
        throw new ApiError(400, "audit_fetch_failed", error.message, undefined, retryable);
      }
      throw error;
    }
  } else {
    html = input.html ?? "";
    const bytes = Buffer.byteLength(html, "utf8");
    source = {
      type: "html",
      value: `inline HTML (${(bytes / 1024).toFixed(1)} KB)`,
      status: null,
      bytes,
      ttfb_ms: null,
    };
  }

  const sheets = input.url ? await loadStylesheets(html, source.value) : new Map<string, string>();

  let path = "/";
  try {
    path = input.url ? new URL(source.value.startsWith("http") ? source.value : `https://${source.value}`).pathname : "/";
  } catch {
    path = "/";
  }
  const facts = extractFacts(html, {
    goal: input.goal,
    path,
    fetched: Boolean(input.url),
    sheets,
    ttfbMs,
    status,
    bytes: source.bytes,
  });

  if (facts.wordCount === 0 && facts.h1.length === 0 && facts.images.length === 0) {
    throw new ApiError(400, "audit_empty_document", "No visible content could be parsed from that document.");
  }

  const findings: Finding[] = [];
  const passed: string[] = [];

  const page = detectPageKind(facts, input.kind);
  const skipped: { id: string; title: string; why: string }[] = [];

  for (const rule of RULES) {
    if (rule.notFor?.kinds.includes(page.kind)) {
      skipped.push({ id: rule.id, title: rule.title, why: rule.notFor.why });
      continue;
    }
    const evidence = rule.test(facts);
    const impact = rule.impactOf?.(facts) ?? rule.impact;
    const unread = rule.unread?.(facts);
    if (evidence && rule.absence) {
      skipped.push({ id: rule.id, title: rule.title, why: `Not a fault, and not scored. ${rule.fix}` });
    } else if (evidence) {
      findings.push({
        id: rule.id,
        category: rule.category,
        severity: severityFor(impact),
        title: rule.title,
        evidence,
        fix: rule.fix,
        impact,
        effort: rule.effort,
      });
    } else if (rule.css && facts.craft.cssUnread) {
      skipped.push({ id: rule.id, title: rule.title, why: input.url ? "It needs an external stylesheet that could not be loaded. Send html with the CSS in a <style> block to check it." : "Its CSS is in an external stylesheet, which this audit does not load for pasted HTML. Audit the URL, or put the CSS in a <style> block." });
    } else if (unread) {
      skipped.push({ id: rule.id, title: rule.title, why: unread });
    } else {
      passed.push(rule.ok);
    }
  }

  findings.sort((a, b) => b.impact - a.impact || a.effort - b.effort || (a.id < b.id ? -1 : 1));

  const scores = {
    overall: 0,
    hierarchy: categoryScore(findings, "hierarchy"),
    cta: categoryScore(findings, "cta"),
    trust: categoryScore(findings, "trust"),
    clarity: categoryScore(findings, "clarity"),
    mobile: categoryScore(findings, "mobile"),
    speed: categoryScore(findings, "speed"),
  };
  const weighted = (Object.keys(CATEGORY_WEIGHTS) as Category[]).reduce(
    (sum, category) => sum + scores[category] * CATEGORY_WEIGHTS[category],
    0,
  );
  const cap = scoreCap(findings, facts);
  scores.overall = Math.max(0, Math.min(cap?.at ?? 100, Math.round(weighted)));

  const priorities = [...findings]
    .sort((a, b) => b.impact * 2.2 - b.effort - (a.impact * 2.2 - a.effort))
    .slice(0, 5)
    .map((finding, index) => ({
      rank: index + 1,
      finding_id: finding.id,
      why: `${finding.impact}/5 impact for ${finding.effort}/5 effort; ${finding.category} is ${Math.round(
        (CATEGORY_WEIGHTS[finding.category] ?? 0) * 100,
      )}% of the score.`,
    }));

  const quickWins = findings
    .filter((finding) => finding.effort <= 2 && finding.impact >= 3)
    .slice(0, 4)
    .map((finding) => finding.fix);

  const stats: Record<string, number> = {
    words: facts.wordCount,
    h1: facts.h1.length,
    h2: facts.h2.length,
    images: facts.images.length,
    ctas: facts.ctas.length,
    forms: facts.forms,
    links: facts.links,
    scripts: facts.scripts,
    stylesheets: facts.stylesheets,
    craft_findings: findings.filter((finding) => finding.id.startsWith("craft-")).length,
    html_kb: Math.round((facts.bytes / 1024) * 10) / 10,
  };

  return {
    source,
    discovery: facts.discovery,
    scores,
    grade: gradeFor(scores.overall),
    findings,
    priorities,
    quick_wins: quickWins,
    passed: passed.slice(-12),
    stats,
    page: { kind: page.kind, detected_from: page.from, skipped },
    next: nextSteps(gradeFor(scores.overall), findings, priorities.length, cap && weighted > cap.at ? cap : null),
  };
}
