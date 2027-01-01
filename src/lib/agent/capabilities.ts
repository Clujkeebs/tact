/**
 * What installed things can do.
 *
 * An agent's MCP servers, plugins, connectors and skills are just names to it.
 * This module maps those names to capabilities ("database", "payments",
 * "browser") and maps a user's request to the capabilities it needs, so `setup`
 * can show overlaps and gaps and `start` can say which installed thing to use.
 *
 * Deterministic: word-boundary patterns only, no model call. `needs` is strict,
 * because a false hit tells the agent it is missing something it does not need.
 * `provides` is looser, and is checked against an item's name, description and
 * tool names (see `capabilitiesOfItem` for how tool names are weighed).
 */

export interface Capability {
  id: string;
  /** Shown to the agent and the user. */
  label: string;
  /** Matches a user request that needs this capability. */
  needs: RegExp;
  /** Matches an installed item's name, description or tool names. */
  provides: RegExp;
  /** The query to hand to find_mcp_servers when nothing installed provides it. */
  find: string;
}

/** Whole words or phrases, any case. */
const words = (source: string) => new RegExp(`\\b(?:${source})\\b`, "i");

/**
 * Whole words or phrases, plus names that count only when they are the item's
 * whole name. "render" as a verb is in half of all tool names; a server whose
 * name is Render is the hosting company.
 */
const wordsOrName = (source: string, names: string) => new RegExp(`\\b(?:${source})\\b|^(?:${names})(?=\\n|$)`, "i");

