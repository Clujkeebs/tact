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
    "- Changelog: " + `${base}/changelog` + " (RSS: " + `${base}/changelog.xml)`,
    "",
  );

  return lines.join("\n");
}
