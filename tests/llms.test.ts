import { describe, expect, it } from "vitest";

import { ANSWERS } from "../src/content/answers";
import { COMPARISONS } from "../src/content/comparisons";
import { guidePath } from "../src/content/guides";
import { buildLlmsFullTxt, buildLlmsTxt } from "../src/lib/llms";
import { PROMPTS } from "../src/lib/prompts/library";
import { PLANS, PLAN_ORDER } from "../src/lib/plans";
import { TOOL_LIST, TOOL_VERSION } from "../src/lib/tools";
import { WORKSPACE_TOOL_CATALOGUE } from "../src/lib/mcp/workspace-catalogue";

const ORIGIN = "https://tact.example";

describe("llms.txt generation", () => {
  const text = buildLlmsTxt(ORIGIN);

  it("opens with the convention's title and summary", () => {
    expect(text.startsWith("# Tact\n\n> ")).toBe(true);
    expect(text).toContain(`Version: ${TOOL_VERSION}`);
  });

  it("lists every registered tool with its description", () => {
    for (const tool of TOOL_LIST) {
      expect(text).toContain(`**${tool.name}**`);
      expect(text).toContain(tool.description);
    }
  });

  it("leads with the run loop and lists every MCP-only tool with its description", () => {
    expect(text).toContain("Tact is the manager for your coding agent.");
    expect(text).toContain("## The loop (MCP)");
    expect(text).toContain("## Memory, skills, missions and Studio tools (MCP only)");
    for (const tool of WORKSPACE_TOOL_CATALOGUE) {
      expect(text).toContain(`**${tool.name}**: ${tool.description}`);
    }
    const loop = text.indexOf("## The loop (MCP)");
    for (const name of ["start", "finish", "setup", "save_skill"]) {
      const at = text.indexOf(`- **${name}**: `);
      expect(at, name).toBeGreaterThan(loop);
      expect(at, name).toBeLessThan(text.indexOf("## Memory, skills, missions and Studio tools (MCP only)"));
    }
    expect(text.indexOf("## The loop (MCP)")).toBeLessThan(text.indexOf("## Design tools (MCP and REST)"));
  });

  it("points at REST, MCP, OpenAPI, docs and pricing on the deployment origin", () => {
    expect(text).toContain(`${ORIGIN}/api/v1`);
    expect(text).toContain(`${ORIGIN}/api/mcp`);
    expect(text).toContain(`${ORIGIN}/openapi.json`);
    expect(text).toContain(`${ORIGIN}/docs`);
    expect(text).toContain(`${ORIGIN}/pricing`);
    expect(text).not.toContain("localhost");
  });

  it("states the plans and which tools are unlimited", () => {
    for (const plan of PLAN_ORDER) {
      expect(text).toContain(PLANS[plan].name);
      expect(text).toContain(`$${PLANS[plan].priceMonthly}/month`);
    }
    expect(text).toContain("audit_page unlimited");
  });

  it("includes one canonical example per tool", () => {
    for (const tool of TOOL_LIST) {
      expect(text).toContain(JSON.stringify(tool.examples[0]));
    }
  });

  it("serves the generated text at /llms.txt", async () => {
    const previous = process.env.NEXT_PUBLIC_APP_URL;
    process.env.NEXT_PUBLIC_APP_URL = ORIGIN;
    try {
      const { GET } = await import("../src/app/llms.txt/route");
      const response = GET();
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("text/plain");
      expect(await response.text()).toContain(`${ORIGIN}/api/mcp`);
    } finally {
      if (previous === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
      else process.env.NEXT_PUBLIC_APP_URL = previous;
    }
  });
});

describe("llms-full.txt generation", () => {
  const text = buildLlmsFullTxt(ORIGIN);

  it("opens with a title and a one-paragraph summary", () => {
    expect(text.startsWith("# Tact MCP: full reference\n\n> ")).toBe(true);
    expect(text).toContain(`Tool version: ${TOOL_VERSION}`);
  });

  it("names every MCP tool with a description", () => {
    for (const tool of [...TOOL_LIST, ...WORKSPACE_TOOL_CATALOGUE]) {
      expect(text, tool.name).toContain(`- **${tool.name}** (${tool.title}): `);
    }
    for (const prompt of PROMPTS) expect(text, prompt.name).toContain(`- **${prompt.name}**: `);
  });

  it("says what Tact is and what it leaves to the agent", () => {
    expect(text).toContain("Tact is the manager for a coding agent.");
    expect(text).toContain("start, work, finish");
    expect(text).toContain("Tact does not write your code, draw your logo or design your page. Your agent does.");
    expect(text).toContain("## The run loop (4 tools)");
    expect(text.indexOf("## The run loop")).toBeLessThan(text.indexOf("## Design tools"));
  });

  it("explains how to connect, on the deployment origin", () => {
    expect(text).toContain(`MCP endpoint: ${ORIGIN}/mcp`);
    expect(text).toContain("/plugin marketplace add clujkeebs/tact");
    expect(text).toContain("/plugin install tact@tact");
    expect(text).toContain(`claude mcp add --transport http tact ${ORIGIN}/mcp`);
    expect(text).toContain(".cursor/mcp.json");
    expect(text).toContain("OAuth 2.1");
    expect(text).toContain(`${ORIGIN}/api/v1`);
    expect(text).toContain(`${ORIGIN}/openapi.json`);
    expect(text).not.toContain("localhost");
    expect(text).not.toContain("{origin}");
  });

  it("states every plan's price and limits from the plan registry", () => {
    for (const plan of PLAN_ORDER) {
      expect(text).toContain(`### ${PLANS[plan].name}: $${PLANS[plan].priceMonthly} a month`);
      expect(text).toContain(`${PLANS[plan].callsPerMonth.toLocaleString("en-US")} calls a month`);
      expect(text).toContain(`${PLANS[plan].rateLimitPerMinute} requests a minute`);
    }
    expect(text).toContain("usage_limit_exceeded");
  });

  it("carries every answer and comparison with a link to the full page", () => {
    for (const page of [...ANSWERS, ...COMPARISONS]) {
      expect(text, page.slug).toContain(`### ${page.question}`);
      expect(text, page.slug).toContain(`${ORIGIN}${guidePath(page)}`);
    }
  });

  it("has the sections a model looks for and plain punctuation", () => {
    for (const heading of [
      "## What Tact is",
      "## Who it is for",
      "## How to connect",
      "## Pricing",
      "## Limits",
      "## Questions and answers",
      "## Comparisons",
      "## Links",
    ]) {
      expect(text).toContain(heading);
    }
    expect(text).not.toMatch(/[—–]/);
    expect(text).not.toMatch(/aggregateRating|stars|rated \d/i);
  });

  it("is linked from llms.txt", () => {
    expect(buildLlmsTxt(ORIGIN)).toContain(`${ORIGIN}/llms-full.txt`);
  });

  it("serves the generated text at /llms-full.txt", async () => {
    const previous = process.env.NEXT_PUBLIC_APP_URL;
    process.env.NEXT_PUBLIC_APP_URL = ORIGIN;
    try {
      const { GET } = await import("../src/app/llms-full.txt/route");
      const response = GET();
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("text/plain");
      expect(await response.text()).toContain(`${ORIGIN}/mcp`);
    } finally {
      if (previous === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
      else process.env.NEXT_PUBLIC_APP_URL = previous;
    }
  });
});
