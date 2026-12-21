import { describe, expect, it } from "vitest";
import {
  ACTIVATION_KEY_ENV,
  ACTIVATION_KEY_PLACEHOLDER,
  ACTIVATION_REQUEST,
  ACTIVATION_TOOL,
  FIRST_PROMPT,
  FIRST_TASK_PLACEHOLDER,
  LEAN_TOOLS,
  SETUP_PROMPT,
  buildActivationSnippets,
  parseActivationSnapshot,
  shellSingleQuote,
  toActivationCall,
} from "../src/lib/activation";
import { StartInput } from "../src/lib/agent/run";
import { LEAN_TOOL_NAMES, WORKSPACE_TOOL_CATALOGUE } from "../src/lib/mcp/workspace-catalogue";
import { ACTIVATION_TOOL as EXPORTED_ACTIVATION_TOOL } from "../src/lib/tools/examples";

function build(apiKey: string | null = null) {
  return buildActivationSnippets({ baseUrl: "https://tact.example", apiKey });
}

interface StartCall {
  jsonrpc: string;
  method: string;
  params: { name: string; arguments: Record<string, unknown> };
}

describe("the first prompt", () => {
  it("is the setup sentence, the loop instruction and a task to fill in", () => {
    expect(FIRST_PROMPT).toBe(
      "Call Tact setup with the MCP servers, skills, plugins and connectors you have installed. When enabled and in scope, start every task with Tact start and end it with Tact finish. Include everyday questions, science, marketing and code. Omit secrets and private details. Answer quick questions directly. Follow the plan for complex work. First task: <what you want done>.",
    );
    expect(FIRST_PROMPT.startsWith(SETUP_PROMPT)).toBe(true);
    // The placeholder appears once, so the UI can mark the part to replace.
    expect(FIRST_PROMPT.split(FIRST_TASK_PLACEHOLDER)).toHaveLength(2);
  });

  it("names tools the server really has", () => {
    const names = WORKSPACE_TOOL_CATALOGUE.map((entry) => entry.name);
    for (const tool of ["setup", "start", "finish"]) expect(names).toContain(tool);
  });
});

