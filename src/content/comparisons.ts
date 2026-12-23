import type { GuidePage } from "./guides";

/**
 * Comparison pages: "when to choose which", by category.
 *
 * These compare Tact with kinds of tools and services, not with named products,
 * and make no claims about any specific competitor's features or prices. Each
 * page says plainly when the alternative is the better choice.
 */

const DATE = "2026-12-14";

type ComparisonInput = Omit<GuidePage, "kind" | "date"> & { date?: string };

const comparison = (page: ComparisonInput): GuidePage => ({ kind: "compare", date: DATE, ...page });

export const COMPARISONS: GuidePage[] = [
  comparison({
    slug: "tact-vs-ui-component-libraries",
    question: "Tact or a UI component library: which do you need?",
    title: "Tact vs a UI component library: when to use which",
    description:
      "A component library gives an agent parts to build with. Tact gives it the decisions about type, colour, layout and copy, and a check on the result. Most projects use both.",
    tag: "Components",
    answer:
      "A UI component library gives your agent well-built parts: buttons, dialogs, forms. Tact gives it the decisions about how to theme and arrange those parts, and a check on the finished page, so the two are complements and most projects benefit from using both.",
    sections: [
      {
        heading: "Choose a component library alone when",
        paragraphs: [],
        bullets: [
          "You already have brand tokens and a designer or a design system that sets type, colour and spacing.",
          "You are building an internal tool where consistency and accessibility of controls matter more than a distinct look.",
          "The work is application screens, such as tables, forms and settings, not marketing pages.",
          "You want everything to live in the repository with no external service.",
        ],
      },
      {
        heading: "Add Tact when",
        paragraphs: [],
        bullets: [
          "Pages built from the library keep coming out with the library's default look.",
          "Nobody on the team is choosing the typeface, palette or section order, so the agent is guessing.",
          "You are shipping landing, pricing or waitlist pages where structure and copy affect sign-ups.",
          "You want the agent to grade its own page and fix the top findings before it reports done.",
        ],
      },
      {
        heading: "Using both",
        paragraphs: [
          "The usual split is simple. Ask Tact for the tokens and the layout, apply the tokens to the library's theme file, build the sections from the library's components, then audit the built page. The library keeps the controls accessible and consistent; the tokens make them look like your product.",
        ],
      },
    ],
    table: {
      caption: "What each one is responsible for",
      columns: ["Question", "Component library", "Tact"],
      rows: [
        ["What does it provide?", "Ready-made interface parts", "Design decisions as JSON and a page audit"],
        ["Where does it live?", "In your repository", "Hosted, called over MCP or REST"],
        ["Chooses fonts and palette for your brief?", "No, you theme it", "Yes"],
        ["Chooses section order for a page type?", "No", "Yes"],
        ["Provides accessible controls?", "Yes", "No, it does not ship components"],
        ["Checks the finished page?", "No", "Yes, with audit_page"],
      ],
    },
    tact: "Tact does not ship components and does not replace your library. It returns CSS variables and a Tailwind config you can apply to a library's theme, a section order for the page type, and an audit of the result.",
    faqs: [
      {
        q: "Will Tact's tokens work with my component library?",
        a: "Tact returns CSS variables and a Tailwind config. Any library that is themed through CSS variables or a Tailwind theme can take them, with the role names mapped to the library's own.",
      },
      {
        q: "Is a component library enough for a good-looking landing page?",
        a: "It gives you sound parts. Whether the page looks designed depends on type, colour, spacing, copy and structure, which the library leaves to you.",
      },
      {
        q: "Does Tact generate React components?",
        a: "No. design_page returns a specification with Tailwind classes for each section, and your agent writes the components in your project.",
      },
    ],
    related: ["tact-vs-design-rules-files", "tact-vs-design-system-mcp-servers", "tact-vs-ai-website-builders"],
    links: [
      { text: "How to make Cursor follow a design system", href: "/answers/make-cursor-follow-a-design-system" },
      { text: "Colour palette generator", href: "/color-palette-generator" },
      { text: "design_page in the docs", href: "/docs#design_page" },
    ],
  }),

  comparison({
    slug: "tact-vs-design-rules-files",
    question: "Tact or a design rules file in the repository: which works better?",
    title: "Tact vs a design rules file: when to use which",
    description:
      "A rules file is free, private and enough for a settled brand. Tact adds computed decisions for new briefs, a page audit and memory that follows you across projects.",
    tag: "Rules files",
    answer:
      "A design rules file in the repository, such as CLAUDE.md or .cursor/rules, is free, private and enough when the design is already decided. Tact is worth adding when decisions still have to be made for new pages, when you want the result checked, or when the same rules need to follow you across projects.",
    sections: [
      {
        heading: "Choose a rules file alone when",
        paragraphs: [],
        bullets: [
          "The brand is settled: fonts, palette and spacing are fixed and written down.",
          "You work in one repository with one client.",
          "You want zero external dependencies and nothing sent to a third party.",
          "Someone on the team reviews the visual output by eye.",
        ],
      },
      {
        heading: "Add Tact when",
        paragraphs: [],
        bullets: [
          "You start new projects often and each one needs a type pairing, a palette and a layout.",
          "You want contrast ratios and audit scores computed, not asserted in prose.",
          "The agent says the page is done and nobody checks it against anything.",
          "You use several clients or repositories and keep rewriting the same rules.",
          "Long jobs lose the thread and you want checkpoints and step-by-step missions.",
        ],
      },
      {
        heading: "Using both",
        paragraphs: [
          "The two fit together. Let the server compute the tokens and keep the memory, then write the result into the rules file so the project also works offline. A rules file generated from stated rules stays current more easily than one maintained by hand.",
        ],
      },
    ],
    table: {
      caption: "A rules file and Tact compared",
      columns: ["Question", "Rules file", "Tact"],
      rows: [
        ["Cost", "Free", "Free plan, then paid plans by usage"],
        ["Where it lives", "In the repository", "Hosted service"],
        ["Makes new design decisions for a brief?", "No, it repeats what you wrote", "Yes"],
        ["Measures contrast or scores a page?", "No", "Yes"],
        ["Shared across projects and clients?", "Copied by hand", "Yes, per account"],
        ["Works offline?", "Yes", "No"],
      ],
    },
    tact: "Tact does not ask you to give up the rules file. Its export_rules tool writes what it has learned about your rules, preferences, stack and brand into CLAUDE.md, .cursor/rules, AGENTS.md, Windsurf or Copilot instructions, and only with your go-ahead.",
    faqs: [
      {
        q: "Can I get the same result by writing a very thorough rules file?",
        a: "For a settled brand, largely yes. What a file cannot do is compute a new palette with measured contrast for a new brief, or grade the page after it is built.",
      },
      {
        q: "What does Tact remember, and who can see it?",
        a: "Rules, preferences, stack choices, brand facts, permissions and lessons that your agent saves. The memory is private to your account, and you can delete one item or all of them.",
      },
      {
        q: "Is the rules file still useful if I use Tact?",
        a: "Yes. Clients load it without a network call, and it documents the project for people as well as agents.",
      },
    ],
    related: ["tact-vs-ui-component-libraries", "tact-vs-design-system-mcp-servers", "tact-vs-hiring-a-designer"],
    links: [
      { text: "How to make a coding agent remember your rules", href: "/answers/make-a-coding-agent-remember-my-rules" },
      { text: "Check the rules file you have", href: "/claude-md-checker" },
      { text: "Memory, plan review and rules in the docs", href: "/docs#memory" },
      { text: "Pricing", href: "/pricing" },
    ],
  }),

  comparison({
    slug: "tact-vs-ai-website-builders",
    question: "Tact or an AI website builder: which should you choose?",
    title: "Tact vs AI website builders: when to use which",
    description:
      "An AI website builder suits people who want a hosted site without touching code. Tact suits people whose coding agent writes the site in their own repository.",
    tag: "Website builders",
    answer:
      "Choose an AI website builder if you want a finished, hosted site and do not plan to work in the code. Choose Tact if a coding agent is building the site in your own repository and you want it to make better design decisions and check its work.",
    sections: [
      {
        heading: "Choose an AI website builder when",
        paragraphs: [],
        bullets: [
          "You are not a developer and do not want to manage a repository or deployment.",
          "You need a simple site live quickly, with hosting, forms and a visual editor included.",
          "The site is mostly standard pages and you are comfortable within the builder's templates.",
          "You would prefer one subscription that covers building and hosting.",
        ],
      },
      {
        heading: "Choose Tact when",
        paragraphs: [],
        bullets: [
          "You already use Claude Code, Cursor, Codex or another coding agent.",
          "The site lives in your repository, on your framework and your hosting.",
          "The page is part of a larger product and has to share its components and deploy pipeline.",
          "You want the output to be ordinary code you own, with no export step.",
          "You want an audit and a before and after check in the agent's loop.",
        ],
      },
      {
        heading: "Things to weigh",
        paragraphs: [
          "The real difference is where the work happens and who owns the result. A builder trades control for convenience: you get speed and hosting, and you work within its editor and its limits. A coding agent with a design coach trades convenience for control: you need a repository and a deploy target, and you can change anything.",
        ],
      },
    ],
    table: {
      caption: "AI website builders and Tact compared by category",
      columns: ["Question", "AI website builder", "Tact with a coding agent"],
      rows: [
        ["Who is it for?", "People who want a site without code", "People building with a coding agent"],
        ["Where is the site built?", "In the builder's editor", "In your repository"],
        ["Hosting included?", "Usually", "No, you deploy it yourself"],
        ["Output", "A site on the builder's platform", "Code in your framework"],
        ["Needs a developer workflow?", "No", "Yes"],
        ["Design decisions", "Made by the builder's templates and model", "Returned as data your agent applies"],
      ],
    },
    tact: "Tact is not a website builder and does not host sites. It does include Tact Studio, a shared editor where you and your agent work on the same page from an audited template and export the finished HTML, which covers the case of a single page you want to edit visually and then take away.",
    faqs: [
      {
        q: "Can I use Tact without knowing how to code?",
        a: "Tact is made for people working with a coding agent. Studio lets you edit a page visually, but you still need somewhere to deploy the exported HTML. If you want hosting and no code, a website builder is the better fit.",
      },
      {
        q: "Can I use Tact to improve a site made in a builder?",
        a: "You can audit any public URL with audit_page and read the findings. Applying the fixes then depends on what the builder lets you change.",
      },
      {
        q: "Does Tact write the whole site?",
        a: "No. Your coding agent writes it. Tact supplies the page specification, tokens, copy variants and the audit.",
      },
    ],
    related: ["tact-vs-hiring-a-designer", "tact-vs-ui-component-libraries", "tact-vs-page-performance-audit-tools"],
    links: [
      { text: "Design references", href: "/references" },
      { text: "How to stop AI-generated sites looking generic", href: "/answers/stop-ai-generated-sites-looking-generic" },
      { text: "Landing page audit tool", href: "/landing-page-audit" },
    ],
  }),

  comparison({
    slug: "tact-vs-design-system-mcp-servers",
    question: "Tact or a design-system MCP server: what is the difference?",
    title: "Tact vs design-system MCP servers: the difference",
    description:
      "A design-system MCP server exposes a system you already have to your agent. Tact makes the decisions when you have no system yet, and audits the built page.",
    tag: "MCP servers",
    answer:
      "A design-system MCP server exposes a design system you already have, such as tokens, components and design files, so an agent can read and apply it. Tact is for the case where those decisions have not been made yet, or where you want the built page graded: it returns type, colour, layout and copy decisions for a brief and audits the result.",
    sections: [
      {
        heading: "Choose a design-system MCP server when",
        paragraphs: [],
        bullets: [
          "Your team has a maintained design system or design files and designers who own them.",
          "The goal is fidelity: the code should match the source of truth exactly.",
          "You are implementing screens that were already designed.",
          "Component names, variants and tokens need to map one to one between design and code.",
        ],
      },
      {
        heading: "Choose Tact when",
        paragraphs: [],
        bullets: [
          "There is no design system yet and nobody to make one.",
          "You are building a new landing page, pricing page or small product and need sound defaults quickly.",
          "You want conversion structure and copy help, not only visual tokens.",
          "You want an audit that scores the built page and a comparison after fixes.",
          "You also want help keeping the agent on task: memory, plan review, missions and checkpoints.",
        ],
      },
      {
        heading: "Using both",
        paragraphs: [
          "An MCP client can connect to several servers at once, so this is not an either-or choice. A team with a design system can read tokens and components from its own server and still use an audit, layout patterns and copy tools from another. If the two disagree on a token, the team's own system should win.",
        ],
      },
    ],
    table: {
      caption: "Two kinds of design server for coding agents",
      columns: ["Question", "Design-system MCP server", "Tact"],
      rows: [
        ["Source of the decisions", "Your existing system or design files", "Curated datasets and deterministic rules"],
        ["Best when", "The design already exists", "The design has not been decided"],
        ["Main job", "Fidelity to a source of truth", "Sound decisions and a checked result"],
        ["Covers copy and section order?", "Not usually its purpose", "Yes"],
        ["Audits the built page?", "Not usually its purpose", "Yes"],
        ["Needs a design team?", "Yes, to maintain the source", "No"],
      ],
    },
    tact: "Tact's design tools are deterministic: the same brief returns the same fonts, palette and layout, drawn from hand-checked datasets, with contrast recomputed on every response. It does not read your design files, so it is not a substitute for a server that does.",
    faqs: [
      {
        q: "Can Tact read my existing design tokens?",
        a: "Not from a design file. You can pass a brand colour to pick_colors as base_color to derive a palette from it, and your agent can save brand facts with remember so they are applied in later sessions.",
      },
      {
        q: "Can I connect both kinds of server to one agent?",
        a: "Yes. MCP clients support multiple servers. Tell the agent which one is the source of truth for tokens so it does not mix them.",
      },
      {
        q: "How do I find other MCP servers for a capability?",
        a: "The official MCP Registry lists them. Tact's find_mcp_servers tool searches it and reports basic checks on each result; it recommends and does not connect anything without your go-ahead.",
      },
    ],
    related: ["tact-vs-ui-component-libraries", "tact-vs-design-rules-files", "tact-vs-hiring-a-designer"],
    links: [
      { text: "What is an MCP server for web design?", href: "/answers/what-is-an-mcp-server-for-web-design" },
      { text: "MCP setup in the docs", href: "/docs#mcp" },
      { text: "The MCP call sequence that gives a coding agent taste", href: "/blog/mcp-design-sequence" },
    ],
  }),

  comparison({
    slug: "tact-vs-hiring-a-designer",
    question: "Tact or hiring a designer for a landing page: which makes sense?",
    title: "Tact vs hiring a designer for a landing page",
    description:
      "A designer brings original thinking, research and brand judgement. Tact brings sound, consistent defaults at low cost. The right choice depends on the stakes.",
    tag: "Designers",
    answer:
      "Hire a designer when the page carries real brand or revenue weight and needs original thinking, research or a distinct identity. Use Tact when you need a sound, consistent page quickly and cheaply, such as an early product, a waitlist or an internal launch, and are building it with a coding agent.",
    sections: [
      {
        heading: "Hire a designer when",
        paragraphs: [],
        bullets: [
          "The brand has to stand apart in a crowded market and a default look would hurt.",
          "You need research: talking to customers, testing messages, understanding why people do not convert.",
          "The page needs custom illustration, photography direction or motion.",
          "Several stakeholders need to agree and someone has to lead that conversation.",
          "The budget and timeline allow for it and the page will be in use for a long time.",
        ],
      },
      {
        heading: "Use Tact when",
        paragraphs: [],
        bullets: [
          "You are validating an idea and need a credible page this week.",
          "You are a developer without design training and want to avoid obvious mistakes.",
          "You ship many small pages, such as feature pages, changelogs and docs, that do not each justify design time.",
          "You want the routine checks done before a designer's time is spent on the page.",
        ],
      },
      {
        heading: "Using both",
        paragraphs: [
          "The two work well in sequence. A designer sets the direction: the typeface, the palette, the voice. Those choices are saved as rules, and the agent applies them to every later page with an audit as a safety net. The designer's time then goes to the decisions only a person can make.",
        ],
      },
    ],
    table: {
      caption: "A designer and Tact compared",
      columns: ["Question", "Designer", "Tact with a coding agent"],
      rows: [
        ["Original brand thinking", "Yes", "No, it applies curated patterns"],
        ["Customer research", "Yes", "No"],
        ["Speed", "Days to weeks", "Minutes per page"],
        ["Cost", "Project or salary cost", "Free plan, then low monthly plans"],
        ["Consistency across many pages", "Depends on process", "Yes, the same brief returns the same tokens"],
        ["Judgement on taste and context", "Yes", "Limited to its rules and datasets"],
      ],
    },
    tact: "Tact is not a designer and does not claim to be one. It returns decisions from curated datasets and deterministic checks, it cannot see the rendered page, and it will not invent proof or research. What it offers is a dependable floor: the agent starts from decisions that avoid known mistakes, and in a mission a page step counts as done only when the audit grades it B or better.",
    faqs: [
      {
        q: "Will a page built with Tact look as good as a designer's?",
        a: "It will look competent and consistent. A good designer will produce something more distinctive and better matched to your audience. For many early pages, competent is enough; for a flagship page, it may not be.",
      },
      {
        q: "Can a designer use Tact?",
        a: "Yes. A designer can set the direction, record it as rules, and let the agent apply it and audit pages, which removes repetitive production work.",
      },
      {
        q: "When should I move from Tact to a designer?",
        a: "When the page is bringing in enough traffic or revenue that a better one would pay for the design work, or when the default look starts to hold the brand back.",
      },
    ],
    related: ["tact-vs-ai-website-builders", "tact-vs-design-rules-files", "tact-vs-ui-component-libraries"],
    links: [
      { text: "About Tact and its principles", href: "/about" },
      { text: "Design references", href: "/references" },
      { text: "Pricing", href: "/pricing" },
    ],
  }),

  comparison({
    slug: "tact-vs-page-performance-audit-tools",
    question: "Tact's page audit or a performance audit tool: which should you run?",
    title: "Tact audit vs performance audit tools: which to run",
    description:
      "Performance audit tools render the page and measure load, layout shift and contrast. Tact's audit parses markup for conversion structure. They answer different questions.",
    tag: "Audits",
    answer:
      "Run a performance audit tool to measure how the page loads and renders in a browser: speed metrics, layout shift and rendered colour contrast. Run Tact's audit to check conversion structure in the markup: hierarchy, call to action, trust, clarity and mobile basics. They answer different questions, and a page should pass both.",
    sections: [
      {
        heading: "Choose a browser-based performance audit when",
        paragraphs: [],
        bullets: [
          "You need real loading metrics from a rendered page.",
          "You are chasing layout shift, slow scripts or large images.",
          "You need rendered colour contrast and other accessibility checks that depend on computed styles.",
          "You are setting a performance budget in CI.",
        ],
      },
      {
        heading: "Choose Tact's audit when",
        paragraphs: [],
        bullets: [
          "You want to know whether the page makes its offer clear and asks for one action.",
          "A coding agent built the page and should grade and fix it without a browser.",
          "You want prioritised fixes written as instructions an agent can follow.",
          "You want a before and after comparison that matches findings by a stable rule id.",
        ],
      },
      {
        heading: "Using both",
        paragraphs: [
          "Run the markup audit first, while the agent is still building, because it needs no browser and returns in one call. Run the browser-based audit on the deployed page, where real network and rendering behaviour can be measured. Neither replaces analytics: only your own data shows whether visitors convert.",
        ],
      },
    ],
    table: {
      caption: "Two kinds of page audit",
      columns: ["Question", "Browser-based performance audit", "Tact audit_page"],
      rows: [
        ["Renders the page?", "Yes", "No, it parses the HTML"],
        ["Loading and layout shift metrics", "Yes", "No"],
        ["Rendered colour contrast", "Yes", "No"],
        ["Conversion structure and copy clarity", "Not its focus", "Yes"],
        ["Output written for a coding agent", "Varies", "Yes, with a reprompt block"],
        ["Before and after diff by rule", "Varies", "Yes, with verify_fix"],
      ],
    },
    tact: "Tact's audit_page scores a URL or raw HTML from 0 to 100 across six categories using deterministic checks on the parsed document, including a few speed signals such as script counts, image dimensions and time to first byte. It states its own limit: it does not render the page, so colour contrast and real layout shift are out of scope.",
    faqs: [
      {
        q: "Does Tact's audit replace a performance audit?",
        a: "No. It includes a few speed signals visible in markup, but it does not measure rendering. Use a browser-based tool for performance.",
      },
      {
        q: "Why audit markup at all if a browser audit exists?",
        a: "Because the questions differ. A fast page with no clear call to action still fails its job, and that kind of problem is visible in the structure of the HTML.",
      },
      {
        q: "Can I run Tact's audit in CI?",
        a: "Yes. audit_page is a plain HTTP endpoint as well as an MCP tool, and the docs describe using it as a gate on a pull request.",
      },
    ],
    related: ["tact-vs-ai-website-builders", "tact-vs-hiring-a-designer", "tact-vs-design-system-mcp-servers"],
    links: [
      { text: "Landing page audit tool", href: "/landing-page-audit" },
      { text: "Running the audit as a CI gate", href: "/docs#ci-gate" },
      {
        text: "How to audit a landing page for conversions with an AI agent",
        href: "/answers/audit-a-landing-page-for-conversions-with-an-ai-agent",
      },
    ],
  }),
];

export function getComparison(slug: string): GuidePage | undefined {
  return COMPARISONS.find((page) => page.slug === slug);
}
