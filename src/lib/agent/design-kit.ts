/**
 * Design tools for an agent that other people make: four jobs, and one pick for
 * each that fits the work. Tact links to them and never installs one. The
 * commands and warnings come from each project's own README and license, read
 * at the commit in `revision`. What Tact learned from them is in
 * skills-pack-craft.ts, in its own words.
 */
export const DESIGN_KIT_CHECKED = "2026-12-23";

export const DESIGN_JOBS = [
  { id: "taste", name: "Give it taste", why: "So the page stops looking like every other generated page" },
  { id: "style", name: "Give it a style to follow", why: "So colours, type and spacing come from a source and not from a guess" },
  { id: "parts", name: "Give it better parts and motion", why: "So components and animation start from good ones" },
  { id: "review", name: "Give it a design reviewer", why: "So problems are named before you ship" },
] as const;
export type DesignJob = (typeof DESIGN_JOBS)[number]["id"];

export interface DesignTool {
  repo: string;
  name: string;
  job: DesignJob;
  /** What it does, in one line. */
  does: string;
  /** The work it suits best. */
  best: string;
  /** Words in a request that make it the pick for its job. The first tool of a job is the default. */
  when?: RegExp;
  /** The first command or step from its README. */
  install: string;
  license: string;
  /** What to know before adding it. */
  note?: string;
  revision: string;
}

