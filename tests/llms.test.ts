import { describe, expect, it } from "vitest";

import { buildLlmsTxt } from "../src/lib/llms";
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

  it("lists the MCP-only Studio tools, so agents can discover how to build with the user", () => {
    expect(text).toContain("## Studio tools (MCP only)");
    for (const tool of WORKSPACE_TOOL_CATALOGUE) {
      expect(text).toContain(`**${tool.name}** — ${tool.description}`);
    }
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
