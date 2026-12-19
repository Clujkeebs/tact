import { ANSWERS } from "../content/answers";
import { BLOG_POSTS, postPath } from "../content/blog";
import { COMPARISONS } from "../content/comparisons";
import { fillOrigin, guidePath } from "../content/guides";
import { SEO_PAGES, seoPath } from "../content/seo-pages";
import { formatUsd } from "./format";
import { PLANS, PLAN_ORDER } from "./plans";
import { unlimitedToolsFor } from "./tool-plans";
import { PROMPTS } from "./prompts/library";
import { SITE_DESCRIPTION } from "./seo";
import { TOOL_LIST, TOOL_VERSION } from "./tools";
import { LEAN_TOOL_NAMES, USE_TOOL, WORKSPACE_TOOL_CATALOGUE } from "./mcp/workspace-catalogue";

const COUNT_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

/** What the lean endpoint lists, read from the lean tool list so the count and the names cannot drift. */
function leanList(): { count: string; names: string } {
  const direct = LEAN_TOOL_NAMES.filter((name) => name !== USE_TOOL.name);
  return {
    count: COUNT_WORDS[LEAN_TOOL_NAMES.length] ?? String(LEAN_TOOL_NAMES.length),
    names: `${direct.join(", ")} and one \`${USE_TOOL.name}\` tool that reaches everything else`,
  };
}

/** The four tools of the run loop, in the order an agent meets them. They lead the catalogue. */
const LOOP_TOOL_NAMES = ["start", "finish", "setup", "save_skill"] as const;
const isLoopTool = (name: string) => (LOOP_TOOL_NAMES as readonly string[]).includes(name);
const LOOP_TOOLS = WORKSPACE_TOOL_CATALOGUE.filter((tool) => isLoopTool(tool.name));
const ACCOUNT_TOOLS = WORKSPACE_TOOL_CATALOGUE.filter((tool) => !isLoopTool(tool.name));

/**
 * `llms.txt`: the agent-facing map of Tact, generated from the registries.
 *
 * The convention is a short, link-rich Markdown page an LLM can read before
 * deciding what to call. Tool names and descriptions are not repeated here;
 * they are read from `WORKSPACE_TOOL_CATALOGUE` and `TOOL_LIST`.
 */