export const DESIGN_KIT: readonly DesignTool[] = [
  {
    repo: "Leonxlnx/taste-skill", name: "Taste Skill", job: "taste",
    does: "Art direction for sites and dashboards, with a look at the page in a browser",
    best: "A page that works but looks generic",
    install: 'npx skills add Leonxlnx/taste-skill --skill "design-taste-frontend"',
    license: "MIT", revision: "bada7b70eb0c0f0d59ebfeac5c3022d54646b0eb",
  },
  {
    repo: "Nutlope/hallmark", name: "Hallmark", job: "taste",
    does: "Rules that keep a new page from looking generated",
    best: "A new page from a blank file",
    when: /\b(?:new|from scratch|first|blank)\b[^.!?]{0,40}\b(?:site|website|page|homepage)\b/i,
    install: "npx skills add nutlope/hallmark",
    license: "MIT", note: "Made for new pages. Use another one to change a page you already have.", revision: "04977e15f3dfd6ee4b74c887dac3eb52665d6c92",
  },
  {
    repo: "anthropics/skills", name: "Anthropic frontend-design", job: "taste",
    does: "One short skill that makes the agent choose a direction before it writes code",
    best: "Claude Code, when you want the lightest option",
    when: /\b(?:claude code|lightweight|lightest|simplest|official|anthropic)\b/i,
    install: "/plugin marketplace add anthropics/skills, then /plugin install example-skills@anthropic-agent-skills",
    license: "Apache-2.0 for this skill", note: "The license is set per skill. Some others in the repository are not open.", revision: "719bc4d770751e89b8937629f83a2f87bcdef070",
  },
  {
    repo: "nextlevelbuilder/ui-ux-pro-max-skill", name: "UI UX Pro Max", job: "taste",
    does: "Design guidance to look up for web, mobile and desktop screens",
    best: "App screens and dashboards",
    when: /\b(?:mobile app|ios|android|react native|expo|flutter|swiftui|dashboard|admin panel|desktop app)\b/i,
    install: "/plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill, then /plugin install ui-ux-pro-max@ui-ux-pro-max-skill",
    license: "MIT", revision: "d18aea91eae076fc7259ac546a4774b6c2f25752",
  },
  {
    repo: "Manavarya09/design-extract", name: "designlang", job: "style",
    does: "Reads the colours, type, spacing and motion of a live site into tokens and a DESIGN.md",
    best: "Matching a site you already own",
    install: "npx designlang https://your-site.com",
    license: "MIT", note: "Needs Node 20 or later. Run it on your own site, or use another brand's result as a reference only.", revision: "a6e441460743aa0db478f01363b2c6876bbd761e",
  },
  {
    repo: "VoltAgent/awesome-design-md", name: "Awesome DESIGN.md", job: "style",
    does: "DESIGN.md files written from the public sites of known brands",
    best: "Starting from a look you can name",
    when: /\b(?:looks? like|style of|inspired by|similar to|design\.md)\b/i,
    install: "Copy one DESIGN.md into the root of your project",
    license: "MIT", note: "The brands did not write these. Take the structure, and use your own colours, logo and words.", revision: "990a5dcc995de6690a4af28ad65c2cad0b2eb475",
  },
  {
    repo: "GLips/Figma-Context-MCP", name: "Framelink MCP for Figma", job: "style",
    does: "Lets the agent read the layout of a Figma file",
    best: "Building a design that is already in Figma",
    when: /\bfigma\b/i,
    install: "Add npx -y figma-developer-mcp --stdio as an MCP server, with FIGMA_API_KEY in its env",
    license: "MIT", note: "It needs a Figma token. Put it in the env setting and never in a chat.", revision: "7591d31afb610c013b070a799fc82eb777bdf9bb",
  },
  {
    repo: "google-labs-code/stitch-skills", name: "Stitch Skills", job: "style",
    does: "Skills for making screens in Google Stitch and turning them into code",
    best: "People who already design in Stitch",
    when: /\bstitch\b/i,
    install: "npx skills add google-labs-code/stitch-skills",
    license: "Apache-2.0", note: "Most of it needs the Stitch MCP server and its API key.", revision: "5f0a59a4b58fd4e1eac60b95447bfb8005412902",
  },
  {
    repo: "ibelick/ui-skills", name: "UI Skills", job: "parts",
    does: "A registry of small interface skills to read one at a time",
    best: "Looking up one topic without installing a pack",
    install: "npx ui-skills start",
    license: "MIT", revision: "21136ef31f2d8ba3763a252726be9206237daa32",
  },
  {
    repo: "DavidHDev/react-bits", name: "React Bits", job: "parts",
    does: "Animated React components that you copy into your project",
    best: "A React page that needs one strong effect",
    when: /\b(?:react|next\.?js)\b[^.!?]{0,60}\b(?:component|effect|background|hero|text)|\breact ?bits\b|\banimated (?:background|component|text|hero)/i,
    install: "npx shadcn@latest add @react-bits/SplitText-TS-TW",
    license: "MIT with the Commons Clause", note: "Free inside your own product. You may not sell or repackage the components. Add one or two and check reduced motion.", revision: "eb662562d78650b5515a3101fc6ad55164a9f48c",
  },
  {
    repo: "emilkowalski/skills", name: "Emil Kowalski's skills", job: "parts",
    does: "Motion and interface feel: when to animate, how fast, and when to stop",
    best: "Animation that feels slow, stiff or too much",
    when: /\b(?:animat\w*|motion|transitions?|easing|spring|gestures?|swipe|drag|janky|micro-?interactions?)\b/i,
    install: "npx skills@latest add emilkowalski/skills",
    license: "MIT", revision: "82d613b20ae1ef6e8c1951232d8f8edabf784f95",
  },
  {
    repo: "pbakaus/impeccable", name: "Impeccable", job: "review",
    does: "Critique and audit commands, and a detector for the usual generated look",
    best: "A full review of a page before launch",
    install: "npx impeccable install",
    license: "Apache-2.0", note: "It asks once about anonymous telemetry. npx impeccable telemetry off turns it off.", revision: "e5dff61ece40654c2c8e7eb0b8149eab3c3b25f7",
  },
  {
    repo: "vercel-labs/agent-skills", name: "Vercel agent skills", job: "review",
    does: "Web interface rules to check code against, and React advice",
    best: "Accessibility, forms and React code",
    when: /\b(?:accessib\w*|a11y|wcag|forms?|keyboard|code review|react|next\.?js)\b/i,
    install: "npx skills add vercel-labs/agent-skills",
    license: "MIT, stated in its README", revision: "18e8440f8e9eebe072fe1617bf19af957e942a97",
  },
  {
    repo: "jakubkrehel/make-interfaces-feel-better", name: "Make Interfaces Feel Better", job: "review",
    does: "The small details that make a screen feel finished",
    best: "One component that feels off",
    when: /\b(?:feels? (?:off|better|unfinished|cheap|awkward|clunky)|polish\w*|details?|finishing touches)\b/i,
    install: "npx skills add jakubkrehel/make-interfaces-feel-better",
    license: "MIT", revision: "e692f3aae73cc36bbc0575b0c2492be0eea42824",
  },
];

export const toolUrl = (tool: DesignTool) => `https://github.com/${tool.repo}`;

const DESIGN_WORK = /\b(?:ui|ux|designs?|designer|redesign\w*|frontend|front-end|landing page|web ?page|homepage|web ?site|typography|animat\w*|motion|micro-?interactions?|figma|ai slop|slop|looks? (?:generic|generated|cheap|bland)|visual polish)\b/i;
/** "Design" that is not about how something looks. */
const OTHER_DESIGN = /\b(?:schema|database|system|architecture|backend|api|algorithm|experiment|study|survey|game|curriculum|course|lesson|instructional|logo|t-?shirt|interior|garden|kitchen|prompt|pricing|data model|circuit|pcb|cad|3d)[ -](?:\w+ )?designs?\b|\bdesign (?:an? |the |our |my )?(?:\w+ )?(?:schema|database|system architecture|api|experiment|study|survey|curriculum|course|lesson|game|algorithm|data model|circuit)\b/i;

