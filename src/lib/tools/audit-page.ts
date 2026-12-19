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
 * 34 rules over parsed HTML: hierarchy, CTA placement and wording, trust signals,
 * clarity, mobile readiness and page weight. No LLM, so it is fast, cheap,
 * reproducible, and safe to run unlimited at the Builder tier.
 *
 * It is honest about its limits: it does not render the page, so it cannot measure
 * real colour contrast or layout shift — it flags the markup that causes them.
 */

const CTA_PATTERN =
  /\b(get started|start free|start now|sign up|signup|try (it )?free|try now|book (a )?(demo|call)|buy now|add to cart|subscribe|join (the )?waitlist|request access|download|talk to|contact (us|sales)|get access|get (my|your) |shop now|claim|install|create account|see pricing|view pricing|start building|get a demo)\b/i;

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
  /\b(\d[\d,.]*\s*(\+|k|m)?\s*(customers|users|teams|companies|developers|businesses|reviews|ratings|stars|subscribers|members))\b/i;

const TESTIMONIAL_PATTERN = /\b(testimonial|review|customers? say|case study|trusted by|rating|stars|what .* say)\b/i;

type PageKind = (typeof AUDIT_PAGE_KINDS)[number];

interface Facts {
  discovery: ReturnType<typeof auditDiscovery>;
  goal: string;
  path: string;
  articleMarkup: boolean;
  codeBlocks: number;
  passwordInput: boolean;
  title: string;
  metaDescription: string;
  lang: string;
  h1: string[];
  h2: string[];
  h3: string[];
  images: { hasAlt: boolean; hasDimensions: boolean; lazy: boolean }[];
  ctas: { text: string; vague: boolean }[];
  links: number;
  firstCtaOffset: number | null;
  forms: number;
  maxFormFields: number;
  viewport: string;
  canonical: boolean;
  ogTags: number;
  inlineStyles: number;
  fixedWidths: string[];
  smallFonts: number;
  stylesheets: number;
  scripts: number;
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
  ttfbMs: number | null;
  status: number | null;
}

/** Findings whose evidence only exists for a fetched URL; `verify_fix` excludes them. */
const SLOW_TTFB_RULE_ID = "slow-ttfb";
export const URL_ONLY_FINDING_IDS: ReadonlySet<string> = new Set([SLOW_TTFB_RULE_ID]);

interface Rule {
  id: string;
  category: Category;
  /** Page kinds this check does not apply to, and why; the reason is returned in page.skipped. */
  notFor?: { kinds: PageKind[]; why: string };
  title: string;
  fix: string;
  impact: number;
  effort: number;
  test: (facts: Facts) => string | null;
}

function textOf($: cheerio.CheerioAPI): string {
  return $("body")
    .clone()
    .find("script,style,noscript,svg,template")
    .remove()
    .end()
    .text()
    .replace(/\s+/g, " ")
    .trim();
}

