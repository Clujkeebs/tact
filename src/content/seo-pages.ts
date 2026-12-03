import type { ToolName } from "@/lib/tools";

/**
 * Search landing pages. These target the three highest-intent tool queries and
 * exist to explain one capability in depth, link into the blog and docs, and
 * give an agent a page it can cite. Metadata for each lives here so the SEO test
 * can prove titles, descriptions and paths are unique.
 */

export interface SeoSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  links?: { text: string; href: string }[];
}

export interface SeoPage {
  /** Also the URL path, e.g. "font-pairing-generator" → /font-pairing-generator. */
  slug: string;
  label: string;
  title: string;
  description: string;
  h1: string;
  eyebrow: string;
  intro: string;
  tool: ToolName;
  output: { title: string; bullets: string[] };
  example: { title: string; code: string };
  sections: SeoSection[];
  faqs: { q: string; a: string }[];
  relatedPosts: string[];
  relatedPages: string[];
  keywords: string[];
}

export const SEO_PAGES: SeoPage[] = [
  {
    slug: "font-pairing-generator",
    label: "Font pairing generator",
    title: "Font pairing generator for AI-built pages",
    description:
      "Generate Google Fonts pairings with a complete type scale, CSS variables and a Tailwind config. Deterministic, accessible and ready for your coding agent.",
    h1: "Font pairing generator for pages your agent ships",
    eyebrow: "Free generator · pick_fonts",
    intro:
      "Describe the vibe and the industry. Get ranked Google Fonts pairings with a full type scale, copy-ready CSS variables and a Tailwind config — the same answer every time, so your agent stops inventing a new type system on every run.",
    tool: "pick_fonts",
    output: {
      title: "What one call returns",
      bullets: [
        "Heading and body families, each with a CSS stack and a Google Fonts URL",
        "A complete scale from display to caption, with size, line height and weight",
        "Semantic CSS variables for headings, body and code",
        "A Tailwind fontFamily block you can paste into the config",
        "A one-paragraph rationale for why the pairing works",
        "Two or three ranked pairs, so the agent can choose without a menu",
      ],
    },
    example: {
      title: "POST /api/v1/pick_fonts · trimmed response",
      code: `{
  "pairs": [{
    "heading": {
      "family": "Space Grotesk",
      "category": "geometric sans",
      "google_fonts_url": "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&display=swap"
    },
    "body": { "family": "Inter", "category": "neutral sans" },
    "scale": [
      { "name": "display", "size": "3.75rem", "line_height": "1.05", "weight": 600 },
      { "name": "h2", "size": "2rem", "line_height": "1.15", "weight": 600 },
      { "name": "body", "size": "1.0625rem", "line_height": "1.65", "weight": 400 }
    ],
    "css_vars": {
      "--font-heading": "Space Grotesk, ui-sans-serif, sans-serif",
      "--font-body": "Inter, ui-sans-serif, sans-serif"
    },
    "rationale": "A quirky terminal display earns attention; Inter disappears in UI copy."
  }]
}`,
    },
    sections: [
      {
        heading: "Pairing is a hierarchy decision, not a font shopping list",
        paragraphs: [
          "A pairing works when the two families have different jobs. The heading face carries personality and needs enough contrast in category or width to be recognizable at a glance. The body face carries reading and should be almost invisible. Two expressive faces compete; two neutral faces disappear.",
          "The generator scores pairs against the brief rather than returning a popularity list. Vibe words map to category and width; the industry and use case filter out pairings that would read wrong — a display face with strong retail energy is a poor fit for an infrastructure dashboard, however attractive the specimen.",
        ],
        bullets: [
          "Display plus neutral body is the safest high-contrast structure.",
          "Two sans families need a real width or weight difference to read as a pairing.",
          "Serif body faces work when the page is editorial and the line length is controlled.",
        ],
      },
      {
        heading: "What “complete type scale” means here",
        paragraphs: [
          "Most font tools stop at two family names. That leaves the agent to invent sizes, line heights and weights — which is where pages start to look assembled rather than designed. The response includes the scale, so the same numbers appear in the CSS, the Tailwind config and the docs.",
          "The display step is fluid by default: a clamp that holds at mobile and opens up on desktop. Body sizes stay in rem so browser zoom behaves. The scale is deliberately short; six or seven steps cover a landing page without inviting a new size for every section.",
        ],
      },
      {
        heading: "Accessibility is a size and contrast problem too",
        paragraphs: [
          "The font tool does not claim a typeface is accessible. It sets body copy at a readable size with a generous line height and avoids ultra-light weights for text. Contrast belongs to the colour tool, which measures every text pair against WCAG 2.2 AA and nudges the palette until it passes.",
          "Use the two together: fonts for rhythm and hierarchy, colour for measured contrast. The palette generator returns a measured ratio for every text pair, and the audit checks heading structure once the page is built.",
        ],
        links: [
          { text: "Accessible colour palette generator", href: "/color-palette-generator" },
          { text: "Landing page audit", href: "/landing-page-audit" },
        ],
        bullets: [
          "Body text at 17px with a 1.65 line height is the default, not an accident.",
          "Heading weights stay at 600 or above for dark backgrounds.",
          "Code uses a dedicated mono family rather than the body face.",
        ],
      },
      {
        heading: "How to call it from an agent",
        paragraphs: [
          "Over MCP, the tool is pick_fonts and takes the same fields as the REST endpoint. Add the server once with the endpoint in the MCP setup section of the docs, and the agent can call it without a per-project integration.",
          "Over REST, POST to /api/v1/pick_fonts with a bearer key. The example above is the response body, not a mock. Every call returns the same schema, and deterministic output is cached for 30 days — a repeat brief costs no quota.",
        ],
        links: [{ text: "Accessible colour palette generator", href: "/color-palette-generator" }],
      },
      {
        heading: "When to exclude a family",
        paragraphs: [
          "Brand guidelines and performance budgets are real constraints. Pass the families or pair ids you cannot use in `exclude`, and the generator ranks around them. Fewer than three web fonts on a page is a good default; two families plus a mono is usually enough.",
        ],
      },
    ],
    faqs: [
      {
        q: "Are the fonts free to use?",
        a: "Every pair is drawn from Google Fonts, which are free for commercial use under their respective licences. The response includes the Google Fonts URL so you can self-host or link the stylesheet.",
      },
      {
        q: "How many pairs does one call return?",
        a: "Up to three, ranked. The cap is intentional: agents choose better between two options than five, and the response includes a recommendation.",
      },
      {
        q: "Does it include a type scale and Tailwind config?",
        a: "Yes. Every pair ships with a full scale (size, line height, weight), CSS variables and a Tailwind fontFamily block, so there is nothing to invent between the decision and the markup.",
      },
      {
        q: "Can I exclude fonts I already use?",
        a: "Yes. Pass family names or pair ids in exclude. The tool ranks around them and explains the remaining recommendation.",
      },
      {
        q: "Is the output deterministic?",
        a: "The ranking and tokens are deterministic for the same input, which is why the response can be cached for 30 days. Repeat calls return the same pairing and never consume quota.",
      },
    ],
    relatedPosts: ["mcp-design-sequence", "hero-copy-brief"],
    relatedPages: ["color-palette-generator", "landing-page-audit"],
    keywords: ["font pairing generator", "google fonts pairing", "font pair generator for websites", "AI design API"],
  },
  {
    slug: "color-palette-generator",
    label: "Colour palette generator",
    title: "Accessible colour palette generator (WCAG 2.2)",
    description:
      "Generate a semantic colour palette with every text pair measured against WCAG 2.2 AA. CSS variables and Tailwind tokens included, with no contrast guesswork.",
    h1: "An accessible colour palette generator, not a swatch machine",
    eyebrow: "Free generator · pick_colors",
    intro:
      "Give it a mood, an industry and a scheme. It returns semantic roles, every text pair measured, and tokens your agent can apply immediately. If a pair fails WCAG 2.2 AA, the tool nudges it and tells you what moved.",
    tool: "pick_colors",
    output: {
      title: "What one call returns",
      bullets: [
        "Semantic roles: background, surface, elevated, accent, text, muted, border, success, warning, danger",
        "Measured contrast for each text pair, with the WCAG ratio and pass level",
        "A wcag block that says whether anything was adjusted and the worst ratio",
        "CSS variables and a Tailwind colour config",
        "A rationale tied to the requested mood and industry",
      ],
    },
    example: {
      title: "POST /api/v1/pick_colors · trimmed response",
      code: `{
  "palettes": [{
    "name": "Signal Lime",
    "scheme": "dark",
    "roles": {
      "background": "#0A0B0C",
      "surface": "#111315",
      "accent": "#D8F45C",
      "accentText": "#0A0B0C",
      "text": "#F3F4EF",
      "textMuted": "#A6ABA2"
    },
    "contrast": [
      { "pair": "text on background", "ratio": 16.9, "level": "AAA" },
      { "pair": "accentText on accent", "ratio": 15.8, "level": "AAA" }
    ],
    "wcag": { "aa_text": true, "worst_ratio": 6.2, "adjusted": false }
  }]
}`,
    },
    sections: [
      {
        heading: "Roles beat hex codes",
        paragraphs: [
          "A palette of ten pretty hex values does not tell an agent what to do with them. A role does: background is the page, surface is a card, elevated is a raised card, accent is the action, textMuted is secondary copy. The agent can apply the tokens without taste, because the decision is already encoded.",
          "The role names are stable across every palette, so a component written against one output works with the next. That is what makes the output cacheable and the design system portable.",
        ],
      },
      {
        heading: "Contrast is measured, not asserted",
        paragraphs: [
          "Every text-on-background pair is computed with the WCAG relative luminance formula. If the requested mood produces a pair below 4.5:1 for body text (or 3:1 for large text), the tool adjusts lightness until it passes and reports the adjustment in the wcag block.",
          "This matters most for accents. Lime, amber and cyan are easy to make beautiful and hard to make readable. The palette keeps the brand energy and moves the text colour, not the other way round.",
        ],
        bullets: [
          "Body text target: 4.5:1 or better.",
          "Large text and UI borders: 3:1 or better.",
          "The worst ratio is returned so you can see the margin, not just a pass.",
        ],
      },
      {
        heading: "Start from an existing brand colour",
        paragraphs: [
          "Pass `base_color` with a hex value and the derived palette comes back first. The accent stays recognizably yours; surfaces, text and states are generated around it. This is the difference between a generator and a redesign.",
        ],
      },
      {
        heading: "Dark and light are different problems",
        paragraphs: [
          "A dark palette is not an inverted light palette. Elevation reads through lighter surfaces, borders need to be quieter, and accent text usually flips to the background colour. Request the scheme explicitly and the roles are built for it.",
          "If the product needs both, generate both and keep the same role names. The CSS variable layer is the switch point, not the component.",
        ],
      },
      {
        heading: "One call, then the fonts",
        paragraphs: [
          "Colour and type are a single decision in practice. Run pick_fonts first so the scale is known, then pick_colors, then apply both token sets. The font pairing generator returns the scale, CSS variables and Tailwind config that sit beside these colour tokens.",
        ],
        links: [
          { text: "Font pairing generator", href: "/font-pairing-generator" },
          { text: "Landing page audit", href: "/landing-page-audit" },
        ],
      },
    ],
    faqs: [
      {
        q: "Does it check WCAG contrast automatically?",
        a: "Yes. Every text pair is measured against WCAG 2.2 AA. If a pair fails, the tool adjusts it and reports what changed and the worst remaining ratio.",
      },
      {
        q: "Can I derive a palette from my brand colour?",
        a: "Pass base_color with a hex value. The derived palette is returned first, with accent and accentText built around your colour.",
      },
      {
        q: "Does it support dark and light schemes?",
        a: "Both, requested with the scheme field. Roles are consistent across schemes, so swapping a CSS variable is enough to switch themes.",
      },
      {
        q: "What formats are included?",
        a: "Semantic hex roles, CSS custom properties and a Tailwind colour config. There is no separate export step.",
      },
      {
        q: "Is a generated palette unique to me?",
        a: "No, and that is deliberate. The dataset is curated and the output is deterministic, so the same brief returns the same accessible palette. Pass base_color or a distinctive mood and industry to get a less common result.",
      },
    ],
    relatedPosts: ["mcp-design-sequence", "hero-copy-brief"],
    relatedPages: ["font-pairing-generator", "landing-page-audit"],
    keywords: ["accessible color palette generator", "WCAG color palette", "color palette API", "contrast checker palette"],
  },
  {
    slug: "landing-page-audit",
    label: "Landing page audit",
    title: "Landing page audit: 34 conversion checks",
    description:
      "Audit a landing page for hierarchy, CTA, trust, clarity, mobile and speed. 34 deterministic checks, a 0–100 score and fixes ordered by impact over effort.",
    h1: "Landing page audit with 34 measurable checks",
    eyebrow: "Free audit · audit_page",
    intro:
      "Paste HTML or a public URL. Get a 0–100 conversion score across six categories, the evidence behind every finding, and a prioritized list of fixes. No model call, no guesswork — the same page scores the same every time.",
    tool: "audit_page",
    output: {
      title: "What one call returns",
      bullets: [
        "An overall score from 0 to 100 and a per-category breakdown",
        "34 checks across hierarchy, CTA, trust, clarity, mobile and speed",
        "Pass, warn or fail for each check, with the evidence found in the markup",
        "Prioritized fixes sorted by impact divided by effort",
        "A short summary written to be quoted to the person who owns the page",
      ],
    },
    example: {
      title: "POST /api/v1/audit_page · trimmed response",
      code: `{
  "score": { "overall": 71, "hierarchy": 80, "cta": 65, "trust": 55, "clarity": 78, "mobile": 75, "speed": 70 },
  "checks": [
    { "id": "single-h1", "status": "pass", "evidence": "1 <h1>" },
    { "id": "cta-above-fold", "status": "pass", "evidence": "primary CTA at 612px" },
    { "id": "proof-near-claim", "status": "fail", "evidence": "no proof in the first 2 sections" }
  ],
  "fixes": [
    { "priority": 1, "title": "Add a proof point under the hero", "impact": "high", "effort": "low" },
    { "priority": 2, "title": "Give the primary CTA one job", "impact": "high", "effort": "medium" }
  ],
  "summary": "The page is clear but asks for trust before it earns it."
}`,
    },
    sections: [
      {
        heading: "What the audit actually measures",
        paragraphs: [
          "The checks are structural and deterministic: one H1, a logical heading order, a primary CTA that is visible and specific, proof close to the claim, form labels, image alt text, meta description length, viewport tag, render-blocking resources and more. Each check returns evidence, so a finding can be argued with rather than taken on faith.",
          "It does not pretend to measure visual polish, layout shift or real-world speed. Those need a renderer and field data. The audit is the part that can be checked from markup, which makes it fast and reproducible.",
        ],
        bullets: [
          "Hierarchy: one H1, ordered headings, scannable section structure.",
          "CTA: presence, position, specificity, competing actions.",
          "Trust: proof, testimonials, security and policy signals.",
          "Clarity: value proposition, jargon, meta description.",
          "Mobile: viewport, tap-target hints, responsive media.",
          "Speed: page weight signals and render-blocking assets.",
        ],
      },
      {
        heading: "URL or HTML — and what happens to your page",
        paragraphs: [
          "Pass a public URL and the server fetches it with SSRF protection: private, loopback and link-local addresses are refused, redirects are re-checked, the body is capped at 600KB and the request times out at eight seconds. Pass HTML directly when the page is not public yet.",
          "The audit parses markup. It does not render JavaScript, so a client-rendered page should be sent as HTML after render, or audited at a URL that server-renders.",
        ],
      },
      {
        heading: "How to use the score",
        paragraphs: [
          "A score is a baseline, not a grade. Run it before launch, fix the first three items, and run it again. The delta is what you report. Chasing 100 is a waste of time; the last ten points are usually checks that do not apply to your page type.",
          "The fixes are ordered by impact over effort on purpose. A missing proof point under the hero is cheap and worth more than a typography overhaul. Do the cheap, high-impact items first.",
        ],
      },
      {
        heading: "Put it in the build loop",
        paragraphs: [
          "The audit is the last call in the MCP sequence: layout, fonts, colour, copy, images, then audit. Run it after every generated page; the limits table on /docs is generated from the same plan gate the server enforces.",
          "For the strategy behind the checks, read what belongs after the hero and the hero copy brief.",
        ],
        links: [
          { text: "The MCP call sequence", href: "/blog/mcp-design-sequence" },
          { text: "What belongs after the hero", href: "/blog/landing-page-section-order" },
          { text: "Hero copy brief", href: "/blog/hero-copy-brief" },
        ],
      },
    ],
    faqs: [
      {
        q: "How many checks does the audit run?",
        a: "34 deterministic checks across six categories: hierarchy, CTA, trust, clarity, mobile and speed. Each returns pass, warn or fail with evidence from the markup.",
      },
      {
        q: "Can I audit a page that is not public yet?",
        a: "Yes. Send the rendered HTML in the html field instead of a URL. Exactly one of url or html is required.",
      },
      {
        q: "Does it render JavaScript?",
        a: "No. It parses markup, so client-rendered pages should be sent as HTML after rendering or audited at a server-rendered URL.",
      },
      {
        q: "Is the score comparable between pages?",
        a: "The checks and weights are fixed, so yes — with the caveat that a checkout page and a blog post are judged against the same structural rules. Use the category breakdown for page-specific decisions.",
      },
      {
        q: "Is audit_page unlimited?",
        a: "On the Builder plan, yes. On Free and Pro it counts against the monthly quota like every other tool; cache hits are always free.",
      },
    ],
    relatedPosts: ["landing-page-section-order", "hero-copy-brief"],
    relatedPages: ["font-pairing-generator", "color-palette-generator"],
    keywords: ["landing page audit", "conversion rate audit", "CRO checklist", "landing page analyzer"],
  },
];

export function getSeoPage(slug: string): SeoPage | undefined {
  return SEO_PAGES.find((page) => page.slug === slug);
}

export function seoPath(slug: string): string {
  return `/${slug}`;
}
