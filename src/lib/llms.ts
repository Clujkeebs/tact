import { ANSWERS } from "../content/answers";
import { BLOG_POSTS, postPath } from "../content/blog";
import { COMPARISONS } from "../content/comparisons";
import { fillOrigin, guidePath } from "../content/guides";
import { SEO_PAGES, seoPath } from "../content/seo-pages";
import { formatUsd } from "./format";
import { PLANS, PLAN_ORDER } from "./plans";
import { unlimitedToolsFor } from "./tool-plans";
import { PROMPTS } from "./prompts/library";
import { TOOL_LIST, TOOL_VERSION } from "./tools";
import { WORKSPACE_TOOL_CATALOGUE } from "./mcp/workspace-catalogue";

/**
 * `llms.txt` — the agent-facing map of the API, generated from the registry.
 *
 * The convention is a short, link-rich Markdown page an LLM can read before
 * deciding which endpoint to call. Tool names and descriptions are not repeated
 * here; they are read from `TOOL_LIST`.
 */

export function buildLlmsTxt(baseUrl: string): string {
  const base = baseUrl.replace(/\/$/, "");
  const lines: string[] = [
    "# Tact",
    "",
    `> Design and conversion intelligence for AI agents. ${TOOL_LIST.length} tools return structured JSON for fonts, colour, copy, imagery, layout and conversion audits, over REST and MCP.`,
    "",
    `Version: ${TOOL_VERSION}`,
    "",
    "## Tools",
    "",
  ];

  for (const tool of TOOL_LIST) {
    lines.push(`- **${tool.name}** — ${tool.description}`);
  }

  lines.push(
    "",
    "## Studio tools (MCP only)",
    "",
    "Build a page with the user in Tact Studio. Unmetered; they act only on the key's own account. REST mirrors them under /api/v1/projects and /api/v1/templates.",
    "",
  );
  for (const tool of WORKSPACE_TOOL_CATALOGUE) {
    lines.push(`- **${tool.name}** — ${tool.description}`);
  }

  lines.push(
    "",
    "## REST",
    "",
    `- Base URL: ${base}/api/v1`,
    "- Authentication: `Authorization: Bearer tct_live_...` (or `X-Api-Key`).",
    "- Call shape: `POST {base}/{tool}` with the tool's input fields as the JSON body.",
    `- Catalogue: ${base}/api/v1`,
    `- OpenAPI 3.1: ${base}/openapi.json`,
    `- Docs: ${base}/docs`,
    "",
    "## MCP",
    "",
    `- Endpoint: ${base}/api/mcp — Streamable HTTP, stateless.`,
    "- Authentication: `Authorization: Bearer tct_live_...`.",
    "- Use `initialize`, then `tools/list`, then `tools/call`.",
    "- `prompts/list` returns guided workflows (below) plus the account's saved prompts as `my_<name>`.",
    "",
    "## Prompts and reprompting",
    "",
    `- Catalogue: ${base}/api/v1/prompts (no key). Render: \`POST ${base}/api/v1/prompts/{name}\` with \`{"arguments": {...}}\`.`,
    `- After audit_page or verify_fix, read \`meta.reprompt\` (status done | retry | revert | fix_input | escalate) or POST the result to ${base}/api/v1/reprompt.`,
    `- Browse: ${base}/prompts`,
    "",
    ...PROMPTS.map((prompt) => `- **${prompt.name}** — ${prompt.description}`),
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
    "- Cache hits never consume quota.",
    "- Limits are per account and monthly (UTC); per-key request limits are per minute.",
    "- Pricing: " + `${base}/pricing`,
    "- Full reference for language models (what Tact is, setup, every tool, limits, FAQ): " + `${base}/llms-full.txt`,
    "- Answers: " + `${base}/answers` + " and comparisons: " + `${base}/compare`,
    "- Changelog: " + `${base}/changelog` + " (RSS: " + `${base}/changelog.xml)`,
    "",
  );

  return lines.join("\n");
}

/* -------------------------------------------------------------------------- */
/* llms-full.txt                                                              */
/* -------------------------------------------------------------------------- */