/** Whether a request is about how a screen looks or moves. */
export const isDesignWork = (text: string) => DESIGN_WORK.test(text.slice(0, 2000).replace(OTHER_DESIGN, " "));

const ASKS_FOR_TOOLS = /\b(?:which|what|best|recommend\w*|suggest\w*|find|add|install|any|good)\b[^.!?\n]{0,60}\b(?:skills?|tools?|repos?|repositor(?:y|ies)|plugins?|mcps?|mcp servers?|packs?)\b/i;

/** Whether a request asks what to add to an agent for design work. Ordinary design work does not. */
export const asksForDesignTools = (text: string) => ASKS_FOR_TOOLS.test(text.slice(0, 2000)) && isDesignWork(text);

/** One tool for each job, picked by the words of the request. Undefined when the request is not design work. */
export function designKit(request: string) {
  const text = request.slice(0, 2000);
  if (!isDesignWork(text)) return undefined;
  return {
    picks: DESIGN_JOBS.map((job) => {
      const tools = DESIGN_KIT.filter((tool) => tool.job === job.id);
      const pick = tools.find((tool) => tool.when?.test(text)) ?? tools[0];
      return { job: job.name, name: pick.name, does: pick.does, install: pick.install, url: toolUrl(pick), license: pick.license, ...(pick.note ? { note: pick.note } : {}) };
    }),
    rule: "Optional tools by other people. Tact has not run them. Use what is installed first, offer at most one per job, and install only after the user says yes.",
  };
}

const SCREEN = String.raw`(?:pages?|layouts?|screens?|ui|homepage|site|website|app|dashboards?|content|sections?|hero|settings|components?|buttons?|modals?|dialogs?|drawers?|menus?|dropdowns?|popovers?|tooltips?|toasts?|tabs?|cards?|sheets?|sidebars?|header|footer|navbar)`;
/** Two word groups near each other, either way round, inside one sentence. */
const near = (a: string, b: string) => new RegExp(String.raw`\b${a}\b[^.!?\n]{0,60}\b${b}\b|\b${b}\b[^.!?\n]{0,60}\b${a}\b`, "i");

/** What people say about a design problem, and the craft skill for it. The first that matches wins. */
const SYMPTOMS: readonly (readonly [RegExp, string])[] = [
  [new RegExp(String.raw`\b${SCREEN}\b[^.!?\n]{0,40}\b(?:jump(?:s|ing|y)?|shifts?|moves?)\b[^.!?\n]{0,30}\b(?:while|when|as|after|during|on)\b[^.!?\n]{0,40}\b(?:loads?|loading|arrives?|appears?)\b`, "i"), "craft.trace-layout-shift"],
  [/\b(?:layout shifts?|cumulative layout shift)\b/i, "craft.trace-layout-shift"],
  [near(SCREEN, String.raw`(?:(?:less |too |so )?clutter(?:ed)?|declutter|too busy|(?:too much|a lot) going on|overwhelming)`), "craft.distill-busy-screen"],
  [near(SCREEN, String.raw`(?:too loud|garish|tone (?:it )?down|calmer|quieter)`), "craft.quieter-page"],
  [near(SCREEN, String.raw`(?:bolder|more impact|flat and boring|too (?:flat|safe|bland))`), "craft.bolder-section"],
  [/^(?:please |can you |could you )?(?:critique|roast|tear apart|give (?:me )?(?:honest )?(?:design )?feedback on)\b[^.!?\n]{0,40}\b(?:pages?|ui|homepage|site|website|design|screen|dashboard|app)\b/i, "craft.critique-with-evidence"],
  [/\b(?:make|write|create|generate|extract|build)\b[^.!?\n]{0,30}\bdesign\.md\b[^.!?\n]{0,40}\b(?:url|https?:|live site|website)/i, "craft.design-md-from-url"],
  [/\b(?:make|write|create|generate|extract|build)\b[^.!?\n]{0,30}\bdesign\.md\b/i, "craft.design-md-from-code"],
];

/** The craft skill for a design problem the request describes, or undefined. */
export const craftSkillFor = (request: string) => SYMPTOMS.find(([pattern]) => pattern.test(request.slice(0, 2000)))?.[1];