export const CAPABILITIES: readonly Capability[] = [
  {
    id: "code_host",
    label: "Code hosting (repos and pull requests)",
    find: "github",
    needs: words("github|gitlab|bitbucket|pull requests?|merge requests?"),
    provides: words("github|gitlab|bitbucket|gitea|pull requests?|merge requests?"),
  },
  {
    id: "database",
    label: "Database",
    find: "postgres",
    // "neon" alone is a colour in a design brief, so a request has to say it is the database.
    needs: words("postgres(?:ql)?|supabase|mysql|sqlite|mongo(?:db)?|redis|prisma|drizzle|neon (?:db|database|postgres|branch)|databases?|sql"),
    provides: words(
      "postgres(?:ql)?|supabase|mysql|sqlite|mongo(?:db)?|neon|redis|prisma|planetscale|turso|bigquery|snowflake|clickhouse|firestore|dynamodb|convex|upstash|databases?|sql|d1",
    ),
  },
  {
    id: "deploy",
    label: "Hosting and deploys",
    find: "deploy",
    // "render" the verb is everywhere: a request must say "render.com" or "on render".
    needs: words("vercel|netlify|railway|cloudflare|heroku|fly\\.io|aws|render\\.com|on render|deploy(?:s|ed|ing|ments?)?|hosting"),
    provides: wordsOrName(
      "vercel|netlify|railway|cloudflare|heroku|fly io|flyio|aws|azure|gcp|google cloud|digitalocean|coolify|render com|deploy(?:s|ed|ing|ments?)?|hosting",
      "render|fly",
    ),
  },
  {
    id: "payments",
    label: "Payments",
    find: "stripe",
    needs: words("stripe|paddle|lemon ?squeezy|payments?|billing|checkout (?:flow|page|session|button)|invoic(?:e|es|ing)|refunds?|paid plans?"),
    provides: words("stripe|paddle|lemon ?squeezy|paypal|payments?|payment links?|invoic(?:e|es|ing)"),
  },
  {
    id: "email",
    label: "Email",
    find: "email",
    // "resend" is also a verb, so a request has to name it as a service.
    needs: words(
      "sendgrid|postmark|gmail|mailgun|resend(?:\\.com| api| sdk)|(?:with|via|using) resend|send\\w* (?:\\w+ ){0,3}e-?mails?|e-?mail (?:campaign|sequence|template|provider|delivery|notification)s?|transactional e-?mails?|newsletters?|inbox",
    ),
    provides: words("resend|sendgrid|postmark|gmail|mailgun|mailchimp|outlook|smtp|e-?mails?|inbox"),
  },
  {
    id: "browser",
    label: "A real browser (load pages, click, screenshot)",
    find: "playwright",
    needs: words("playwright|puppeteer|chrome|browser|screenshots?|headless|e2e|end[- ]to[- ]end"),
    provides: words("playwright|puppeteer|chrome|chromium|browser|selenium|webdriver|screenshots?"),
  },
  {
    id: "design_files",
    label: "Design files",
    find: "figma",
    // Not "framer motion" (an animation library), not "sketch" the verb, not "canvas".
    needs: words("figma|canva|framer(?! motion)|sketch (?:file|app|design)s?|design files?|mock-?ups?|wireframes?"),
    provides: wordsOrName("figma|canva|framer|penpot|design files?|mock ?ups?|wireframes?", "sketch"),
  },
  {
    id: "images",
    label: "Images (generation and stock)",
    find: "image generation",
    needs: words(
      "image generation|(?:generate|create|make) (?:an? |the |some |\\d+ )?(?:\\w+ )?(?:images?|pictures?|illustrations?|photos?)|unsplash|higgsfield|stock (?:photos?|images?)|hero (?:image|photo)|product (?:photos?|shots?)|illustrations?",
    ),
    provides: words("image generation|images?|unsplash|higgsfield|replicate|pexels|dall ?e|midjourney|flux|stable diffusion|photos?|illustrations?"),
  },
  {
    id: "docs_lookup",
    label: "Current library documentation",
    find: "documentation",
    needs: words(
      "context7|mdn|(?:library|api|framework|sdk|package) (?:docs|documentation|reference)|(?:latest|current|official) (?:docs|documentation|api)|check the docs|read the docs|breaking changes?|deprecat(?:ed|ion|ions)",
    ),
    provides: words(
      "context7|mdn|devdocs|(?:library|api|framework|sdk|package|developer|code|web) (?:docs|documentation)|documentation (?:search|lookup)|docs (?:search|lookup)|search (?:the )?(?:\\w+ )?(?:docs|documentation)",
    ),
  },
  {
    id: "web_search",
    label: "Web search and page fetching",
    find: "web search",
    needs: words(
      "web search|search the web|search online|look (?:it |this |that )?up online|google (?:it|for)|firecrawl|brave search|tavily|exa search|scrap(?:e|es|ing)|crawl(?:s|ing)?|research|competitors?|latest news",
    ),
    provides: wordsOrName(
      "web ?search|search the web|search engine|firecrawl|brave|tavily|exa|serp ?api|perplexity|duckduckgo|scrap(?:e|es|er|ing)|crawl(?:s|er|ing)?|web (?:content|pages?|fetch\\w*)|fetch(?:es|ing)? (?:a |the |any )?(?:url|web ?page|page|site)s?",
      "fetch|web ?fetch",
    ),
  },
  {
    id: "issues",
    label: "Issue tracker",
    find: "linear",
    // "linear" is also a gradient and a scale, so a request has to use it as a product.
    needs: words(
      "jira|asana|trello|clickup|linear\\.app|linear (?:issue|ticket|project|board|cycle)s?|(?:in|on|to|from) linear(?![- ](?:gradient|scale|time|easing|interpolation))|issue tracker|tickets?|backlog",
    ),
    provides: words("linear|jira|asana|trello|clickup|youtrack|issue tracker|tickets?"),
  },
  {
    id: "knowledge",
    label: "Team knowledge (docs, notes, wiki)",
    find: "notion",
    needs: words("notion(?! of| that)|confluence|google docs?|google drive|obsidian|wiki|knowledge base|meeting notes"),
    provides: words("notion|confluence|google docs?|google drive|gdrive|obsidian|wiki|knowledge base|meeting notes|granola|coda"),
  },
  {
    id: "messaging",
    label: "Messaging",
    find: "slack",
    needs: words("slack|discord|telegram|microsoft teams|ms teams|teams (?:channel|message|chat)s?|twilio|sms|whatsapp|text messages?"),
    provides: wordsOrName("slack|discord|telegram|microsoft teams|ms teams|twilio|sms|whatsapp|imessage", "teams"),
  },
  {
    id: "analytics",
    label: "Product analytics",
    find: "analytics",
    // "plausible" is also an adjective.
    needs: words(
      "mixpanel|posthog|amplitude|plausible\\.io|plausible (?:analytics|events?|dashboard)|google analytics|ga4|analytics|funnels?|event tracking|cohorts?",
    ),
    provides: words("mixpanel|posthog|amplitude|plausible|google analytics|ga4|analytics"),
  },
  {
    id: "monitoring",
    label: "Errors, logs and monitoring",
    find: "sentry",
    needs: words(
      "sentry|datadog|grafana|new relic|error (?:tracking|monitoring)|monitoring|observability|(?:server|runtime|production|prod|error|build|deploy|deployment|application|app) logs?|check the logs|incidents?|outage|stack ?traces?",
    ),
    provides: words("sentry|datadog|grafana|new relic|logs?|logging|monitoring|observability|traces?|tracing|metrics"),
  },
  {
    id: "auth",
    label: "Sign-in and user accounts",
    find: "authentication",
    needs: words("clerk|auth0|workos|authentication|oauth|sso|saml|passkeys?|magic links?|auth"),
    provides: wordsOrName("clerk|auth0|workos|stytch|authentication|identity provider|user management", "auth"),
  },
  {
    id: "storage",
    label: "File storage",
    find: "object storage",
    needs: words("s3|r2|blob (?:storage|store)|object storage|file (?:uploads?|storage)|dropbox|buckets?|upload (?:files?|images?|videos?)"),
    provides: words("s3|r2|blob|dropbox|object storage|file storage|buckets?|gcs"),
  },
  {
    id: "calendar",
    label: "Calendar",
    find: "calendar",
    needs: words("calendar|calendly|cal\\.com|schedule (?:a |the |an )?(?:meeting|call|event|demo)|book (?:a |the |an )?(?:meeting|call|demo)"),
    provides: words("calendar|calendly|cal com"),
  },
  {
    id: "crm",
    label: "CRM",
    find: "crm",
    needs: words("hubspot|salesforce|attio|pipedrive|crm|sales pipeline|leads? (?:list|pipeline)"),
    provides: words("hubspot|salesforce|attio|pipedrive|crm"),
  },
  {
    id: "seo",
    label: "Search data (rankings, keywords, backlinks)",
    find: "seo",
    needs: words("search console|ahrefs|semrush|seo|keyword research|backlinks?|serp|search rankings?|organic traffic"),
    provides: words("search console|ahrefs|semrush|seo|backlinks?|serp|keyword research|rank tracking"),
  },
  {
    id: "spreadsheets",
    label: "Spreadsheets",
    find: "spreadsheet",
    // "excel" is also a verb and "sheets" is half of "style sheets".
    needs: words("google sheets?|spreadsheets?|excel (?:file|sheet|workbook|export|import)s?|xlsx|csv|airtable"),
    provides: wordsOrName("google sheets?|spreadsheets?|excel|xlsx|airtable|csv", "sheets"),
  },
  {
    id: "audio_video",
    label: "Audio and video",
    find: "text to speech",
    needs: words(
      "elevenlabs|voice ?overs?|text[- ]to[- ]speech|tts|transcri(?:be|bes|bing|ption|ptions|pt|pts)|narration|podcasts?|audio|(?:generate|make|create|edit|produce|cut) (?:an? |the |some )?(?:\\w+ )?videos?|video (?:generation|editing|ad|clip)s?",
    ),
    provides: words("elevenlabs|videos?|audio|speech|voice ?overs?|voices?|transcri\\w+|tts|music|sound effects?"),
  },
  {
    id: "testing",
    label: "A test runner",
    find: "test runner",
    needs: words(
      "vitest|jest|pytest|test runner|(?:unit|integration|e2e|regression|failing|flaky) tests?|test suite|(?:write|add) (?:\\w+ )?tests?|tests? (?:fail|pass)\\w*|test coverage|coverage",
    ),
    provides: words("vitest|jest|pytest|mocha|cypress|junit|rspec|test runner|unit tests?|run (?:the )?tests|testing framework"),
  },
  {
    id: "design_judgement",
    label: "Design judgement (page specs and graded audits)",
    find: "design audit",
    needs: words(
      "landing pages?|home ?page|hero|ui|ux|design|redesign|restyle|layout|typography|fonts?|palette|colou?r (?:scheme|palette)s?|pricing page|waitlist|websites?|web ?pages?|above the fold|look and feel",
    ),
    provides: wordsOrName("tact (?:design|audit)", "tact"),
  },
];