/** Registry descriptions are written with dashes; this file keeps to plain punctuation. */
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
    `> Tact (Tact MCP by Cluj Keebs) is a hosted MCP server and REST API that coaches coding agents. It gives an agent design and conversion decisions as structured JSON, grades the pages it builds, remembers the user's rules, reviews plans and keeps long jobs on track. ${totalTools} MCP tools, one account, a free plan and paid plans from ${formatUsd(PLANS.pro.priceMonthly)} a month.`,
    "",
    `Tool version: ${TOOL_VERSION}`,
    `Website: ${base}/`,
    `MCP endpoint: ${base}/mcp`,
    `Short version of this file: ${base}/llms.txt`,
    "",
    "## What Tact is",
    "",
    "Tact is a design and conversion coach for coding agents such as Claude Code, Cursor and Codex. An agent connects to Tact over the Model Context Protocol (MCP) or calls it over plain HTTP. Tact does not write the site. The agent writes the code in the user's own repository, and Tact supplies the decisions and the checks:",
    "",
    "- Design decisions as data: font pairings with a full type scale, colour palettes with measured WCAG contrast, section order for a page type, copy variants by named framework, image direction, logos and ad creatives.",
    "- A page audit: a 0 to 100 score with prioritised fixes, and a before and after comparison that shows whether a fix helped.",
    "- Coaching for the agent itself: a private memory of the user's rules and preferences, plan review before work starts, step-by-step missions with quality gates, checkpoints that survive a context compaction, and a library of skills.",
    "- A shared workspace (Tact Studio) and a public library of audited page templates.",
    "",
    "Most design tools are deterministic: the same brief returns the same answer, drawn from curated datasets, with contrast recomputed on every response. Only optimize_copy uses a language model, and it falls back to curated formulas.",
    "",
    "## Who it is for",
    "",
    "- Developers who build with a coding agent and want pages that look designed without doing the design work by hand.",
    "- Founders and small teams shipping landing, pricing, waitlist and docs pages without a designer.",
    "- Teams who want the agent to check its own work against a score before it reports done.",
    "- Anyone whose agent forgets their rules between sessions or loses the thread on long jobs.",
    "",
    "It is not a website builder and does not host sites. It does not ship UI components. It is not a substitute for a designer on work that needs original brand thinking or customer research.",
    "",
    "## How to connect",
    "",
    `- MCP URL: ${base}/mcp (also served at ${base}/api/mcp). Transport: Streamable HTTP, stateless. Nothing to install or run locally.`,
    "- Authentication, option 1: an API key from the dashboard, sent as `Authorization: Bearer tct_live_...`.",
    `- Authentication, option 2: OAuth 2.1 with PKCE for clients that connect to remote MCP servers by signing in. Add ${base}/mcp as a connector and approve the sign-in. Discovery is at ${base}/.well-known/oauth-protected-resource.`,
    `- Create an account and a key: ${base}/login`,
    "",
    "Claude Code:",
    "",
    "```bash",
    `claude mcp add --transport http tact ${base}/mcp \\`,
    '  --header "Authorization: Bearer tct_live_YOUR_KEY"',
    "```",
    "",
    "Cursor (`.cursor/mcp.json`) and other clients that read an `mcpServers` JSON block:",
    "",
    "```json",
    JSON.stringify(
      { mcpServers: { tact: { url: `${base}/mcp`, headers: { Authorization: "Bearer tct_live_YOUR_KEY" } } } },
      null,
      2,
    ),
    "```",
    "",
    `Claude Desktop and other connector-based clients: add a custom connector with the URL ${base}/mcp and sign in, or supply the Authorization request header.`,
    "",
    "Codex and other MCP clients: add the same URL in the client's MCP server configuration. Clients that only support local stdio servers can bridge with:",
    "",
    "```bash",
    `npx -y mcp-remote ${base}/mcp --header "Authorization: Bearer tct_live_YOUR_KEY"`,
    "```",
    "",
    `REST: every design tool is also \`POST ${base}/api/v1/{tool}\` with the tool's input as the JSON body and the same bearer key. Catalogue: ${base}/api/v1. OpenAPI 3.1: ${base}/openapi.json.`,
    "",
    "## Recommended order of calls",
    "",
    "1. recall, to load the user's rules and preferences.",
    "2. design_page for a complete page specification from one brief, or get_layout_patterns, pick_fonts and pick_colors for individual decisions.",
    "3. optimize_copy for the headline and call to action, and choose_images for art direction.",
    "4. Build the page in the user's project.",
    "5. audit_page on the built page, then fix the top findings.",
    "6. verify_fix to compare before and after.",
    "7. For multi-step jobs, start_mission and next_step, with save_checkpoint after each milestone.",
    "",
    `## Design and conversion tools (${TOOL_LIST.length})`,
    "",
    "Available over MCP and REST. Each successful call counts against the monthly quota unless it is a cache hit or the tool is unlimited on the plan.",
    "",
  ];

  for (const tool of TOOL_LIST) {
    lines.push(`- **${tool.name}** (${tool.title}): ${plain(tool.description)}`);
  }

  lines.push(
    "",
    `## Studio, mission, skills, checkpoint and memory tools (${WORKSPACE_TOOL_CATALOGUE.length})`,
    "",
    "MCP tools scoped to the signed-in account. They do not consume the monthly call quota; a few have hourly limits stated in their descriptions.",
    "",
  );
  for (const tool of WORKSPACE_TOOL_CATALOGUE) {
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
    "Prices are in US dollars per month. Every plan includes every tool over MCP and REST.",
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
      ...plan.features.map((feature) => `- ${plain(feature)}`),
      "",
    );
  }

  lines.push(
    `Pricing page: ${base}/pricing`,
    "",
    "## Limits",
    "",
    "- A call is one successful tool invocation. Failed validation does not count. Cache hits are logged but never consume quota.",
    "- Monthly quotas are per account and reset on the first of the month, UTC. Per-minute request limits are per key.",
    `- At the limit a tool returns HTTP 429 with code \`usage_limit_exceeded\` and a message that states the reset date and the upgrade link. There are no overage charges.`,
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
    "### How much does Tact cost?",
    "",
    `${PLAN_ORDER.map((id) => `${PLANS[id].name} is ${formatUsd(PLANS[id].priceMonthly)} a month for ${PLANS[id].callsPerMonth.toLocaleString("en-US")} calls`).join(". ")}. The ${free.name.toLowerCase()} plan needs no card.`,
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
