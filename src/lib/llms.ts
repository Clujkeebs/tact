import { buildActivationSnippets, FIRST_PROMPT } from "./activation";
import { ANSWERS } from "../content/answers";
import { BLOG_POSTS, postPath } from "../content/blog";
import { COMPARISONS } from "../content/comparisons";
import { fillOrigin, guidePath } from "../content/guides";
import { SEO_PAGES, seoPath } from "../content/seo-pages";
import { formatUsd } from "./format";
import { PLANS, plansShown, trialSentence } from "./plans";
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

/** Compact map. Detailed limits and examples live in the full guide. */
export function buildLlmsTxt(baseUrl: string): string {
  const base = baseUrl.replace(/\/$/, "");
  return [
    "# Tact", "",
    "> Tact is an MCP server that keeps an AI agent from making the same mistake twice. Its start tool returns the user's rules, past lessons and a plan. Its finish tool keeps what was learned. Tact supplies relevant rules, a plan and checks when a connected agent calls it. The agent performs the work.", "",
    "Version: " + TOOL_VERSION + ". MCP endpoint: " + base + "/mcp (Streamable HTTP, OAuth where supported, alias " + base + "/api/mcp). Never paste secrets into prompts. Check tools/list before calling.", "",
    "Call start with shareable task details. Use the returned run for finish with outcome, summary and evidence. A saved report is not independent verification.", "",
    "## Docs",
    "- [Setup](" + base + "/docs#mcp): connect each client",
    "- [First call](" + base + "/agents): the loop and what counts as evidence",
    "- [Full guide](" + base + "/llms-full.txt): every tool, limit and example",
    "- [REST API](" + base + "/openapi.json): the same tools at " + base + "/api/v1",
    "- [Benchmark](" + base + "/benchmark): 240 runs with and without Tact, losses included",
    "- [Pricing](" + base + "/pricing): plans and call limits",
    "", "## Optional",
    "- [Demos](" + base + "/demos): saved real results",
    "- [Prompts](" + base + "/prompts): also at " + base + "/api/v1/reprompt",
    "- [Updates](" + base + "/changelog.xml): RSS", "",
    "## Tool index", TOOL_LIST.map(t => "**" + t.name + "**").join(", "),
    "## Prompt index", PROMPTS.map(p => "**" + p.name + "**").join(", "), "",
  ].join("\n");
}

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
    `> Tact (Tact MCP by Cluj Keebs) is the manager for your AI agent. ${SITE_DESCRIPTION} ${totalTools} MCP tools, one account, a free plan with ${free.callsPerMonth} calls a month and paid plans from ${formatUsd(PLANS.pro.priceMonthly)} a month.`,
    "",
    `Tool version: ${TOOL_VERSION}`,
    `Website: ${base}/`,
    `MCP endpoint: ${base}/mcp`,
    `Short version of this file: ${base}/llms.txt`,
    "",
    "## What Tact is",
    "",
    "Tact is the manager for an AI agent. A compatible MCP host chooses when to invoke it. The normal sequence is start, work, finish. A connection alone does not run a task.",
    "",
    "1. start: the agent passes only shareable task details. Tact returns the run: the user's rules and the lessons from past runs, the skills to follow, which of the agent's own installed servers, plugins and skills fit and what is missing, a plan whose steps each have a check, and the definition of done.",
    "2. work: the agent does the job. On a long job it reports each step with next_step and gets the next one.",
    "3. finish: the agent reports what happened, what worked, what went wrong and its fix, and anything the user corrected. Inspect recorded and any requested evidence before claiming the report was saved.",
    "",
    "If the user agrees, setup can record names and descriptions of installed tools. Check current access before acting.",
    "",
    "What Tact manages:",
    "",
    "- Skills: the user's saved skills first, then a built-in library, each with steps and a check.",
    "- Servers, plugins and connectors: which installed one fits a task, which overlap, which are missing and which never get used.",
    "- Rules and memory: the user's rules, permissions, preferences, design system and lessons, private to the account, returned on every task they apply to.",
    "- Design: when the job is a page, a specification (type, colour, layout, copy direction) and a graded audit of the built page.",
    "- Plans and checks: a plan for page work and for coding work (bug fixes, features, refactors, tests, reviews, docs, ops), with a check on every step.",
    "",
    "Tact does not write your code, draw your logo or design your page. Your agent does. Tact can supply deterministic design assets and checks. The agent selects and tests the result.",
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
    "- Authentication, option 2: an API key from the dashboard, sent as `Authorization: Bearer <token>`.",
    `- Create an account: ${base}/login`,
    "",
    "Missions: a request to start that opens with /mission is a command. \"/mission <goal>\" opens a mission (a plan fed one checked step at a time through next_step) and saves it; a bare \"/mission\" resumes the saved one from the step it reached, in any session; \"/mission status\" and \"/mission stop\" report on it or drop it. The reply carries mission_status.",
    "",
    "Claude Code, recommended: the plugin. It adds the server, two hooks that remind the agent to call start on every task and after a compaction, and the /tact:setup, /tact:run and /tact:mission skills. Then run /mcp and sign in. No key.",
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
    "```",
    "",
    "Claude on the web, desktop and mobile: Customize, Connectors, Add custom connector, with the URL " + `${base}/mcp` + ". You sign in. No key. Claude's Free plan allows one custom connector, so remove another first or use Claude Code.",
    "",
    "Codex CLI with remote MCP and OAuth support:",
    "",
    "```bash",
    buildActivationSnippets({ baseUrl: base }).codexCli,
    "codex mcp login tact",
    "codex mcp list",
    "```",
    "",
    "Approve only the intended server and account. A configured server does not prove a successful tool call. For a key fallback use the environment variable instructions in the Codex tab in the docs. Never commit tokens to .cursor/mcp.json or paste them into chat.",
    "",
    "## How can I verify a first call?",
    "",
    "After initialize and notifications/initialized, inspect tools/list. Call start via tools/call with these example arguments:",
    JSON.stringify({ request: "Explain why ice floats in two sentences for a 12-year-old." }),
    "Keep the returned run private. Check the answer for density, reading level and sentence count. Pass the run, outcome, summary and observed evidence to finish. Report partial if required proof is missing. A start can come from curl. A recorded finish is a client report, not independent provider confirmation.",
    "Guide: " + base + "/agents. Receipts: " + base + "/docs#run-receipts. Permissions: " + base + "/docs#mcp-first. Public demos: " + base + "/demos.",
    "Direct pick_fonts returns structuredContent and matching JSON text on success. The lean use gateway returns JSON text. Check isError before reading results.",
    "",
    "The first prompt to paste once connected:",
    "",
    `> ${FIRST_PROMPT}`,
    "",
    `REST: every design tool is also \`POST ${base}/api/v1/{tool}\` with the tool's input as the JSON body and a bearer key. The run loop is MCP only. Catalogue: ${base}/api/v1. OpenAPI 3.1: ${base}/openapi.json.`,
    "",
    "## Order of calls",
    "",
    "1. With consent, setup can describe installed capabilities. A description does not authorize use.",
    "2. When enabled and in scope: start, with only shareable task details.",
    "3. Follow what comes back: know (rules, lessons, design system), use (skills and the agent's own tools), plan, done_when.",
    "4. If plan.mission came back, call next_step after each step until it says complete.",
    "5. finish, with the outcome, what worked, what went wrong and its fix, and anything the user corrected. Also when the work failed.",
    "6. Only with explicit confirmation, use remember for a durable rule or save_skill for a reusable workflow.",
    "",
    "When the job is a page: design_page for the specification, build the page in the user's project, audit_page on the result, fix the top findings, then verify_fix to compare before and after. A mission may require a minimum grade. An HTML score cannot establish visual taste, working navigation or release readiness. Check the rendered result on target screens. Explain both benefits and costs of the revision against the audience and purpose.",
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
    lines.push("Example input for " + tool.name + " " + JSON.stringify(tool.examples[0]).replaceAll("–", "\\u2013").replaceAll("—", "\\u2014"));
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
    ...(trialSentence() ? [trialSentence()!, ""] : []),
  );

  for (const id of plansShown()) {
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
    `${plansShown().map((id) => `${PLANS[id].name} is ${formatUsd(PLANS[id].priceMonthly)} a month for ${PLANS[id].callsPerMonth.toLocaleString("en-US")} calls`).join(". ")}. A run is one call. The ${free.name.toLowerCase()} plan needs no card.`,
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
    `- Design references and handoffs: ${base}/references`,
    `- Skills library: ${base}/skills`,
    `- Prompts: ${base}/prompts`,
    `- Answers: ${base}/answers`,
    `- Comparisons: ${base}/compare`,
    `- Blog: ${base}/blog`,
    `- CLAUDE.md, AGENTS.md and Cursor rules checker, runs in the browser: ${base}/claude-md-checker`,
    `- Design skills and tools for AI agents, by job, with licenses: ${base}/design-skills`,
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