const BY_ID = new Map(CAPABILITIES.map((capability) => [capability.id, capability]));

export function getCapability(id: string): Capability | null {
  return BY_ID.get(id) ?? null;
}

/** Kinds of work that end in a page a person looks at. */
const PAGE_KINDS = new Set(["build", "redesign", "improve", "brand", "copy", "launch"]);

/** True for the kinds of work Tact's design tools apply to. */
export function isPageWork(kind: string): boolean {
  return PAGE_KINDS.has(kind);
}

/** Kinds of work that end in a code change. */
const CODE_KINDS = new Set(["bugfix", "feature", "refactor", "test"]);
/** Other kinds of work done in a repository, where a pull request or an issue is a real thing to open. */
const REPO_KINDS = new Set(["review", "docs", "ops"]);
const REPO_WORDS = /\b(?:prs?|pull requests?|issues?|commits?|repos?|repositor(?:y|ies))\b/i;

/** A bug in the running product, as opposed to a typo or a wording fix. */
const DEFECT_WORDS =
  /\b(?:bugs?|crash\w*|errors?|exceptions?|broken|fails?|failing|failed|not working|(?:is|are|went|goes|going) down|timeouts?|timing out|hang(?:s|ing)?)\b/i;
/** A failure of the build or the pipeline: its logs are with the host, not with the error tracker. */
const BUILD_WORDS = /\b(?:builds?|ci|pipelines?|deploy\w*)\b/i;
/** A failure the project's own commands show in full. */
const LOCAL_WORDS = /\b(?:tests?|lint\w*|typecheck|type errors?|compil\w+)\b/i;