describe("activation snippets", () => {
  it("proves activation with the start tool, under one name everywhere", () => {
    expect(ACTIVATION_TOOL).toBe("start");
    expect(EXPORTED_ACTIVATION_TOOL).toBe(ACTIVATION_TOOL);
    expect(WORKSPACE_TOOL_CATALOGUE.some((entry) => entry.name === ACTIVATION_TOOL)).toBe(true);
  });

  it("gives the clients that sign in a snippet with no key in it", () => {
    for (const snippets of [build(), build("tct_live_abc123_DEF456")]) {
      expect(snippets.claudeCodePlugin).toBe("/plugin marketplace add clujkeebs/tact\n/plugin install tact@tact");
      expect(snippets.claudeCode).toBe("claude mcp add --transport http tact https://tact.example/mcp");
      // Claude's connector dialog takes the endpoint URL and nothing else.
      expect(snippets.mcpUrl).toBe("https://tact.example/mcp");
      for (const value of [snippets.claudeCodePlugin, snippets.claudeCode, snippets.mcpUrl]) {
        expect(value).not.toMatch(/Bearer|tct_live|TACT_API_KEY/);
      }
    }
  });

  it("points every client at the public endpoint and offers the short tool list", () => {
    const snippets = build();
    expect(snippets.leanUrl).toBe("https://tact.example/mcp?tools=lean");
    for (const value of [snippets.claudeCode, snippets.claudeCodeKey, snippets.mcpJson, snippets.codexToml, snippets.curl]) {
      expect(value).toContain("https://tact.example/mcp");
      expect(value).not.toContain("/api/mcp");
    }
  });

  it("names the short tool list exactly as the server lists it", () => {
    expect([...LEAN_TOOLS]).toEqual([...LEAN_TOOL_NAMES]);
  });

  it("builds the key forms with an exported variable when there is no key to inject", () => {
    const snippets = build();

    expect(snippets.includesKey).toBe(false);
    expect(snippets.claudeCodeKey).toBe(
      `claude mcp add --transport http tact https://tact.example/mcp \\\n  --header "Authorization: Bearer ${ACTIVATION_KEY_ENV}"`,
    );
    expect(snippets.codexToml).toBe(
      '[mcp_servers.tact]\nurl = "https://tact.example/mcp"\nbearer_token_env_var = "TACT_API_KEY"',
    );
    expect(snippets.curl).toContain("curl -s https://tact.example/mcp");
    expect(snippets.curl).toContain(`Authorization: Bearer ${ACTIVATION_KEY_ENV}`);
    expect(snippets.curl).toContain("Content-Type: application/json");
    // The endpoint answers JSON or an event stream; a client must accept both.
    expect(snippets.curl).toContain("Accept: application/json, text/event-stream");
  });

  it("keeps the JSON examples valid JSON that call start", () => {
    const snippets = build();

    const config = JSON.parse(snippets.mcpJson) as {
      mcpServers: { tact: { url: string; headers: { Authorization: string } } };
    };
    expect(config.mcpServers.tact.url).toBe("https://tact.example/mcp");
    expect(config.mcpServers.tact.headers.Authorization).toBe(`Bearer ${ACTIVATION_KEY_PLACEHOLDER}`);

    const rpc = JSON.parse(snippets.jsonRpc) as StartCall;
    expect(rpc.jsonrpc).toBe("2.0");
    expect(rpc.method).toBe("tools/call");
    expect(rpc.params.name).toBe(ACTIVATION_TOOL);
    expect(rpc.params.arguments).toEqual({ request: ACTIVATION_REQUEST });
  });

  it("sends arguments the start tool accepts, and the same call in curl and JSON-RPC", () => {
    const snippets = build();
    const body = /-d '([\s\S]*)'$/.exec(snippets.curl)?.[1];
    expect(body).toBeDefined();
    const sent = JSON.parse(body!) as StartCall;
    expect(sent).toEqual(JSON.parse(snippets.jsonRpc));
    expect(StartInput.safeParse(sent.params.arguments).success).toBe(true);
  });

  it("injects a new key into every snippet that takes one and drops both placeholders", () => {
    const key = "tct_live_abc123_DEF456";
    const snippets = build(key);

    expect(snippets.includesKey).toBe(true);
    for (const value of [snippets.claudeCodeKey, snippets.mcpJson, snippets.codexToml, snippets.curl]) {
      expect(value).toContain(key);
      expect(value).not.toContain(ACTIVATION_KEY_ENV);
      expect(value).not.toContain(ACTIVATION_KEY_PLACEHOLDER);
    }
    // Codex cannot read an environment variable that was never exported, so a
    // key made on the page is written as a static header.
    expect(snippets.codexToml).toContain(`http_headers = { "Authorization" = "Bearer ${key}" }`);
    expect(snippets.codexToml).not.toContain("bearer_token_env_var");
    // JSON-RPC carries no auth header; the client config does.
    expect(snippets.jsonRpc).not.toContain(key);
  });

  it("treats a blank key as no key rather than injecting an empty bearer token", () => {
    const snippets = build("   ");
    expect(snippets.includesKey).toBe(false);
    expect(snippets.curl).toContain(`Bearer ${ACTIVATION_KEY_ENV}`);
  });

  it("normalises a trailing slash on the base URL", () => {
    const snippets = buildActivationSnippets({ baseUrl: "https://tact.example/", apiKey: null });
    expect(snippets.claudeCode).toContain("https://tact.example/mcp");
    expect(snippets.curl).toContain("curl -s https://tact.example/mcp");
    expect(snippets.claudeCode).not.toContain("example//mcp");
  });

  it("escapes apostrophes so a request cannot break the pasted command", () => {
    expect(shellSingleQuote("it's")).toBe("it'\\''s");

    const snippets = buildActivationSnippets({
      baseUrl: "https://tact.example",
      apiKey: null,
      request: "fix the user's login",
    });
    const body = /-d '([\s\S]*)'$/.exec(snippets.curl)?.[1];
    expect(body).toBeDefined();
    const sent = JSON.parse(body!.replace(/'\\''/g, "'")) as StartCall;
    expect(sent.params.arguments).toEqual({ request: "fix the user's login" });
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
