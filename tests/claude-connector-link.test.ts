import { describe, expect, it } from "vitest";
import { buildActivationSnippets, claudeConnectorLink, cursorInstallLink, vscodeInstallLink } from "@/lib/activation";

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

describe("the Add to Cursor link", () => {
  it("carries the server's own entry, and no key", () => {
    const url = new URL(cursorInstallLink("https://www.tactmcp.com/mcp"));
    expect(url.protocol).toBe("cursor:");
    expect(url.host + url.pathname).toBe("anysphere.cursor-deeplink/mcp/install");
    expect(url.searchParams.get("name")).toBe("tact");
    expect(JSON.parse(atob(url.searchParams.get("config")!))).toEqual({ url: "https://www.tactmcp.com/mcp" });
    const snippets = buildActivationSnippets({ baseUrl: "https://www.tactmcp.com", apiKey: "tct_live_secret" });
    expect(snippets.cursorInstallUrl + snippets.cursorJson).not.toContain("tct_live");
  });
});

describe("the Add to VS Code link", () => {
  it("carries the server as VS Code's config, and no key", () => {
    const link = vscodeInstallLink("https://www.tactmcp.com/mcp");
    expect(link.startsWith("vscode:mcp/install?")).toBe(true);
    expect(JSON.parse(decodeURIComponent(link.split("?")[1]))).toEqual({ name: "tact", type: "http", url: "https://www.tactmcp.com/mcp" });
  });
});
