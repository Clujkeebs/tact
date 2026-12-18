import { describe, expect, it } from "vitest";
import { buildActivationSnippets } from "@/lib/activation";
import { RULE_CLIENTS } from "@/lib/agent/memory";

describe("Freebuff setup", () => {
  it("writes the ~/.agents/mcp.json shape Freebuff validates: type http, url and an Authorization header", () => {
    const s = buildActivationSnippets({ baseUrl: "https://www.tactmcp.com/", apiKey: "tct_live_abc" });
    const config = JSON.parse(s.freebuffJson);
    expect(config).toEqual({
      mcpServers: {
        tact: { type: "http", url: "https://www.tactmcp.com/mcp", headers: { Authorization: "Bearer tct_live_abc" } },
      },
    });
    expect(s.freebuffRules).toMatch(/tact__start/);
    expect(s.freebuffRules).toMatch(/tact__finish/);
  });

  it("names $TACT_API_KEY when there is no key yet: Freebuff expands $VARS in headers, so the key stays out of the file", () => {
    const s = buildActivationSnippets({ baseUrl: "https://www.tactmcp.com" });
    expect(JSON.parse(s.freebuffJson).mcpServers.tact.headers.Authorization).toBe("Bearer $TACT_API_KEY");
  });

  it("export_rules accepts freebuff as a client", () => {
    expect(RULE_CLIENTS).toContain("freebuff");
  });
});

describe("Claude Free plan connector limit", () => {
  it("the Claude app tab and llms-full.txt say Free allows one custom connector and what to do instead", async () => {
    const React = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { InstallTabs } = await import("../src/components/install-tabs");
    const { buildLlmsFullTxt } = await import("../src/lib/llms");
    const snippets = buildActivationSnippets({ baseUrl: "https://www.tactmcp.com" });
    const html = renderToStaticMarkup(React.createElement(InstallTabs, { snippets }));
    expect(html).toMatch(/Free plan allows one custom connector/);
    expect(html).toMatch(/Claude Code tab/);
    expect(buildLlmsFullTxt("https://www.tactmcp.com")).toMatch(/Free plan allows one custom connector/);
  });
});
