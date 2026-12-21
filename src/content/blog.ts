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
    slug: "github-branch-check-preview",
    title: "How to check a public GitHub branch across two agents",
    description: "Preview a read-only GitHub branch check in Tact. Review account scope, compare commit IDs and see what a second MCP client can actually verify.",
    date: "2026-12-21", tag: "Connections preview", readingMinutes: 3,
    excerpt: "Two agents can give plausible answers about different versions. A commit ID gives you something specific to compare. Here’s how the preview is tested.",
    relatedPosts: ["resume-ai-coding-task-after-compaction", "agent-done-means-evidence"],
    relatedPages: [],
    blocks: [
      p("You ask one agent to review a change and another to write the release notes. Before either begins, check whether both are looking at the same commit. A branch name can stay the same while its contents change."),
      h2("Start with availability"),
      p("This is a preview. We tested two MCP clients against a simulated provider. Live GitHub authorization and use in named host apps remain unverified. Open ", link("the Connections guide", "/docs#connections"), " and follow the link to your dashboard. If it says Disabled, stop there. Signing in again will not enable the service."),
      h2("Review the exact request"),
      p("On an enabled deployment, select GitHub and enter a public repository and branch. The preview supports simple names such as main. It requests the commit ID at the tip of that branch. It cannot fetch private files, push code or open a pull request."),
      p("Review the account before continuing. Composio handles the connection. Complete it in the same browser within ten minutes. Cancel if you see extra permission requests. Every compatible client signed into this Tact account can request that one check for 24 hours."),
      h2("Compare three observations"),
      p("Choose Test public branch and open the branch on GitHub. Compare the commit IDs. Then ask each agent to check its connection status and read the same branch. The client has to invoke Tact for a fresh answer."),
      { type: "code", title: "Two separate setup calls", code: '{"portable":{"action":"status"}}\n{"portable":{"action":"read_public_head"}}' },
      p("Look for an observed result with a repository, branch and full commit ID. If the IDs differ, check whether someone pushed between reads. If a call fails, keep the result open. Matching IDs establish a shared starting point. They say nothing about tests or deployment."),
      h2("Stop access when the review ends"),
      p("Choose Remove Tact access, then repeat the check from the other client. It should stop returning new commits. Check GitHub settings to revoke the provider grant as well. Your native plugins and local servers remain in the app where you set them up."),
    ],
  },
  {
    slug: "resume-ai-coding-task-after-compaction",
    title: "How to resume an AI coding task after context gets compacted",
    description: "Save a named checkpoint in Tact, reload it after compaction and verify the next test without losing constraints or repeating completed work.",
    date: "2026-12-21", tag: "Agent workflow", readingMinutes: 3,
    excerpt: "Desktop checkout passed. Mobile is still untested. Here’s how to preserve that distinction when your coding agent loses the thread.",
    relatedPosts: ["agent-done-means-evidence", "rough-prompt-to-regression-test"],
    relatedPages: [],
    blocks: [
      p("After compaction, ask your agent to load the last named checkpoint, compare it with the current code and run the first outstanding check. If no checkpoint exists, reconstruct the task from the current requirements, the diff and recent test results. Mark anything you can’t confirm as unknown."),
      h2("Save the next decision before the chat fills up"),
      p("Suppose you’re fixing a fictional shop’s guest checkout. Desktop passed, mobile still needs verification and the billing code is out of scope. Ask your ", link("Tact-connected agent", "/docs"), " to call save_checkpoint with these fields."),
      { type: "code", title: "Example checkpoint", code: JSON.stringify({
        name: "guest-checkout-mobile",
        goal: "Verify guest checkout on mobile.",
        done: ["Desktop guest checkout passed in the test environment."],
        decisions: ["Keep guest checkout.", "Leave billing unchanged."],
        next: ["Confirm the current revision.", "Test guest checkout at phone width with a test fixture."],
      }, null, 2) },
      p("Wait for confirmation that the save succeeded. Checkpoints are private to the Tact account. Reusing the name replaces the previous checkpoint. Leave out credentials, customer data and raw logs."),
      h2("Resume by name"),
      p("In a fresh session connected to the same Tact account, give the agent this instruction."),
      { type: "quote", text: "Call load_checkpoint with name guest-checkout-mobile. Tell me what passed, what remains untested and what must stay unchanged. Check the current revision before continuing." },
      p("Omit the name and Tact loads the most recent checkpoint. That could be a different job. Check the goal before acting, especially if you work across projects."),
      h2("Check what changed"),
      p("A checkpoint records what the agent knew when it saved. If the checkout component changed since the desktop test, rerun that test too. Keep the original billing boundary even if the agent suggests a wider fix."),
      p("For mobile, open the guest flow at phone width and check that the test customer can continue without signing in. Record the revision, environment and observed result. If the test environment is down, leave mobile open. A desktop pass alone cannot ", link("prove that the job is done", "/blog/agent-done-means-evidence"), "."),
      h2("Keep the next session small"),
      p("Use context_budget to separate host-reported token counts from estimates based on text length. Items without either measurement remain unknown. Start with the relevant diff and failing test, then request more only when a specific question requires it."),
      p("Tact cannot control reads outside its tools. A context estimate won’t tell you what a provider billed. Save the updated result before switching sessions again."),
    ],
  },
  {
    slug: "rough-prompt-to-regression-test",
    title: "How to turn a messy voice prompt into a regression test",
    description: "Turn a dictated bug report into a testable prompt. Keep the constraint at the end, compare two inputs and ask for evidence before accepting a fix.",
    date: "2026-12-19", tag: "Prompt optimization", readingMinutes: 3,
    excerpt: "The most important sentence in a checkout bug report might be the last one. Here’s how to keep it in the fix and in the test.",
    relatedPosts: ["two-reviews-one-fix", "rage-coding-ai-agents", "resume-ai-coding-task-after-compaction"],
    relatedPages: ["landing-page-audit"],
    blocks: [
      p("A good prompt optimizer keeps the exact constraint a person might forget to put in a ticket. Then it gives the coding agent a way to tell whether the change worked. Try it on a request you’d actually say out loud."),
      h2("Start with the messy version"),
      { type: "quote", text: "Um, checkout fails when I tap twice on mobile. Keep the Stripe setup unchanged." },
      p("The word “twice” matters. A user who taps once and a user who double-taps can reach the same confirmation screen while producing different order counts. A screenshot of that screen can hide the failure."),
      p("Paste the example into the ", link("prompt optimizer", "/prompts"), ". Open the constraints list. The instruction about Stripe should still be there. If you dictate a filename, a version or a specific API field, check its spelling too. A transcript can be wrong before it ever reaches the agent."),
      h2("Separate what you observed from a guess"),
      p("The report describes a gesture and a symptom. It says nothing about whether a handler fired twice, a request was retried or the server accepted two orders. Asking the agent to disable the button immediately would turn one possible fix into a requirement."),
      p("Start by reproducing the gesture with a test account and a simulated payment. Count requests and orders separately. If the second tap generates no request, the cause is probably elsewhere. Keep the observation even when it contradicts the first theory."),
      h2("Make the passing case easy to repeat"),
      { type: "code", title: "A concrete prompt for the checkout example", code: "Reproduce the mobile checkout failure with test payments.\nKeep the Stripe setup unchanged.\nCompare one tap with two rapid taps on the same cart.\nFor each case, verify one order and one confirmation.\nReport the test command and what happened before and after." },
      p("Use a fresh cart for each case. Reusing a completed cart can make the second run look safe for the wrong reason. If the app supports two separate purchases of the same item, include that as a third case so the fix doesn’t block a legitimate sale."),
      h2("Keep a quick question quick"),
      p("Now change the input to “What does idempotent mean?” A helpful answer can fit in one sentence. Repeating an idempotent operation has the same effect as doing it once. The checkout example is a useful illustration, and the reader can stop there."),
      p("For a code change, switch to two reviews. One pass checks the original request and the other looks for a case the fix broke. See ", link("how the review loop works", "/blog/two-reviews-one-fix"), " for the evidence to keep."),
    ],
  },
  {
    slug: "seo-aeo-geo-launch-checks",
    title: "SEO, AEO and GEO checks for a product launch",
    description: "Check crawl signals, direct answers and supporting evidence before launching a product page. Includes a worked pricing example and a small HTML audit.",
    date: "2026-12-19", tag: "Search", readingMinutes: 3,
    excerpt: "Take one buyer question from the page title to the supporting source. A worked example shows what a site audit can and cannot tell you.",
    relatedPosts: ["rough-prompt-to-regression-test", "mcp-design-sequence"],
    relatedPages: ["landing-page-audit", "ad-creative-generator"],
    blocks: [
      p("SEO helps search engines find and understand a page. Answer engine optimization (AEO) makes a specific answer easy to locate. Generative engine optimization (GEO) makes it easier to trace a claim to its source. All three can start with the same buyer question."),
      h2("What does a buyer actually need to know?"),
      p("Imagine a freelancer choosing an invoice app. Their question is “Can I export my invoices if I cancel?” A heading like “You’re in control” makes them hunt. Use the question as the heading and put the actual policy underneath."),
      p("For a fictional product with a 30-day export window, the first sentence could read “You can download a CSV of your invoices for 30 days after cancellation.” Follow it with the export steps and a link to the current retention policy. Replace every detail with your verified policy before publishing."),
      h2("Check the search signals in the delivered page"),
      p("Open the production URL in a signed-out window. Confirm that it loads directly, uses one canonical URL, and contains the answer in the returned HTML. Then check the robots directives in the page and the response headers. A staging setting can survive a launch."),
      { type: "code", title: "Inspect a public page and its headers", code: "curl -fsSL -D headers.txt https://www.tactmcp.com/prompts -o page.html\ngrep -i 'x-robots-tag' headers.txt\ngrep -oEi '<(title|link|meta)[^>]*(canonical|robots|description)[^>]*>' page.html" },
      p("Google’s ", link("guidance for AI features", "https://developers.google.com/search/docs/appearance/ai-features"), " says a supporting page needs to be indexed and eligible for a snippet. No markup guarantees inclusion. Check indexing in Search Console and keep private account pages out of the sitemap."),
      h2("Make the answer easy to verify"),
      p("Place the policy link beside the export window. Include a real revision date when the policy changes. If your structured data names a publisher or describes a feature, readers should find that same information on the page. A dated changelog helps resolve disagreements between old and current documentation."),
      p("Review crawler permissions separately. ", link("OpenAI’s crawler documentation", "https://developers.openai.com/api/docs/bots"), " distinguishes OAI-SearchBot for search from GPTBot for potential model training. Choose each setting deliberately."),
      h2("Use the audit as a starting point"),
      p("Tact’s design_page returns a discovery plan for the page type. After building it, run audit_page and inspect discovery. It reports HTML signals including explicit indexing restrictions, question and answer pairs, reference links and JSON-LD parsing errors."),
      p("A link count cannot tell you whether the policy backs the answer. Open the source and check the wording. Revisit the page after the next release, especially if the export window or plan limits change."),
    ],
  },
  {
    slug: "two-reviews-one-fix",
    title: "Two ways to review a coding agent’s fix",
    description: "Use one review for the requested behavior and another for regressions. See how a failed check sends a Tact mission back through repair and verification.",
    date: "2026-12-19", tag: "Missions", readingMinutes: 3,
    excerpt: "A fix can pass its original test and still break the next purchase. Give two reviewers different questions and keep the observations that changed the code.",
    relatedPosts: ["seo-aeo-geo-launch-checks", "agent-done-means-evidence"],
    relatedPages: ["landing-page-audit"],
    blocks: [
      p("A useful review asks two questions. Did the agent deliver what you asked for? What could a user do yesterday that they can’t do now? Giving each question its own pass makes a vague “looks good” easier to challenge."),
      h2("Write the checks before reading the patch"),
      p("Suppose a cart sometimes creates two orders after a double tap. An agent adds a flag that blocks a second submission. The original reproduction passes. The flag also stays set after a failed payment. Now a customer whose payment fails has no way to try again."),
      p("The quickest way to spot the difference is to write two short scenarios. Keep the first one as close as possible to the original report. Choose a second one that changes one condition, such as the response from the payment simulator."),
      h2("Review the request and the boundary separately"),
      ol(["Requirements review. Simulate two taps on the same cart and count completed orders. Check that the payment configuration stayed unchanged."], ["Regression review. Simulate a declined payment, correct the details and try again. Record whether the second attempt succeeds."]),
      p("Each reviewer needs an observation. “The button is disabled while the request runs” describes the code. “After a decline the button stayed disabled and the retry sent zero requests” describes a failure another person can reproduce."),
      h2("Ask Tact for a reviewed mission"),
      { type: "code", title: "Request both checks from start", code: JSON.stringify({ request: "Fix duplicate orders from double taps. Keep the Stripe setup unchanged.", review: true }, null, 2) },
      p("The agent runs the task and submits proof. Tact can guide the reviews in order in one chat. A client with permission to run separate agents can use the two reviewer prompts independently. They inspect the same version and leave edits to the agent responsible for the fix."),
      p("If a review finds a problem, the mission returns a repair step. The agent needs fresh evidence and both reviews again. A repeated failure or an exhausted repair budget stops the cycle so the agent can explain the remaining problem."),
      h2("Keep the failing example"),
      p("Add the decline-and-retry case to the test suite. The next person changing the button might never read this conversation, but a failing test can still show them exactly which behavior matters."),
      p("Use the ", link("prompt optimizer", "/prompts"), " to sketch the checks first. For a smaller change, read ", link("what counts as evidence", "/blog/agent-done-means-evidence"), " and choose one observation that would convince the person who reported the issue."),
    ],
  },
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
    relatedPosts: ["landing-page-section-order", "hero-copy-brief", "logos-for-coding-agents"],
    relatedPages: ["font-pairing-generator", "color-palette-generator", "landing-page-audit"],
    blocks: [
      p(
        "A coding agent can write a complete landing page in under a minute. The hard part starts after that: the type is whatever the model saw most often in training, the palette is a purple gradient, and every generation invents a different set of tokens. Nothing is measured, so nothing is defensible.",
      ),
      p(
        "The fix is not a longer prompt. It is a short, ordered set of tool calls that turn design decisions into data the agent can apply and check. Tact exposes its tools over ",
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
      "The usual SaaS landing-page sequence, what each section has to do, and three ordering mistakes that leave a reader's questions unanswered.",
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
        "For a product that asks for a signup, the usual default is: nav, hero, proof, problem, feature ladder, how it works, objections, FAQ, final CTA. Each block has one job.",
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
  "product": "Tact's page audit for coding agents",
  "audience": "engineers shipping with Claude Code and Codex",
  "problem": "agents report a page done before anyone has checked it",
  "benefit": "ship pages that pass a check you can read",
  "outcome": "a page that looks designed",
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
  {
    slug: "agent-repeats-mistakes",
    title: "Why your coding agent makes the same mistake twice",
    description:
      "Coding agents forget everything between sessions, so a bug they fixed on Monday comes back on Friday. How to turn each fix into a lesson the next run starts with.",
    date: "2026-12-16",
    tag: "Agents",
    readingMinutes: 6,
    excerpt:
      "An agent that fixed a Stripe webhook bug last week will happily write the same bug again today. The fix is not a better prompt; it is a record of what went wrong.",
    relatedPosts: ["agent-done-means-evidence", "shared-lessons-without-leaking-code", "self-host-mcp-server"],
    relatedPages: ["landing-page-audit"],
    blocks: [
      p(
        "Every coding agent session starts from zero. The model is the same, the repo is the same, and the agent reads the same files, so it reaches the same wrong conclusion it reached last time. You correct it, it fixes the bug, and the correction disappears when the session ends.",
      ),
      h2("Why it keeps happening"),
      p(
        "Three things are missing from a normal session. The agent has no memory of the problems it already solved in this project. It has no record of which approach worked and which one it had to undo. And nothing at the end of a task asks it to write either of those down.",
      ),
      p(
        "Rules files help with the first part, but only for what you thought to write in advance. The expensive mistakes are the ones nobody predicted: a webhook that has to read the raw body, a migration that locks a table, a build that runs out of memory on CI.",
      ),
      h2("Turn every fix into a lesson"),
      p("The pattern that works is small. At the end of each task, the agent reports what went wrong in three parts:"),
      ul(
        ["What went wrong, in a few words: \u201cthe Stripe webhook returns 400 on signature check\u201d."],
        ["Why: \u201cthe body was parsed as JSON before verifying\u201d."],
        ["What fixed it: \u201cread the raw request body first\u201d."],
      ),
      p(
        "That becomes one sentence: \u201cWhen the Stripe webhook returns 400 on signature check: the body was parsed as JSON first. Fix: read the raw body before verifying.\u201d The next time a task mentions webhooks or Stripe in that project, the lesson is in front of the agent before it reads a single file.",
      ),
      h2("Count repeats, and promote them"),
      p(
        "A lesson that comes back is worth more than one that did not. When the same problem is reported a second time, it should be counted rather than duplicated, and shown first as a known trap. If it keeps coming back, it is no longer a lesson: it is a rule, and the agent should suggest saving it as one.",
      ),
      h2("Keep lessons honest"),
      p(
        "Lessons can also be noise. The fix is to credit each lesson by how the runs that saw it went: one that has been shown six times and never once came before a verified run is pruned, because it costs tokens and changes nothing. Known traps and anything you chose to save are never pruned. That only works if \u201cdone\u201d means something, which is the subject of ",
        link("what done should mean for an agent", "/blog/agent-done-means-evidence"),
        ".",
      ),
      h2("How Tact does it"),
      p(
        "Tact runs this loop for you. Every task starts with ",
        { text: "start", href: "/docs" },
        ", which hands the agent the rules, traps and lessons that apply to this project, and ends with finish, which records the problems, causes and fixes. Lessons are scoped to the project they came from, so a bug in one repo never warns another.",
      ),
      p(
        "If you want the lessons other teams' agents learned as well, without sharing your code, read ",
        link("how shared lessons work", "/blog/shared-lessons-without-leaking-code"),
        ".",
      ),
    ],
  },
  {
    slug: "agent-done-means-evidence",
    title: "What \u201cdone\u201d should mean for an AI coding agent",
    description:
      "An agent saying it is done proves nothing. A short guide to evidence: the check that ran, what it returned, and the number before and after, so a done task really is.",
    date: "2026-12-16",
    tag: "Agents",
    readingMinutes: 5,
    excerpt:
      "\u201cDone, all tests pass\u201d is the most common thing a coding agent says and the least checked. Asking for evidence changes what the agent does, not just what it reports.",
    relatedPosts: ["agent-repeats-mistakes", "mcp-design-sequence"],
    relatedPages: ["landing-page-audit"],
    blocks: [
      p(
        "Ask a coding agent whether the work is finished and it will almost always say yes. Sometimes it ran the tests. Sometimes it ran one test. Sometimes it read the code and decided the tests would pass. The message looks the same in all three cases.",
      ),
      h2("Evidence is one line"),
      p("A useful definition of done is short enough for an agent to follow every time:"),
      ol(
        ["The check: the command or tool that was run, such as npx vitest run or a request to the live endpoint."],
        ["What it returned: \u201c1,304 passed\u201d, \u201cHTTP 200\u201d, \u201cgrade A\u201d."],
        ["For improvement work, the number before and after, measured the same way."],
      ),
      p(
        "That is all. It does not need a report. But an agent that has to write \u201cnpx vitest run returned 1,304 passed\u201d has to have run it, and an agent that has to give a before number has to measure before it changes anything.",
      ),
      h2("Reproduce before you fix"),
      p(
        "For a bug, the first piece of evidence comes before the fix: the shortest command that shows the failure. If the agent cannot make the bug happen, it cannot show that it stopped happening. A regression test written from that reproduction is the strongest evidence there is, because it fails before the fix and passes after.",
      ),
      h2("Break it on purpose"),
      p(
        "A test that passes on the first try may not test anything. A quick check: undo the fix, or change the rule the test protects, and run it again. If it still passes, it was never checking the behaviour. This takes a minute and catches tests that only look like coverage.",
      ),
      h2("Unchecked is not failed"),
      p(
        "Sometimes there is no test to run: a copy change, a config value. That is fine, as long as the agent says so. A run recorded as unchecked is honest; a run recorded as verified without a check is the one that hurts you later.",
      ),
      h2("How Tact records it"),
      p(
        "Tact's finish call takes the outcome, the evidence and, for improvement work, the metrics before and after. A done run without evidence is recorded as unchecked, and no skill or lesson gets credit for it, which keeps the ranking of what works honest. See ",
        link("why agents repeat mistakes", "/blog/agent-repeats-mistakes"),
        " for how that credit is used.",
      ),
    ],
  },
  {
    slug: "shared-lessons-without-leaking-code",
    title: "Shared lessons: agents that learn from each other, privately",
    description:
      "How Tact lets one team's agent benefit from a bug another team's agent already fixed, without sharing code, prompts or anything that identifies an account.",
    date: "2026-12-16",
    tag: "Privacy",
    readingMinutes: 5,
    excerpt:
      "Thousands of agents fix the same Stripe, Postgres and Next.js bugs every week, each one alone. Sharing what fixed them is useful only if nothing private comes along.",
    relatedPosts: ["agent-repeats-mistakes", "agent-done-means-evidence"],
    relatedPages: [],
    blocks: [
      p(
        "Most bugs a coding agent hits are not unique. Webhook signatures, CORS, connection pools, hydration mismatches: the same problems, with the same causes and the same fixes, in thousands of repos. An agent that already knew the fix would skip an hour of guessing.",
      ),
      h2("What is shared"),
      p(
        "Only a solved problem: the one sentence an agent reports at the end of a run, in the form \u201cwhen X: cause. Fix: Y\u201d. Not the request, not the code, not your rules or memories, and not unsolved problems.",
      ),
      h2("What is taken out first"),
      ul(
        ["Email addresses, links and IP addresses."],
        ["File paths under a home folder, which often contain a name."],
        ["Keys and tokens, by their known prefixes, and any long mixed string that looks like one."],
        ["Long ids and long numbers."],
      ),
      p("A lesson that still carries too many of these after scrubbing is not shared at all."),
      h2("Nothing points back to you"),
      p(
        "Each lesson stores a one-way code per reporting account, a keyed hash used only so the same account is not counted twice. It cannot be turned back into the account. No account id, email or project name is stored.",
      ),
      h2("Nothing is shown until two accounts agree"),
      p(
        "A lesson reported by one account is never shown to anyone else. Only when a second, different account reports the same problem does it become visible, and then only to agents working on something that matches it. That rule keeps one-off details of one project from ever reaching another.",
      ),
      h2("You can turn it off, and leaving takes your words with you"),
      p(
        "Sharing is a switch on the dashboard. Off means your agent stops adding lessons and stops being shown them. Deleting the account removes its code from every shared lesson, and deletes any lesson stored in its wording. The details are in the ",
        link("privacy policy", "/privacy#shared-lessons"),
        ".",
      ),
      p(
        "Shared lessons are not used to train AI models. They are shown to agents as text at the start of a task, the same way your own ",
        link("lessons", "/blog/agent-repeats-mistakes"),
        " are.",
      ),
    ],
  },
  {
    slug: "logos-for-coding-agents",
    title: "Logos for coding agents: three marks, nine gates, one kit",
    description:
      "Coding agents draw bad logos because nobody checks them. How Tact gives an agent three starter marks that pass every gate, and builds the full file kit around the pick.",
    date: "2026-12-16",
    tag: "Brand",
    readingMinutes: 5,
    excerpt:
      "Ask an agent for a logo and you get angle brackets in a hexagon. The problem is not drawing; it is that nothing tells the agent what a mark has to survive.",
    relatedPosts: ["mcp-design-sequence", "hero-copy-brief"],
    relatedPages: ["logo-coach", "color-palette-generator", "font-pairing-generator"],
    blocks: [
      p(
        "A logo has a harder job than any other drawing on a site. It has to read at 16 pixels in a browser tab, at 512 on a phone, in one colour on a photo, and beside the name in a header. Coding agents do not know that, so they draw illustrations: thin outlines, gradients, live text, and the first symbol everyone in the field draws.",
      ),
      p(
        "None of that is the agent's fault. It was asked to draw, so it drew. Nothing in the request said the result would be shrunk to a browser tab, printed in one colour or set beside a word, so it optimised for how the SVG looks at 400 pixels in a preview pane.",
      ),
      h2("Nine gates every mark has to pass"),
      p("Every gate is a check a machine can run on the SVG, so the agent gets a pass or a fix rather than an opinion:"),
      ul(
        ["A square viewBox, ideally 64 by 64."],
        ["Only shapes and paths: no scripts, images or external files."],
        ["No live text: letters are paths, so the file looks the same everywhere."],
        ["Simple: at most 8 shapes and 120 path commands."],
        ["Flat colour: no gradients, filters or shadows."],
        ["One or two colours, as hex."],
        ["Every colour at least 3:1 against its background."],
        ["No stroke thinner than one pixel at favicon size."],
        ["The artwork fills at least 70% of the canvas and sits centred."],
      ),
      h2("Start from three marks that already pass"),
      p(
        "Tact's design_logo now opens with three finished marks built from the name and the palette: a signed initial (the letter with a full stop in the second colour), the initial on a tile with one square corner, and a geometric mark of four shapes picked from the name. Each passes all nine gates, and each is shown with the name beside it, so you judge a logo and not a symbol.",
      ),
      h2("Pick one, get every file"),
      p(
        "Send the chosen mark back and Tact builds the kit around it: a horizontal and a stacked lockup with the name set in the real typeface and converted to outlines, a 512 pixel app icon, a favicon and a one-colour version, with the paths to write them to and the head tags to add.",
      ),
      p(
        "Because the name is converted to outlines, the lockup looks identical on a machine without the font installed, and the files work in places that strip web fonts, such as email signatures and app store listings.",
      ),
      h2("Or draw your own"),
      p(
        "The starters are a floor, not a ceiling. The same response carries a brief for the name: what is particular about it, three directions worth drawing for the business, and the clichés to avoid. Whatever the agent draws goes through the same gates, with a fix for each one it fails. Try it on the ",
        link("logo coach page", "/logo-coach"),
        ", and match the palette with the ",
        link("colour palette generator", "/color-palette-generator"),
        ".",
      ),
    ],
  },
  {
    slug: "self-host-mcp-server",
    title: "Self-hosting an MCP server for your team",
    description:
      "How to run Tact yourself: clone it, set one switch so your own deployment is never metered, give each teammate a key, and connect Claude Code over HTTP.",
    date: "2026-12-16",
    tag: "MCP",
    readingMinutes: 4,
    excerpt:
      "Tact's source is open under the FSL. Running it for your own team takes a clone, one environment variable and a key per person.",
    relatedPosts: ["mcp-design-sequence", "agent-repeats-mistakes"],
    relatedPages: [],
    blocks: [
      p(
        "Tact is source-available under the Functional Source License: you can run it for yourself or your company, read every line, and change it. Each release becomes Apache 2.0 two years after it ships. The one thing the licence rules out is offering it as a competing hosted service.",
      ),
      h2("Run it locally"),
      { type: "code", title: "Terminal", code: "git clone https://github.com/Clujkeebs/tact.git\ncd tact && npm install\nTACT_UNMETERED=true npm run dev" },
      p(
        "TACT_UNMETERED=true turns off the monthly call quota, which exists for the hosted plans and has no place on your own machine. Without a database URL, Tact keeps its data in a local folder, which is fine for one person.",
      ),
      p(
        "Everything an agent calls runs in the same process: the audits, the font and colour tools, the logo review and the run loop. There is no model to host and no outside API to pay for, so a small server is enough.",
      ),
      h2("Connect your agent"),
      p("Sign in on the local site, create a key on the dashboard, and add the server to Claude Code:"),
      { type: "code", title: "Terminal", code: 'claude mcp add --transport http tact http://localhost:3001/mcp \\\n  --header "Authorization: Bearer tct_live_..."' },
      h2("For a team"),
      ul(
        ["Point DATABASE_URL at a Postgres database so everyone shares one store."],
        ["Set AUTH_SECRET to a long random value, and API_KEY_PEPPER if you want keys hashed with a separate secret."],
        ["Give each person their own account and key, so memories, lessons and runs stay per person."],
      ),
      p(
        "Put it behind your own domain with HTTPS before anyone outside your machine connects: keys travel in a header, and a plain-HTTP server would expose them. Any host that runs a Node server and a Postgres database works.",
      ),
      h2("Self-hosted or hosted"),
      p(
        "A self-hosted copy has everything except what only a shared service can have: the skill ranking and the ",
        link("shared lessons", "/blog/shared-lessons-without-leaking-code"),
        " learned across every hosted account. If that matters more than running it yourself, the hosted plans are on the ",
        link("pricing page", "/pricing"),
        ".",
      ),
    ],
  },
  {
    slug: "rage-coding-ai-agents",
    title: "Rage coding: what xQc's AI game streams show about managing agents",
    description:
      "A streamer with no coding background spent a week yelling at AI agents to build a Roblox game. What went wrong is the same list every beginner hits, and each item has a fix.",
    date: "2026-12-17",
    tag: "Agents",
    readingMinutes: 5,
    excerpt:
      "Overspending on prompts, agents that ignore you, a prototype deleted in frustration. The streams were funny because the problems are real, and they are fixable before the first prompt.",
    relatedPosts: ["agent-repeats-mistakes", "agent-done-means-evidence"],
    relatedPages: ["landing-page-audit"],
    blocks: [
      p(
        "Around 8 December 2026, xQc started building a Roblox game live on stream by telling AI agents what he wanted, using Claude and OpenAI's Codex, according to ",
        link("CryptoSlate", "https://cryptoslate.com/openais-codex-chief-shows-xqc-how-to-put-up-to-128-ai-agents-to-work-on-his-game/"),
        ". He gave the agents sketches and spoken instructions, threatened to fire them, and asked for swarms of sub-agents. ",
        link("Decrypt", "https://decrypt.co/385215/xqc-rage-coding-ai-prompt-engineering-officially-dead"),
        " called it rage coding.",
      ),
      p(
        "It made good streams because the problems are ones every new builder hits. Here they are, with what fixes each one. Tact is not connected to xQc or his streams; this is about the pattern, not the person.",
      ),
      h2("1. Spend runs away"),
      p(
        "He wrote on 11 December that he was overspending on useless prompts and could not stop, and one report put the total above $8,200 in tokens, a figure he has not confirmed (",
        link("Barbaros Ozturk's write-up", "https://barbarosozturk.com/blog/xqcs-vibe-coding-streams-show-ai-has-become-mainstream-entertainment-and-the-next-generation-is-watching/"),
        " collects the sources). The usual cause is the same prompt retried in a loop, or a branch of work that never moves the result.",
      ),
      p(
        "The fix: say the rough cost before a long run, and stop any branch that has not moved the result after two tries. Tact puts that rule in every brief when a request mentions agents, swarms or spend.",
      ),
      h2("2. Swarms without a plan"),
      p(
        "OpenAI's head of Codex shared how to run up to 128 agents at once, and, as reported, warned that doing it would burn through your usage. Many agents only help when each has its own piece of the work, its own files and its own check, and one agent puts the pieces together at the end.",
      ),
      p(
        "Tact reads \"swarm\" or \"sub agents\" in a request and briefs the agent to split the job that way, capped at six agents unless you set a number.",
      ),
      h2("3. Agents that ignore you"),
      p(
        "Yelling feels like it should work. What works is the agent reading the request again word by word and naming anything it did not do. When a request reads as frustrated, Tact's brief tells the agent exactly that, and the rules you have stated come back on every task so you do not have to repeat them.",
      ),
      h2("4. Deleting the work"),
      p(
        "One report says he deleted a prototype. Starting over is sometimes right, but only with a saved copy. For game builds, swarms and anyone new to a tool, Tact briefs the agent to make a save point (a git commit) before each big change and to tell you in one line how to go back.",
      ),
      h2("5. Too much jargon"),
      p(
        "Someone with no coding background needs one way to do a thing, with the exact click or command and a way to check it worked, not five options. Tact notices when you are new to something and asks the agent for exactly that, and skips the basics once you say you know them.",
      ),
      h2("Try it"),
      p(
        "Tact is an MCP server, so it works inside Claude Code, Codex and other MCP clients. The ",
        link("free plan", "/pricing"),
        " has 50 calls a month. ",
        link("Set it up from the docs", "/docs"),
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
