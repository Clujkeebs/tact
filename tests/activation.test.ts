import { describe, expect, it } from "vitest";
import {
  ACTIVATION_KEY_ENV,
  ACTIVATION_KEY_PLACEHOLDER,
  buildActivationSnippets,
  parseActivationSnapshot,
  shellSingleQuote,
  toActivationCall,
} from "../src/lib/activation";
import { TOOLS } from "../src/lib/tools";

const tool = "pick_fonts";
const example = TOOLS.pick_fonts.examples[0];

function build(apiKey: string | null = null) {
  return buildActivationSnippets({ baseUrl: "https://taste.example", apiKey, tool, example });
}

describe("activation snippets", () => {
  it("uses the registry's example input, so the published curl is a valid request", () => {
    expect(example).toBeDefined();
    expect(TOOLS.pick_fonts.inputSchema.safeParse(example).success).toBe(true);
  });

  it("builds a copy-ready MCP command and curl with an exported key variable", () => {
    const snippets = build();

    expect(snippets.includesKey).toBe(false);
    expect(snippets.claudeCode).toBe(
      `claude mcp add --transport http taste https://taste.example/api/mcp \\\n  --header "Authorization: Bearer ${ACTIVATION_KEY_ENV}"`,
    );
    expect(snippets.curl).toContain("curl -s https://taste.example/api/v1/pick_fonts");
    expect(snippets.curl).toContain(`Authorization: Bearer ${ACTIVATION_KEY_ENV}`);
    expect(snippets.curl).toContain("Content-Type: application/json");
    expect(snippets.claudeDesktop).toBe(
      `Name: taste\nURL: https://taste.example/api/mcp\nRequest header: Authorization: Bearer ${ACTIVATION_KEY_PLACEHOLDER}`,
    );
  });

  it("keeps the JSON examples valid JSON that targets the same tool", () => {
    const snippets = build();

    const config = JSON.parse(snippets.mcpJson) as {
      mcpServers: { taste: { url: string; headers: { Authorization: string } } };
    };
    expect(config.mcpServers.taste.url).toBe("https://taste.example/api/mcp");
    expect(config.mcpServers.taste.headers.Authorization).toBe(
      `Bearer ${ACTIVATION_KEY_PLACEHOLDER}`,
    );

    const rpc = JSON.parse(snippets.jsonRpc) as {
      jsonrpc: string;
      method: string;
      params: { name: string; arguments: Record<string, unknown> };
    };
    expect(rpc.jsonrpc).toBe("2.0");
    expect(rpc.method).toBe("tools/call");
    expect(rpc.params.name).toBe(tool);
    expect(rpc.params.arguments).toEqual(example);
  });

  it("round-trips the curl body back to the registry example", () => {
    const body = /-d '([\s\S]*)'$/.exec(build().curl)?.[1];
    expect(body).toBeDefined();
    expect(JSON.parse(body!)).toEqual(example);
  });

  it("injects a new key everywhere and drops both placeholders", () => {
    const key = "tsk_live_abc123_DEF456";
    const snippets = build(key);

    expect(snippets.includesKey).toBe(true);
    for (const value of [snippets.claudeCode, snippets.claudeDesktop, snippets.mcpJson, snippets.curl]) {
      expect(value).toContain(key);
    }
    // JSON-RPC carries no auth header; the client config does.
    expect(snippets.claudeCode).not.toContain(ACTIVATION_KEY_ENV);
    expect(snippets.curl).not.toContain(ACTIVATION_KEY_ENV);
    expect(snippets.mcpJson).not.toContain(ACTIVATION_KEY_PLACEHOLDER);
  });

  it("treats a blank key as no key rather than injecting an empty bearer token", () => {
    const snippets = build("   ");
    expect(snippets.includesKey).toBe(false);
    expect(snippets.curl).toContain(`Bearer ${ACTIVATION_KEY_ENV}`);
  });

  it("normalises a trailing slash on the base URL", () => {
    const snippets = buildActivationSnippets({
      baseUrl: "https://taste.example/",
      apiKey: null,
      tool,
      example,
    });
    expect(snippets.claudeCode).toContain("https://taste.example/api/mcp");
    expect(snippets.curl).toContain("https://taste.example/api/v1/pick_fonts");
    expect(snippets.claudeCode).not.toContain("example//api");
  });

  it("escapes apostrophes so a tool example cannot break the pasted command", () => {
    expect(shellSingleQuote("it's")).toBe("it'\\''s");

    const snippets = buildActivationSnippets({
      baseUrl: "https://taste.example",
      apiKey: null,
      tool: "custom_tool",
      example: { note: "it's fine" },
    });
    const body = /-d '([\s\S]*)'$/.exec(snippets.curl)?.[1];
    expect(body).toBeDefined();
    expect(JSON.parse(body!.replace(/'\\''/g, "'"))).toEqual({ note: "it's fine" });
  });
});

describe("toActivationCall", () => {
  it("copies only the fields the live panel may show", () => {
    const row = {
      tool: "pick_fonts",
      created_at: "2026-12-03T10:00:00.000Z",
      latency_ms: 12,
      cached: false,
      billable: true,
      user_id: "user-secret",
      key_hash: "hash",
    };
    expect(toActivationCall(row)).toEqual({
      tool: "pick_fonts",
      created_at: "2026-12-03T10:00:00.000Z",
      latency_ms: 12,
      cached: false,
      billable: true,
    });
  });
});

describe("parseActivationSnapshot", () => {
  const call = {
    tool: "pick_fonts",
    created_at: "2026-12-03T10:00:00.000Z",
    latency_ms: 12,
    cached: false,
    billable: true,
  };

  it("accepts the waiting envelope", () => {
    expect(parseActivationSnapshot({ ok: true, activated: false, latest: null })).toEqual({
      activated: false,
      latest: null,
    });
  });

  it("accepts the activated envelope and keeps only known fields", () => {
    expect(
      parseActivationSnapshot({
        ok: true,
        activated: true,
        latest: { ...call, email: "leak@example.com" },
        extra: "ignored",
      }),
    ).toEqual({ activated: true, latest: call });
  });

  it.each([null, [], 42, "activated", {}, { ok: false, activated: false, latest: null }])(
    "rejects a non-envelope payload: %j",
    (payload) => {
      expect(parseActivationSnapshot(payload)).toBeNull();
    },
  );

  it("rejects contradictory activation states", () => {
    expect(parseActivationSnapshot({ ok: true, activated: true, latest: null })).toBeNull();
    expect(parseActivationSnapshot({ ok: true, activated: false, latest: call })).toBeNull();
  });

  it.each([
    { ...call, tool: "" },
    { ...call, tool: 42 },
    { ...call, created_at: "not-a-date" },
    { ...call, created_at: undefined },
    { ...call, latency_ms: -1 },
    { ...call, latency_ms: Number.NaN },
    { ...call, cached: "yes" },
    { ...call, billable: 1 },
  ])("rejects an incomplete call row: %j", (latest) => {
    expect(parseActivationSnapshot({ ok: true, activated: true, latest })).toBeNull();
  });
});
