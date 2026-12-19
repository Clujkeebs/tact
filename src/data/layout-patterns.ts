/**
 * Proven page layout patterns.
 *
 * Each pattern is a section-by-section blueprint with the conversion job of every
 * block, plus copy-pasteable Tailwind markup at the composition level. Agents use
 * these as skeletons, then fill them with `optimize_copy` output.
 */

export type PageType =
  | "saas_landing"
  | "ai_landing"
  | "pricing"
  | "ecommerce_pdp"
  | "waitlist"
  | "docs"
  | "blog_post"
  | "portfolio"
  | "dashboard"
  | "agent_console"
  | "about"
  | "features"
  | "integrations"
  | "changelog"
  | "careers"
  | "checkout"
  | "thank_you";

export interface LayoutSection {
  order: number;
  name: string;
  purpose: string;
  components: string[];
  copy_notes: string;
  conversion_tip: string;
}

export interface LayoutPatternSeed {
  id: string;
  page_type: PageType;
  name: string;
  summary: string;
  goal: "signup" | "purchase" | "waitlist" | "demo" | "activation" | "read";
  vibes: string[];
  sections: LayoutSection[];
  markup: string;
  checklist: string[];
}

export const LAYOUT_PATTERNS: LayoutPatternSeed[] = [
  {
    id: "saas-hero-proof-cta",
    page_type: "saas_landing",
    name: "Hero → proof → feature ladder → CTA",
    summary:
      "The default high-converting SaaS landing page: one claim, one action, proof immediately under the fold, then features in descending order of value.",
    goal: "signup",
    vibes: ["technical", "clean", "confident", "professional"],
    sections: [
      {
        order: 1,
        name: "Nav",
        purpose: "Orient and give a single persistent action",
        components: ["wordmark", "3-4 links", "ghost sign-in", "primary CTA"],
        copy_notes: "Nav links describe outcomes (Docs, Pricing, Changelog), not features.",
        conversion_tip: "Keep the nav CTA identical to the hero CTA — repeated wording lifts clicks.",
      },
      {
        order: 2,
        name: "Hero",
        purpose: "State the outcome and the action in one screen",
        components: ["eyebrow", "h1 (≤10 words)", "subhead (≤25 words)", "primary CTA", "risk reducer", "product visual"],
        copy_notes: "H1 = outcome for a specific user. Subhead = mechanism + proof. Risk reducer = no card / 2 min setup.",
        conversion_tip: "One primary CTA. A second, quieter link is fine; two buttons fight each other.",
      },
      {
        order: 3,
        name: "Proof strip",
        purpose: "Answer 'who else trusts this' before asking for attention",
        components: ["6-8 logos", "one metric", "short testimonial"],
        copy_notes: "Metrics need units and a timeframe ('12,400 pages audited this month').",
        conversion_tip: "Put proof above the first feature — it raises the perceived value of everything below.",
      },
      {
        order: 4,
        name: "Problem → solution",
        purpose: "Name the pain in the user's words",
        components: ["3 problem cards", "before/after", "one-line reframe"],
        copy_notes: "Use their vocabulary, not yours. Short sentences. No adjectives.",
        conversion_tip: "Specific pains convert better than broad ones. Cut any card that could describe any product.",
      },
      {
        order: 5,
        name: "Feature ladder",
        purpose: "Show the three things that matter, in value order",
        components: ["alternating rows", "screenshot or code", "micro-benefit caption"],
        copy_notes: "Lead each row with the benefit, then the mechanism. Skip the third feature if it's weak.",
        conversion_tip: "Three features is the sweet spot; five dilutes recall of all of them.",
      },
      {
        order: 6,
        name: "How it works",
        purpose: "Collapse perceived effort",
        components: ["3 numbered steps", "time estimate", "code snippet"],
        copy_notes: "Each step starts with a verb. Include the actual time ('under 2 minutes').",
        conversion_tip: "Show the install command — developers convert when they can see the exact first action.",
      },
      {
        order: 7,
        name: "Objection handling",
        purpose: "Remove the top three reasons to leave",
        components: ["FAQ accordion", "security note", "comparison line"],
        copy_notes: "Ask support for the real objections; write the answers in plain language.",
        conversion_tip: "Price objections belong next to pricing, not in the FAQ.",
      },
      {
        order: 8,
        name: "Final CTA",
        purpose: "Give one more chance with the same promise",
        components: ["h2 restating outcome", "primary CTA", "risk reducer"],
        copy_notes: "Repeat the hero promise with different words, not different claims.",
        conversion_tip: "Full-bleed contrast band; no new information here.",
      },
    ],
    markup: `<header class="sticky top-0 z-40 border-b border-white/10 bg-black/60 backdrop-blur">
  <nav class="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
    <a href="/" class="text-lg font-semibold tracking-tight">Acme</a>
    <div class="hidden items-center gap-8 text-sm text-white/70 md:flex">
      <a href="#product" class="hover:text-white">Product</a>
      <a href="/pricing" class="hover:text-white">Pricing</a>
      <a href="/docs" class="hover:text-white">Docs</a>
    </div>
    <a href="/signup" class="rounded-full bg-white px-4 py-2 text-sm font-medium text-black">Start free</a>
  </nav>
</header>

<section class="mx-auto max-w-6xl px-6 pb-16 pt-20 text-center">
  <p class="mb-5 font-mono text-xs uppercase tracking-[0.2em] text-white/50">For engineering teams</p>
  <h1 class="mx-auto max-w-3xl text-balance text-5xl font-semibold tracking-tight md:text-7xl">
    Ship the onboarding flow your users finish
  </h1>
  <p class="mx-auto mt-6 max-w-xl text-pretty text-lg text-white/60">
    Drop-in components, analytics and experiments — live in 20 minutes, no redesign required.
  </p>
  <div class="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
    <a href="/signup" class="rounded-full bg-white px-6 py-3 text-sm font-medium text-black">Start free — no card</a>
    <a href="/docs" class="rounded-full border border-white/15 px-6 py-3 text-sm text-white/80">Read the docs</a>
  </div>
  <p class="mt-4 text-xs text-white/40">50 free requests · 2-minute setup · cancel anytime</p>
</section>

<section class="mx-auto max-w-6xl border-y border-white/10 px-6 py-8">
  <div class="flex flex-wrap items-center justify-center gap-x-10 gap-y-4 opacity-60">
    <span class="font-mono text-xs uppercase tracking-widest">Trusted by</span>
    <!-- 6-8 monochrome logos, height 20-24px -->
  </div>
</section>

<section class="mx-auto grid max-w-6xl gap-6 px-6 py-20 md:grid-cols-3">
  <article class="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
    <h2 class="text-lg font-medium">One line for the benefit</h2>
    <p class="mt-2 text-sm leading-relaxed text-white/60">Mechanism in one sentence. No adjectives.</p>
  </article>
  <!-- repeat 3x -->
</section>`,
    checklist: [
      "H1 readable at 390px width without wrapping to 4+ lines",
      "Primary CTA visible without scrolling on a 13-inch laptop",
      "Proof appears within the first 1.5 viewports",
      "Exactly one primary CTA style on the page",
      "Install command or product visual is copy-pasteable",
    ],
  },
  {
    id: "ai-hero-playground",
    page_type: "ai_landing",
    name: "Hero → live playground → trust → pricing",
    summary:
      "For AI products where the demo is the pitch: let the visitor run one real request before they sign up.",
    goal: "signup",
    vibes: ["futuristic", "technical", "bold", "premium"],
    sections: [
      {
        order: 1,
        name: "Hero with live input",
        purpose: "Let the product prove itself in one interaction",
        components: ["h1", "one-line subhead", "inline prompt or demo widget", "example chips"],
        copy_notes: "The widget should produce a real result, not a screenshot. Label sample data.",
        conversion_tip: "Pre-fill the input with a strong example so one click produces a good output.",
      },
      {
        order: 2,
        name: "Output panel",
        purpose: "Show structured, useful, copyable output",
        components: ["result card", "copy button", "latency badge", "schema preview"],
        copy_notes: "Say what the output is for ('ready to paste into your agent').",
        conversion_tip: "Copy buttons are conversion events — instrument them.",
      },
      {
        order: 3,
        name: "Integration strip",
        purpose: "Show where it plugs in",
        components: ["framework logos", "MCP/Claude/Cursor badges", "one-line install"],
        copy_notes: "Name the tools your buyer already uses.",
        conversion_tip: "Put the install snippet in a copyable block — reduces time-to-first-call.",
      },
      {
        order: 4,
        name: "Why not just prompt it",
        purpose: "Handle the strongest objection head-on",
        components: ["comparison table", "cost/latency numbers", "determinism note"],
        copy_notes: "Be concrete: tokens, latency, cost per 1k calls.",
        conversion_tip: "A candid comparison builds more trust than a list of features.",
      },
      {
        order: 5,
        name: "Pricing",
        purpose: "Convert intent at the moment of understanding",
        components: ["3 tiers", "usage meters", "feature comparison", "FAQ"],
        copy_notes: "Lead with the free tier; show the unit (calls/month).",
        conversion_tip: "Highlight the middle tier and anchor it against the top one.",
      },
    ],
    markup: `<section class="mx-auto grid max-w-6xl gap-10 px-6 py-20 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
  <div>
    <p class="font-mono text-xs uppercase tracking-[0.2em] text-white/50">MCP + REST</p>
    <h1 class="mt-4 text-balance text-5xl font-semibold tracking-tight md:text-6xl">
      Give your agent taste
    </h1>
    <p class="mt-5 max-w-lg text-pretty text-lg text-white/60">
      Tools for type, colour, copy, imagery, layout and CRO — returned as JSON your agent can act on.
    </p>
    <div class="mt-8 flex flex-wrap gap-3">
      <a href="/signup" class="rounded-full bg-white px-5 py-3 text-sm font-medium text-black">Get an API key</a>
      <a href="#demo" class="rounded-full border border-white/15 px-5 py-3 text-sm">Try a live call</a>
    </div>
  </div>
  <div class="rounded-3xl border border-white/10 bg-white/[0.03] p-2 shadow-2xl">
    <div class="flex items-center gap-2 px-4 py-3">
      <span class="h-2.5 w-2.5 rounded-full bg-white/20"></span>
      <span class="ml-2 font-mono text-xs text-white/40">POST /api/v1/pick_fonts</span>
    </div>
    <pre class="overflow-x-auto rounded-2xl bg-black/60 p-5 font-mono text-[13px] leading-relaxed text-white/80"><code>{ "pairs": [{ "heading": "Instrument Serif", "body": "Inter" }] }</code></pre>
  </div>
</section>`,
    checklist: [
      "Demo runs a real request and returns in under 3s",
      "Output is copyable and labelled with its schema",
      "Install snippet is present above the pricing section",
      "Rate limits on the public demo are enforced server-side",
    ],
  },
  {
    id: "pricing-three-tier-anchor",
    page_type: "pricing",
    name: "Three tiers with a middle anchor",
    summary:
      "Free entry, highlighted middle tier, generous top tier that makes the middle look reasonable.",
    goal: "purchase",
    vibes: ["clean", "confident", "professional"],
    sections: [
      {
        order: 1,
        name: "Pricing hero",
        purpose: "Frame the decision in one line",
        components: ["h1", "billing toggle", "one-line value"],
        copy_notes: "State the unit explicitly: per month, per seat, per 1,000 calls.",
        conversion_tip: "Annual toggle default-on with a visible saving percentage lifts LTV.",
      },
      {
        order: 2,
        name: "Tier cards",
        purpose: "Make the middle tier obviously correct",
        components: ["3 cards", "price", "quota", "5 features", "CTA"],
        copy_notes: "Feature lists should differ in kind, not just quantity.",
        conversion_tip: "Highlight the middle card with border, badge and scale — never all three.",
      },
      {
        order: 3,
        name: "Comparison table",
        purpose: "Answer detailed procurement questions",
        components: ["sticky header", "grouped rows", "checkmarks"],
        copy_notes: "Group by outcome, not by internal feature name.",
        conversion_tip: "Mobile: collapse to per-tier accordions instead of horizontal scroll.",
      },
      {
        order: 4,
        name: "Money-back / risk reversal",
        purpose: "Remove the last objection",
        components: ["guarantee", "cancel anytime", "security badges"],
        copy_notes: "Be literal about the policy, including how to cancel.",
        conversion_tip: "A named guarantee outperforms 'contact us'.",
      },
      {
        order: 5,
        name: "Pricing FAQ",
        purpose: "Catch the questions sales would answer",
        components: ["6-10 questions", "overage policy", "tax note"],
        copy_notes: "Include what happens at the limit — that's the #1 question.",
        conversion_tip: "Put the overage answer in plain words, not a link to terms.",
      },
    ],
    markup: `<section class="mx-auto max-w-6xl px-6 py-20">
  <div class="mx-auto max-w-2xl text-center">
    <h1 class="text-4xl font-semibold tracking-tight md:text-5xl">Pricing that scales with calls, not seats</h1>
    <p class="mt-4 text-white/60">Start free. Upgrade when your agent gets busy.</p>
  </div>
  <div class="mt-12 grid gap-5 md:grid-cols-3">
    <article class="rounded-3xl border border-white/10 p-7">
      <h2 class="text-sm font-medium text-white/70">Free</h2>
      <p class="mt-3 text-4xl font-semibold">$0</p>
      <p class="mt-1 text-sm text-white/50">50 calls / month</p>
      <a href="/signup" class="mt-6 block rounded-full border border-white/15 py-2.5 text-center text-sm">Start free</a>
    </article>
    <article class="relative rounded-3xl border border-white/30 bg-white/[0.06] p-7 shadow-2xl">
      <span class="absolute -top-3 left-7 rounded-full bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-black">Most popular</span>
      <h2 class="text-sm font-medium text-white/70">Pro</h2>
      <p class="mt-3 text-4xl font-semibold">$9<span class="text-base font-normal text-white/50">/mo</span></p>
      <p class="mt-1 text-sm text-white/50">2,000 calls / month</p>
      <a href="/signup?plan=pro" class="mt-6 block rounded-full bg-white py-2.5 text-center text-sm font-medium text-black">Choose Pro</a>
    </article>
    <article class="rounded-3xl border border-white/10 p-7">
      <h2 class="text-sm font-medium text-white/70">Builder</h2>
      <p class="mt-3 text-4xl font-semibold">$29<span class="text-base font-normal text-white/50">/mo</span></p>
      <p class="mt-1 text-sm text-white/50">10,000 calls / month</p>
      <a href="/signup?plan=builder" class="mt-6 block rounded-full border border-white/15 py-2.5 text-center text-sm">Choose Builder</a>
    </article>
  </div>
</section>`,
    checklist: [
      "Price, quota and billing period visible without hovering",
      "One highlighted tier only",
      "Overage behaviour stated in plain language",
      "CTA on each card matches its plan parameter",
    ],
  },
  {
    id: "ecommerce-pdp-convert",
    page_type: "ecommerce_pdp",
    name: "Gallery → buy box → proof → detail",
    summary:
      "Product detail page optimised for add-to-cart: media and buy box share the first screen, everything else supports the decision.",
    goal: "purchase",
    vibes: ["premium", "clean", "warm"],
    sections: [
      {
        order: 1,
        name: "Breadcrumb",
        purpose: "Orientation and one-click escape",
        components: ["breadcrumb", "back link"],
        copy_notes: "Keep to three levels.",
        conversion_tip: "Breadcrumbs reduce bounces from search traffic.",
      },
      {
        order: 2,
        name: "Gallery",
        purpose: "Let people inspect the product",
        components: ["main image", "thumbnails", "zoom", "video"],
        copy_notes: "Alt text describes the product, not the file name.",
        conversion_tip: "Include a scale reference photo; returns drop when size is clear.",
      },
      {
        order: 3,
        name: "Buy box",
        purpose: "Complete the purchase decision in one column",
        components: ["title", "rating", "price", "variant picker", "stock", "add to cart", "delivery estimate"],
        copy_notes: "Price includes tax/shipping note. Delivery date, not '3-5 days'.",
        conversion_tip: "Sticky buy box on mobile; keep CTA above the fold at 390px.",
      },
      {
        order: 4,
        name: "Trust row",
        purpose: "Remove purchase risk",
        components: ["returns policy", "secure checkout", "reviews count", "payment icons"],
        copy_notes: "One line each, with the actual window ('30-day returns').",
        conversion_tip: "Put the returns policy directly under the CTA, not in the footer.",
      },
      {
        order: 5,
        name: "Details",
        purpose: "Answer specification questions",
        components: ["accordion", "materials", "dimensions", "care"],
        copy_notes: "Use tables for specs; units in both metric and imperial.",
        conversion_tip: "Open the most-asked accordion by default.",
      },
      {
        order: 6,
        name: "Reviews",
        purpose: "Social proof at the moment of doubt",
        components: ["rating summary", "photo reviews", "filters", "helpful votes"],
        copy_notes: "Show a critical review with a good response — it reads as honest.",
        conversion_tip: "Photo reviews with size info cut returns.",
      },
    ],
    markup: `<section class="mx-auto grid max-w-6xl gap-10 px-6 py-12 lg:grid-cols-2">
  <div class="grid gap-3">
    <div class="aspect-square overflow-hidden rounded-3xl bg-white/5">
      <img src="/product.jpg" alt="Ceramic pour-over dripper in matte clay, 1-cup size" class="h-full w-full object-cover" />
    </div>
    <div class="grid grid-cols-4 gap-3"><!-- thumbnails --></div>
  </div>
  <div class="lg:sticky lg:top-24 lg:self-start">
    <h1 class="text-3xl font-semibold tracking-tight">Clay Pour-Over Dripper</h1>
    <div class="mt-2 flex items-center gap-2 text-sm text-white/60">★★★★★ <span>128 reviews</span></div>
    <p class="mt-5 text-2xl font-medium">$48</p>
    <p class="mt-1 text-sm text-white/50">Free shipping · arrives Thu, Jun 12</p>
    <button class="mt-6 w-full rounded-full bg-white py-3 text-sm font-semibold text-black">Add to cart</button>
    <p class="mt-3 text-center text-xs text-white/50">30-day returns · 2-year warranty</p>
  </div>
</section>`,
    checklist: [
      "Add-to-cart visible at 390px without scrolling past the title",
      "Delivery estimate is a date, not a range",
      "Returns policy within one screen of the CTA",
      "Every image has descriptive alt text",
    ],
  },
  {
    id: "waitlist-single-ask",
    page_type: "waitlist",
    name: "Single-ask waitlist",
    summary:
      "One promise, one field, one proof point. Every extra element costs signups on a waitlist page.",
    goal: "waitlist",
    vibes: ["minimal", "bold", "premium"],
    sections: [
      {
        order: 1,
        name: "Statement",
        purpose: "Say what is coming and for whom",
        components: ["h1", "subhead", "email field", "submit"],
        copy_notes: "Name the user and the outcome. Avoid 'revolutionary'.",
        conversion_tip: "Ask for email only. Every extra field halves completion.",
      },
      {
        order: 2,
        name: "Proof",
        purpose: "Borrow credibility",
        components: ["3 logos", "one metric", "founder note"],
        copy_notes: "A short founder note with a real name outperforms a logo wall.",
        conversion_tip: "Show the count of people already waiting.",
      },
      {
        order: 3,
        name: "What you get",
        purpose: "Set expectations for the email",
        components: ["3 bullets", "frequency", "unsubscribe note"],
        copy_notes: "Promise one email at launch. Say it explicitly.",
        conversion_tip: "Specific email promises increase signups and reduce spam reports.",
      },
    ],
    markup: `<main class="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6">
  <p class="font-mono text-xs uppercase tracking-[0.2em] text-white/50">Private beta</p>
  <h1 class="mt-4 text-balance text-4xl font-semibold tracking-tight md:text-5xl">
    Design reviews for every pull request
  </h1>
  <p class="mt-4 text-white/60">Join 1,240 teams waiting for the private beta.</p>
  <form class="mt-8 flex flex-col gap-3 sm:flex-row" action="/api/waitlist" method="post">
    <label class="sr-only" for="email">Work email</label>
    <input id="email" name="email" type="email" required placeholder="you@company.com"
      class="flex-1 rounded-full border border-white/15 bg-white/5 px-5 py-3 text-sm outline-none focus:border-white/40" />
    <button class="rounded-full bg-white px-5 py-3 text-sm font-semibold text-black">Request access</button>
  </form>
  <p class="mt-3 text-xs text-white/40">One email at launch. No newsletter.</p>
</main>`,
    checklist: [
      "Email is the only required field",
      "Success state confirms what happens next",
      "Page works with JavaScript disabled",
      "No navigation away from the page",
    ],
  },
  {
    id: "docs-three-column",
    page_type: "docs",
    name: "Docs with persistent nav and TOC",
    summary:
      "Three columns: section nav, content, on-page table of contents. Optimised for finding an answer in under 30 seconds.",
    goal: "activation",
    vibes: ["technical", "clean", "neutral"],
    sections: [
      {
        order: 1,
        name: "Top bar",
        purpose: "Search and context switch",
        components: ["logo", "search", "version picker", "dashboard link"],
        copy_notes: "Search placeholder names the thing being searched ('Search endpoints').",
        conversion_tip: "Keyboard shortcut hint on search increases use.",
      },
      {
        order: 2,
        name: "Left nav",
        purpose: "Map the product",
        components: ["grouped links", "active state", "collapse"],
        copy_notes: "Group by task ('Authenticate', 'Call tools'), not by internal module name.",
        conversion_tip: "Start every endpoint page with a runnable curl example.",
      },
      {
        order: 3,
        name: "Content",
        purpose: "Answer one question per page",
        components: ["h1", "summary", "code tabs", "params table", "response", "errors"],
        copy_notes: "Parameters table columns: name, type, required, default, description.",
        conversion_tip: "Copy buttons on every code block; no truncation of the working example.",
      },
      {
        order: 4,
        name: "On this page",
        purpose: "Let readers jump",
        components: ["anchor list", "scroll spy"],
        copy_notes: "Only include h2/h3, keep to 8 items.",
        conversion_tip: "Hide on mobile to protect reading width.",
      },
    ],
    markup: `<div class="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-6 py-10 lg:grid-cols-[220px_minmax(0,1fr)_200px]">
  <aside class="hidden lg:block">
    <nav class="sticky top-24 space-y-6 text-sm">
      <div>
        <p class="mb-2 font-mono text-[11px] uppercase tracking-widest text-white/40">Get started</p>
        <a class="block py-1 text-white" href="/docs">Introduction</a>
        <a class="block py-1 text-white/60 hover:text-white" href="/docs/auth">Authentication</a>
      </div>
    </nav>
  </aside>
  <article class="min-w-0">
    <h1 class="text-3xl font-semibold tracking-tight">pick_fonts</h1>
    <p class="mt-3 text-white/60">Returns ranked font pairings with a type scale.</p>
    <pre class="mt-6 overflow-x-auto rounded-2xl border border-white/10 bg-black/60 p-5 font-mono text-[13px]"><code>curl -X POST https://api.example.com/v1/pick_fonts \\
  -H "Authorization: Bearer $KEY" \\
  -d '{"vibe":"editorial","industry":"media"}'</code></pre>
  </article>
  <aside class="hidden lg:block">
    <p class="sticky top-24 font-mono text-[11px] uppercase tracking-widest text-white/40">On this page</p>
  </aside>
</div>`,
    checklist: [
      "Every endpoint has a runnable example",
      "Params table lists type, required and default",
      "Search is reachable from every page",
      "Code blocks are horizontally scrollable, never clipped",
    ],
  },
  {
    id: "blog-editorial",
    page_type: "blog_post",
    name: "Editorial article with inline CTA",
    summary:
      "Readable measure, strong typographic hierarchy, one contextual CTA after the argument lands.",
    goal: "read",
    vibes: ["editorial", "calm", "literary"],
    sections: [
      {
        order: 1,
        name: "Header",
        purpose: "Set expectations",
        components: ["category", "h1", "byline", "date", "reading time"],
        copy_notes: "H1 is the article's promise, not a clever phrase.",
        conversion_tip: "Show reading time — it increases completion.",
      },
      {
        order: 2,
        name: "Hero visual",
        purpose: "Signal quality",
        components: ["image", "caption", "credit"],
        copy_notes: "Caption adds information rather than restating the image.",
        conversion_tip: "Reserve dimensions to avoid layout shift (CLS).",
      },
      {
        order: 3,
        name: "Body",
        purpose: "Deliver the argument",
        components: ["h2 sections", "pull quote", "code/tables", "lists"],
        copy_notes: "One idea per paragraph, 2-4 sentences. 65-75 characters per line.",
        conversion_tip: "Subheads every 300 words keep scanners moving.",
      },
      {
        order: 4,
        name: "Inline CTA",
        purpose: "Convert once value is delivered",
        components: ["one-line pitch", "text link or button"],
        copy_notes: "Reference the article's argument directly.",
        conversion_tip: "Place after the first substantial section, not at the top.",
      },
      {
        order: 5,
        name: "Related",
        purpose: "Continue the session",
        components: ["3 cards", "newsletter"],
        copy_notes: "Related means same problem, not same tag.",
        conversion_tip: "Three items maximum; more choice reduces clicks.",
      },
    ],
    markup: `<article class="mx-auto max-w-2xl px-6 py-16">
  <p class="font-mono text-xs uppercase tracking-[0.2em] text-white/50">Conversion</p>
  <h1 class="mt-4 text-balance text-4xl font-semibold tracking-tight md:text-5xl">The CTA is not the button</h1>
  <p class="mt-4 text-sm text-white/50">By Ana Ruiz · 6 min read</p>
  <div class="prose prose-invert mt-10 max-w-none">
    <p class="text-lg leading-relaxed text-white/80">Most teams treat the call to action as a styling problem. It is a sequencing problem.</p>
    <h2 class="mt-10 text-2xl font-semibold">Earn the click first</h2>
    <p class="mt-3 leading-relaxed text-white/70">A CTA converts when the sentence above it has already done the work.</p>
  </div>
</article>`,
    checklist: [
      "Line length 65-75 characters on desktop",
      "Subhead every 250-350 words",
      "One CTA, placed after the first payoff",
      "No autoplaying media",
    ],
  },
  {
    id: "portfolio-case-study",
    page_type: "portfolio",
    name: "Case-study portfolio",
    summary: "Work first, biography last. Each project is a problem → decision → result story.",
    goal: "demo",
    vibes: ["editorial", "minimal", "creative"],
    sections: [
      {
        order: 1,
        name: "Positioning line",
        purpose: "Say who you help and how",
        components: ["h1", "one-line specialism", "contact link"],
        copy_notes: "Niche beats broad: 'conversion design for fintech' > 'designer'.",
        conversion_tip: "Put availability status and a direct email in the header.",
      },
      {
        order: 2,
        name: "Selected work",
        purpose: "Prove capability with outcomes",
        components: ["3-6 projects", "cover image", "result metric", "role"],
        copy_notes: "Each card: client, one-line problem, one measurable result.",
        conversion_tip: "Numbers in the card title get clicked more than pretty thumbnails.",
      },
      {
        order: 3,
        name: "Case study",
        purpose: "Show how you think",
        components: ["context", "constraint", "decisions", "before/after", "result"],
        copy_notes: "Name the trade-offs you rejected. That's the signal.",
        conversion_tip: "Before/after sliders or side-by-sides hold attention.",
      },
      {
        order: 4,
        name: "About / contact",
        purpose: "Close the loop",
        components: ["short bio", "clients", "email", "calendar link"],
        copy_notes: "Three sentences. Link to a booking page with real availability.",
        conversion_tip: "A calendar link converts ~3x better than a contact form.",
      },
    ],
    markup: `<main class="mx-auto max-w-5xl px-6 py-20">
  <header class="flex flex-col justify-between gap-6 md:flex-row md:items-end">
    <div>
      <h1 class="text-4xl font-semibold tracking-tight md:text-6xl">Ana Ruiz</h1>
      <p class="mt-3 text-white/60">Conversion design for fintech. Available from July.</p>
    </div>
    <a href="mailto:hi@example.com" class="text-sm underline underline-offset-4">hi@example.com</a>
  </header>
  <section class="mt-16 grid gap-5 md:grid-cols-2">
    <a href="/work/ledger" class="group rounded-3xl border border-white/10 p-6 transition hover:border-white/30">
      <p class="font-mono text-xs text-white/40">Fintech · 2026</p>
      <h2 class="mt-3 text-2xl font-medium">+38% activation in 6 weeks</h2>
      <p class="mt-2 text-sm text-white/60">Rebuilt onboarding around one job.</p>
    </a>
  </section>
</main>`,
    checklist: [
      "Every project card has a measurable result",
      "Contact action is one click, not a form",
      "Images optimised and dimensioned",
      "Case study names a rejected alternative",
    ],
  },
  {
    id: "dashboard-shell",
    page_type: "dashboard",
    name: "App shell with progressive density",
    summary:
      "Persistent sidebar, contextual top bar, one primary metric per view. Density increases with usage, not at first load.",
    goal: "activation",
    vibes: ["technical", "clean", "calm"],
    sections: [
      {
        order: 1,
        name: "Sidebar",
        purpose: "Stable navigation",
        components: ["workspace switcher", "grouped nav", "usage meter", "account"],
        copy_notes: "Nav labels are nouns; badges only for actionable counts.",
        conversion_tip: "Show plan usage in the sidebar — it's the natural upgrade surface.",
      },
      {
        order: 2,
        name: "Top bar",
        purpose: "Scope and act",
        components: ["breadcrumb/title", "date range", "primary action", "search"],
        copy_notes: "One primary action per screen, named as a verb.",
        conversion_tip: "Keep the primary action in the same position on every page.",
      },
      {
        order: 3,
        name: "KPI row",
        purpose: "Answer 'how are we doing' in 3 seconds",
        components: ["3-4 stat cards", "delta", "sparkline"],
        copy_notes: "Always show comparison period next to the number.",
        conversion_tip: "Colour the delta by direction, not by brand colour.",
      },
      {
        order: 4,
        name: "Primary chart",
        purpose: "Show the trend that matters",
        components: ["line/area chart", "legend", "empty state"],
        copy_notes: "Label axes with units. No 3D, no dual axes.",
        conversion_tip: "Add a zero-state that explains what to do first.",
      },
      {
        order: 5,
        name: "Detail table",
        purpose: "Support investigation",
        components: ["columns", "sort", "filter", "pagination", "row actions"],
        copy_notes: "Right-align numbers; monospace IDs; truncate with copy.",
        conversion_tip: "Empty tables should show the action that will fill them.",
      },
    ],
    markup: `<div class="grid min-h-screen grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)]">
  <aside class="border-r border-white/10 p-5">
    <p class="font-semibold tracking-tight">Acme</p>
    <nav class="mt-8 space-y-1 text-sm">
      <a class="block rounded-lg bg-white/10 px-3 py-2" href="/app">Overview</a>
      <a class="block rounded-lg px-3 py-2 text-white/60 hover:bg-white/5" href="/app/keys">API keys</a>
      <a class="block rounded-lg px-3 py-2 text-white/60 hover:bg-white/5" href="/app/usage">Usage</a>
    </nav>
  </aside>
  <main class="min-w-0 p-6">
    <div class="flex items-center justify-between">
      <h1 class="text-xl font-semibold">Overview</h1>
      <button class="rounded-full bg-white px-4 py-2 text-sm font-medium text-black">Create key</button>
    </div>
    <div class="mt-6 grid gap-4 sm:grid-cols-3">
      <div class="rounded-2xl border border-white/10 p-5">
        <p class="text-xs uppercase tracking-wide text-white/40">Calls this month</p>
        <p class="mt-2 text-3xl font-semibold">1,284</p>
        <p class="mt-1 text-xs text-white/50">of 2,000 · 64%</p>
      </div>
    </div>
  </main>
</div>`,
    checklist: [
      "Primary action is in the same place on every screen",
      "Every number has a comparison period",
      "Empty states explain the next action",
      "Tables never scroll the whole page horizontally",
    ],
  },
  {
    id: "agent-console",
    page_type: "agent_console",
    name: "Agent console: command, live work, approvals",
    summary:
      "One voice-and-text command surface, the agent's live work streaming beneath it, approvals only when the owner is needed, and finished work with proof. No sidebar, no KPI row, no charts: the agent is the interface.",
    goal: "activation",
    vibes: ["calm", "alive", "voice", "agent", "premium", "confident"],
    sections: [
      {
        order: 1,
        name: "Command surface",
        purpose: "Take the owner's command by voice or text; the single primary action, reachable from every state",
        components: [
          "mic button (the hero: 64px or larger, the accent's only large use)",
          "one text field that submits the same command",
          "live transcript while listening",
          "one-word agent state: listening, thinking, working",
        ],
        copy_notes:
          "Placeholder is at most four words ('Say or type it'). No example prompts, no suggestion chips, no helper paragraph, no greeting.",
        conversion_tip:
          "Pin it (bottom on iPad and phone, still pinned on desktop) and keep it usable while a sheet is open. Tap the mic to talk, tap again to send; Return sends typed text.",
      },
      {
        order: 2,
        name: "Live work",
        purpose: "Show what the agent is doing right now, so the owner never has to ask",
        components: [
          "one card per running job",
          "streaming step line (the latest step; earlier steps collapsed)",
          "elapsed time",
          "the product it touches",
          "Stop",
        ],
        copy_notes:
          "Step lines are present-tense verb plus object: 'Deploying Lumen to production'. No percentages the agent cannot measure, no 'Working on it…'.",
        conversion_tip:
          "The agent decides foreground or background; never show a mode toggle. The job the owner just asked for expands in place; background jobs collapse to one line.",
      },
      {
        order: 3,
        name: "Approvals",
        purpose: "Ask the owner only what needs the owner: money, public posts and destructive actions",
        components: [
          "approval card: the exact amount, the exact post text or the exact thing deleted",
          "where it goes (account, channel, product)",
          "Approve",
          "Not now",
        ],
        copy_notes:
          "Lead with the consequence: '$240/month to Vercel for Pro'. Show the public post verbatim, never a summary. Two buttons, both verbs.",
        conversion_tip:
          "When nothing waits, the section is not rendered at all. Approve is the accent; Not now is quiet and never red.",
      },
      {
        order: 4,
        name: "Results",
        purpose: "Prove finished work in one line each",
        components: ["outcome one-liner", "proof link (URL, pull request, screenshot or before → after number)", "product", "time", "Undo where possible"],
        copy_notes:
          "Outcome first, past tense, with the number: 'Fixed checkout on Lumen; conversion 1.8% → 2.6%'. Never 'I have successfully…'.",
        conversion_tip: "Newest first. A result without proof is labelled unverified rather than hidden.",
      },
      {
        order: 5,
        name: "Products",
        purpose: "The owner's products and projects with live health, as scope for the next command",
        components: ["one compact row per product", "health as a word and a dot (up, slow, down)", "last change", "running-job indicator"],
        copy_notes: "Product names exactly as the owner says them. Health is a word plus colour, never colour alone.",
        conversion_tip:
          "Tapping a product scopes the next command to it ('On Lumen: …') instead of opening a dashboard page. Sort problems to the top.",
      },
      {
        order: 6,
        name: "Settings sheet",
        purpose: "Rare configuration without navigation chrome",
        components: ["one icon button that opens a sheet", "connections", "voice", "approval rules", "sign out"],
        copy_notes: "Labels are nouns; no onboarding copy, no tips.",
        conversion_tip: "No sidebar and no settings page in the layout. The sheet closes back to the command surface with focus restored.",
      },
    ],
    markup: `<div class="grid min-h-dvh grid-cols-1 gap-6 p-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
  <form class="sticky bottom-4 z-10 order-last flex items-center gap-3 rounded-full border border-white/10 bg-neutral-900/90 p-2 backdrop-blur lg:col-span-2" aria-label="Command">
    <label for="cmd" class="sr-only">Command</label>
    <input id="cmd" class="min-h-11 flex-1 bg-transparent px-4 text-base text-white placeholder:text-white/40 focus:outline-none" placeholder="Say or type it" />
    <button type="button" aria-label="Talk" class="flex size-16 items-center justify-center rounded-full bg-amber-400 text-black">●</button>
  </form>
  <section aria-label="Live work" class="space-y-3 lg:col-start-1">
    <article class="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <div class="flex items-center justify-between text-sm text-white/50"><span>Lumen</span><span class="tabular-nums">1:42</span></div>
      <p class="mt-2 text-lg text-white">Deploying the checkout fix to production</p>
    </article>
  </section>
  <section aria-label="Approvals" class="lg:col-start-1">
    <article class="rounded-2xl border border-amber-400/40 p-5">
      <p class="text-lg text-white">$240/month to Vercel for Pro</p>
      <div class="mt-4 flex gap-3">
        <button class="min-h-11 rounded-full bg-amber-400 px-5 font-medium text-black">Approve</button>
        <button class="min-h-11 rounded-full px-5 text-white/70">Not now</button>
      </div>
    </article>
  </section>
  <aside aria-label="Products" class="space-y-1 text-sm lg:col-start-2 lg:row-start-1 lg:row-span-3">
    <p class="flex justify-between rounded-lg px-3 py-2"><span>Lumen</span><span class="text-emerald-400">up</span></p>
  </aside>
</div>`,
    checklist: [
      "The command surface (mic plus text) is the only primary action and stays reachable in every state",
      "No KPI cards or charts unless the owner asked for one",
      "No suggestion chips, example prompts or helper copy",
      "Empty states are one short line; an empty Approvals section is not rendered",
      "Nothing on screen the owner did not ask for: no sidebar nav, no mode toggle, no greeting",
      "Approvals cover only money, public posts and destructive actions, each with Approve / Not now",
      "Every result carries proof: a link, a diff or a before → after number",
      "Motion is reserved for work in progress; idle screens are still",
      "Touch targets are at least 44px and the layout works one-handed on iPad in both orientations",
    ],
  },
  {
    id: "about-credibility",
    page_type: "about",
    name: "About with proof-first narrative",
    summary: "Lead with what you've done, then why you exist. Team and values come after the evidence.",
    goal: "demo",
    vibes: ["warm", "editorial", "confident"],
    sections: [
      {
        order: 1,
        name: "Thesis",
        purpose: "State the belief that drives the company",
        components: ["h1", "two-sentence thesis", "founding year"],
        copy_notes: "A belief, not a mission statement. It should be arguable.",
        conversion_tip: "Link to the product from the first screen.",
      },
      {
        order: 2,
        name: "Traction",
        purpose: "Establish that this is real",
        components: ["3 metrics", "notable customers", "investors"],
        copy_notes: "Use numbers you can defend publicly.",
        conversion_tip: "Metrics with dates read as more credible.",
      },
      {
        order: 3,
        name: "Team",
        purpose: "Put faces to the work",
        components: ["photos", "names", "one-line role", "links"],
        copy_notes: "One line about what each person owns, not their CV.",
        conversion_tip: "Link to personal sites/LinkedIn — it's a trust signal.",
      },
      {
        order: 4,
        name: "Careers CTA",
        purpose: "Convert the rare high-intent visitor",
        components: ["open roles", "hiring process", "contact"],
        copy_notes: "State the process and salary range if possible.",
        conversion_tip: "Even with no roles, collect interest.",
      },
    ],
    markup: `<section class="mx-auto max-w-3xl px-6 py-20">
  <p class="font-mono text-xs uppercase tracking-[0.2em] text-white/50">About</p>
  <h1 class="mt-4 text-balance text-4xl font-semibold tracking-tight md:text-5xl">
    Software should have a point of view
  </h1>
  <p class="mt-6 text-lg leading-relaxed text-white/70">
    We started in 2024 after shipping eleven landing pages that all looked the same. We think taste is a system, not a talent.
  </p>
  <dl class="mt-12 grid grid-cols-3 gap-6 border-y border-white/10 py-8">
    <div><dt class="text-xs uppercase tracking-wide text-white/40">Customers</dt><dd class="mt-1 text-2xl font-semibold">1,400+</dd></div>
    <div><dt class="text-xs uppercase tracking-wide text-white/40">Calls</dt><dd class="mt-1 text-2xl font-semibold">9.2M</dd></div>
    <div><dt class="text-xs uppercase tracking-wide text-white/40">Founded</dt><dd class="mt-1 text-2xl font-semibold">2024</dd></div>
  </dl>
</section>`,
    checklist: [
      "Thesis is a claim someone could disagree with",
      "Every metric has a date",
      "Team photos are consistent in crop and treatment",
      "Careers section states the process",
    ],
  },
  {
    id: "features-benefit-ladder",
    page_type: "features",
    name: "Feature ladder with proof per rung",
    summary: "Three capabilities, each with a screenshot, a benefit headline and a measurable claim.",
    goal: "signup",
    vibes: ["technical", "clean", "confident"],
    sections: [
      {
        order: 1,
        name: "Intro",
        purpose: "Frame the set as one system",
        components: ["h1", "subhead", "anchor nav"],
        copy_notes: "Say how the features combine, not just that they exist.",
        conversion_tip: "Anchor links let evaluators jump to the one they care about.",
      },
      {
        order: 2,
        name: "Feature sections",
        purpose: "Prove each capability",
        components: ["benefit headline", "mechanism paragraph", "screenshot", "metric", "docs link"],
        copy_notes: "Headline = benefit. Paragraph = how. Metric = proof.",
        conversion_tip: "Alternate image sides; keep the text column at 45-55 characters.",
      },
      {
        order: 3,
        name: "Comparison",
        purpose: "Position against the alternative",
        components: ["table", "before/after", "migration note"],
        copy_notes: "Compare against the status quo, not a named competitor.",
        conversion_tip: "Show the switching cost honestly — it builds trust.",
      },
      {
        order: 4,
        name: "CTA",
        purpose: "Convert the evaluator",
        components: ["h2", "primary CTA", "docs link"],
        copy_notes: "Restate the outcome, not the feature list.",
        conversion_tip: "Offer both 'start free' and 'book a demo' for mixed intent.",
      },
    ],
    markup: `<section class="mx-auto max-w-6xl px-6 py-20">
  <h1 class="max-w-2xl text-balance text-4xl font-semibold tracking-tight md:text-5xl">Three tools that remove the guesswork</h1>
  <div class="mt-16 space-y-20">
    <div class="grid items-center gap-10 md:grid-cols-2">
      <div>
        <p class="font-mono text-xs uppercase tracking-widest text-white/40">01 — Type</p>
        <h2 class="mt-3 text-2xl font-semibold">Pairings that survive contact with real copy</h2>
        <p class="mt-3 text-white/60">Every pair ships with a scale, line heights and a rationale your agent can quote.</p>
      </div>
      <div class="rounded-3xl border border-white/10 bg-white/[0.03] p-8">
        <p class="text-3xl" style="font-family: 'Instrument Serif', serif">Editorial headline</p>
        <p class="mt-2 text-sm text-white/60">Inter body copy at 17px / 1.65.</p>
      </div>
    </div>
  </div>
</section>`,
    checklist: [
      "Each feature has a screenshot or live example",
      "At least one metric per feature",
      "Anchor nav matches the section order",
      "Docs link on every section",
    ],
  },
  {
    id: "integrations-directory",
    page_type: "integrations",
    name: "Integration directory with search",
    summary: "Searchable grid, each card answering 'what does this connect and what does it do'.",
    goal: "activation",
    vibes: ["technical", "clean", "neutral"],
    sections: [
      {
        order: 1,
        name: "Intro",
        purpose: "Set scope and search",
        components: ["h1", "count", "search field", "category filters"],
        copy_notes: "State the number of integrations and how often it grows.",
        conversion_tip: "Search should filter as you type, with keyboard focus on load.",
      },
      {
        order: 2,
        name: "Grid",
        purpose: "Scan and select",
        components: ["logo", "name", "one-line capability", "category tag"],
        copy_notes: "One line, verb-first: 'Sync issues both ways in real time.'",
        conversion_tip: "Sort by popularity; show 'new' badges sparingly.",
      },
      {
        order: 3,
        name: "Detail drawer",
        purpose: "Answer setup questions inline",
        components: ["auth method", "scopes", "setup steps", "docs link"],
        copy_notes: "State the auth method — it's the first thing evaluators check.",
        conversion_tip: "Keep users on the page: drawer beats navigation.",
      },
      {
        order: 4,
        name: "Request an integration",
        purpose: "Capture unmet demand",
        components: ["short form", "upvote list"],
        copy_notes: "Ask for the tool name and the job to be done.",
        conversion_tip: "Public upvotes reduce duplicate requests and signal demand.",
      },
    ],
    markup: `<section class="mx-auto max-w-6xl px-6 py-16">
  <h1 class="text-3xl font-semibold tracking-tight">Integrations</h1>
  <p class="mt-2 text-white/60">42 tools, connected in minutes.</p>
  <input type="search" placeholder="Search integrations" class="mt-6 w-full max-w-md rounded-full border border-white/15 bg-white/5 px-5 py-3 text-sm" />
  <div class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
    <article class="rounded-2xl border border-white/10 p-5">
      <p class="font-medium">Linear</p>
      <p class="mt-1 text-sm text-white/60">Sync issues both ways in real time.</p>
    </article>
  </div>
</section>`,
    checklist: [
      "Search focuses on page load",
      "Each card states the capability, not the vendor description",
      "Auth method visible on the detail view",
      "Request form captures the job, not just a name",
    ],
  },
  {
    id: "changelog-timeline",
    page_type: "changelog",
    name: "Changelog timeline",
    summary: "Dated entries with a category tag, a one-line headline and the user-visible effect.",
    goal: "read",
    vibes: ["clean", "technical", "editorial"],
    sections: [
      {
        order: 1,
        name: "Header",
        purpose: "Set cadence",
        components: ["h1", "subscribe action", "RSS link"],
        copy_notes: "Say how often you ship.",
        conversion_tip: "Email subscribe is the highest-value CTA on this page.",
      },
      {
        order: 2,
        name: "Entries",
        purpose: "Scan by relevance",
        components: ["date", "tag", "headline", "body", "screenshot"],
        copy_notes: "Headline states the change from the user's perspective.",
        conversion_tip: "Tag by surface (API, dashboard, docs) so readers can scan.",
      },
      {
        order: 3,
        name: "Older entries",
        purpose: "Keep depth without a wall",
        components: ["pagination", "year archive"],
        copy_notes: "Ten per page is plenty.",
        conversion_tip: "Link the most recent entry from the footer of the marketing site.",
      },
    ],
    markup: `<section class="mx-auto max-w-2xl px-6 py-16">
  <h1 class="text-3xl font-semibold tracking-tight">Changelog</h1>
  <p class="mt-2 text-white/60">Shipped weekly. <a href="/subscribe" class="underline underline-offset-4">Get it by email</a>.</p>
  <ol class="mt-12 space-y-12 border-l border-white/10 pl-6">
    <li class="relative">
      <span class="absolute -left-[31px] top-1 h-2.5 w-2.5 rounded-full bg-white"></span>
      <p class="font-mono text-xs text-white/40">2026-06-04 · API</p>
      <h2 class="mt-2 text-xl font-medium">pick_colors now returns Tailwind v4 tokens</h2>
      <p class="mt-2 text-sm leading-relaxed text-white/60">Existing responses keep the v3 shape; pass <code class="font-mono text-white/80">format: "v4"</code> to opt in.</p>
    </li>
  </ol>
</section>`,
    checklist: [
      "Headlines describe user-visible change",
      "Dates are absolute, not relative",
      "Latest entry is visible on the first screen",
      "Breaking changes are called out explicitly",
    ],
  },
  {
    id: "careers-role-detail",
    page_type: "careers",
    name: "Role detail with salary and process",
    summary: "Transparent scope, band and process. The page doubles as a trust signal for customers.",
    goal: "demo",
    vibes: ["warm", "human", "confident"],
    sections: [
      {
        order: 1,
        name: "Role header",
        purpose: "Qualify the reader fast",
        components: ["title", "team", "location", "comp band", "apply CTA"],
        copy_notes: "Include the band. It filters and signals fairness.",
        conversion_tip: "One apply button per screen, repeated at the end.",
      },
      {
        order: 2,
        name: "About the role",
        purpose: "Describe the actual work",
        components: ["3-5 responsibilities", "first 90 days", "success metric"],
        copy_notes: "Concrete verbs and outcomes, no 'wear many hats'.",
        conversion_tip: "The 90-day plan is the most-read section — make it specific.",
      },
      {
        order: 3,
        name: "Requirements",
        purpose: "Avoid false negatives",
        components: ["must-haves (≤6)", "nice-to-haves", "accommodations note"],
        copy_notes: "Separate must-haves from nice-to-haves explicitly.",
        conversion_tip: "Fewer than six must-haves increases applications from under-represented candidates.",
      },
      {
        order: 4,
        name: "Process",
        purpose: "Reduce uncertainty",
        components: ["stages with durations", "who you meet", "decision timeline"],
        copy_notes: "Total time from application to offer.",
        conversion_tip: "Named timelines double completion rates on take-homes.",
      },
    ],
    markup: `<article class="mx-auto max-w-2xl px-6 py-16">
  <p class="font-mono text-xs uppercase tracking-[0.2em] text-white/50">Engineering</p>
  <h1 class="mt-3 text-4xl font-semibold tracking-tight">Founding product engineer</h1>
  <p class="mt-3 text-sm text-white/60">Remote (EU) · €95k–€125k + 0.4–0.8% · Full-time</p>
  <a href="#apply" class="mt-6 inline-block rounded-full bg-white px-5 py-3 text-sm font-semibold text-black">Apply</a>
  <h2 class="mt-10 text-xl font-semibold">First 90 days</h2>
  <ul class="mt-3 space-y-2 text-white/70">
    <li>Ship the usage dashboard end to end.</li>
    <li>Own the API surface for two tools.</li>
  </ul>
</article>`,
    checklist: [
      "Compensation band is stated",
      "Must-haves are six or fewer",
      "Process includes durations",
      "Accommodations contact is present",
    ],
  },
  {
    id: "checkout-two-column",
    page_type: "checkout",
    name: "Checkout with persistent order summary",
    summary: "One column for payment, one for the order. Fewer fields, visible trust, no navigation.",
    goal: "purchase",
    vibes: ["clean", "premium", "trustworthy"],
    sections: [
      {
        order: 1,
        name: "Minimal header",
        purpose: "Reduce exits",
        components: ["logo (no nav)", "secure note", "help link"],
        copy_notes: "Remove every link that isn't help or back to cart.",
        conversion_tip: "A 'secure checkout' note next to the logo measurably reduces abandonment.",
      },
      {
        order: 2,
        name: "Contact + payment",
        purpose: "Capture the minimum",
        components: ["email", "card fields", "billing address", "wallet buttons"],
        copy_notes: "Autocomplete attributes on every field; inline validation on blur.",
        conversion_tip: "Offer wallets before card fields — they skip most typing.",
      },
      {
        order: 3,
        name: "Order summary",
        purpose: "Keep the decision visible",
        components: ["line items", "shipping", "tax", "total", "promo field"],
        copy_notes: "Show the total including tax before the pay button.",
        conversion_tip: "Collapse the promo field behind a link; open fields invite abandonment.",
      },
      {
        order: 4,
        name: "Pay button + guarantee",
        purpose: "Close with certainty",
        components: ["pay button with amount", "returns note", "support link"],
        copy_notes: "Button text includes the amount: 'Pay $84.00'.",
        conversion_tip: "Never say 'Submit'. Name the action and the amount.",
      },
    ],
    markup: `<div class="mx-auto grid max-w-5xl gap-10 px-6 py-12 lg:grid-cols-[1.2fr_0.8fr]">
  <form class="space-y-6">
    <div>
      <label for="email" class="text-sm text-white/70">Email</label>
      <input id="email" type="email" autocomplete="email" class="mt-2 w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3" />
    </div>
    <fieldset class="rounded-2xl border border-white/10 p-4">
      <legend class="px-1 text-sm text-white/70">Payment</legend>
      <div class="grid gap-3 sm:grid-cols-3"><!-- Stripe element mounts here --></div>
    </fieldset>
    <button class="w-full rounded-full bg-white py-3 text-sm font-semibold text-black">Pay $84.00</button>
  </form>
  <aside class="rounded-3xl border border-white/10 p-6">
    <h2 class="text-sm font-medium text-white/70">Order summary</h2>
    <dl class="mt-4 space-y-2 text-sm">
      <div class="flex justify-between"><dt class="text-white/60">Subtotal</dt><dd>$78.00</dd></div>
      <div class="flex justify-between"><dt class="text-white/60">Shipping</dt><dd>Free</dd></div>
      <div class="flex justify-between border-t border-white/10 pt-3 font-medium"><dt>Total</dt><dd>$84.00</dd></div>
    </dl>
  </aside>
</div>`,
    checklist: [
      "Total including tax is visible before payment",
      "Wallet payments offered first",
      "Every input has an autocomplete attribute",
      "Pay button states the amount",
    ],
  },
  {
    id: "thank-you-activation",
    page_type: "thank_you",
    name: "Post-purchase activation",
    summary: "Confirm, then hand over the one next action. This page is the start of onboarding, not the end.",
    goal: "activation",
    vibes: ["warm", "clean", "confident"],
    sections: [
      {
        order: 1,
        name: "Confirmation",
        purpose: "Reduce anxiety",
        components: ["check icon", "h1", "order number", "email confirmation note"],
        copy_notes: "Say exactly what was charged and to which email.",
        conversion_tip: "No marketing on this screen — clarity only.",
      },
      {
        order: 2,
        name: "Next step",
        purpose: "Drive activation",
        components: ["one primary action", "short checklist", "time estimate"],
        copy_notes: "One action: create your first key, invite the team, connect the repo.",
        conversion_tip: "Pre-fill anything you already know; never ask twice.",
      },
      {
        order: 3,
        name: "Support",
        purpose: "Catch the stuck",
        components: ["docs link", "email support", "office hours"],
        copy_notes: "Give a human channel and a response time.",
        conversion_tip: "A visible support path reduces refund requests.",
      },
    ],
    markup: `<main class="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 text-center">
  <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-white/20">✓</div>
  <h1 class="mt-6 text-3xl font-semibold tracking-tight">You're in</h1>
  <p class="mt-3 text-white/60">Receipt sent to ana@company.com. Order #10582.</p>
  <a href="/app/keys" class="mt-8 rounded-full bg-white px-6 py-3 text-sm font-semibold text-black">Create your API key</a>
  <p class="mt-3 text-xs text-white/40">Takes about 40 seconds.</p>
</main>`,
    checklist: [
      "Order number and amount are shown",
      "Exactly one primary next action",
      "Support channel is visible without scrolling",
      "No cross-sell above the activation step",
    ],
  },
];

export const PAGE_TYPE_LABELS: Record<PageType, string> = {
  saas_landing: "SaaS landing page",
  ai_landing: "AI product landing page",
  pricing: "Pricing page",
  ecommerce_pdp: "Ecommerce product detail page",
  waitlist: "Waitlist page",
  docs: "Documentation",
  blog_post: "Blog article",
  portfolio: "Portfolio / case study",
  dashboard: "Dashboard / app shell",
  agent_console: "Agent console / assistant",
  about: "About page",
  features: "Features page",
  integrations: "Integrations directory",
  changelog: "Changelog",
  careers: "Job posting",
  checkout: "Checkout",
  thank_you: "Thank-you / post-purchase",
};
