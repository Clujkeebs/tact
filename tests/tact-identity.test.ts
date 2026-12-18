import { describe, expect, it } from "vitest";
import { buildActivationSnippets } from "../src/lib/activation";
import { WORKSPACE_TOOL_CATALOGUE } from "../src/lib/mcp/workspace-catalogue";
import { TACT_IS } from "../src/lib/tact-identity";

describe("every place an agent first meets Tact says what Tact is", () => {
  it("names the server, says what start and finish do, and rules out the plain word", () => {
    expect(TACT_IS).toMatch(/MCP server named tact/);
    expect(TACT_IS).toMatch(/not the word tact/);
    expect(TACT_IS.length).toBeLessThan(450);
  });

  it("the start tool description opens with it, for clients that drop server instructions", () => {
    const start = WORKSPACE_TOOL_CATALOGUE.find((tool) => tool.name === "start")!;
    expect(start.description.startsWith(TACT_IS)).toBe(true);
  });

  it("the AGENTS.md rules line carries it", () => {
    expect(buildActivationSnippets({ baseUrl: "https://www.tactmcp.com" }).freebuffRules.startsWith(TACT_IS)).toBe(true);
  });
});

describe("the rules file Tact writes", () => {
  it("carries the definition", async () => {
    const { exportRules } = await import("../src/lib/agent/memory");
    const out = exportRules({ client: "claude-code" } as never, []) as unknown as Record<string, unknown>;
    expect(JSON.stringify(out)).toContain(JSON.stringify(TACT_IS).slice(1, -1));
  });
});