export interface Need {
  id: string;
  label: string;
  /** A few words the agent can repeat. */
  why: string;
  /** Worth using when it is installed, and not worth installing for this request. */
  optional?: true;
}

function mention(match: RegExpExecArray): string {
  return match[0].toLowerCase().replace(/\s+/g, " ").trim().slice(0, 40);
}

/** What a product stores or writes out itself, by the capability it would otherwise call for. */
const IN_CODE = /\b(?:buttons?|tables?|columns?|endpoints?|components?|pages?|screens?|forms?|parsers?|models?|schema|classes|functions?|tests?|api|react|admin)\b/i;
const OWN_DATA: Record<string, RegExp> = { payments: /\binvoices?\b/gi, spreadsheets: /\bcsvs?\b/gi };
function onlyNamesData(capability: Capability, goal: string): boolean {
  return IN_CODE.test(goal) && Object.hasOwn(OWN_DATA, capability.id) && !capability.needs.test(goal.replace(OWN_DATA[capability.id], " "));
}

/**
 * The capabilities a request needs: every one whose `needs` pattern matches,
 * plus the ones its kind of work uses. An optional need is routed to an
 * installed item and never reported as missing.
 */
export function capabilitiesForGoal(goal: string, kind: string): Need[] {
  const found = new Map<string, Need>();
  const add = (id: string, why: string, optional = false) => {
    const capability = BY_ID.get(id);
    if (capability && !found.has(id)) found.set(id, { id, label: capability.label, why, ...(optional ? { optional: true as const } : {}) });
  };

  for (const capability of CAPABILITIES) {
    const match = capability.needs.exec(goal);
    // "An export button on the invoices table" is code about invoices: nothing is charged and no spreadsheet is opened.
    if (match && CODE_KINDS.has(kind) && onlyNamesData(capability, goal)) continue;
    if (match) add(capability.id, `the request mentions ${mention(match)}`);
  }

  if (kind === "marketing") add("analytics", "compare campaign results using authorized read-only reports", true);
  if (kind === "general" && /\b(?:latest|current|recent|new study|evidence|sources)\b/i.test(goal)) {
    add("web_search", "verify current claims against authoritative sources", true);
  }
  if (PAGE_KINDS.has(kind)) {
    add("design_judgement", "page work gets a spec and a graded audit");
    add("browser", "the built page is checked in a browser");
  }
  if (CODE_KINDS.has(kind)) {
    add("testing", "a code change is proven by a test run");
    const repo = REPO_WORDS.exec(goal);
    if (repo) add("code_host", `the request mentions ${mention(repo)}`);
  }
  if (REPO_KINDS.has(kind)) {
    const repo = REPO_WORDS.exec(goal);
    if (repo) add("code_host", `the request mentions ${mention(repo)}`, true);
  }
  if (kind === "review") add("code_host", "the change under review and its diff are on the code host", true);
  if (kind === "bugfix") {
    if (BUILD_WORDS.test(goal)) add("deploy", "if the build fails on the host, its logs are there", true);
    else if (DEFECT_WORDS.test(goal) && !LOCAL_WORDS.test(goal)) {
      add("monitoring", "if the bug shows in production, the error and its stack trace are there", true);
    }
  }
  return [...found.values()];
}

/** Words in a name that say nothing about what the item does. */
const NAME_NOISE = /\b(?:mcp|servers?|official|plugins?|connectors?|skills?|tools?)\b/gi;
const MAX_TOOL_NAMES = 120;

/** Tool and server names as plain words: `get_issue`, `getIssue` and `get-issue` all read "get issue". */
function plain(text: string): string {
  return text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_\-./:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The capabilities an installed item provides. The name and description count
 * on their own. Tool names count when two or more of them match (one is enough
 * for an item with three tools or fewer): a single `render_preview` tool does
 * not make a design server a hosting provider.
 */
export function capabilitiesOfItem(name: string, description?: string, toolNames?: string[]): string[] {
  const bareName = plain(name).replace(NAME_NOISE, " ").replace(/\s+/g, " ").trim();
  // Product names are often written in one word with inner capitals (GitHub, PostHog, SendGrid).
  // `plain` splits those into two words, so the name is also read as written.
  const asWritten = name.replace(/[_\-./:]+/g, " ").replace(NAME_NOISE, " ").replace(/\s+/g, " ").trim();
  const head = `${bareName}\n${asWritten}\n${plain(description ?? "")}`;
  const tools = (toolNames ?? []).slice(0, MAX_TOOL_NAMES).map(plain);
  const enoughTools = tools.length <= 3 ? 1 : 2;
  return CAPABILITIES.filter((capability) => {
    if (capability.provides.test(head)) return true;
    let hits = 0;
    for (const tool of tools) {
      if (capability.provides.test(tool) && ++hits >= enoughTools) return true;
    }
    return false;
  }).map((capability) => capability.id);
}