function extractFacts(html: string, meta: { goal: string; path: string; ttfbMs: number | null; status: number | null; bytes: number }): Facts {
  const $ = cheerio.load(html);

  const title = ($("title").first().text() || $('meta[property="og:title"]').attr("content") || "").trim();
  const metaDescription = (
    $('meta[name="description"]').attr("content") ||
    $('meta[property="og:description"]').attr("content") ||
    ""
  ).trim();

  const h1 = $("h1")
    .map((_, el) => $(el).text().replace(/\s+/g, " ").trim())
    .get()
    .filter(Boolean);
  const h2 = $("h2").map((_, el) => $(el).text().trim()).get().filter(Boolean);
  const h3 = $("h3").map((_, el) => $(el).text().trim()).get().filter(Boolean);

  const images = $("img")
    .map((_, el) => {
      const node = $(el);
      const style = node.attr("style") ?? "";
      const width = node.attr("width") ?? (/(?:^|;)\s*width\s*:\s*[^;]+/i.test(style) ? "style" : undefined);
      const height = node.attr("height") ?? (/(?:^|;)\s*height\s*:\s*[^;]+/i.test(style) ? "style" : undefined);
      return {
        hasAlt: node.attr("alt") !== undefined && (node.attr("alt") ?? "").trim().length > 0,
        hasDimensions: Boolean(width && height),
        lazy: (node.attr("loading") ?? "").toLowerCase() === "lazy",
      };
    })
    .get();

  const ctas: { text: string; vague: boolean }[] = [];
  $("a, button, input[type=submit], input[type=button], [role=button]").each((_, el) => {
    const node = $(el);
    const text = (node.text() || node.attr("value") || node.attr("aria-label") || "").replace(/\s+/g, " ").trim();
    if (!text) return;
    if (CTA_PATTERN.test(text) || node.is("button, input[type=submit], input[type=button]")) {
      ctas.push({ text, vague: VAGUE_CTA.has(text.toLowerCase()) });
    }
  });

  const bodyText = textOf($);
  const links = $("a[href]").length;
  const firstCta = ctas[0];
  const firstCtaOffset =
    firstCta && bodyText.length > 0 ? Math.max(0, bodyText.toLowerCase().indexOf(firstCta.text.toLowerCase())) / bodyText.length : null;

  const forms = $("form").length;
  let maxFormFields = 0;
  $("form").each((_, el) => {
    // Fields hidden from people (spam honeypots, hidden or aria-hidden controls)
    // are not part of what a visitor fills in.
    const count = $(el)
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
  const testimonial = TESTIMONIAL_PATTERN.test(lowerText);
  const riskReducer = /\b(no card|no credit card|free|cancel anytime|refund|money.?back|guarantee|trial)\b/i.test(lowerText);
  const contactLink = $('a[href^="mailto"], a[href^="tel"]').length > 0 || lowerText.includes("contact");
  const iconLinksWithoutLabel = $("a")
    .filter((_, el) => {
      const node = $(el);
      const hasText = node.text().trim().length > 0;
      const hasLabel = Boolean(node.attr("aria-label") || node.attr("title"));
      const hasIcon = node.find("svg, img").length > 0;
      return !hasText && !hasLabel && hasIcon;
    })
    .length;

  return {
    discovery: auditDiscovery($),
    goal: meta.goal,
    path: meta.path,
    articleMarkup:
      $("article").length > 0 ||
      $('meta[property="og:type"]').attr("content") === "article" ||
      /"@type"\s*:\s*"(BlogPosting|Article|NewsArticle|TechArticle)"/.test($('script[type="application/ld+json"]').text()),
    codeBlocks: $("pre").length,
    passwordInput: $('input[type="password"]').length > 0,
    title,
    metaDescription,
    lang: $("html").attr("lang") ?? "",
    h1,
    h2,
    h3,
    images,
    ctas,
    links,
    firstCtaOffset,
    forms,
    maxFormFields,
    viewport,
    canonical: $('link[rel="canonical"]').length > 0,
    ogTags: $('meta[property^="og:"]').length,
    inlineStyles,
    fixedWidths,
    smallFonts,
    stylesheets: $('link[rel="stylesheet"]').length,
    scripts: $("script").length,
    text: bodyText,
    wordCount: words(bodyText),
    bytes: meta.bytes,
    hasFooter: $("footer").length > 0,
    hasNav: $("nav, header").length > 0,
    trustSignals,
    socialProof,
    testimonial,
    riskReducer,
    contactLink,
    iconLinksWithoutLabel,
    ttfbMs: meta.ttfbMs,
    status: meta.status,
  };
}

const RULES: Rule[] = [
  {
    id: "h1-missing",
    category: "hierarchy",
    title: "No H1",
    fix: "Add one H1 that states the page's single promise, and nothing else.",
    impact: 5,
    effort: 1,
    test: (f) => (f.h1.length === 0 ? "The document contains no <h1> element." : null),
  },
  {
    id: "h1-multiple",
    category: "hierarchy",
    title: "Multiple H1s compete",
    fix: "Keep one H1; demote the others to H2 so the outline has a single top.",
    impact: 3,
    effort: 1,
    test: (f) => (f.h1.length > 1 ? `Found ${f.h1.length} H1s: ${f.h1.slice(0, 3).map((t) => `"${t}"`).join(", ")}.` : null),
  },
  {
    id: "h2-missing",
    category: "hierarchy",
    title: "No section structure",
    fix: "Break the page into H2 sections, one per idea, so it can be scanned in ten seconds.",
    impact: 3,
    effort: 2,
    test: (f) => (f.h2.length === 0 && f.wordCount > 150 ? `${f.wordCount} words with no <h2> sections.` : null),
  },
  {
    id: "heading-skip",
    category: "hierarchy",
    title: "Heading levels skip",
    fix: "Insert H2 headings before any H3 so the outline never jumps a level.",
    impact: 2,
    effort: 2,
    test: (f) => (f.h3.length > 0 && f.h2.length === 0 ? `${f.h3.length} H3s with no H2 above them.` : null),
  },
  {
    id: "image-alt-missing",
    category: "hierarchy",
    title: "Images missing alt text",
    fix: "Write descriptive alt text for content images and alt=\"\" for decoration.",
    impact: 3,
    effort: 1,
    test: (f) => {
      const missing = f.images.filter((image) => !image.hasAlt).length;
      return missing > 0 ? `${missing} of ${f.images.length} images have no alt text.` : null;
    },
  },
  {
    id: "cta-missing",
    notFor: { kinds: ["docs", "app"], why: "A docs page or app screen is not selling anything." },
    category: "cta",
    title: "No identifiable call to action",
    fix: "Add one primary CTA with an outcome-led label, repeated in the hero and at the end.",
    impact: 5,
    effort: 2,
    test: (f) => (f.ctas.length === 0 ? "No link, button or submit input matches a CTA pattern." : null),
  },
  {
    id: "cta-below-fold",
    notFor: { kinds: ["article", "docs", "app"], why: "Readers come for the content; the next step belongs after it, not beside the H1." },
    category: "cta",
    title: "First CTA is buried",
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
    fix: "Name the action and the value: 'Start free', 'Get the audit', 'Book a 15-min demo'.",
    impact: 3,
    effort: 1,
    test: (f) => {
      const vague = f.ctas.filter((cta) => cta.vague);
      return vague.length > 0 ? `Vague labels: ${vague.slice(0, 4).map((c) => `"${c.text}"`).join(", ")}.` : null;
    },
  },
  {
    id: "cta-too-many",
    notFor: { kinds: ["docs", "app"], why: "Docs and app screens are made of actions and links by design." },
    category: "cta",
    title: "Too many competing actions",
    fix: "Reduce to one primary action per screen; make secondary actions text links.",
    impact: 2,
    effort: 2,
    test: (f) => (f.ctas.length > 6 ? `${f.ctas.length} CTA-like elements on one page.` : null),
  },
  {
    id: "form-missing",
    notFor: { kinds: ["article", "docs", "app"], why: "Only a landing page needs a signup form." },
    category: "cta",
    title: "No conversion form",
    fix: "Add an inline email capture or signup form above the fold; one field is enough to start.",
    impact: 4,
    effort: 3,
    test: (f) => (["signup", "waitlist"].includes(f.goal) && f.forms === 0 ? `Goal is ${f.goal} but the page has no form.` : null),
  },
  {
    id: "form-too-long",
    category: "cta",
    title: "Form asks for too much",
    fix: "Cut to email only (or email + password). Ask for everything else after the account exists.",
    impact: 3,
    effort: 1,
    test: (f) => (f.maxFormFields > 4 ? `The longest form has ${f.maxFormFields} fields.` : null),
  },
  {
    id: "risk-reducer-missing",
    notFor: { kinds: ["article", "docs", "app"], why: "No purchase decision is being made on this page." },
    category: "cta",
    title: "No risk reducer near the action",
    fix: "Add 'no card', 'free forever', 'cancel anytime' or a refund line directly under the CTA.",
    impact: 2,
    effort: 1,
    test: (f) => (!f.riskReducer ? "No risk-reducing language found anywhere on the page." : null),
  },
  {
    id: "trust-none",
    notFor: { kinds: ["article", "docs", "app"], why: "Customer proof belongs on landing and pricing pages, not here." },
    category: "trust",
    title: "No trust signals",
    fix: "Add one concrete proof element: customer logos, a number, a named testimonial, or a security badge.",
    impact: 5,
    effort: 2,
    test: (f) =>
      f.trustSignals.length === 0 && !f.socialProof
        ? "No testimonials, customer counts, badges, guarantees or policy links detected."
        : null,
  },
  {
    id: "social-proof-missing",
    notFor: { kinds: ["article", "docs", "app"], why: "Customer counts belong on landing and pricing pages, not here." },
    category: "trust",
    title: "No quantifiable proof",
    fix: "State one real number with units and a date: '12,400 pages audited in November'.",
    impact: 3,
    effort: 3,
    test: (f) => (!f.socialProof ? "No 'X customers/users/teams' style proof found." : null),
  },
  {
    id: "testimonials-missing",
    notFor: { kinds: ["article", "docs", "app"], why: "Testimonials belong on landing and pricing pages, not here." },
    category: "trust",
    title: "No customer voice",
    fix: "Add one testimonial with a full name, role, company and a specific result.",
    impact: 3,
    effort: 3,
    test: (f) => (!f.testimonial ? "No testimonial, review or 'trusted by' section detected." : null),
  },
  {
    id: "footer-missing",
    category: "trust",
    title: "No footer or legal links",
    fix: "Add a footer with privacy, terms and a contact path — it is a trust signal, not a formality.",
    impact: 2,
    effort: 1,
    test: (f) => (!f.hasFooter ? "No <footer> element found." : null),
  },
  {
    id: "contact-missing",
    notFor: { kinds: ["app"], why: "The app's own help menu covers this." },
    category: "trust",
    title: "No way to reach a human",
    fix: "Add a contact link (mailto or /contact) in the header or footer.",
    impact: 2,
    effort: 1,
    test: (f) => (!f.contactLink ? "No mailto:, tel: or contact link detected." : null),
  },
  {
    id: "title-missing",
    category: "clarity",
    title: "Missing page title",
    fix: "Write a <title> that states the outcome and the brand: 'Design intelligence for AI agents — Tact'.",
    impact: 4,
    effort: 1,
    test: (f) => (!f.title ? "No <title> or og:title found." : null),
  },
  {
    id: "title-length",
    category: "clarity",
    title: "Title length is off",
    fix: "Keep the title between 30 and 65 characters so it is not truncated in search results.",
    impact: 2,
    effort: 1,
    test: (f) =>
      f.title && (f.title.length < 30 || f.title.length > 65) ? `Title is ${f.title.length} characters: "${f.title}".` : null,
  },
  {
    id: "meta-description",
    category: "clarity",
    title: "Meta description missing or weak",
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
    fix: "Explain the offer in at least 150 words: who it is for, what changes, and what it costs.",
    impact: 3,
    effort: 3,
    test: (f) => (f.wordCount < 120 ? `Only ${f.wordCount} words of visible copy.` : null),
  },
  {
    id: "lang-missing",
    category: "clarity",
    title: "No language attribute",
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
    fix: "Add rel=canonical and OG/Twitter tags so shares and duplicates resolve correctly.",
    impact: 1,
    effort: 1,
    test: (f) => (!f.canonical && f.ogTags < 2 ? `canonical: ${f.canonical}, og tags: ${f.ogTags}.` : null),
  },
  {
    id: "viewport-missing",
    category: "mobile",
    title: "Not mobile-ready",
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
    fix: "Keep body text at 16px minimum and labels at 12px minimum.",
    impact: 3,
    effort: 2,
    test: (f) => (f.smallFonts > 0 ? `${f.smallFonts} element(s) set font-size below 12px inline.` : null),
  },
  {
    id: "icon-link-no-label",
    category: "mobile",
    title: "Icon-only links without labels",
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
    fix: "Move markup into components, trim inline data and paginate long lists.",
    impact: 3,
    effort: 2,
    test: (f) => (f.bytes > 500_000 ? `HTML is ${Math.round(f.bytes / 1024)}KB.` : null),
  },
  {
    id: "scripts-heavy",
    category: "speed",
    title: "Many script tags",
    fix: "Bundle and defer third-party scripts; audit tag manager containers.",
    impact: 3,
    effort: 2,
    test: (f) => (f.scripts > 15 ? `${f.scripts} <script> tags in the document.` : null),
  },
  {
    id: "stylesheets-many",
    category: "speed",
    title: "Many stylesheets",
    fix: "Consolidate CSS into one file and inline critical styles.",
    impact: 2,
    effort: 1,
    test: (f) => (f.stylesheets > 5 ? `${f.stylesheets} stylesheet links.` : null),
  },
  {
    id: "images-no-dimensions",
    category: "speed",
    title: "Images without dimensions cause layout shift",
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
    fix: 'Add loading="lazy" to every image below the first screen.',
    impact: 2,
    effort: 1,
    test: (f) => {
      const lazy = f.images.filter((image) => image.lazy).length;
      return f.images.length > 3 && lazy === 0 ? `${f.images.length} images, none lazy-loaded.` : null;
    },
  },
  {
    id: SLOW_TTFB_RULE_ID,
    category: "speed",
    title: "Slow server response",
    fix: "Cache the HTML at the edge and cut blocking database work from the request path.",
    impact: 4,
    effort: 2,
    test: (f) => (f.ttfbMs !== null && f.ttfbMs > 800 ? `Time to first byte was ${f.ttfbMs}ms.` : null),
  },
  {
    id: "inline-styles",
    category: "speed",
    title: "Heavy inline styling",
    fix: "Move repeated inline styles into utility classes or CSS variables.",
    impact: 1,
    effort: 3,
    test: (f) => (f.inlineStyles > 25 ? `${f.inlineStyles} elements carry inline styles.` : null),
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
  if (facts.articleMarkup && facts.wordCount >= 300) return { kind: "article", from: "article markup" };
  if (facts.codeBlocks >= 3 && facts.ctas.length <= 2) return { kind: "docs", from: `${facts.codeBlocks} code blocks` };
  if (facts.goal === "read") return { kind: "article", from: 'goal "read"' };
  return { kind: "landing", from: "no article, docs or app signals" };
}

function gradeFor(score: number): Output["grade"] {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  return "F";
}

export async function auditPage(input: Input): Promise<Output> {
  let html: string;
  let source: Output["source"];
  let ttfbMs: number | null = null;
  let status: number | null = null;

  if (input.url) {
    try {
      const fetched = await safeFetchHtml(toPageUrl(input.url) ?? input.url);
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

  let path = "/";
  try {
    path = input.url ? new URL(source.value.startsWith("http") ? source.value : `https://${source.value}`).pathname : "/";
  } catch {
    path = "/";
  }
  const facts = extractFacts(html, {
    goal: input.goal,
    path,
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
    if (evidence) {
      findings.push({
        id: rule.id,
        category: rule.category,
        severity: severityFor(rule.impact),
        title: rule.title,
        evidence,
        fix: rule.fix,
        impact: rule.impact,
        effort: rule.effort,
      });
    } else {
      passed.push(rule.title);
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
  scores.overall = Math.max(0, Math.min(100, Math.round(weighted)));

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
    passed: passed.slice(0, 12),
    stats,
    page: { kind: page.kind, detected_from: page.from, skipped },
    next: [
      "Fix the top three priorities, then verify_fix with the old and new page to prove the score moved",
      "optimize_copy for the hero headline and primary CTA labels",
      "get_layout_patterns to compare the page against the proven section order",
      "pick_colors to verify brand contrast once the palette is applied",
    ],
  };
}
