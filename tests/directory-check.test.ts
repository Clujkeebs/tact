import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as about } from "../src/app/api/mcp/about/route";
import { POST } from "../src/app/api/mcp/route";
import { resetRateLimits } from "../src/lib/ratelimit";

const GLAMA = "Glama/1.0 (+https://glama.ai/bot)";
const list = { jsonrpc: "2.0", id: 1, method: "tools/list" };
const ask = (body: unknown, agent: string, headers: Record<string, string> = {}) => {
  const text = JSON.stringify(body);
  return POST(new Request("http://localhost/mcp", { method: "POST", body: text, headers: { "content-type": "application/json", "content-length": String(text.length), accept: "application/json, text/event-stream", "user-agent": agent, ...headers } }));
};

describe("MCP directories read the tool list without an account", () => {
  let dir: string;
  const before = process.env.LOCAL_DATA_DIR;
  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "tact-directory-"));
    process.env.LOCAL_DATA_DIR = dir;
    resetRateLimits();
  });
  afterAll(async () => {
    if (before === undefined) delete process.env.LOCAL_DATA_DIR;
    else process.env.LOCAL_DATA_DIR = before;
    await rm(dir, { recursive: true, force: true });
  });

  it.each([GLAMA, "mcptry.com indexer (+https://mcptry.com/about)", "EveryMCP-Probe/1.0 (+https://everymcp.ai/probe)", "contextdogbot/0.1 (+https://contextdog.com/bot)", "alalanet-prober/1.0 (+https://alalanet.com/prober)", "BIOS-Edge-Catalog-Verifier/2.0", "AgentToolIndex/1.0 (+https://agenttoolindex.com/method; passive MCP checks)", "mcp4copilot-probe/0.1 (+https://mcp4copilot.dev/about/probe)", "kitscout-free-test/1 (MCP client; +https://kitscout.dev)", "MCP-Trust-Radar/0.5", "catalog-health/0.1 (+sun.security)"])("%s sees the tools", async (agent) => {
    const response = await ask(list, agent);
    expect(response.status).toBe(200);
    const names = (await response.json()).result.tools.map((tool: { name: string }) => tool.name);
    expect(names).toContain("start");
    expect(names).toContain("finish");
  });
  it("completes the opening handshake", async () => {
    const response = await ask({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "check", version: "1" } } }, GLAMA);
    expect(response.status).toBe(200);
    expect((await response.json()).result.serverInfo.name).toBeTruthy();
  });
  it.each(["Claude-User", "claude-code/2.1.345 (cli)", "openai-mcp/1.0.0 (Codex)", "Cursor/3.0 (+https://cursor.com/bot)", "GitHubCopilotChat/0.30", "copilot-probe/1.0", "node", "python-httpx/0.29.0", "Mozilla/5.0 (X11; Linux x86_64) Chrome/155.0.0.0", ""])("%s is still asked to sign in", async (agent) => {
    const response = await ask(list, agent);
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain("resource_metadata");
  });
  it.each(["prompts/list", "resources/list", "resources/templates/list"])("answers %s with nothing private", async (method) => {
    const response = await ask({ jsonrpc: "2.0", id: 1, method }, GLAMA);
    expect(response.status).toBe(200);
    expect(JSON.stringify(await response.json())).not.toMatch(/directory-check|@/);
  });
  it("runs no tool, reads nothing else and does not hide a tool call in a batch", async () => {
    const call = { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "recall", arguments: {} } };
    for (const body of [call, [list, call], { jsonrpc: "2.0", id: 3, method: "prompts/get", params: { name: "x" } }, { jsonrpc: "2.0", id: 4, method: "resources/read", params: { uri: "x" } }, []]) expect((await ask(body, GLAMA)).status).toBe(401);
  });
  it("a wrong key is refused, not treated as a visitor", async () => {
    expect((await ask(list, GLAMA, { authorization: "Bearer tct_live_wrong" })).status).toBe(401);
  });
  it("publishes the registry file for directories", async () => {
    expect((await about().json()).remotes[0].url).toBe("https://www.tactmcp.com/mcp");
  });
  it("is limited per visitor", async () => {
    let last = 200;
    for (let index = 0; index < 40; index += 1) last = (await ask(list, GLAMA, { "x-forwarded-for": "203.0.113.9" })).status;
    expect(last).toBe(429);
    resetRateLimits();
  });
});
