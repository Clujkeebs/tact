import { describe, expect, it } from "vitest";
import { buildActivationSnippets, claudeConnectorLink } from "@/lib/activation";

describe("the Add to Claude link", () => {
  it("opens Claude's custom connector dialog with Tact's name and URL filled in", () => {
    const url = new URL(claudeConnectorLink("https://www.tactmcp.com/mcp"));
    expect(url.origin).toBe("https://claude.ai");
    expect(url.pathname).toBe("/customize/connectors");
    expect(url.searchParams.get("modal")).toBe("add-custom-connector");
    expect(url.searchParams.get("connectorName")).toBe("Tact");
    expect(url.searchParams.get("connectorUrl")).toBe("https://www.tactmcp.com/mcp");
  });

  it("is part of every set of install snippets, pointing at that server", () => {
    const snippets = buildActivationSnippets({ baseUrl: "https://www.tactmcp.com", apiKey: null });
    expect(new URL(snippets.claudeConnectorUrl).searchParams.get("connectorUrl")).toBe(snippets.mcpUrl);
  });
});
