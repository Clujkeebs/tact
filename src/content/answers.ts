import type { GuidePage } from "./guides";

/**
 * Answer pages: one real question each, answered in the first two sentences.
 *
 * The general advice on every page has to be useful to a reader who never uses
 * Tact; the `tact` field says once, plainly, where Tact fits. Facts about Tact
 * come from the tool registry, the docs page and the README. Setup commands use
 * `{origin}` so they show the deployment they are read on.
 */

const DATE = "2026-12-14";

type AnswerInput = Omit<GuidePage, "kind" | "date"> & { date?: string };

const answer = (page: AnswerInput): GuidePage => ({ kind: "answer", date: DATE, ...page });

export const ANSWERS: GuidePage[] = [
  answer({
    slug: "what-is-an-mcp-server-for-web-design",
    question: "What is an MCP server for web design?",
    title: "What is an MCP server for web design?",
    description:
      "An MCP server for web design gives a coding agent typed tools for fonts, colour, layout, copy and page audits, so it applies measured decisions instead of guessing.",
    tag: "MCP",
    answer:
      "An MCP server for web design is a service a coding agent connects to over the Model Context Protocol to get design decisions as structured data: font pairings, colour palettes with contrast ratios, section order, copy variants and page audits. The agent calls a tool, receives JSON it can paste into the project, and applies it, instead of inventing a new look on every run.",
    sections: [
      {
        heading: "How it works",
        paragraphs: [
          "The Model Context Protocol (MCP) is an open standard for connecting AI clients to external tools. A client such as Claude Code, Cursor or Codex connects to a server, lists the tools it offers, and calls them with typed arguments while it works.",
          "A design server uses that channel for decisions a language model is poor at making from memory. Type scales, contrast ratios and audit scores are numbers, and numbers are better computed than recalled.",
        ],
        steps: [
          "You add the server's URL to your client once.",
          "The agent reads the tool list and each tool's input schema.",
          "Before writing UI, the agent calls a tool with a short brief, for example the industry and the mood.",
          "The server returns tokens and reasoning as JSON: CSS variables, a Tailwind config, a section order.",
          "The agent applies the result, then calls an audit tool on the built page to check its own work.",
        ],
      },
      {
        heading: "What to look for in one",
        paragraphs: [
          "Not every server that mentions design does the same job. These are the properties that matter when the output ends up in production code.",
        ],
        bullets: [
          "Deterministic output: the same brief returns the same answer, so a rerun does not change the brand.",
          "Measured values: contrast ratios are calculated for each colour pair and reported.",
          "Copy-ready formats: CSS variables and framework config, with no translation step.",
          "A check as well as a suggestion: a tool that scores the built page and lists fixes in priority order.",
          "Honest scope: it says what it does not measure.",
        ],
      },
    ],
    table: {
      caption: "A design MCP server compared with other ways to guide an agent",
      columns: ["Approach", "What the agent receives", "Can it check the result?"],
      rows: [
        ["Prompt only", "A description of taste", "No"],
        ["Rules file in the repository", "Fixed instructions and tokens", "No"],
        ["Component library", "Ready-made parts", "No"],
        ["Design MCP server", "Decisions as JSON for this brief", "Yes, if it includes an audit tool"],
      ],
    },
    tact: "Tact is an MCP server of this kind, hosted at {origin}/mcp. It is the manager for your coding agent: start hands the agent your rules, your skills and the servers, plugins and connectors you have installed, with a plan and checks, and finish keeps the lesson for the next task. Its design tools return fonts, colour, layout, copy and imagery decisions as JSON, design_page composes a whole page specification from one brief, and audit_page scores the built page from 0 to 100 with prioritised fixes.",
    faqs: [
      {
        q: "Is an MCP server the same as an API?",
        a: "It is an API with a standard handshake. MCP defines how a client discovers tools, reads their schemas and calls them, so one configuration entry works in every MCP client instead of one integration per tool.",
      },
      {
        q: "Does a design MCP server generate the page for me?",
        a: "Usually not. It returns the decisions and the agent writes the code in your project, using your framework and components. That keeps the output in your repository and under your control.",
      },
      {
        q: "Do I need MCP to use design tools from an agent?",
        a: "No. Any agent that can make an HTTP request can call a REST endpoint. MCP is the more convenient path because the client handles discovery and the agent sees the tools without extra instructions.",
      },
    ],
    related: [
      "add-an-mcp-server-to-claude-code-cursor-or-codex",
      "make-claude-code-build-better-looking-websites",
      "mcp-or-rest-api-for-agent-tools",
    ],
    links: [
      { text: "MCP setup in the docs", href: "/docs#mcp" },
      { text: "The MCP call sequence that gives a coding agent taste", href: "/blog/mcp-design-sequence" },
      { text: "Tact compared with design-system MCP servers", href: "/compare/tact-vs-design-system-mcp-servers" },
    ],
  }),

  answer({
    slug: "make-claude-code-build-better-looking-websites",
    question: "How do I make Claude Code build better-looking websites?",
    title: "How to make Claude Code build better-looking websites",
    description:
      "Give Claude Code design decisions before it writes UI: one type pairing, a contrast-checked palette, a section order and an audit it must pass before done.",
    tag: "Claude Code",
    answer:
      "Give Claude Code the design decisions before it writes any UI, and make it check the built page against a score before it says it is finished. In practice that means fixed type and colour tokens, a section order for the page type, real copy, and an audit step in the loop.",
    sections: [
      {
        heading: "Why the default output looks the same",
        paragraphs: [
          "A model asked to make a page look good falls back on the most common patterns it has seen: a centred hero, a gradient, three feature cards, a default sans-serif. Nothing in the prompt rules those out, so they win.",
          "The fix is to remove the open questions. Each decision you supply is one the model no longer fills with an average.",
        ],
      },
      {
        heading: "A workflow that works",
        paragraphs: ["These steps apply to any project and any toolset."],
        steps: [
          "Write a three-line brief: who the page is for, what it should make them do, and the mood in two or three adjectives.",
          "Fix the type first. One heading family, one body family and a scale with sizes and line heights, stored as CSS variables.",
          "Fix the palette. Name the roles (background, surface, text, muted text, accent, border) and check text contrast before any component exists.",
          "Choose the section order for the page type before writing sections, so the page has a structure and not a pile of blocks.",
          "Supply the real headline, call to action and proof. Tell the agent not to invent testimonials, numbers or logos.",
          "Put all of it in CLAUDE.md so each session starts from the same rules.",
          "After the build, run an audit and have the agent fix the top findings before it reports back.",
        ],
      },
      {
        heading: "What to put in CLAUDE.md",
        paragraphs: [
          "Keep the file short and specific. Rules that name a token or a file are followed more reliably than adjectives.",
        ],
        bullets: [
          "The font families and where the scale is defined.",
          "The colour roles and the rule that components use roles, not raw hex values.",
          "The spacing scale and the maximum content width.",
          "What must never be invented: proof, statistics, customer names.",
          "The definition of done, for example an audit grade and a passing build.",
        ],
      },
    ],
    table: {
      caption: "Vague prompts and the specific instruction that replaces them",
      columns: ["Instead of", "Tell the agent"],
      rows: [
        ["Make it look modern", "Use these two font families and this type scale"],
        ["Use nice colours", "Use these colour roles; text pairs must pass WCAG AA"],
        ["Add a hero and some features", "Follow this section order for a SaaS landing page"],
        ["Write a catchy headline", "Use this headline, or propose three with the framework named"],
        ["Check it looks good", "Audit the page and fix the top three findings"],
      ],
    },
    tact: "Tact supplies each of those decisions over MCP so you do not have to write them by hand. design_page returns the layout, type scale, WCAG-checked palette and spacing tokens for a brief in one call, audit_page grades the built page, and export_rules writes what Tact has learned about your preferences into CLAUDE.md. Add it with one command: claude mcp add --transport http tact {origin}/mcp, then sign in or pass an API key header.",
    faqs: [
      {
        q: "Does a longer prompt fix it?",
        a: "Only partly. A longer prompt can describe taste, but it cannot return a measured contrast ratio or a score for the finished page. Decisions as data and a check after the build do more than extra adjectives.",
      },
      {
        q: "Should I give Claude Code a screenshot to copy?",
        a: "A reference helps with mood and layout, but tokens still need to be written down, or the next session will drift. Use the reference to choose the tokens, then make the tokens the rule.",
      },
      {
        q: "Does this work with a component library?",
        a: "Yes. A component library gives the agent parts; the type, colour and layout decisions tell it how to theme and arrange them. The two solve different problems.",
      },
    ],
    related: [
      "stop-ai-generated-sites-looking-generic",
      "make-cursor-follow-a-design-system",
      "add-an-mcp-server-to-claude-code-cursor-or-codex",
    ],
    links: [
      { text: "Font pairing generator", href: "/font-pairing-generator" },
      { text: "Colour palette generator", href: "/color-palette-generator" },
      { text: "Guided prompts for coding agents", href: "/prompts" },
    ],
  }),

  answer({
    slug: "make-cursor-follow-a-design-system",
    question: "How do I make Cursor follow a design system?",
    title: "How to make Cursor follow a design system",
    description:
      "Put the design system where Cursor reads it on every request: tokens in code, short rules in .cursor/rules, and a check that fails when a raw value slips in.",
    tag: "Cursor",
    answer:
      "Put the design system where Cursor reads it on every request and make violations fail a check. That means tokens defined once in code, a short rules file under .cursor/rules that names those tokens, and a lint or audit step the agent runs before it finishes.",
    sections: [
      {
        heading: "Three layers that keep an agent on the system",
        paragraphs: [
          "Agents follow a design system for the same reason people do: the right thing is the easy thing, and the wrong thing gets caught.",
        ],
        steps: [
          "Define tokens in one file. CSS variables or a Tailwind theme for colour roles, type scale, spacing and radius. Components reference tokens only.",
          "Write project rules. In .cursor/rules, state where the tokens live, which components to reuse, and what is not allowed, such as raw hex values or new font families.",
          "Add a check. A lint rule, a test or a page audit that the agent runs and must pass. Rules without a check erode over a long session.",
        ],
      },
      {
        heading: "Writing rules Cursor will actually follow",
        paragraphs: [
          "Short, concrete rules beat long style guides. Each rule should be something a reviewer could verify by reading the diff.",
        ],
        bullets: [
          "Name files and tokens: say which file holds the theme and which variable is the accent colour.",
          "State prohibitions plainly: no inline colours, no new spacing values, no extra font weights.",
          "Give one example of a correct component, not ten.",
          "Keep the file under a page so it stays in context.",
          "Update it when you correct the agent, so the same mistake is not repeated next session.",
        ],
      },
    ],
    table: {
      caption: "Where each part of a design system should live",
      columns: ["Part", "Where it lives", "Who enforces it"],
      rows: [
        ["Colour, type and spacing tokens", "Theme file in the repository", "Lint rule or code review"],
        ["Usage rules and prohibitions", ".cursor/rules", "The agent, on every request"],
        ["Component patterns", "Shared components and one example", "Code review"],
        ["Page quality", "Audit run after the build", "A score the agent must reach"],
      ],
    },
    tact: "Tact covers the parts that are tedious to write and easy to forget. pick_fonts, pick_colors and design_page return the tokens as CSS variables and a Tailwind config, remember stores each rule you state, and export_rules writes those rules into .cursor/rules (or CLAUDE.md, AGENTS.md, Windsurf or Copilot instructions). Cursor connects through .cursor/mcp.json pointing at {origin}/mcp.",
    faqs: [
      {
        q: "Why does Cursor ignore my design system after a while?",
        a: "Usually because the rules were given in chat and scrolled out of context, or because they were written as preferences with nothing checking them. Move them into the rules file and add a check.",
      },
      {
        q: "Should tokens go in the rules file or in code?",
        a: "In code. The rules file should point to the token file and say how to use it. Duplicating values in prose creates two sources of truth that drift apart.",
      },
      {
        q: "Does the same approach work in other editors?",
        a: "Yes. The file name changes (CLAUDE.md for Claude Code, AGENTS.md for Codex and others) but the three layers are the same: tokens in code, short rules, and a check.",
      },
    ],
    related: [
      "make-claude-code-build-better-looking-websites",
      "make-a-coding-agent-remember-my-rules",
      "pick-a-colour-palette-with-accessible-contrast",
    ],
    links: [
      { text: "Memory and rules export in the docs", href: "/docs#memory" },
      { text: "Tact compared with prompt-only design rules files", href: "/compare/tact-vs-design-rules-files" },
      { text: "Colour palette generator", href: "/color-palette-generator" },
    ],
  }),

  answer({
    slug: "audit-a-landing-page-for-conversions-with-an-ai-agent",
    question: "How do I audit a landing page for conversions with an AI agent?",
    title: "How to audit a landing page for conversions with AI",
    description:
      "Have the agent run fixed checks on the page markup, fix the highest-impact findings first, then compare before and after so each change is shown to help.",
    tag: "Conversion",
    answer:
      "Have the agent run a fixed set of checks against the page's markup, fix the highest-impact findings first, then audit again and compare the two results. Use deterministic checks rather than asking the model for an opinion, because an opinion changes from run to run and cannot be compared.",
    sections: [
      {
        heading: "What a useful audit checks",
        paragraphs: [
          "A conversion audit looks for the reasons a visitor would fail to understand the offer or fail to act on it. Most of them are visible in the HTML.",
        ],
        bullets: [
          "Hierarchy: one h1, headings in order, a clear first screen.",
          "Call to action: present above the fold, specific wording, not competing with three others.",
          "Trust: real proof near the decision, contact details, policies linked.",
          "Clarity: what the product is and who it is for, stated in plain words.",
          "Mobile: a viewport tag, no fixed widths, tap targets that are not crowded.",
          "Speed: image dimensions set, a small number of scripts and stylesheets, a fast first byte.",
        ],
      },
      {
        heading: "The audit loop",
        paragraphs: ["The same loop works whether the checks come from a tool or from your own checklist."],
        steps: [
          "Audit the live URL or the built HTML and record the score and findings.",
          "Sort findings by impact and take the top three to five.",
          "Have the agent fix them, one commit per finding where practical.",
          "Audit again and diff the findings: which were resolved, which persist, which are new.",
          "Stop when the target grade is reached, or after three attempts, and report what is left.",
        ],
      },
      {
        heading: "What an automated audit cannot tell you",
        paragraphs: [
          "An audit of markup does not render the page, so it cannot judge visual contrast, real layout shift or whether the offer itself is attractive. It also cannot replace measured results: only your analytics or an experiment can show that a change raised conversions. Treat the audit as a way to remove known mistakes before you spend traffic on a test.",
        ],
      },
    ],
    table: {
      caption: "Audit categories and an example finding for each",
      columns: ["Category", "Example finding", "Typical fix"],
      rows: [
        ["Hierarchy", "Two h1 elements on the page", "Keep one h1 and demote the other"],
        ["Call to action", "No button in the first screen", "Move the primary action into the hero"],
        ["Trust", "No proof near the sign-up form", "Place a real customer quote or number beside it"],
        ["Clarity", "Headline does not say what the product does", "Rewrite it to name the outcome and the audience"],
        ["Mobile", "Fixed-width container", "Use max-width with fluid padding"],
        ["Speed", "Images without width and height", "Add dimensions to reserve space"],
      ],
    },
    tact: "Tact's audit_page runs this kind of audit as one tool call. It scores a URL or raw HTML from 0 to 100 across hierarchy, call to action, trust, clarity, mobile and speed, and returns prioritised fixes with evidence. verify_fix audits a before and an after copy with the same checks and reports the score change, resolved findings and regressions. Both parse markup and do not render the page, so colour contrast and layout shift are out of scope.",
    faqs: [
      {
        q: "Can an AI agent tell me my conversion rate will go up?",
        a: "No. An audit finds known problems in the page. Whether fixing them changes your conversion rate depends on your traffic and offer, and only measurement on your own site can show it.",
      },
      {
        q: "Should I audit the URL or the HTML?",
        a: "Audit the URL when the page is deployed, so response time is included. Audit raw HTML for a local build or a page behind a login.",
      },
      {
        q: "How many findings should the agent fix at once?",
        a: "Three to five. Smaller batches make it clear which change caused which result, and they are easier to revert if a fix introduces a new problem.",
      },
    ],
    related: [
      "know-if-an-ai-agents-fix-improved-the-page",
      "what-order-should-landing-page-sections-go-in",
      "stop-ai-generated-sites-looking-generic",
    ],
    links: [
      { text: "Landing page audit tool", href: "/landing-page-audit" },
      { text: "audit_page in the docs", href: "/docs#audit_page" },
      { text: "Writing a hero copy brief", href: "/blog/hero-copy-brief" },
      { text: "How big a button should be on a phone", href: "/references/mobile-button-size" },
      { text: "Tact compared with page performance audit tools", href: "/compare/tact-vs-page-performance-audit-tools" },
    ],
  }),

  answer({
    slug: "stop-ai-generated-sites-looking-generic",
    question: "How do I stop AI-generated sites looking generic?",
    title: "How to stop AI-generated sites looking generic",
    description:
      "AI-built sites look alike because the model fills every open decision with the most common pattern. Close the decisions: type, colour, layout, copy and imagery.",
    tag: "Design",
    answer:
      "AI-generated sites look generic because the model fills every decision you leave open with the most common pattern it knows. Close those decisions yourself: choose a specific type pairing, a palette with named roles, a layout suited to the page type, copy that states a real claim, and imagery with a direction.",
    sections: [
      {
        heading: "The five tells of a generic AI page",
        paragraphs: ["Most pages that read as machine-made share the same handful of defaults."],
        bullets: [
          "A purple or blue gradient behind a centred headline.",
          "One default sans-serif at two sizes, with no real scale.",
          "Three equal feature cards with an icon, a title and one line each.",
          "Headlines made of adjectives, such as seamless, powerful and effortless, with no concrete claim.",
          "Invented proof: placeholder logos, round numbers, quotes from people who do not exist.",
        ],
      },
      {
        heading: "Replace each default with a decision",
        paragraphs: [
          "You do not need to be a designer to do this. You need to make the choice explicit so the model has nothing to average.",
        ],
        steps: [
          "Pick a mood in two or three words and choose a heading font that carries it. Pair it with a quiet body font.",
          "Build the palette from one brand colour and name the roles. Use the accent sparingly, on the action you want taken.",
          "Choose a layout for the page type. A pricing page, a waitlist and a product landing page have different section orders.",
          "Write the headline as a claim a competitor could not copy word for word. Include a number only if it is true.",
          "Give imagery a direction: subject, composition and lighting. A real product screenshot usually beats an abstract illustration.",
          "Delete any proof you cannot source.",
        ],
      },
    ],
    table: {
      caption: "Generic defaults and specific alternatives",
      columns: ["Generic default", "Specific alternative"],
      rows: [
        ["Gradient hero", "Flat background from the palette, accent used on one button"],
        ["One font everywhere", "A display heading face with a neutral body face and a full scale"],
        ["Three equal cards", "Features ordered by value, the first given more space"],
        ["Adjective headline", "A headline naming the outcome and the audience"],
        ["Placeholder logos", "No logo strip until you have permission to show real ones"],
      ],
    },
    tact: "Tact turns those decisions into tool calls. pick_fonts and pick_colors return pairings and palettes matched to a mood and an industry, get_layout_patterns returns the section order for sixteen page types, optimize_copy rewrites a headline with a named framework and never invents proof, and choose_images returns art direction with stock search queries. Study real screen layouts in the design references and adapt the evidence to your project.",
    faqs: [
      {
        q: "Is it the model's fault?",
        a: "Not really. A model with no constraints produces the average of what it has seen, and the average landing page is generic. The same model with clear tokens and a brief produces distinct work.",
      },
      {
        q: "Will a design system alone fix it?",
        a: "It fixes consistency, which is half of it. A site can be consistent and still bland. Distinctiveness comes from the specific choices: the typeface, the claim in the headline and the imagery.",
      },
      {
        q: "How do I check the result is not generic?",
        a: "Put it beside two competitor pages and cover the logos. If you cannot tell which is yours, the type, colour or headline is still a default.",
      },
    ],
    related: [
      "make-claude-code-build-better-looking-websites",
      "choose-font-pairings-for-a-landing-page",
      "what-order-should-landing-page-sections-go-in",
    ],
    links: [
      { text: "Design references", href: "/references" },
      { text: "Font pairing generator", href: "/font-pairing-generator" },
      { text: "Tact compared with AI website builders", href: "/compare/tact-vs-ai-website-builders" },
    ],
  }),

  answer({
    slug: "add-an-mcp-server-to-claude-code-cursor-or-codex",
    updated: "2026-12-24",
    question: "How do I add an MCP server to Claude Code, Cursor, VS Code or Codex?",
    title: "How to add an MCP server to Claude Code, Cursor or VS Code",
    description:
      "Add a remote MCP server by giving the client its URL and a credential: one command in Claude Code, an install link or a JSON entry in Cursor and VS Code.",
    tag: "MCP",
    answer:
      "Add a remote MCP server by giving your client the server's URL and a way to authenticate. In Claude Code that is one claude mcp add command, in Cursor it is an entry in .cursor/mcp.json, in VS Code it is MCP: Add Server or an entry in .mcp.json, and in Codex it is an entry in the Codex configuration file.",
    sections: [
      {
        heading: "Claude Code",
        paragraphs: [
          "Claude Code adds remote servers from the command line. Use the HTTP transport for a hosted server and pass a header if the server uses an API key. Servers that support OAuth can be added without a header; the client opens a sign-in page instead.",
        ],
        code: {
          title: "Claude Code",
          code: 'claude mcp add --transport http tact {origin}/mcp \\\n  --header "Authorization: Bearer YOUR_API_KEY"',
        },
      },
      {
        heading: "Cursor",
        paragraphs: [
          "Cursor reads MCP servers from .cursor/mcp.json in the project, or from the global file in your home directory. Add the server under mcpServers with its URL. Cursor opens the sign-in if the server supports OAuth. For a server that takes a key, add a headers entry. Then check the tools appear in Cursor's MCP settings.",
        ],
        code: {
          title: ".cursor/mcp.json",
          code: '{\n  "mcpServers": {\n    "tact": {\n      "url": "{origin}/mcp"\n    }\n  }\n}',
        },
      },
      {
        heading: "VS Code",
        paragraphs: [
          "For Copilot in VS Code, run MCP: Add Server from the Command Palette and paste the URL, or save the server in .mcp.json at the top of the project. VS Code asks you to trust the server, and asks you to sign in if the server supports OAuth. Older guides use .vscode/mcp.json with a servers key. VS Code's own reference marked that format as deprecated when we checked on 24 December 2026.",
        ],
        code: {
          title: ".mcp.json",
          code: '{\n  "mcpServers": {\n    "tact": {\n      "type": "http",\n      "url": "{origin}/mcp",\n      "tools": ["*"]\n    }\n  }\n}',
        },
      },
      {
        heading: "Codex and other clients",
        paragraphs: [
          "Codex keeps MCP servers in its configuration file, and other clients have an equivalent setting. The exact keys change between versions, so check the client's own documentation for the current syntax. A client that only supports local stdio servers can reach a remote server through a bridge such as mcp-remote.",
        ],
        code: {
          title: "Bridge for stdio-only clients",
          code: 'npx -y mcp-remote {origin}/mcp --header "Authorization: Bearer YOUR_API_KEY"',
        },
      },
      {
        heading: "Check that it worked",
        paragraphs: ["After adding a server, confirm the connection before relying on it."],
        steps: [
          "List the client's MCP servers and confirm the new one shows as connected.",
          "Ask the agent to list the tools from that server.",
          "Run one small tool call and read the response.",
          "If the call returns 401, the credential is missing or wrong. If no tools appear, the URL or transport is wrong.",
        ],
      },
    ],
    table: {
      caption: "Where each client stores remote MCP servers",
      columns: ["Client", "Where to add the server", "Authentication"],
      rows: [
        ["Claude Code", "claude mcp add --transport http", "Header flag, or OAuth sign-in"],
        ["Cursor", ".cursor/mcp.json", "OAuth sign-in, or headers in the JSON entry"],
        ["VS Code", ".mcp.json, or MCP: Add Server", "OAuth sign-in, or headers in the JSON entry"],
        ["Claude Desktop", "Connectors in settings", "OAuth sign-in or a request header"],
        ["Codex", "Codex configuration file", "See the Codex documentation"],
        ["stdio-only clients", "mcp-remote bridge", "Header passed to the bridge"],
      ],
    },
    tact: "The commands above use Tact's own endpoint as the example. Tact is a stateless Streamable HTTP server at {origin}/mcp with nothing to install locally. It accepts an API key from the dashboard as a bearer token, or an OAuth sign-in from clients that connect that way. The free plan needs no card.",
    faqs: [
      {
        q: "What is the difference between a local and a remote MCP server?",
        a: "A local server runs as a process on your machine and talks over stdio. A remote server is hosted and reached over HTTPS, so there is nothing to install or keep running.",
      },
      {
        q: "Is it safe to add an MCP server?",
        a: "Treat it like any dependency. Check who runs it, what the tools can do, and what data you send. Prefer servers that scope access to your own account and let you revoke the connection.",
      },
      {
        q: "Can I use the same server in several clients?",
        a: "Yes. Each client keeps its own configuration, but they can all point at the same URL with the same account.",
      },
    ],
    related: [
      "what-is-an-mcp-server-for-web-design",
      "mcp-or-rest-api-for-agent-tools",
      "make-claude-code-build-better-looking-websites",
    ],
    links: [
      { text: "MCP setup in the docs", href: "/docs#mcp" },
      { text: "Sign in with OAuth", href: "/docs#oauth" },
      { text: "Authentication", href: "/docs#authentication" },
      { text: "What an MCP server costs per finished task", href: "/blog/mcp-server-token-cost" },
      { text: "Share memory between Claude Code, Codex and Cursor", href: "/blog/share-memory-between-claude-code-codex-cursor" },
    ],
  }),

  answer({
    slug: "pick-a-colour-palette-with-accessible-contrast",
    question: "How do I pick a colour palette with accessible contrast?",
    title: "How to pick a colour palette with accessible contrast",
    description:
      "Assign colours to roles, then measure each text and background pair. WCAG AA needs 4.5:1 for body text and 3:1 for large text and interface parts.",
    tag: "Colour",
    answer:
      "Start from roles rather than colours: background, surface, text, muted text, accent and border. Then measure the contrast ratio of every text and background pair you will actually use, and adjust lightness until each one meets WCAG AA, which is 4.5:1 for body text and 3:1 for large text and interface components.",
    sections: [
      {
        heading: "The thresholds",
        paragraphs: [
          "WCAG defines contrast as a ratio between 1:1 and 21:1, calculated from the relative luminance of two colours. Level AA is the usual target for websites. Large text means roughly 24px regular or 18.66px bold and above.",
        ],
      },
      {
        heading: "Build the palette in this order",
        paragraphs: ["Working from the largest surfaces to the smallest keeps the number of pairs to check small."],
        steps: [
          "Choose the background and the main text colour. This pair covers most of the page and should clear 7:1 comfortably.",
          "Add a surface colour for cards and a muted text colour. Check muted text against both the background and the surface.",
          "Choose the accent from your brand colour. Check it as a button background against the button's text colour.",
          "If the accent is also used for links, check it as text against the background.",
          "Add border, success, warning and danger colours. Borders and icons that carry meaning need 3:1.",
          "Write every role as a CSS variable and use only the roles in components.",
        ],
      },
      {
        heading: "Common mistakes",
        paragraphs: [],
        bullets: [
          "Checking the accent against white only, when it is used on a tinted surface.",
          "Light grey muted text that passes on white and fails on a card.",
          "White text on a mid-tone brand colour, which often lands near 3:1.",
          "Relying on colour alone for errors and status.",
          "Fixing contrast by changing hue when a change in lightness is what moves the ratio.",
        ],
      },
    ],
    table: {
      caption: "WCAG contrast requirements",
      columns: ["Content", "Level AA", "Level AAA"],
      rows: [
        ["Body text", "4.5:1", "7:1"],
        ["Large text", "3:1", "4.5:1"],
        ["Interface components and meaningful graphics", "3:1", "Not defined"],
        ["Decorative elements and logos", "No requirement", "No requirement"],
      ],
    },
    tact: "Tact's pick_colors does this as one call. It returns a palette with twelve semantic roles, the measured WCAG contrast ratio for each pair, CSS variables and a Tailwind config. Every text pair it returns passes AA; a colour that would fail is adjusted and the change is reported. Pass base_color to derive the palette from your brand hex.",
    faqs: [
      {
        q: "Does my brand colour have to pass contrast?",
        a: "Only where it carries text or meaning. A brand colour that fails as text can still be used for large shapes or decoration, with a darker or lighter variant for buttons and links.",
      },
      {
        q: "Is a contrast ratio enough for accessibility?",
        a: "No. It covers one requirement. Focus states, text size, keyboard access and not relying on colour alone matter as well.",
      },
      {
        q: "Do dark themes follow the same rules?",
        a: "Yes, the ratios are the same. Dark themes tend to fail on muted text and borders, so check those pairs first.",
      },
    ],
    related: [
      "choose-font-pairings-for-a-landing-page",
      "make-cursor-follow-a-design-system",
      "stop-ai-generated-sites-looking-generic",
    ],
    links: [
      { text: "Colour palette generator", href: "/color-palette-generator" },
      { text: "pick_colors in the docs", href: "/docs#pick_colors" },
      { text: "Font pairing generator", href: "/font-pairing-generator" },
    ],
  }),

  answer({
    slug: "get-an-ai-agent-to-finish-a-long-task-without-drifting",
    question: "How do I get an AI agent to finish a long task without drifting?",
    title: "How to keep an AI agent on track through a long task",
    description:
      "Break the job into steps that each have a check, save state outside the context window after every milestone, and review the plan before any work starts.",
    tag: "Agents",
    answer:
      "Break the job into steps that each have a check, save the state of the job outside the context window after every milestone, and review the plan before any work starts. Agents drift when the goal scrolls out of context or when nothing tells them a step failed.",
    sections: [
      {
        heading: "Why agents drift",
        paragraphs: [
          "A long task fills the context window with file contents, tool output and logs. When the client compacts that history, details of the goal and earlier decisions are lost. The agent then continues from a summary and starts solving a slightly different problem.",
          "The second cause is missing feedback. A step with no check is marked done when the agent believes it is done, and errors pile up unseen.",
        ],
      },
      {
        heading: "A structure that holds",
        paragraphs: ["None of this needs special tooling. A markdown file in the repository is enough to start."],
        steps: [
          "Write the goal and a definition of done in one paragraph.",
          "Split the work into steps small enough to finish in one sitting, each with a command or observation that proves it worked.",
          "Review the plan before starting. Look for steps with no check, destructive actions with no guard, and secrets with no home.",
          "After each milestone, write a checkpoint: what is done, what was decided and why, what is next, and which files matter.",
          "When a step fails, record the cause and try a different approach once. If it fails again, stop and ask.",
          "At the start of a new session, read the checkpoint before anything else.",
        ],
      },
    ],
    table: {
      caption: "Signs of drift and what prevents each",
      columns: ["Symptom", "Cause", "Prevention"],
      rows: [
        ["Agent redoes finished work", "State lost in compaction", "Checkpoint after each milestone"],
        ["Agent reports done but the build fails", "Step had no check", "A check on every step"],
        ["Scope grows beyond the request", "Goal no longer in context", "Goal restated in each checkpoint"],
        ["Same mistake repeated across sessions", "Lesson never recorded", "Write lessons to a rules file or memory"],
        ["Agent stops to ask at every step", "No stated permissions", "List what it may do without asking"],
      ],
    },
    tact: "Tact has tools for each of those points. start opens a task with your rules, the lessons from past runs and a plan with checks, and finish records what happened so the next task begins with it. The rest are unmetered: start_mission turns a goal into steps with checks and next_step returns the next instruction until the job is complete, with quality gates on interface work. save_checkpoint and load_checkpoint carry state across compactions and sessions, context_budget plans what to drop when the window is full, and review_plan flags gaps before work begins.",
    faqs: [
      {
        q: "Is a bigger context window the answer?",
        a: "It delays the problem. A larger window still fills up on a long job, and a model attends less reliably to details buried deep in a long history. State kept outside the window is more dependable.",
      },
      {
        q: "How often should the agent save a checkpoint?",
        a: "After every milestone and before any step that produces a lot of output, such as a full test run or a large refactor.",
      },
      {
        q: "What belongs in a checkpoint?",
        a: "The goal, what is finished, decisions and their reasons, the next step, key file paths and open questions. Leave out anything the agent can read again from the repository.",
      },
    ],
    related: [
      "stop-voice-typing-getting-names-wrong-in-ai-chats",
      "make-a-coding-agent-remember-my-rules",
      "know-if-an-ai-agents-fix-improved-the-page",
    ],
    links: [
      { text: "Agent skills library", href: "/skills" },
      { text: "Guided prompts and reprompting", href: "/prompts" },
      { text: "Memory, plan review and rules in the docs", href: "/docs#memory" },
      { text: "Fix the Claude Code \"Prompt is too long\" error", href: "/blog/claude-code-prompt-is-too-long" },
    ],
  }),

  answer({
    slug: "choose-font-pairings-for-a-landing-page",
    question: "How do I choose font pairings for a landing page?",
    title: "How to choose font pairings for a landing page",
    description:
      "Pick one heading face with character and one quiet body face, then define a full type scale. Two families and a consistent scale are enough for most pages.",
    tag: "Typography",
    answer:
      "Choose one heading typeface with some character and one neutral body typeface that stays out of the way, then define a full scale of sizes and line heights. Two families are enough for almost every landing page; the scale matters more than the pairing.",
    sections: [
      {
        heading: "How to choose the pair",
        paragraphs: ["Start from the mood you want a visitor to feel in the first second, and let the heading face carry it."],
        steps: [
          "Name the mood in two or three words, for example technical and calm, or warm and editorial.",
          "Choose the heading face to match: a geometric sans for technical, a serif for editorial, a rounded sans for friendly.",
          "Choose a body face for reading. It should be plain, have open letterforms and work at 16px.",
          "Check the pair differs clearly. Two similar sans-serifs look like a mistake; a serif with a sans, or a display face with a neutral one, looks deliberate.",
          "Confirm both have the weights you need and load only those weights.",
        ],
      },
      {
        heading: "Define the scale",
        paragraphs: [
          "A scale is a short list of named sizes, each with a line height and weight. Display and h1 use tight line heights near 1.05 to 1.15. Body text reads best around 1.5 to 1.7. Keep body text at 16px or larger and limit line length to about 60 to 75 characters.",
          "Store the scale as CSS variables or a Tailwind theme so every component uses the same steps.",
        ],
      },
    ],
    table: {
      caption: "A starting type scale for a landing page",
      columns: ["Role", "Size", "Line height", "Use"],
      rows: [
        ["Display", "3.5 to 4rem", "1.05", "Hero headline"],
        ["h2", "2 to 2.5rem", "1.15", "Section headings"],
        ["h3", "1.25 to 1.5rem", "1.3", "Card and feature titles"],
        ["Body", "1 to 1.125rem", "1.6", "Paragraphs"],
        ["Caption", "0.8 to 0.875rem", "1.4", "Labels and fine print"],
      ],
    },
    tact: "Tact's pick_fonts returns ranked Google Fonts pairings for a mood and an industry, each with a complete type scale, one Google Fonts URL, CSS variables, a Tailwind config and the reasoning. It is deterministic, so the same brief gives the same pairing every time, which stops an agent choosing a new typeface on each run.",
    faqs: [
      {
        q: "Can I use one font for everything?",
        a: "Yes. A single family with a good range of weights and a clear scale is a sound choice. The scale and spacing do most of the work.",
      },
      {
        q: "How many font weights should I load?",
        a: "Two or three: regular for body, medium or semibold for emphasis, and the heading weight. Each extra weight adds a file to download.",
      },
      {
        q: "Are Google Fonts good enough for a product site?",
        a: "Yes. The library includes well-made families used widely on production sites. Self-host the files if you want to avoid a third-party request.",
      },
    ],
    related: [
      "pick-a-colour-palette-with-accessible-contrast",
      "stop-ai-generated-sites-looking-generic",
      "what-order-should-landing-page-sections-go-in",
    ],
    links: [
      { text: "Font pairing generator", href: "/font-pairing-generator" },
      { text: "pick_fonts in the docs", href: "/docs#pick_fonts" },
      { text: "Logo coach", href: "/logo-coach" },
      { text: "Heading sizes on desktop and mobile", href: "/references/heading-size-desktop-vs-mobile" },
    ],
  }),

  answer({
    slug: "what-order-should-landing-page-sections-go-in",
    question: "What order should landing page sections go in?",
    title: "What order should landing page sections go in?",
    description:
      "A dependable order: hero, proof, problem and solution, features by value, how it works, objections, final call to action. Each section answers the next question.",
    tag: "Layout",
    answer:
      "A dependable order for a product landing page is hero, proof, problem and solution, features in descending order of value, how it works, objection handling, then a final call to action. Each section answers the question the previous one raises, so the order follows the reader's doubts rather than the company's org chart.",
    sections: [
      {
        heading: "What each section is for",
        paragraphs: ["Read the list as a conversation with a visitor who has never heard of the product."],
        steps: [
          "Hero: what is this, who is it for, and what should I do? One claim and one primary action.",
          "Proof: why should I believe it? Real logos, numbers or a quote, directly under the hero.",
          "Problem and solution: do you understand my situation? Name the pain, then the change.",
          "Features: what do I get? Order them by value and give the first the most room.",
          "How it works: how hard is it to start? Three steps is usually enough.",
          "Objection handling: what about price, security, lock-in? A FAQ or a comparison.",
          "Final call to action: repeat the primary action for readers who scrolled to the end.",
        ],
      },
      {
        heading: "When to change the order",
        paragraphs: [
          "The order above suits a visitor who needs convincing. Other page types have other jobs. A waitlist page needs little more than a hero, one line of proof and a form. A pricing page leads with plans and puts objections directly after. If you have no proof yet, leave the proof section out; an empty or invented one does more harm than none.",
        ],
      },
    ],
    table: {
      caption: "Section order by page type",
      columns: ["Page type", "Opens with", "Then"],
      rows: [
        ["Product landing page", "Hero and proof", "Problem, features, how it works, objections, final action"],
        ["Waitlist", "Hero with the form", "One line of proof, what happens next"],
        ["Pricing", "Plans", "Comparison, billing questions, final action"],
        ["Documentation home", "Quickstart", "Concepts, reference, examples"],
      ],
    },
    tact: "Tact's get_layout_patterns returns the section order for sixteen page types, with the job of each section, copy notes, example Tailwind markup and a pre-launch checklist. design_page goes further and composes the layout with type, colour and spacing tokens into one page specification.",
    faqs: [
      {
        q: "Where should pricing go on a landing page?",
        a: "After the features and how it works, once the reader knows what they would be paying for. Link to it from the navigation so a visitor who wants the price first can find it.",
      },
      {
        q: "How long should a landing page be?",
        a: "As long as it takes to answer the reader's doubts. A simple, cheap product needs less; an expensive or unfamiliar one needs more. Cut any section that does not answer a real question.",
      },
      {
        q: "Should the call to action repeat?",
        a: "Yes. Put the primary action in the hero and again at the end, with the same wording. Avoid adding different competing actions in between.",
      },
    ],
    related: [
      "audit-a-landing-page-for-conversions-with-an-ai-agent",
      "stop-ai-generated-sites-looking-generic",
      "choose-font-pairings-for-a-landing-page",
    ],
    links: [
      { text: "Landing page section order, in depth", href: "/blog/landing-page-section-order" },
      { text: "get_layout_patterns in the docs", href: "/docs#get_layout_patterns" },
      { text: "Design references", href: "/references" },
    ],
  }),

  answer({
    slug: "make-a-coding-agent-remember-my-rules",
    question: "How do I make a coding agent remember my rules between sessions?",
    title: "How to make a coding agent remember your rules",
    description:
      "A coding agent starts each session with no memory. Put rules in the file your client loads by itself, or use a memory tool the agent reads at the start.",
    tag: "Agents",
    answer:
      "A coding agent starts every session with no memory of the last one, so rules have to live somewhere it reads at the start. Put them in the rules file your client loads automatically, such as CLAUDE.md, .cursor/rules or AGENTS.md, or connect a memory tool the agent queries first.",
    sections: [
      {
        heading: "What is worth remembering",
        paragraphs: ["Not everything belongs in memory. Keep the things you would otherwise repeat."],
        bullets: [
          "Rules: always or never instructions, such as never commit directly to main.",
          "Preferences: how you like things done, such as small commits or a certain test style.",
          "Stack: frameworks, package manager, hosting and the commands to run them.",
          "Brand facts: product name, voice, colours.",
          "Permissions: what the agent may do without asking and what always needs approval.",
          "Lessons: a mistake and what fixed it, so it is not repeated.",
        ],
      },
      {
        heading: "Keeping the rules file useful",
        paragraphs: ["A rules file works when it is short, current and specific."],
        steps: [
          "Create the file your client reads and start with five to ten rules.",
          "Each time you correct the agent, add the correction as a rule in the same session.",
          "Write rules as checks a reviewer could verify, not as values or adjectives.",
          "Remove rules that no longer apply. Stale rules cost context and cause wrong behaviour.",
          "Keep secrets out of it. The file is committed with the code.",
        ],
      },
    ],
    table: {
      caption: "Rules files read by common clients",
      columns: ["Client", "File", "Scope"],
      rows: [
        ["Claude Code", "CLAUDE.md, or AGENTS.md when there is no CLAUDE.md", "Project, with a user-level file as well"],
        ["Cursor", ".cursor/rules", "Project"],
        ["Codex and other agents", "AGENTS.md", "Project"],
        ["Any MCP client", "A memory tool on a server", "Account, shared across projects and clients"],
      ],
    },
    tact: "Tact keeps a private memory for each account. The agent calls start at the beginning of a task and gets the rules and lessons that apply to it, remember whenever you state a rule or it finds the cause of a failure, and forget when something no longer applies. finish adds what went wrong and what fixed it, so the lesson is read again instead of written down and lost. export_rules writes the same memory into CLAUDE.md, .cursor/rules, AGENTS.md, Windsurf or Copilot instructions, so the rules also work without the server.",
    faqs: [
      {
        q: "Why does my agent forget what I told it yesterday?",
        a: "Because each session starts with a fresh context window. Anything said in chat is gone unless it was written to a file or a memory store the next session reads.",
      },
      {
        q: "Rules file or memory tool?",
        a: "A rules file is simple and travels with the repository. A memory tool follows you across projects and clients and can rank what is relevant. Many people use both, with the file generated from the memory.",
      },
      {
        q: "How long should a rules file be?",
        a: "Short enough to read in a minute. Past a page, rules compete for attention and the important ones are followed less reliably.",
      },
    ],
    related: [
      "stop-voice-typing-getting-names-wrong-in-ai-chats",
      "get-an-ai-agent-to-finish-a-long-task-without-drifting",
      "make-cursor-follow-a-design-system",
    ],
    links: [
      { text: "Memory, plan review and rules in the docs", href: "/docs#memory" },
      { text: "Tact compared with prompt-only design rules files", href: "/compare/tact-vs-design-rules-files" },
      { text: "Pricing and memory limits", href: "/pricing" },
      { text: "Check a CLAUDE.md, AGENTS.md or Cursor rule", href: "/claude-md-checker" },
      { text: "Which agent loads which rules file", href: "/blog/share-claude-md-agents-md-cursor-rules" },
      { text: "Turn on Codex memory", href: "/blog/codex-memory" },
    ],
  }),

  answer({
    slug: "stop-voice-typing-getting-names-wrong-in-ai-chats",
    date: "2026-12-23",
    question: "How do I stop voice typing getting names wrong when I talk to an AI?",
    title: "Voice typing gets names wrong in AI chats: how to fix it",
    description:
      "Voice typing turns product, people and project names into ordinary words. Add them to your dictionary, tell the AI once, and keep the list where every chat reads it.",
    tag: "Agents",
    answer:
      "Voice typing swaps names it does not know for ordinary words that sound the same, so an AI reads \"super base\" when you said Supabase. Add the names to your phone or dictation app if it has a word list, and give your AI a short list of what each wrong word means, kept where every new chat reads it.",
    sections: [
      {
        heading: "Why names go wrong",
        paragraphs: [
          "Dictation picks the most likely words for a sound. A new product, a surname or your own project name is rarely the most likely word, so you get the nearest ordinary one. The AI only sees the text. It cannot hear you, so it may go and work on the wrong thing.",
        ],
        bullets: [
          "Product names: \"post grass\" for Postgres, \"get hub\" for GitHub.",
          "People: \"shove on\" for Siobhan.",
          "Your own projects, which no dictionary has heard of.",
        ],
      },
      {
        heading: "Fix it in three places",
        paragraphs: ["Start with the one you use most. Each helps on its own."],
        steps: [
          "In the dictation app: if it has a personal dictionary or word list, add your ten most used names.",
          "On your phone: if the keyboard offers text replacement, add the wrong words and the right name.",
          "In the AI: save a short list of pairs in its instructions, memory or rules file, so new chats start with it.",
        ],
      },
      {
        heading: "A list you can paste",
        paragraphs: ["Put this in the custom instructions of a chat app, or in CLAUDE.md or AGENTS.md for a coding agent. Swap in your own names."],
        code: {
          title: "Voice typing list",
          code: "I often dictate. Voice typing gets these names wrong:\n- \"super base\" means Supabase\n- \"cloud code\" means Claude Code\n- \"get hub\" means GitHub\nIf another name makes no sense, go by what it sounds like, say how you read it, and carry on.\nIf the wrong reading could delete, send or buy something, ask me first.",
        },
      },
      {
        heading: "Words to leave out of the list",
        paragraphs: [
          "Do not pair a word you also use as itself. If your bakery is called Knead, a rule that turns every \"need\" into Knead will spoil half your messages. Let the AI judge those by the sentence. Never list words that carry an order or an amount, such as no, not, send, fifteen or fifty.",
        ],
      },
    ],
    table: {
      caption: "Where to keep the list",
      columns: ["Place", "Works in", "Weak point"],
      rows: [
        ["Dictionary in the dictation app", "Every app you dictate into", "Not every dictation tool has one"],
        ["Custom instructions in one chat app", "That app", "You repeat it in every other app"],
        ["CLAUDE.md or AGENTS.md", "Coding agents in that project", "Not read by chat apps or other projects"],
        ["A shared memory over MCP", "Every connected client", "The agent has to call it at the start"],
      ],
    },
    tact: "Tact learns the list as you talk. Say \"I said Supabase, not super base\" once in any connected app, and the pair is saved to your private memory. The next request, in any project or client, is read with the right name, and the agent is told what was changed. It learns names only: words that mean an order, a date or an amount are never swapped, and an everyday word such as \"need\" is only pointed out, so the agent decides from the sentence. You can see and delete every pair in your dashboard. In a test on 100 new messages, half of them real corrections and half tricky look-alikes, all written by AI for the test, agents picked out the right pair in 49 of 50 and saved nothing by mistake in the other 50.",
    faqs: [
      {
        q: "Will the AI work out misheard words by itself?",
        a: "Often, when the rest of the sentence gives it away. It fails when the wrong word also makes sense, or when the name is new to it, which is why a saved list helps most with your own projects and people.",
      },
      {
        q: "Should I correct the text before I send it?",
        a: "Yes for anything that sends, deletes or pays. For everyday requests, correct the AI once and save the pair, so you do not have to fix it again.",
      },
      {
        q: "Does Tact listen to my voice?",
        a: "No. Your phone or app turns speech into text, and Tact only receives the text your AI passes to it.",
      },
    ],
    related: [
      "make-a-coding-agent-remember-my-rules",
      "get-an-ai-agent-to-finish-a-long-task-without-drifting",
      "add-an-mcp-server-to-claude-code-cursor-or-codex",
    ],
    links: [
      { text: "Connect Tact to your AI", href: "/docs" },
      { text: "How memory works in Tact", href: "/docs#memory" },
      { text: "Check a CLAUDE.md, AGENTS.md or Cursor rule", href: "/claude-md-checker" },
      { text: "Pricing and memory limits", href: "/pricing" },
    ],
  }),

  answer({
    slug: "know-if-an-ai-agents-fix-improved-the-page",
    question: "How do I know if an AI agent's fix actually improved the page?",
    title: "How to know if an AI agent's fix improved the page",
    description:
      "Compare the page before and after with the same checks. A fix counts when its finding is gone and no new finding appeared, not when the agent says it is done.",
    tag: "Conversion",
    answer:
      "Compare the page before and after the change using the same checks, and look at which findings disappeared, which remain and which are new. A fix counts when its finding is gone and nothing new appeared; the agent's own report that it is done is not evidence.",
    sections: [
      {
        heading: "Run a before and after comparison",
        paragraphs: ["The method is the same for a page audit, a test suite or a performance budget."],
        steps: [
          "Keep a copy of the page before the change: the previous deployment URL or a saved HTML file.",
          "Run the checks on the before copy and record the findings by a stable identifier.",
          "Apply the fix.",
          "Run the same checks on the after copy.",
          "Diff by identifier: resolved, persisting and new.",
          "If anything new appeared, revert or fix it before moving on.",
        ],
      },
      {
        heading: "Reading the result",
        paragraphs: [
          "A higher score with a new finding is a mixed result, not an improvement. Response time varies between fetches, so do not count a speed finding that comes and goes as a change. And a resolved check means the check no longer fires on the new page; it does not prove that one particular edit caused it if several things changed at once.",
        ],
      },
    ],
    table: {
      caption: "Verdicts for a before and after comparison",
      columns: ["Verdict", "Meaning", "What to do"],
      rows: [
        ["Improved", "Findings resolved and none added", "Keep the change"],
        ["Mixed", "Some resolved and some added", "Fix the new findings, then compare again"],
        ["Regressed", "New findings and none resolved", "Revert the change"],
        ["Unchanged", "No comparable finding changed", "The fix did not address the finding; try another approach"],
      ],
    },
    tact: "Tact's verify_fix does this comparison in one call. It audits the before and after copies with the same deterministic checks, matches findings by rule id, and returns the score change overall and per category with one of the four verdicts above. Each audit_page and verify_fix response also carries a reprompt block that tells the agent whether to stop, retry, revert or escalate, with a three-attempt limit.",
    faqs: [
      {
        q: "Why not trust the agent's summary?",
        a: "An agent reports what it intended to do. It can miss a side effect, or mark a step complete after an edit that did not apply. A check that runs on the output is independent of that.",
      },
      {
        q: "What if I have no copy of the old page?",
        a: "Use the last deployment, a preview URL from the previous commit, or check out the commit and save the built HTML. Going forward, save a snapshot before each change.",
      },
      {
        q: "Does a better audit score mean more conversions?",
        a: "Not by itself. It means fewer known problems. Whether conversions rise can only be seen in your own analytics or an experiment.",
      },
    ],
    related: [
      "audit-a-landing-page-for-conversions-with-an-ai-agent",
      "get-an-ai-agent-to-finish-a-long-task-without-drifting",
      "what-order-should-landing-page-sections-go-in",
    ],
    links: [
      { text: "verify_fix in the docs", href: "/docs#verify_fix" },
      { text: "Landing page audit tool", href: "/landing-page-audit" },
      { text: "Reprompting", href: "/prompts" },
    ],
  }),

  answer({
    slug: "mcp-or-rest-api-for-agent-tools",
    question: "Should I use MCP or a REST API to give an agent tools?",
    title: "MCP or a REST API for agent tools: which to use",
    description:
      "Use MCP when the caller is an AI client that can discover tools by itself. Use REST for scripts, CI and backends. Many services offer both over one account.",
    tag: "MCP",
    answer:
      "Use MCP when the caller is an AI client such as Claude Code or Cursor, because the client discovers the tools and their schemas without extra instructions. Use a REST API when the caller is your own code, a script or a CI job that knows which endpoint it wants.",
    sections: [
      {
        heading: "What MCP adds on top of HTTP",
        paragraphs: [
          "An MCP server is still reached over HTTP when it is remote. The protocol adds a standard way to initialise a session, list tools with their input schemas, call them and list prompts. A client that speaks MCP needs one configuration entry and no custom code for each tool.",
          "With plain REST, someone has to tell the agent the endpoints exist, describe the request shape and handle authentication in the prompt or in a wrapper.",
        ],
      },
      {
        heading: "Choosing",
        paragraphs: [],
        bullets: [
          "Interactive coding agent: MCP. Discovery and schemas are handled for you.",
          "CI gate, cron job or backend service: REST. It is easier to test and has no client dependency.",
          "Quick experiment from a terminal: REST with curl.",
          "A team using several AI clients: MCP, since one server URL works in all of them.",
          "Both, when the same capability is needed in the editor and in the pipeline.",
        ],
      },
    ],
    table: {
      caption: "MCP and REST compared for tool access",
      columns: ["Question", "MCP", "REST"],
      rows: [
        ["Who is the caller?", "An AI client", "Your code or a script"],
        ["How are tools found?", "The client lists them", "You read the documentation"],
        ["Setup", "One server entry in the client", "A request per endpoint"],
        ["Reusable prompts", "Yes, as MCP prompts", "Only if the API provides them"],
        ["Fits CI and backends", "Less naturally", "Yes"],
      ],
    },
    tact: "Tact offers both over one account. The MCP endpoint is {origin}/mcp, and every design tool is also a plain HTTP endpoint under {origin}/api/v1 that takes JSON and returns JSON in the same envelope. The run loop (start, finish, setup and save_skill) and the Studio, mission, checkpoint and memory tools are MCP only. An OpenAPI document and llms.txt describe the REST side.",
    faqs: [
      {
        q: "Is MCP slower than REST?",
        a: "Not meaningfully for a remote server. Both are HTTP requests. A tool call costs about the same as the equivalent REST call.",
      },
      {
        q: "Can a REST API be used from an AI agent without MCP?",
        a: "Yes. An agent that can run shell commands or make HTTP requests can call it, as long as you tell it the endpoint and the request shape.",
      },
      {
        q: "Does MCP replace an OpenAPI specification?",
        a: "No. They serve different callers. OpenAPI describes an HTTP API for developers and code generators; MCP lets an AI client discover and call tools at run time.",
      },
    ],
    related: [
      "what-is-an-mcp-server-for-web-design",
      "add-an-mcp-server-to-claude-code-cursor-or-codex",
      "audit-a-landing-page-for-conversions-with-an-ai-agent",
    ],
    links: [
      { text: "API documentation", href: "/docs" },
      { text: "Discovery: catalogue, OpenAPI and llms.txt", href: "/docs#discovery" },
      { text: "Running the audit as a CI gate", href: "/docs#ci-gate" },
    ],
  }),
];

export function getAnswer(slug: string): GuidePage | undefined {
  return ANSWERS.find((page) => page.slug === slug);
}