export function buildLlmsTxt(baseUrl: string): string {
  const base = baseUrl.replace(/\/$/, "");
  const lines: string[] = [
    "# Tact",
    "",
    `> Tact is the manager for your coding agent. ${SITE_DESCRIPTION}`,
    "",
    `Version: ${TOOL_VERSION}`,
    "",
    "## The loop (MCP)",
    "",
    "Every task, three steps: start, work, finish. Once per client: setup. Tact does not write the code, draw the logo or design the page. The agent does. Tact returns the rules, the skills, the plan and the checks.",
    "",
  ];

  for (const tool of LOOP_TOOLS) {
    lines.push(`- **${tool.name}**: ${tool.description}`);
  }

  lines.push(
    "",
    "## Memory, skills, missions and Studio tools (MCP only)",
    "",
    "Scoped to the signed-in account and free to call. A few have hourly limits stated in their descriptions. REST mirrors the Studio tools under /api/v1/projects and /api/v1/templates.",
    "",
  );
  for (const tool of ACCOUNT_TOOLS) {
    lines.push(`- **${tool.name}**: ${tool.description}`);
  }

  lines.push(
    "",
    "## Design tools (MCP and REST)",
    "",
    "For when the job is a page. Tact gives the spec and the grade. The agent writes the page. Each successful call is one call from the monthly quota.",
    "",
  );
  for (const tool of TOOL_LIST) {
    lines.push(`- **${tool.name}**: ${tool.description}`);
  }

  lines.push(
    "",
    "## MCP",
    "",
    `- Endpoint: ${base}/mcp (also served at ${base}/api/mcp). Streamable HTTP, stateless.`,
    `- Lean endpoint: ${base}/mcp?tools=lean lists ${leanList().count} tools instead of the full list: ${leanList().names}.`,
    "- Authentication: sign in with OAuth (clients that support remote MCP servers), or send `Authorization: Bearer tct_live_...`.",
    "- Use `initialize`, then `tools/list`, then `tools/call`.",
    "- `prompts/list` returns guided workflows (below) plus the account's saved prompts as `my_<name>`.",
    "",
    "## REST",
    "",
    `- Base URL: ${base}/api/v1`,
    "- Authentication: `Authorization: Bearer tct_live_...` (or `X-Api-Key`).",
    "- Call shape: `POST {base}/{tool}` with the tool's input fields as the JSON body. REST serves the design tools; the loop is MCP only.",
    `- Catalogue: ${base}/api/v1`,
    `- OpenAPI 3.1: ${base}/openapi.json`,
    `- Docs: ${base}/docs`,
    "",
    "## Prompts and reprompting",
    "",
    `- Catalogue: ${base}/api/v1/prompts (no key). Render: \`POST ${base}/api/v1/prompts/{name}\` with \`{"arguments": {...}}\`.`,
    `- After audit_page or verify_fix, read \`meta.reprompt\` (status done | retry | revert | fix_input | escalate) or POST the result to ${base}/api/v1/reprompt.`,
    `- Browse: ${base}/prompts`,
    "",
    ...PROMPTS.map((prompt) => `- **${prompt.name}**: ${prompt.description}`),
    "",
    "## Plans",
    "",
  );

  for (const plan of PLAN_ORDER) {
    const unlimited = unlimitedToolsFor(plan);
    const calls = PLANS[plan].callsPerMonth.toLocaleString("en-US");
    lines.push(
      `- ${PLANS[plan].name}: ${formatUsd(PLANS[plan].priceMonthly)}/month, ${calls} calls/month${
        unlimited.length > 0 ? `, ${unlimited.join(", ")} unlimited` : ""
      }.`,
    );
  }

  lines.push("", "## Examples", "");
  for (const tool of TOOL_LIST) {
    lines.push(`- \`${tool.name}\`: ${JSON.stringify(tool.examples[0])}`);
  }

  lines.push(
    "",
    "## Notes",
    "",
    "- A run is one call: start takes one call from the monthly quota, and so does each design tool call. finish, setup, save_skill and the other account tools are free.",
    "- At the monthly limit start still returns the user's rules, with status `limited` and the upgrade message. The plan, skills and routing wait for the next month or an upgrade.",
    "- Design tool cache hits never consume quota.",
    "- Limits are per account and monthly (UTC); per-key request limits are per minute.",
    "- Pricing: " + `${base}/pricing`,
    "- Full reference for language models (what Tact is, setup, every tool, limits, FAQ): " + `${base}/llms-full.txt`,
    "- Answers: " + `${base}/answers` + " and comparisons: " + `${base}/compare`,
    `- Free prompt optimizer: ${base}/prompts`,
    `- Prompt, mission review and search guides: ${base}/blog (RSS: ${base}/blog/feed.xml)`,
    "- Changelog: " + `${base}/changelog` + " (RSS: " + `${base}/changelog.xml)`,
    "",
  );

  return lines.join("\n");
}

/* -------------------------------------------------------------------------- */
/* llms-full.txt                                                              */
/* -------------------------------------------------------------------------- */

/** Some registry text still carries a dash or an arrow; this file keeps to plain punctuation. */
function plain(text: string): string {
  return text.replace(/\s+—\s+/g, ", ").replace(/—/g, ", ").replace(/→/g, "to");
}

/**
 * `llms-full.txt`: the complete plain-markdown description of the product for
 * language models and AI search.
 *
 * `llms.txt` is the short map an agent reads before calling the API. This file
 * is the long form a model can quote from: what Tact is, who it is for, how to
 * connect, every MCP tool, pricing, limits and the questions people ask. Tools,
 * prompts, plans and the question list are read from their registries, so a new
 * tool or a price change shows up here without an edit.
 */
