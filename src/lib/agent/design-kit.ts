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
    license: "MIT", note: "Its browser check needs Node 22 or later and Chrome, Edge or Chromium.", revision: "bada7b70eb0c0f0d59ebfeac5c3022d54646b0eb",
  },
  {
    repo: "Nutlope/hallmark", name: "Hallmark", job: "taste",
    does: "Rules that keep a new page from looking generated",
    best: "A new page from a blank file",
    when: /\b(?:new|from scratch|first|blank)\b[^.!?]{0,40}\b(?:site|website|page|homepage)\b/i,
    install: "npx skills add nutlope/hallmark",
    license: "MIT", note: "It starts by itself only on new pages. For a page you already have, ask for it by name: /hallmark redesign, then the path.", revision: "04977e15f3dfd6ee4b74c887dac3eb52665d6c92",
  },
  {
    repo: "anthropics/skills", name: "Anthropic frontend-design", job: "taste",
    does: "One short skill that makes the agent choose a direction before it writes code",
    best: "Claude Code, when you want the lightest option",
    when: /\b(?:claude code|lightweight|lightest|simplest|official|anthropic)\b/i,
    install: "/plugin marketplace add anthropics/skills, then /plugin install example-skills@anthropic-agent-skills",
    license: "Apache-2.0 for this skill", note: "The plugin adds the other example skills too. The license is set in the folder of each skill.", revision: "719bc4d770751e89b8937629f83a2f87bcdef070",
  },
  {
    repo: "nextlevelbuilder/ui-ux-pro-max-skill", name: "UI UX Pro Max", job: "taste",
    does: "Design guidance to look up for web, mobile and desktop screens",
    best: "App screens and dashboards",
    when: /\b(?:mobile app|ios|android|react native|expo|flutter|swiftui|dashboard|admin panel|desktop app)\b/i,
    install: "/plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill, then /plugin install ui-ux-pro-max@ui-ux-pro-max-skill",
    license: "MIT", note: "Its search script needs Python 3.", revision: "d18aea91eae076fc7259ac546a4774b6c2f25752",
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
    license: "MIT", note: "It needs a Figma token: put it in env and never in a chat. It sends usage data unless you set FRAMELINK_TELEMETRY=off in the same place.", revision: "7591d31afb610c013b070a799fc82eb777bdf9bb",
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
    license: "MIT for the registry", note: "The skills come from many authors. Check the license of each one you use.", revision: "21136ef31f2d8ba3763a252726be9206237daa32",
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

/** A place on a screen that means nothing else in everyday talk. */
const PLACE = String.raw`(?:(?:home|landing|web|pricing|settings|login|sign-?up|checkout|product|profile|about)[ -]?(?:pages?|screens?)|homepage|pages?|web ?sites?|sites?|dashboards?|layouts?|ui|interfaces?|screens?|nav(?:bar| bar|igation)|modals?|dialogs?|popovers?|tooltips?|sidebars?|hero(?: section)?|dark mode|(?:web |mobile )?app)`;
/** Parts that also exist in kitchens, wallets and offices. They count only next to a word for a screen. */
const PART = String.raw`(?:sections?|content|header|footer|buttons?|cards?|menus?|dropdowns?|drawers?|sheets?|tabs?|toasts?|forms?|fonts?|colou?rs?|spacing|text|images?|things|everything|components?|animations?)`;
/** The same words outside a screen: a building site, a novel's hero, a phone's volume. */
const ELSEWHERE = /\b(?:(?:building|camp(?:ing)?|job|work)[ -]?sites?|construction|neighbou?rs|novels?|story|stories|essays?|books?|magazine|movies?|films?|characters?|sound|volume|speakers?|noise|noisy|music|dinner|restaurant|recipe|credit cards?|flash ?cards?|desks?|kitchen|dresser|wardrobe|garage|calendar|backend|back-end|traffic|queue|nginx|servers?)\b/i;
/** Asking for a page that does not exist yet: words about its subject are not complaints. */
const NEW_PAGE = /\b(?:build|make|create|design|launch|start|need|want|write)\b(?: (?:me|us|up))? (?:an?|another|some)\b(?! (?:mess|better)\b)[^.!?\n]{0,60}\b(?:sites?|websites?|pages?|homepage|apps?|stores?|shops?|dashboards?)\b/i;

const MOD = String.raw`(?:(?:too|so|very|really|pretty|kinda|kind of|a bit|a little|a lot|way|just|still|less|more|quite|super|rather|all|now|\w+ and|\w+ but) ){0,3}`;
const BE = String.raw`(?:is|are|'s|looks?|feels?|seems?|got|gets?)`;
const re = (source: string) => new RegExp(source, "i");
/** "The page looks WORD", "make the page WORD", "a WORD page of mine". */
const complaint = (word: string) => [
  re(String.raw`\b${PLACE} (?:still |just |now )?${BE} ${MOD}${word}\b`),
  re(String.raw`\b(?:make|get|have|want|keep) (?:the|my|our|this|that|your)\b[^.!?\n]{0,30}\b(?:${PLACE}|${PART})(?: to)?(?: look| feel| be)? ${MOD}${word}\b`),
  re(String.raw`\b(?:the|my|our|this|these) ${MOD}${word} (?:\w+ )?${PLACE}\b`),
];
const partComplaint = (word: string) => re(String.raw`\b(?:the|my|our|these|this|all the) (?:\w+ )?${PART} ${BE} ${MOD}${word}\b`);

const CROWDED = "(?:clutter(?:ed|y)?|busy|crowded|cramped|overwhelming|overloaded|messy)";
const LOUD = "(?:loud|garish|colou?rful|calm(?:er)?|quieter|bright)";
const DULL = "(?:boring|bland|dull|flat|plain|lifeless|bold(?:er)?|pop|stand out)";
const UGLY = String.raw`(?:ugly|bad|awful|terrible|cheap|dated|outdated|old|unprofessional|amateur\w*|generic|(?:ai )?generated|off|janky|slow|stiff|broken|wrong|better|nicer|prett(?:y|ier)|premium|modern|cleaner|polished|professional|beautiful)`;

type Rule = readonly [patterns: readonly RegExp[], skill: string];
const LOADS = String.raw`(?:loads?|loaded|loading|appears?|appeared|arrives?|arrived)`;
/** What people say about a design problem, and the craft skill for it. The first that matches wins. */
const SYMPTOMS: readonly Rule[] = [
  [[
    /\blayout shifts?\b|\bcumulative layout shift\b/i,
    /\bCLS\b[^.!?\n]{0,30}(?:\d|\b(?:scores?|mobile|page|homepage|site|lighthouse|vitals|is|bad|high|poor)\b)|\b(?:score|fix|bad|poor|high|improve|reduce|lower)\b[^.!?\n]{0,20}\bCLS\b/,
    re(String.raw`\b(?:${PLACE}|${PART}) (?:keeps? jumping|jump(?:s|ed|ing|y)?|is jump(?:ing|y))\b(?! (?:to|into|from|straight)\b)(?=[^.!?\n]*\b${LOADS}\b)`),
    re(String.raw`\b${PLACE} (?:keeps? jumping|jump(?:s|ed|ing)? around|is jump(?:ing|y))\b(?! (?:to|into|from|straight)\b)`),
    re(String.raw`\b(?:when|while|as|after)\b[^.!?\n]{0,40}\b${LOADS}\b[^.!?\n]{0,20}\b(?:${PLACE}|${PART}) jump(?:s|ed)?\b(?! (?:to|into|from|straight)\b)`),
    re(String.raw`\b(?:layout|page|content|text|buttons?|everything) (?:shift(?:s|ed)|moves?|moved)(?: (?:around|down|up))? (?:when|while|as|after)\b[^.!?\n]{0,40}\b${LOADS}\b`),
    re(String.raw`\b(?:images?|ads?|fonts?|banners?) push(?:es|ed)? (?:the |my |our )?(?:text|content|page|layout|buttons?|everything) (?:down|up)\b`),
  ], "craft.trace-layout-shift"],
  [[
    ...complaint(CROWDED), partComplaint("(?:cluttered|crowded|cramped)"),
    re(String.raw`\b(?:declutter|simplify) (?:the|my|our|this) (?:\w+ )?${PLACE}\b|\bmake (?:the|my|our|this) (?:\w+ )?${PLACE} simpler\b|\b${PLACE} is a (?:total |complete )?mess\b`),
    re(String.raw`\btoo much (?:stuff |going on )?(?:on|in) (?:the|my|our|this) (?:\w+ )?${PLACE}\b|\b${PLACE} has too much going on\b`),
  ], "craft.distill-busy-screen"],
  [[...complaint(LOUD), re(String.raw`\btone down (?:the|my|our|this)\b[^.!?\n]{0,30}\b(?:${PLACE}|colou?rs)\b|\btone (?:the|my|our|this) (?:\w+ )?${PLACE} down\b`)], "craft.quieter-page"],
  [[...complaint(DULL), re(String.raw`\b${PLACE} (?:needs|lacks|has no) (?:more )?(?:impact|punch|personality)\b`)], "craft.bolder-section"],
  [[
    re(String.raw`^(?:(?:hey|hi|ok|okay|please|can you|could you|now|just|i (?:want|need) you to)[, ]+){0,3}(?:critique|roast|tear apart|review the design of|what do you think of|give (?:me )?(?:some )?(?:honest )?(?:design )?feedback on)\b[^.!?\n]{0,20}\b(?:my|the|this|our)\b[^.!?\n]{0,25}\b${PLACE}\b(?!'s|(?: \w+)? (?:ideas?|counts?|names?|concept|plan|model|polic(?:y|ies)|price|pricing|code)\b)`),
    re(String.raw`\bwhat(?:'s| is) wrong with (?:my|the|this|our) (?:\w+ )?${PLACE}(?: design)?\??$`),
  ], "craft.critique-with-evidence"],
];
const DESIGN_MD = /\b(?:make|write|create|generate|extract|build|turn|need|want)\b[^.!?\n]{0,40}\bdesign\.md\b/i;
const FROM_CODE = /\bfrom (?:the |my |our |this |its )?(?:existing )?(?:source |react |css )?(?:code ?base|code|repo(?:sitory)?|project|components?|css)\b/i;
const FROM_URL = /\bhttps?:|\bfrom (?:an? |the |my |our |this |their )?(?:live |existing )?(?:url|link|web ?site|site|web ?page|page)\b|\bturn\b[^.!?\n]{0,30}\b(?:web ?site|site|url)\b[^.!?\n]{0,10}\binto\b/i;

/** The craft skill for a design problem the request describes, or undefined. */
export function craftSkillFor(request: string): string | undefined {
  const text = request.slice(0, 2000).replace(/[\u2018\u2019]/g, "'");
  if (DESIGN_MD.test(text)) return !FROM_CODE.test(text) && FROM_URL.test(text) ? "craft.design-md-from-url" : "craft.design-md-from-code";
  if (NEW_PAGE.test(text) || ELSEWHERE.test(text)) return undefined;
  return SYMPTOMS.find(([patterns]) => patterns.some((pattern) => pattern.test(text)))?.[1];
}

const DESIGN_NAMED = [
  /\b(?:ui|ux)\b(?! (?:researcher|writer|designer|jobs?|roles?|salary|course)\b)|\b(?:web ?site|web|page|app|frontend|front-end|interface|product|visual|graphic|landing page) designs?\b|\bfigma\b|\btypography\b|\b(?:ai )?slop\b/i,
  /\bdesign (?:skills?|tools?|repos?|plugins?|packs?|mcps?|system tokens|details|references?)\b|\bdesigns? (?:things |pages |screens )?better\b|\bbetter (?:at )?(?:design\w*|looking)\b/i,
  re(String.raw`\b(?:re)?design\w*\b[^.!?\n]{0,30}\b(?:homepage|landing page|web ?page|pages?|web ?site|dashboards?|modals?|navbar|hero|screens?)\b`),
  re(String.raw`\b(?:${PLACE}|buttons?|css|react|cards?|component)\b[^.!?\n]{0,40}\b(?:animat\w+|transitions?|micro-?interactions?)\b|\b(?:animat\w+|transitions?|micro-?interactions?)\b[^.!?\n]{0,40}\b(?:${PLACE}|buttons?|css|react|cards?|component)\b|^(?:find |any |good |best |which |what )*(?:skills?|tools?) for (?:an? )?(?:animations?|motion design)$|^animations?$`),
  re(String.raw`\blook of (?:my|the|our)\b|\b(?:nicer|prettier|better|better looking) (?:buttons?|screens?|interfaces?|animations?|pages?)\b`),
  re(String.raw`\b(?:${PLACE}|it)\b[^.!?\n]{0,20}\b(?:look(?:s|ing)?|feels?)\b[^.!?\n]{0,20}\b${UGLY}\b|\b(?:less|more) (?:generic|premium|polished)\b`),
  re(String.raw`\bmake (?:the|my|our|this) ${PLACE} ${MOD}${UGLY}\b`),
  re(String.raw`\b(?:the|my|our) (?:\w+ )?${PART}(?: on [\w ]{2,20})? ${BE} ${MOD}(?:ugly|janky|cheap|off|clash\w*)\b|\bcolou?rs clash\b`),
  re(String.raw`\b(?:accessib\w*|a11y|wcag)\b[^.!?\n]{0,40}\b${PLACE}\b|\b${PLACE}\b[^.!?\n]{0,40}\b(?:accessib\w*|a11y|wcag)\b`),
];
/** Design that is not about a screen. */
const OTHER_DESIGN = /\b(?:sound|interior|garden|kitchen|instructional|experiment|research|study|survey|game|circuit|pcb|fashion) designs?\b|\bdesigner (?:hand)?bags?\b|\b(?:job|resume|cv|interview|salary|career)\b|\bafter effects\b/i;

/** Whether a request is about how a screen looks, moves or reads. */
export function isDesignWork(request: string): boolean {
  const text = request.slice(0, 2000).replace(/[\u2018\u2019]/g, "'");
  if (OTHER_DESIGN.test(text)) return false;
  return craftSkillFor(text) !== undefined || (!ELSEWHERE.test(text) && DESIGN_NAMED.some((pattern) => pattern.test(text)));
}

const ASKS_FOR_TOOLS = /\b(?:which|what|best|recommend\w*|suggest\w*|find|install|any|good|is there)\b[^.!?\n]{0,60}\b(?:skills?|tools?|repos?|repositor(?:y|ies)|plugins?|mcps?|mcp servers?|packs?)\b|\bwhat (?:can|should|do) i (?:install|add)\b/i;
/** "Add a skills section to my site" puts words on a page. */
const TOOLS_ON_A_PAGE = /\b(?:skills?|tools?|repos?|plugins?|packs?) (?:pages?|sections?|links?|lists?|menus?|system|tab|grid)\b/i;

/** Whether a request asks what to add to an agent for design work. Ordinary design work does not. */
export function asksForDesignTools(request: string): boolean {
  const text = request.slice(0, 2000);
  return ASKS_FOR_TOOLS.test(text) && !TOOLS_ON_A_PAGE.test(text) && isDesignWork(text);
}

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
