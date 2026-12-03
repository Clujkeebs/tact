/**
 * Blog content as structured blocks.
 *
 * Keeping posts as data (rather than MDX) means the internal-link and metadata
 * tests can walk every page in Node, and the site ships no extra markdown
 * runtime. Inline links use the same `next/link` renderer as the rest of the site.
 */

export type Inline = string | { text: string; href: string };

export type Block =
  | { type: "p"; children: Inline[] }
  | { type: "h2"; text: string }
  | { type: "h3"; text: string }
  | { type: "ul"; items: Inline[][] }
  | { type: "ol"; items: Inline[][] }
  | { type: "code"; code: string; title?: string }
  | { type: "quote"; text: string }
  | { type: "callout"; title: string; body: string };

export interface BlogPost {
  slug: string;
  title: string;
  description: string;
  /** ISO date, also used for Article schema and the sitemap. */
  date: string;
  updated?: string;
  tag: string;
  readingMinutes: number;
  excerpt: string;
  blocks: Block[];
  /** Slugs of other posts, rendered as related reading. */
  relatedPosts: string[];
  /** SEO landing-page slugs, rendered as tool links. */
  relatedPages: string[];
}

const p = (...children: Inline[]): Block => ({ type: "p", children });
const h2 = (text: string): Block => ({ type: "h2", text });
const h3 = (text: string): Block => ({ type: "h3", text });
const ul = (...items: Inline[][]): Block => ({ type: "ul", items });
const ol = (...items: Inline[][]): Block => ({ type: "ol", items });
const link = (text: string, href: string): Inline => ({ text, href });

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: "mcp-design-sequence",
    title: "The MCP call sequence that gives a coding agent taste",
    description:
      "A practical six-call order for fonts, colour, layout, copy, imagery and a conversion audit over MCP — and why the order matters more than the prompt.",
    date: "2026-11-18",
    tag: "MCP",
    readingMinutes: 7,
    excerpt:
      "Asking an agent to “make it look good” produces a different page every run. A fixed sequence of typed tools produces the same defensible decisions every time.",
    relatedPosts: ["landing-page-section-order", "hero-copy-brief"],
    relatedPages: ["font-pairing-generator", "color-palette-generator", "landing-page-audit"],
    blocks: [
      p(
        "A coding agent can write a complete landing page in under a minute. The hard part starts after that: the type is whatever the model saw most often in training, the palette is a purple gradient, and every generation invents a different set of tokens. Nothing is measured, so nothing is defensible.",
      ),
      p(
        "The fix is not a longer prompt. It is a short, ordered set of tool calls that turn design decisions into data the agent can apply and check. Taste exposes its tools over ",
        link("MCP", "/docs#mcp"),
        "; this is the sequence that works.",
      ),
      h2("Why MCP instead of a bigger system prompt"),
      p(
        "A prompt can describe taste. It cannot return a type scale with line heights, a palette with measured contrast ratios, or a score for a built page. MCP gives the agent typed tools with published schemas, one config block, and no per-project SDK to maintain. The same body of decisions is available from Claude Code, Cursor and Claude Desktop.",
      ),
      p(
        "There is a practical benefit too: the deterministic tools are cached. The same brief returns the same answer, and cache hits never count against the monthly quota. That makes a design step repeatable in CI, not a fresh roll of the dice.",
      ),
      h2("The sequence: structure before decoration"),
      p(
        "Order the calls the way a designer would work. Decide the page skeleton, then type, then colour, then words, then images. Audit last, when there is something real to audit.",
      ),
      ol(
        [
          link("get_layout_patterns", "/docs#get_layout_patterns"),
          " first: the section order for the page type. It returns the job of each section, copy notes and conversion tips. Do not skip this and start with a hero.",
        ],
        [
          link("pick_fonts", "/docs#pick_fonts"),
          ": heading and body families, a complete scale, CSS variables and a Tailwind config. Ask for two or three pairs, not ten.",
        ],
        [
          link("pick_colors", "/docs#pick_colors"),
          ": semantic roles with every text pair checked against WCAG 2.2 AA, plus the measured ratio and whether anything was nudged.",
        ],
        [
          link("optimize_copy", "/docs#optimize_copy"),
          ": the hero headline, subhead and primary CTA, with the framework and rationale for each variant.",
        ],
        [
          link("choose_images", "/docs#choose_images"),
          ": art direction, Unsplash and Pexels search queries, and alt text for each image slot.",
        ],
        [
          link("audit_page", "/docs#audit_page"),
          ": point it at the built page. It scores ",
          "34 checks",
          " across hierarchy, CTA, trust, clarity, mobile and speed, then orders fixes by impact over effort.",
        ],
      ),
      h2("What a useful font response looks like"),
      p(
        "The point is not the font names. It is that the response contains the tokens, the reasoning and the constraints in one object, so the agent does not have to interpret anything.",
      ),
      {
        type: "code",
        title: "pick_fonts · trimmed",
        code: `{
  "pairs": [{
    "heading": { "family": "Space Grotesk", "category": "geometric sans" },
    "body": { "family": "Inter", "category": "neutral sans" },
    "scale": [
      { "name": "display", "size": "3.75rem", "line_height": "1.05", "weight": 600 },
      { "name": "body", "size": "1.0625rem", "line_height": "1.65", "weight": 400 }
    ],
    "css_vars": { "--font-heading": "\\"Space Grotesk\\", sans-serif" },
    "rationale": "A quirky terminal display earns attention; Inter disappears in UI copy."
  }]
}`,
      },
      p(
        "The agent applies the CSS variables and moves on. If it wants a second option, the response already includes one. That is the difference between a decision and a menu.",
      ),
      h2("Colour is where agents cheat"),
      p(
        "A model will happily put white text on a lime button. The palette tool recomputes every text pair and returns the ratio, so the failure is caught at generation time rather than in a client review. Pass an existing brand hex as ",
        { text: "base_color", href: "/docs#pick_colors" },
        " and the derived palette is returned first, so the result still looks like the brand.",
      ),
      p(
        "For a deeper walkthrough, see the ",
        link("accessible palette generator", "/color-palette-generator"),
        " page.",
      ),
      h2("Copy needs a brief, not an adjective"),
      p(
        "“Punchy” is not an input. The copy tool takes the product, audience, problem, benefit as a verb phrase, outcome as a noun phrase, a real proof point and a CTA verb. Without that structure it falls back to generic lines. With it, the formula path alone is often publishable. There is a full ",
        link("hero copy brief", "/blog/hero-copy-brief"),
        " if you want the exact contract.",
      ),
      h2("Then audit the result"),
      p(
        "The audit is the part teams skip and the part that pays. It parses the actual markup and scores what is measurable: one clear H1, CTA above the fold, proof near the claim, form labels, image alt text, heading order. It does not pretend to measure layout shift or visual polish.",
      ),
      p(
        "Run it once on the first build, fix the highest impact-over-effort items, and run it again. The second score is the one worth showing a client. More on that in the ",
        link("landing page audit", "/landing-page-audit"),
        " guide.",
      ),
      h2("A note on invention"),
      p(
        "None of these tools invent testimonials, customer counts or logos. If you pass no proof, the social-proof variants are skipped rather than fabricated. Keep that rule in your agent instructions too — a page that converts with a fake number is a liability, not a win.",
      ),
      h2("Put it in the agent's instructions"),
      p(
        "Add the sequence to the project's agent instructions so it is not optional: layout, fonts, colour, copy, images, then audit. Six calls is a small price for a page whose decisions can be explained, reproduced and measured.",
      ),
    ],
  },
  {
    slug: "landing-page-section-order",
    title: "Landing page section order: what belongs after the hero",
    description:
      "The proven SaaS landing-page sequence, what each section has to do, and the three ordering mistakes that cost more conversions than any headline.",
    date: "2026-11-25",
    tag: "Conversion",
    readingMinutes: 6,
    excerpt:
      "Visitors do not read a landing page top to bottom. They scan until their next objection is answered. Section order is the order you answer those objections.",
    relatedPosts: ["mcp-design-sequence", "hero-copy-brief"],
    relatedPages: ["landing-page-audit", "font-pairing-generator"],
    blocks: [
      p(
        "Most landing-page advice is about the headline. Headlines matter, but a page with a strong headline and the wrong section order still leaks: proof arrives after the pricing question, features arrive before the reader knows what the product is, and the final CTA competes with three others.",
      ),
      p(
        "Section order is not a style preference. It is the order in which a skeptical reader's questions need answers. The ",
        link("layout pattern tool", "/docs#get_layout_patterns"),
        " encodes this for 16 page types; here is the reasoning behind the default.",
      ),
      h2("The default SaaS sequence"),
      p(
        "For a product that asks for a signup, the high-converting default is: nav, hero, proof, problem, feature ladder, how it works, objections, FAQ, final CTA. Each block has one job.",
      ),
      ul(
        ["Hero: one claim, one action, and enough specificity to know who it is for."],
        ["Proof: logos, a real number or a named result — immediately under the fold, not buried near the footer."],
        ["Problem: the status quo the reader recognizes, in their words. This is where most pages are too polite."],
        ["Feature ladder: capabilities ordered by value, not by build order. Lead with the one that removes the biggest pain."],
        ["How it works: three steps, each starting with a verb. This is the section that makes the product feel real."],
        ["Objections: security, migration, price, lock-in. Put them beside the claim they weaken, not in a ghetto at the bottom."],
        ["FAQ: the questions sales hears, answered plainly and linked to docs."],
        ["Final CTA: repeat the primary action with the risk removed. No new offer, no new noun."],
      ),
      h2("What changes by page type"),
      p(
        "The same skeleton does not fit every goal. A pricing page needs the plans before the FAQ and a comparison after the cards. A waitlist page needs one ask and nothing else. An AI landing page earns more from a live playground than from a feature grid, because the output is the proof.",
      ),
      p(
        "The layout tool returns a different section list for each page type: SaaS, AI, pricing, ecommerce product, waitlist, docs, blog, portfolio, dashboard, about, features, integrations, changelog, careers, checkout and thank-you. The section names are generic on purpose; the copy notes and conversion tips are where the specificity lives.",
      ),
      h2("Three ordering mistakes that cost money"),
      h3("1. Features before proof"),
      p(
        "A feature list is a claim. Proof is evidence. When the first thing after the hero is six cards describing capabilities, the reader has to take the product's word for it. Move the strongest proof up and the same feature list converts better.",
      ),
      h3("2. Pricing before value"),
      p(
        "Price is relative. A $29 plan feels expensive before the reader knows what it replaces and cheap after. On a landing page, put the value ladder and the proof before any number. On a dedicated pricing page, the numbers can lead because the reader already arrived with intent.",
      ),
      h3("3. Two competing primary actions"),
      p(
        "“Start free” and “Book a demo” are different asks with different commitment. Pick one primary action per page and make the secondary a text link. Every extra filled button dilutes the one you measured.",
      ),
      h2("How to check the order without traffic"),
      p(
        "You do not need an A/B test to catch structural mistakes. Read the page and, after each section, write the question the next section answers. If a section answers a question nobody asked yet, it is in the wrong place.",
      ),
      p(
        "Then run a ",
        link("landing page audit", "/landing-page-audit"),
        ". It checks the measurable parts of the structure: one H1, a visible primary CTA, proof near the claim, a logical heading order, form labels and image alt text. The score is not a substitute for judgment, but it catches the failures that are cheaper to fix before launch than after.",
      ),
      h2("A sequence you can ship today"),
      p(
        "If you only change one thing, move the strongest proof directly under the hero and delete every CTA that is not the primary action. That is usually worth more than a rewrite of the headline, and it takes ten minutes.",
      ),
      p(
        "When you are ready to build the page, the ",
        link("MCP call sequence", "/blog/mcp-design-sequence"),
        " covers the tools that fill each section with consistent tokens and copy.",
      ),
    ],
  },
  {
    slug: "hero-copy-brief",
    title: "A hero copy brief an AI agent can actually execute",
    description:
      "The exact inputs that turn a vague copy request into publishable headlines and CTAs — including the difference between a benefit and an outcome.",
    date: "2026-12-01",
    tag: "Copy",
    readingMinutes: 6,
    excerpt:
      "“Make it punchy” gives a model nothing to be right about. Product, audience, problem, benefit, outcome, proof and one verb give it a target it can hit.",
    relatedPosts: ["landing-page-section-order", "mcp-design-sequence"],
    relatedPages: ["landing-page-audit", "color-palette-generator"],
    blocks: [
      p(
        "Copy is the cheapest part of a page to change and the easiest to get vague. Ask an agent for a “compelling headline” and you will get a sentence that could sell anything, which means it sells nothing. The problem is not the model; it is the brief.",
      ),
      p(
        "The ",
        link("optimize_copy", "/docs#optimize_copy"),
        " tool has a small, opinionated input contract. Fill it properly and even the deterministic formula path produces lines worth testing. Skip it and you get filler.",
      ),
      h2("The seven inputs that matter"),
      ul(
        [
          { text: "product", href: "/docs#optimize_copy" },
          ": what it is, in plain words. Not the category, the thing.",
        ],
        ["audience: who it is for. “Teams” is weaker than “solo founders shipping their first SaaS”."],
        ["problem: the pain it removes, in the reader's words."],
        ["benefit: the outcome as a verb phrase — “ship pages that convert”."],
        ["outcome: the after-state as a noun phrase — “a page that converts”. The grammar matters; swapping them produces broken sentences."],
        ["proof / number: a real, defensible fact. Omit rather than invent."],
        ["cta_action: one verb — “audit”, “generate”, “connect”. Not “submit”."],
      ),
      p(
        "Tone, frameworks and count are optional refinements. The seven above are the difference between a variant and a platitude.",
      ),
      h2("A worked brief"),
      p(
        "Here is a real input for a developer tool. Notice that the benefit and the outcome are different grammatical shapes, and that the proof is a number the team can defend.",
      ),
      {
        type: "code",
        title: "POST /api/v1/optimize_copy",
        code: `{
  "kind": "headline",
  "product": "Taste, a design API for coding agents",
  "audience": "engineers shipping with Claude Code and Cursor",
  "problem": "agents invent a different design system on every run",
  "benefit": "ship pages with tokens you can defend",
  "outcome": "a page that looks designed and converts",
  "proof": "34 automated CRO checks",
  "number": 34,
  "cta_action": "audit",
  "tone": "direct, technical, no hype",
  "count": 4
}`,
      },
      p(
        "The response returns variants with the framework, a rationale and a word count, plus one recommendation. The rationale is the part to keep: it tells you why a line works, so you can edit it without guessing.",
      ),
      h2("Choose a framework on purpose"),
      p(
        "The tool supports PAS, AIDA, specificity, social proof, FAB, risk reversal, curiosity, loss aversion, JTBD, before-after-bridge, 4U and benefit-led variants. They are not interchangeable.",
      ),
      ul(
        ["PAS when the reader already knows the pain and is comparing fixes."],
        ["AIDA when you are introducing a category and need to earn attention first."],
        ["Specificity when the market is crowded and every competitor claims the same benefit."],
        ["FAB when the buyer is technical and wants to know how it works before why it matters."],
        ["Risk reversal when the objection is commitment, not desire."],
      ),
      h2("One verb, one next screen"),
      p(
        "A CTA is a promise about the next screen. “Start free” promises a usable product without a card. “Book a demo” promises a calendar. “Submit” promises a form. Pick the verb that describes what actually happens, and use the same verb on the button and in the sentence above it.",
      ),
      p(
        "The formula path deliberately skips CTA templates that need a verb when none is supplied. That is why “Start get started free” does not exist in the output: a missing input produces a skipped variant, not a grammatical accident.",
      ),
      h2("Never invent proof"),
      p(
        "A testimonial from a customer who does not exist is not a growth hack; it is a legal and reputational risk. The tool only uses proof you pass. If you have no number yet, use a concrete product fact instead — “34 checks”, “49 pairings”, “no card required”. Concrete beats impressive.",
      ),
      h2("Test the line, then audit the page"),
      p(
        "Read each variant aloud. If it needs a second sentence to make sense, it is not a headline. If it could describe three competitors, it is not specific enough. Pick the one you can defend, put it on the page, then run the ",
        link("landing page audit", "/landing-page-audit"),
        " to check the rest of the structure around it.",
      ),
      p(
        "For where the headline sits and what follows it, read ",
        link("what belongs after the hero", "/blog/landing-page-section-order"),
        ". For the full tool sequence, start with ",
        link("the MCP call order", "/blog/mcp-design-sequence"),
        ".",
      ),
    ],
  },
];

export function getPost(slug: string): BlogPost | undefined {
  return BLOG_POSTS.find((post) => post.slug === slug);
}

export function postPath(slug: string): string {
  return `/blog/${slug}`;
}

/** All internal hrefs used in a post body, for link-integrity tests. */
export function postLinks(post: BlogPost): string[] {
  const hrefs: string[] = [];
  for (const block of post.blocks) {
    if (block.type === "p") {
      for (const child of block.children) {
        if (typeof child !== "string") hrefs.push(child.href);
      }
    }
    if (block.type === "ul" || block.type === "ol") {
      for (const item of block.items) {
        for (const child of item) {
          if (typeof child !== "string") hrefs.push(child.href);
        }
      }
    }
  }
  return hrefs;
}