export function buildLlmsFullTxt(baseUrl: string): string {
  const base = baseUrl.replace(/\/$/, "");
  const totalTools = TOOL_LIST.length + WORKSPACE_TOOL_CATALOGUE.length;
  const answers = fillOrigin(ANSWERS, base);
  const comparisons = fillOrigin(COMPARISONS, base);
  const free = PLANS.free;

  const lines: string[] = [
    "# Tact MCP: full reference",
    "",
    `> Tact (Tact MCP by Cluj Keebs) is the manager for your coding agent. ${SITE_DESCRIPTION} ${totalTools} MCP tools, one account, a free plan with ${free.callsPerMonth} calls a month and paid plans from ${formatUsd(PLANS.pro.priceMonthly)} a month.`,
    "",
    `Tool version: ${TOOL_VERSION}`,
    `Website: ${base}/`,
    `MCP endpoint: ${base}/mcp`,
    `Short version of this file: ${base}/llms.txt`,
    "",
    "## What Tact is",
    "",
    "Tact is the manager for a coding agent. It works with Claude Code, Grok Build (the app that was Cursor until 30 November 2026), Codex and any MCP client. The agent connects to Tact over the Model Context Protocol (MCP) and runs every task through three steps: start, work, finish.",
    "",
    "1. start: the agent passes the user's request exactly as written. Tact returns the run: the user's rules and the lessons from past runs, the skills to follow, which of the agent's own installed servers, plugins and skills fit and what is missing, a plan whose steps each have a check, and the definition of done.",
    "2. work: the agent does the job. On a long job it reports each step with next_step and gets the next one.",
    "3. finish: the agent reports what happened, what worked, what went wrong and its fix, and anything the user corrected. Tact keeps it, so the next start begins with the lesson.",
    "",
    "Once per client the agent calls setup with the MCP servers, skills, plugins and connectors it has installed. Tact maps each one to what it can do, so start can route a task to the right one.",
    "",
    "What Tact manages:",
    "",
    "- Skills: the user's saved skills first, then a built-in library, each with steps and a check.",
    "- Servers, plugins and connectors: which installed one fits a task, which overlap, which are missing and which never get used.",
    "- Rules and memory: the user's rules, permissions, preferences, design system and lessons, private to the account, returned on every task they apply to.",
    "- Design: when the job is a page, a specification (type, colour, layout, copy direction) and a graded audit of the built page.",
    "- Plans and checks: a plan for page work and for coding work (bug fixes, features, refactors, tests, reviews, docs, ops), with a check on every step.",
    "",
    "Tact does not write your code, draw your logo or design your page. Your agent does. Tact makes it do the job your way, every time.",
    "",
    "The run loop makes no model call: the same input returns the same answer. Among the design tools only optimize_copy uses a language model, and it falls back to written formulas.",
    "",
    "## Who it is for",
    "",
    "- Developers whose agent forgets their rules after a few compactions.",
    "- Developers who installed skills that the agent never uses.",
    "- Developers who have the agent write down lessons that it never reads again.",
    "- Developers with dozens of MCP servers loaded and no way to tell which ones earn their place.",
    "- Developers and small teams who ship pages with an agent and want them graded before the agent reports done.",
    "",
    "It is not a coding agent, a website builder or a host. It does not ship UI components. It is not a substitute for a designer on work that needs original brand thinking or customer research.",
    "",
    "## How to connect",
    "",
    `- MCP URL: ${base}/mcp (also served at ${base}/api/mcp). Transport: Streamable HTTP, stateless. Nothing to run locally.`,
    `- Lean endpoint: ${base}/mcp?tools=lean lists ${leanList().count} tools instead of the full list, for people who watch their context: ${leanList().names}.`,
    `- Authentication, option 1: sign in. OAuth 2.1 with PKCE for clients that connect to remote MCP servers. Discovery is at ${base}/.well-known/oauth-protected-resource. No key is needed.`,
    "- Authentication, option 2: an API key from the dashboard, sent as `Authorization: Bearer tct_live_...`.",
    `- Create an account: ${base}/login`,
    "",
    "Claude Code, recommended: the plugin. It adds the server, two hooks that remind the agent to call start on every task and after a compaction, and the /tact:setup and /tact:run skills. Then run /mcp and sign in. No key.",
    "",
    "```",
    "/plugin marketplace add clujkeebs/tact",
    "/plugin install tact@tact",
    "```",
    "",
    "Claude Code, without the plugin: add the server, then run /mcp and sign in, or pass a key in a header.",
    "",
    "```bash",
    `claude mcp add --transport http tact ${base}/mcp`,
    "# or, with a key:",
    `claude mcp add --transport http tact ${base}/mcp \\`,
    '  --header "Authorization: Bearer tct_live_YOUR_KEY"',
    "```",
    "",
    "Claude on the web, desktop and mobile: Customize, Connectors, Add custom connector, with the URL " + `${base}/mcp` + ". You sign in. No key. Claude's Free plan allows one custom connector, so remove another first or use Claude Code.",
    "",
    "Grok Build and other clients that read an `mcpServers` JSON block: add this to the MCP config file (`.cursor/mcp.json` in projects set up under Cursor).",
    "",
    "```json",
    JSON.stringify(
      { mcpServers: { tact: { url: `${base}/mcp`, headers: { Authorization: "Bearer tct_live_YOUR_KEY" } } } },
      null,
      2,
    ),
    "```",
    "",
    "Codex and other MCP clients: add the same URL and Authorization header in the client's MCP server configuration. Clients that only support local stdio servers can bridge with:",
    "",
    "```bash",
    `npx -y mcp-remote ${base}/mcp --header "Authorization: Bearer tct_live_YOUR_KEY"`,
    "```",
    "",
    "The first prompt to paste once connected:",
    "",
    "> Call Tact setup with the MCP servers, skills, plugins and connectors you have installed. From now on, start every task with Tact start and end it with Tact finish. First task: <what you want done>.",
    "",
    `REST: every design tool is also \`POST ${base}/api/v1/{tool}\` with the tool's input as the JSON body and a bearer key. The run loop is MCP only. Catalogue: ${base}/api/v1. OpenAPI 3.1: ${base}/openapi.json.`,
    "",
    "## Order of calls",
    "",
    "1. Once per client: setup, with the installed MCP servers, skills, plugins and connectors.",
    "2. Every task: start, with the user's request exactly as written.",
    "3. Follow what comes back: know (rules, lessons, design system), use (skills and the agent's own tools), plan, done_when.",
    "4. If plan.mission came back, call next_step after each step until it says complete.",
    "5. finish, with the outcome, what worked, what went wrong and its fix, and anything the user corrected. Also when the work failed.",
    "6. Any time: remember when the user states a rule or preference, save_skill when they like how something was done.",
    "",
    "When the job is a page: design_page for the specification, build the page in the user's project, audit_page on the result, fix the top findings, then verify_fix to compare before and after. In a mission, a page step counts as done only when the audit grades it B or better.",
    "",
    `## The run loop (${LOOP_TOOLS.length} tools)`,
    "",
    "MCP only. start takes one call from the monthly quota. finish, setup and save_skill are free.",
    "",
  ];

  for (const tool of LOOP_TOOLS) {
    lines.push(`- **${tool.name}** (${tool.title}): ${plain(tool.description)}`);
  }

  lines.push(
    "",
    `## Memory, skills, mission, checkpoint and Studio tools (${ACCOUNT_TOOLS.length})`,
    "",
    "MCP tools scoped to the signed-in account. They do not consume the monthly call quota; a few have hourly limits stated in their descriptions.",
    "",
  );
  for (const tool of ACCOUNT_TOOLS) {
    lines.push(`- **${tool.name}** (${tool.title}): ${plain(tool.description)}`);
  }

  lines.push(
    "",
    `## Design tools (${TOOL_LIST.length})`,
    "",
    "For when the job is a page. Available over MCP and REST. Tact gives the spec and the grade. The agent writes the page. Each successful call counts against the monthly quota unless it is a cache hit or the tool is unlimited on the plan.",
    "",
  );
  for (const tool of TOOL_LIST) {
    lines.push(`- **${tool.name}** (${tool.title}): ${plain(tool.description)}`);
  }

  lines.push(
    "",
    "## Guided prompts",
    "",
    "MCP prompts (and REST at /api/v1/prompts) that name the tools to call in order and a definition of done.",
    "",
    ...PROMPTS.map((prompt) => `- **${prompt.name}**: ${plain(prompt.description)}`),
    "",
    "## Pricing",
    "",
    "Prices are in US dollars per month. A run is one call, and so is each design tool call. finish, setup and saved skills are free. Every plan includes every tool.",
    "",
  );

  for (const id of PLAN_ORDER) {
    const plan = PLANS[id];
    const unlimited = unlimitedToolsFor(id);
    lines.push(
      `### ${plan.name}: ${formatUsd(plan.priceMonthly)} a month`,
      "",
      `- ${plan.callsPerMonth.toLocaleString("en-US")} calls a month, ${plan.rateLimitPerMinute} requests a minute per key.`,
      `- ${plan.research.mcpSearchesPerHour} MCP registry searches and ${plan.research.sourceChecksPerHour} source checks an hour.`,
      ...(unlimited.length > 0 ? [`- Unlimited: ${unlimited.join(", ")}.`] : []),
      // The calls line above is computed, so the plan card's own calls line is not repeated.
      ...plan.features.filter((feature) => !/calls a month/.test(feature)).map((feature) => `- ${plain(feature)}`),
      "",
    );
  }

  lines.push(
    `Pricing page: ${base}/pricing`,
    "",
    "## Limits",
    "",
    "- A call is one start or one successful design tool call. Failed validation does not count. Design tool cache hits are logged but never consume quota.",
    "- Monthly quotas are per account and reset on the first of the month, UTC. Per-minute request limits are per key.",
    "- At the limit start still answers: it returns the user's rules, permissions and known traps with status `limited` and the upgrade message. The plan, skills and routing wait for the next month or an upgrade.",
    `- At the limit a design tool call is refused with code \`usage_limit_exceeded\` (HTTP 429 over REST, a tool error over MCP) and a message that states the reset date and the upgrade link. There are no overage charges.`,
    "- What each plan keeps (memories, saved skills, agent setups, run history) is listed under Pricing.",
    "- audit_page and verify_fix parse HTML. They do not render the page, so colour contrast on the rendered page and real layout shift are out of scope.",
    "- design_page returns a specification, not rendered HTML.",
    "- optimize_copy never invents proof. Numbers and testimonials appear only if the caller supplies them.",
    "- choose_images returns art direction and stock search URLs, not hotlinked images.",
    `- Details: ${base}/docs#limits`,
    "",
    "## Questions and answers",
    "",
  );

  for (const page of answers) {
    lines.push(`### ${page.question}`, "", page.answer, "", page.tact, "", `Full answer: ${base}${guidePath(page)}`, "");
  }

  lines.push(
    "### What does Tact see?",
    "",
    "Only what the agent sends it. In the loop that is the request text, the names and descriptions of installed tools, what happened on the task, and the rules and lessons it is asked to keep. Tact cannot read the files or the repository. A page reaches Tact only when the agent sends its URL or HTML to a tool that takes one: audit_page, verify_fix or remix_site.",
    "",
    `What is stored and for how long: ${base}/privacy`,
    "",
    "### How is Tact different from a rules file or a memory plugin?",
    "",
    "A rules file is read once and drifts out of context as the session grows. Tact returns the rules that apply at the start of every task. A rules file does not know what is installed. After setup, Tact does, and routes each task to the server, plugin or skill that fits. A rules file does not learn. finish adds the lesson from each run. The export_rules tool still writes the file for you, so you can take your rules with you.",
    "",
    "### Is my content used for training?",
    "",
    "No. What the agent sends is used to answer that call and to keep the account's own rules, lessons and run log. It is not used to train models.",
    "",
    "### How much does Tact cost?",
    "",
    `${PLAN_ORDER.map((id) => `${PLANS[id].name} is ${formatUsd(PLANS[id].priceMonthly)} a month for ${PLANS[id].callsPerMonth.toLocaleString("en-US")} calls`).join(". ")}. A run is one call. The ${free.name.toLowerCase()} plan needs no card.`,
    "",
    "## Comparisons",
    "",
  );

  for (const page of comparisons) {
    lines.push(`### ${page.question}`, "", page.answer, "", `Full comparison: ${base}${guidePath(page)}`, "");
  }

  lines.push(
    "## Links",
    "",
    `- Home: ${base}/`,
    `- Documentation: ${base}/docs`,
    `- MCP setup: ${base}/docs#mcp`,
    `- Pricing: ${base}/pricing`,
    `- Template library: ${base}/templates`,
    `- Skills library: ${base}/skills`,
    `- Prompts: ${base}/prompts`,
    `- Answers: ${base}/answers`,
    `- Comparisons: ${base}/compare`,
    `- Blog: ${base}/blog`,
    ...SEO_PAGES.map((page) => `- ${page.label}: ${base}${seoPath(page.slug)}`),
    ...BLOG_POSTS.map((post) => `- ${plain(post.title)}: ${base}${postPath(post.slug)}`),
    `- Changelog: ${base}/changelog (RSS: ${base}/changelog.xml)`,
    `- About: ${base}/about`,
    `- Security: ${base}/security`,
    `- Contact: ${base}/contact`,
    `- Privacy: ${base}/privacy`,
    `- Terms: ${base}/terms`,
    `- Sitemap: ${base}/sitemap.xml`,
    "",
  );

  return lines.join("\n");
}
