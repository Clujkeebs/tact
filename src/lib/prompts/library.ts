import { designPrompt } from "./design-directions";
/**
 * Guided workflow prompts.
 *
 * Each prompt is a complete brief for a coding agent: the goal, which Tact tool
 * to call at each step and with what, a definition of done it can check itself,
 * and the rules that keep it from inventing proof or looping. They are served as
 * MCP prompts (slash commands in Claude Code and other clients), over REST at
 * /api/v1/prompts, and on the public /prompts page, all from this one registry.
 *
 * Rendering is plain string assembly: no model, no network, no quota.
 */

export interface PromptArgument {
  name: string;
  description: string;
  required: boolean;
  /** Shown as a placeholder in forms and used by the docs example. */
  example: string;
}

export interface WorkflowPrompt {
  name: string;
  title: string;
  description: string;
  /** Which outcome the prompt is for, used to group the catalogue. */
  category: "build" | "improve" | "brand" | "loop";
  arguments: PromptArgument[];
  /** Tools the prompt tells the agent to call, in order. */
  tools: string[];
  render: (args: Record<string, string | undefined>) => string;
}

export type PromptArgs = Record<string, string | undefined>;

export const PROMPT_ARG_MAX_LENGTH = 2000;

const RULES = [
  "Do not invent testimonials, customer logos, user counts, revenue, ratings or awards. Use only proof the user gave you; otherwise leave a clearly marked TODO and ask.",
  "Apply the CSS variables, Tailwind config and markup Tact returns as they are. Do not swap in different fonts or colours without a reason you can state.",
  "If a Tact call fails, read `error.code`: fix the input for `invalid_input`, retry once for `rate_limited` or `internal_error`, and quote `error.message` to the user verbatim for `usage_limit_exceeded`.",
  "Make at most 3 fix-and-verify rounds. If a round resolves nothing, stop and report instead of trying again.",
];

function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, PROMPT_ARG_MAX_LENGTH) : undefined;
}

function lines(parts: (string | false | undefined | null)[]): string {
  return parts.filter((part): part is string => typeof part === "string").join("\n");
}

function section(title: string, items: string[], ordered = false): string {
  return [`### ${title}`, ...items.map((item, index) => `${ordered ? `${index + 1}.` : "-"} ${item}`)].join("\n");
}

function brief(fields: [string, string | undefined][]): string {
  const known = fields.filter(([, value]) => value);
  if (known.length === 0) return "";
  return section("Brief", known.map(([label, value]) => `**${label}:** ${value}`));
}

function rules(extra: string[] = []): string {
  return section("Rules", [...extra, ...RULES]);
}

const LOOP_STEP =
  "Run audit_page on the deployed page (or its HTML) with the same goal. Pass the result to the `reprompt` prompt (MCP) or POST /api/v1/reprompt with `attempt: 1`, and follow the instruction it returns. Repeat with verify_fix until it says `done` or `escalate`.";

export const PROMPTS: WorkflowPrompt[] = [
  {
    name: "run",
    title: "Run a task with Tact",
    description:
      "The whole loop for one task: setup if this client has not done it, start with the task as written, follow what comes back, and finish at the end, also when it failed.",
    category: "loop",
    arguments: [
      { name: "task", description: "What you want done, in your own words", required: true, example: "fix the flaky checkout test and say what caused it" },
    ],
    tools: ["setup", "start", "finish", "remember", "save_skill"],
    render: (args) =>
      lines([
        "## Run a task with Tact",
        `**Task:** ${clean(args.task) ?? "TODO: state the task"}`,
        "",
        section(
          "Loop",
          [
            "If you have not called `setup` in this client, call it now with the MCP servers (and their tool names), skills, plugins and connectors you have installed. Once is enough. Call it again only when that list changes.",
            "Call `start` with `request` set to the task above, exactly as written where safe. Omit secrets and private details. For a quick question answer directly and finish.",
            "Follow what comes back: the rules and lessons first, then the skills, the tools it routes you to, and the plan. Run each step's check before you move on.",
            "Call `finish` at the end with the `run` value from start, the `outcome`, a `summary`, what worked, what went wrong and what fixed it, and anything the user corrected. Call it when the task failed or was dropped too.",
          ],
          true,
        ),
        "",
        section("Rules", [
          "Tact does not do the work. You do. It tells you how this user wants it done.",
          "If start returns `status` \"limited\", follow the rules it gave you and tell the user in the words in `next`.",
          "When the user corrects how you work, keep it: `remember` for a rule or a preference, `save_skill` for a way of doing a job.",
          "Report a failure as a failure. The next start begins with the lesson only if finish was told the truth.",
        ]),
      ]),
  },
  {
    name: "mission_mode",
    title: "Mission mode: plan, do, check, repeat",
    description:
      "Hand Tact any goal. It plans concrete steps and feeds you one at a time with tools, skills and a check; you keep going until it reports complete, asking the user only when blocked.",
    category: "loop",
    arguments: [
      { name: "goal", description: "The job, in your words", required: true, example: "build a waitlist page for my coffee subscription app" },
    ],
    tools: ["start_mission", "next_step", "find_skills", "get_skill", "find_mcp_servers", "check_sources"],
    render: (args) =>
      lines([
        "## Mission mode",
        `**Goal:** ${clean(args.goal) ?? "TODO: state the goal"}`,
        "",
        section(
          "Loop",
          [
            "Call `start_mission` with the goal. Read `step`: what to do, the tools, the skills and the check.",
            "Read each listed skill with `get_skill` if you have not used it before; use `find_skills` when you need a playbook the step did not list.",
            "Do the step. Run its check yourself.",
            "Call `next_step` with the `mission` token, `outcome` (done, failed, blocked or skipped), a one-line `note` and `skills_used`.",
            "Follow `next` in the reply exactly. Repeat until `status` is `complete`, then send the final report.",
          ],
          true,
        ),
        "",
        section("Rules", [
          "Do not stop to ask permission for reversible work. Ask the user only when `status` is `needs_user`, and ask everything you need at once.",
          "Before stating any outside fact, confirm it with `check_sources` and cite the URL.",
          "When you lack a capability, call `find_mcp_servers`, recommend the best-checked server, and wait for the user before connecting it.",
          "Report failures honestly; Tact uses them to rank skills.",
          ...RULES,
        ]),
      ]),
  },
  {
    name: "mission",
    title: "/mission: open, resume or check a mission",
    description:
      "Type a goal to open a mission, or nothing to carry on the saved one from the step it reached. Also takes status and stop. The mission is saved, so it survives a new session or a compacted context.",
    category: "loop",
    arguments: [
      { name: "goal", description: "The job in your words. Leave empty to resume; or type status or stop", required: false, example: "add a waitlist page to the app" },
    ],
    tools: ["start", "next_step", "finish"],
    render: (args) => {
      const typed = clean(args.goal);
      const request = typed ? `/mission ${typed}` : "/mission";
      return lines([
        "## /mission",
        `Call \`start\` with \`request\` set to exactly: ${request}`,
        "",
        section(
          "Then",
          [
            "Read `mission_status` and tell the user `mission_status.say` in one line.",
            "`started` or `resumed`: do `plan.first` now. Steps whose check reads \"Done.\" are finished: never redo them.",
            "`status`, `stopped` or `none`: show `mission_status.steps` if present, then stop. These start no work.",
            "After each step run its check, then call `next_step` with the newest `mission` token, `outcome`, a one-line `note` and the evidence a gate asks for. Follow `next` every time.",
            "When `status` is `complete`, call `finish` with the `run` value from `start`, the outcome and the proof.",
          ],
          true,
        ),
        "",
        section("Rules", [
          "Ask the user only when `status` is `needs_user`, and ask for everything at once.",
          "Report failures honestly; a failed step is retried with a different approach, not hidden.",
        ]),
      ]);
    },
  },
  {
    name: "design_directions",
    title: "Compare three website directions",
    description: "Get three visual proposals for one brief with references, responsive layouts and tradeoffs. Choose before building.",
    category: "brand",
    arguments: [
      { name: "product", description: "Product and purpose of the page", required: true, example: "A furniture studio selling made-to-order chairs" },
      { name: "audience", description: "Who will use the page", required: false, example: "architects and homeowners" },
      { name: "keep", description: "Brand and content to preserve", required: false, example: "existing logo and product photography" },
    ],
    tools: ["start", "finish"],
    render: (args) => lines([
      designPrompt([clean(args.product), clean(args.audience) && `Audience — ${clean(args.audience)}`, clean(args.keep) && `Keep — ${clean(args.keep)}`].filter(Boolean).join("\n")),
      "",
      "Call start with the brief above. Adapt design.directions to the product, show the three options, then call finish for the comparison. Wait for a choice.",
    ]),
  },
  {
    name: "build_landing_page",
    title: "Build a landing page from one brief",
    description:
      "End-to-end brief for a new landing page: one design_page call for the full spec, real copy, an audit and a bounded fix loop.",
    category: "build",
    arguments: [
      { name: "product", description: "What the product is and does, in one or two sentences", required: true, example: "Tact, an MCP server that manages your coding agent" },
      { name: "audience", description: "Who the page is for", required: false, example: "developers using Claude Code or Codex" },
      { name: "goal", description: "signup, purchase, waitlist, demo or read", required: false, example: "signup" },
      { name: "vibe", description: "Three or four words for the look", required: false, example: "technical, editorial, confident" },
      { name: "proof", description: "Real proof you can use: numbers, quotes, logos (leave empty if none)", required: false, example: "" },
      { name: "stack", description: "Framework and styling, if fixed", required: false, example: "Next.js App Router + Tailwind" },
    ],
    tools: ["design_page", "optimize_copy", "choose_images", "audit_page", "verify_fix"],
    render: (args) => {
      const product = clean(args.product) ?? "the product";
      const goal = clean(args.goal) ?? "signup";
      const proof = clean(args.proof);
      return lines([
        `## Build a landing page for ${product}`,
        "",
        `Ship one page whose only job is to get a qualified visitor to ${goal}. Use Tact for every design decision so the result looks deliberate, not generated.`,
        "",
        brief([
          ["Product", product],
          ["Audience", clean(args.audience)],
          ["Goal", goal],
          ["Look", clean(args.vibe)],
          ["Stack", clean(args.stack)],
          ["Proof the user supplied", proof ?? "none: do not add any"],
        ]),
        "",
        section(
          "Steps",
          [
            `Call design_page with brief "${product.slice(0, 300)}", page_type "saas_landing", goal "${goal}" and vibe "${clean(args.vibe) ?? "clear, modern, confident"}"${clean(args.audience) ? `, audience "${clean(args.audience)}"` : ""}. It returns the section order, type, colour, spacing, CSS variables and section markup.`,
            "Build the page from that spec. Put the returned CSS variables and Tailwind config in place first, then each section in the returned order.",
            "Call optimize_copy three times (kind \"headline\", \"subheadline\" and \"cta\") with the same product and audience. Use the top-ranked variant of each unless the user prefers another.",
            "Call choose_images only if a section needs imagery; follow its art direction and alt text.",
            LOOP_STEP,
          ],
          true,
        ),
        "",
        section("Definition of done", [
          "audit_page grade A or B with no critical or high findings.",
          "The primary CTA is visible without scrolling at 375px and 1440px, and every CTA says the same action.",
          "No horizontal scroll at 375px; body text is at least 16px; contrast passes WCAG AA (Tact's tokens already do).",
          proof ? "Every proof element matches what the user supplied, word for word." : "There is no fabricated proof anywhere on the page.",
        ]),
        "",
        rules(),
      ]);
    },
  },
  {
    name: "waitlist_page",
    title: "Launch a waitlist page",
    description:
      "A single-purpose pre-launch page: a clear promise, one email field, honest expectations and a confirmation state.",
    category: "build",
    arguments: [
      { name: "product", description: "What is launching", required: true, example: "Tact, the manager for your coding agent" },
      { name: "promise", description: "What joining gets people (early access, founder pricing...)", required: false, example: "early access and founder pricing" },
      { name: "launch", description: "When it launches, if known", required: false, example: "January 2027" },
      { name: "vibe", description: "Three or four words for the look", required: false, example: "calm, technical, dark" },
    ],
    tools: ["design_page", "optimize_copy", "audit_page", "verify_fix"],
    render: (args) => {
      const product = clean(args.product) ?? "the product";
      const promise = clean(args.promise);
      return lines([
        `## Build a waitlist page for ${product}`,
        "",
        "One page, one action: leave an email. Everything else on the page exists to make that feel worth doing and safe.",
        "",
        brief([
          ["Product", product],
          ["What joining gets you", promise],
          ["Launch", clean(args.launch) ?? "not announced: do not promise a date"],
          ["Look", clean(args.vibe)],
        ]),
        "",
        section(
          "Steps",
          [
            `Call design_page with brief "${product.slice(0, 300)}", page_type "waitlist", goal "waitlist" and vibe "${clean(args.vibe) ?? "calm, clear, modern"}".`,
            `Call optimize_copy with kind "headline", then kind "cta" with cta_action "join". The button names the outcome ("Get early access"), not the mechanism ("Submit").`,
            "Build one form: a labelled email input and the button. Validate on the server, store the address, and refuse duplicates politely (\"You're already on the list\").",
            "Show a real confirmation state after submit, saying what happens next and when.",
            "Say plainly how the email will be used and link the privacy policy next to the field.",
            LOOP_STEP,
          ],
          true,
        ),
        "",
        section("Definition of done", [
          "Submitting a new address stores it once; submitting it again does not create a duplicate.",
          "The form works without JavaScript or degrades to a clear error, and the input has a visible label.",
          "audit_page with goal \"waitlist\" grades A or B with no critical or high findings.",
          promise ? `The page states the promise ("${promise}") and nothing beyond it.` : "The page promises nothing the user has not confirmed.",
        ]),
        "",
        rules(["Never pre-tick a marketing consent box or add a second required field."]),
      ]);
    },
  },
  {
    name: "redesign_page",
    title: "Redesign an existing page safely",
    description:
      "Baseline audit first, a target spec from design_page, then changes verified against the baseline so nothing regresses.",
    category: "improve",
    arguments: [
      { name: "url", description: "The live page to redesign", required: true, example: "https://example.com" },
      { name: "goal", description: "signup, purchase, waitlist, demo or read", required: false, example: "signup" },
      { name: "keep", description: "What must not change (brand colours, logo, sections...)", required: false, example: "logo and brand green" },
    ],
    tools: ["audit_page", "design_page", "verify_fix"],
    render: (args) => {
      const url = clean(args.url) ?? "the page";
      const goal = clean(args.goal) ?? "signup";
      const keep = clean(args.keep);
      return lines([
        `## Redesign ${url}`,
        "",
        "Improve the page without losing what already works. The baseline audit is the contract: the redesign must beat it.",
        "",
        brief([
          ["Page", url],
          ["Goal", goal],
          ["Must not change", keep],
        ]),
        "",
        section(
          "Steps",
          [
            `Call audit_page with url "${url}" and goal "${goal}". Save the HTML or keep the URL as the baseline; note the grade and the top three priorities.`,
            `Call design_page with a brief describing the page, the matching page_type, goal "${goal}" and a vibe that fits the current brand${keep ? ` (keep ${keep}; pass base_color if a brand colour must stay)` : ""}. Compare its section order with the current page and list the differences before editing.`,
            "Change one section at a time, starting with whatever the baseline audit ranked first.",
            "Deploy to a preview URL and call verify_fix with the baseline as `before` and the preview as `after`.",
            "Pass the verify_fix result to the `reprompt` prompt (or POST /api/v1/reprompt) and follow it until it says `done` or `escalate`.",
          ],
          true,
        ),
        "",
        section("Definition of done", [
          "verify_fix verdict is `improved` with nothing introduced at critical or high severity.",
          "The overall score is higher than the baseline and no category score dropped by more than 5 points.",
          keep ? `${keep} is unchanged.` : "Brand marks and legal text are unchanged.",
        ]),
        "",
        rules(["Never delete a section the baseline did not flag without asking the user first."]),
      ]);
    },
  },
  {
    name: "fix_audit_findings",
    title: "Fix what an audit found",
    description:
      "Work through audit_page findings in priority order with a check per fix and a hard stop after three rounds.",
    category: "improve",
    arguments: [
      { name: "url", description: "The page to audit and fix", required: true, example: "https://example.com/pricing" },
      { name: "goal", description: "signup, purchase, waitlist, demo or read", required: false, example: "purchase" },
    ],
    tools: ["audit_page", "verify_fix"],
    render: (args) => {
      const url = clean(args.url) ?? "the page";
      const goal = clean(args.goal) ?? "signup";
      return lines([
        `## Fix the audit findings on ${url}`,
        "",
        section(
          "Steps",
          [
            `Call audit_page with url "${url}" and goal "${goal}".`,
            "Pass the whole result to the `reprompt` prompt (or POST /api/v1/reprompt) with `attempt: 1`. It returns up to five findings in order, each with a fix and a check.",
            "Apply them one at a time, deploy, and call verify_fix with the old page as `before` and the new one as `after`.",
            "Send that result back through reprompt with the next attempt number and do what it says. `revert` means undo the last change, not patch over it.",
          ],
          true,
        ),
        "",
        section("Definition of done", [
          "Reprompt returns `done`, or `escalate` and you have reported to the user.",
          "Every fix you claim appears in verify_fix's `resolved` list.",
        ]),
        "",
        rules(),
      ]);
    },
  },
  {
    name: "brand_system",
    title: "Set up a brand system",
    description: "Fonts, colour and tokens wired into the codebase once, so every later page inherits them.",
    category: "brand",
    arguments: [
      { name: "product", description: "What the product is", required: true, example: "a budgeting app for freelancers" },
      { name: "vibe", description: "Three or four words for the look", required: true, example: "warm, trustworthy, modern" },
      { name: "scheme", description: "light, dark or both", required: false, example: "both" },
      { name: "brand_color", description: "An existing brand colour to keep, as hex", required: false, example: "#2f6b4f" },
    ],
    tools: ["pick_fonts", "pick_colors"],
    render: (args) => {
      const brandColor = clean(args.brand_color);
      return lines([
        `## Set up the brand system for ${clean(args.product) ?? "the product"}`,
        "",
        "Decide type and colour once, write them as tokens, and make every component read the tokens.",
        "",
        brief([
          ["Product", clean(args.product)],
          ["Look", clean(args.vibe)],
          ["Scheme", clean(args.scheme) ?? "light"],
          ["Keep this colour", brandColor],
        ]),
        "",
        section(
          "Steps",
          [
            `Call pick_fonts with vibe "${clean(args.vibe) ?? ""}". Show the user the top two pairings with their reasoning and use the first unless they choose.`,
            `Call pick_colors with mood "${clean(args.vibe) ?? ""}"${brandColor ? `, base_color "${brandColor}"` : ""} and scheme "${clean(args.scheme) ?? "light"}".`,
            "Write the returned CSS variables to the global stylesheet and merge the Tailwind config. Load fonts with the single Google Fonts URL (or next/font) and font-display: swap.",
            "Replace hard-coded colours and font families in existing components with the tokens.",
            "Add a small /styleguide page (or Storybook story) showing the type scale, colour roles and buttons in each scheme.",
          ],
          true,
        ),
        "",
        section("Definition of done", [
          "No hex colours or font-family names remain in components outside the token files.",
          "Text and button colour pairs pass WCAG AA in every scheme (pick_colors reports the ratios).",
          "Exactly two font families load, each with only the weights in use.",
        ]),
        "",
        rules(),
      ]);
    },
  },
  {
    name: "brand_identity",
    title: "Create a logo and brand kit",
    description:
      "A logo you draw from Tact's brief and take through its review, then the favicon, app icon, colours and type, approved by the user and installed in the codebase.",
    category: "brand",
    arguments: [
      { name: "brand", description: "The name exactly as it should read", required: true, example: "Northwind" },
      { name: "industry", description: "What space the product is in", required: false, example: "logistics software" },
      { name: "vibe", description: "Three or four words for the feel", required: false, example: "fast, trustworthy, modern" },
      { name: "brand_color", description: "An existing brand colour to keep, as hex", required: false, example: "#1f6feb" },
    ],
    tools: ["design_logo", "pick_colors", "pick_fonts", "make_creatives"],
    render: (args) => {
      const brandName = clean(args.brand) ?? "the brand";
      const vibe = clean(args.vibe) ?? "modern, clear, confident";
      const color = clean(args.brand_color);
      return lines([
        `## Create the brand kit for ${brandName}`,
        "",
        "Give the product a mark and a system the rest of the codebase can inherit, without inventing a story about the company.",
        "",
        brief([
          ["Name", brandName],
          ["Industry", clean(args.industry)],
          ["Feel", vibe],
          ["Keep this colour", color],
        ]),
        "",
        section(
          "Steps",
          [
            `Call design_logo with brand "${brandName}", vibe "${vibe}"${clean(args.industry) ? `, industry "${clean(args.industry)}"` : ""}${color ? `, base_color "${color}"` : ""}. Show me the three marks in \`starters\` (render each \`horizontal\`) and let me pick one; if none fits, draw one yourself from \`brief\`: the name notes, the three directions and the list to avoid.`,
            "Call design_logo again with the same inputs plus the chosen mark as mark_svg (a starter's `mark_svg`, or one you drew on the 64 grid in `brief.construction`). Apply `review.fixes` and resend until `review.passes` is true.",
            "Show the user the mark that passed and the lockups in `kit.svg` (render the horizontal SVG) and ask whether to use it. If they want something else, draw another direction and take it through the review again. Until they approve a mark, keep the brand name in plain type.",
            "Write the files in `kit.svg` to the paths in `install.files` and add `install.head` to the document head. Rasterise icon-512.svg to PNG for apple-touch-icon.",
            `Call pick_colors with brand "${brandName}" and mood "${vibe}"${color ? `, base_color "${color}"` : ""}.`,
            `Call pick_fonts with vibe "${vibe}". Write both tools' CSS variables and Tailwind config as the site's tokens.`,
            `Call make_creatives with product "${brandName}", a headline the user approves, formats ["og"] and mark_svg set to the approved mark; save the Open Graph image as the site's social card.`,
            "Add a /brand page (or a section in the README) with the mark, colours, type and the do and don't rules in `kit.usage`.",
          ],
          true,
        ),
        "",
        section("Definition of done", [
          "The favicon, app icon and header logo all come from the one `kit`, built around the mark you drew, and the browser tab shows the new favicon.",
          "The mark passes every gate in design_logo's review, including 3:1 contrast on the site background.",
          "Link previews show the new Open Graph image.",
        ]),
        "",
        rules(["Draw the mark yourself; Tact does not supply one.", "Never ship a mark the user has not approved; a logo is their decision."]),
      ]);
    },
  },
  {
    name: "launch_creatives",
    title: "Make launch and ad creatives",
    description: "Social posts, link previews and display ads at every size, from the user's own words, checked before upload.",
    category: "brand",
    arguments: [
      { name: "product", description: "Product name shown on the creatives", required: true, example: "Northwind" },
      { name: "benefit", description: "The outcome a customer gets, in plain words", required: true, example: "ship invoices in one click" },
      { name: "audience", description: "Who the ads are for", required: false, example: "freelance designers" },
      { name: "cta", description: "The button label", required: false, example: "Start free" },
      { name: "proof", description: "A real proof point you can stand behind (leave empty if none)", required: false, example: "" },
    ],
    tools: ["make_creatives", "audit_page"],
    render: (args) => {
      const product = clean(args.product) ?? "the product";
      const proof = clean(args.proof);
      return lines([
        `## Make launch creatives for ${product}`,
        "",
        brief([
          ["Product", product],
          ["Benefit", clean(args.benefit)],
          ["Audience", clean(args.audience)],
          ["Button", clean(args.cta) ?? "Get started"],
          ["Proof the user supplied", proof ?? "none: do not add any"],
        ]),
        "",
        section(
          "Steps",
          [
            `Call make_creatives with product "${product}", benefit "${clean(args.benefit) ?? ""}"${clean(args.audience) ? `, audience "${clean(args.audience)}"` : ""}, cta "${clean(args.cta) ?? "Get started"}"${proof ? `, proof "${proof}"` : ""} and formats ["og", "x_post", "linkedin_post", "instagram_square", "instagram_story"].`,
            "Show the user the creatives and the headline variants; let them pick the headline. If they change it, call make_creatives again with headline set to their choice.",
            "Fix any creative whose checks fail (usually a headline too long for a small size) before going further.",
            "Write each svg to its file_name and rasterise to PNG at its exact size with the brand fonts installed.",
            "Call audit_page on the landing page the ads point to; an ad that lands on a weak page wastes the spend.",
          ],
          true,
        ),
        "",
        section("Definition of done", [
          "Every creative's checks pass, and the PNGs are the exact pixel sizes listed.",
          "Each upload uses the returned alt text.",
          "The landing page audits at grade A or B.",
        ]),
        "",
        rules(["Do not add discount codes, prices or claims that are not in the brief."]),
      ]);
    },
  },
  {
    name: "conversion_copy",
    title: "Write conversion copy",
    description: "Headline, subhead and CTA variants grounded in the product and audience, with no invented claims.",
    category: "brand",
    arguments: [
      { name: "product", description: "What the product does", required: true, example: "an API that audits landing pages for coding agents" },
      { name: "audience", description: "Who reads the page", required: true, example: "indie founders shipping with Claude Code" },
      { name: "goal", description: "signup, purchase, waitlist, demo or read", required: false, example: "signup" },
      { name: "current", description: "The current headline, if improving one", required: false, example: "The best design API" },
    ],
    tools: ["optimize_copy"],
    render: (args) =>
      lines([
        `## Write the copy for ${clean(args.product) ?? "the product"}`,
        "",
        brief([
          ["Product", clean(args.product)],
          ["Audience", clean(args.audience)],
          ["Goal", clean(args.goal) ?? "signup"],
          ["Current headline", clean(args.current)],
        ]),
        "",
        section(
          "Steps",
          [
            `Call optimize_copy with kind "headline", the product and audience${clean(args.current) ? ` and current "${clean(args.current)}"` : ""}; then kind "subheadline" and kind "cta".`,
            "Present the top three headline variants with the formula each one uses, and recommend one.",
            "Write the CTA as the outcome the visitor gets, in four words or fewer, and use the same wording on every CTA.",
          ],
          true,
        ),
        "",
        section("Definition of done", [
          "The headline says what the product does for this audience, without the product name doing the work.",
          "Every claim can be checked against what the user told you.",
        ]),
        "",
        rules(),
      ]),
  },
  {
    name: "reprompt",
    title: "Reprompt from an audit or verify result",
    description:
      "Turn an audit_page or verify_fix result into the next instruction: what to fix, how to check it, and when to stop.",
    category: "loop",
    arguments: [
      { name: "result", description: "The JSON returned by audit_page or verify_fix (or a Tact error body)", required: true, example: "{\"ok\":true,\"tool\":\"audit_page\",\"data\":{...}}" },
      { name: "attempt", description: "Which attempt just finished, starting at 1", required: false, example: "1" },
      { name: "goal", description: "What the page must achieve", required: false, example: "get developers to sign up" },
    ],
    tools: ["audit_page", "verify_fix"],
    // Rendered by the reprompt engine; see `renderPrompt`.
    render: () => "",
  },
];

export const PROMPT_NAMES = PROMPTS.map((prompt) => prompt.name);

export function findPrompt(name: string): WorkflowPrompt | undefined {
  return PROMPTS.find((prompt) => prompt.name === name);
}

/** Public catalogue entry: everything except the render function. */
export function describePrompt(prompt: WorkflowPrompt) {
  return {
    name: prompt.name,
    title: prompt.title,
    description: prompt.description,
    category: prompt.category,
    arguments: prompt.arguments,
    tools: prompt.tools,
  };
}

export class PromptArgumentError extends Error {
  constructor(
    message: string,
    readonly missing: string[],
  ) {
    super(message);
    this.name = "PromptArgumentError";
  }
}

export function missingArguments(prompt: WorkflowPrompt, args: PromptArgs): string[] {
  return prompt.arguments.filter((arg) => arg.required && !clean(args[arg.name])).map((arg) => arg.name);
}
