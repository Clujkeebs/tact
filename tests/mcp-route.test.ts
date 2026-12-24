import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET, DELETE, OPTIONS, POST } from "../src/app/api/mcp/route";
import { generateApiKey } from "../src/lib/keys";
import { keyPepper } from "../src/lib/env";
import { localStore } from "../src/lib/store/local";

/**
 * The HTTP contract of /api/mcp, exercised through the real route handlers with a
 * real bearer key. The store is isolated per run through LOCAL_DATA_DIR.
 */

const ENDPOINT = "http://localhost:3001/api/mcp";
const ACCEPT = "application/json, text/event-stream";
let dir: string;
let apiKey: string;
const previous = { LOCAL_DATA_DIR: process.env.LOCAL_DATA_DIR };

beforeAll(async () => {
  process.env.AUTH_SECRET = "mcp-route-secret-0123456789";
  process.env.API_KEY_PEPPER = "mcp-route-pepper-0123456789";
  dir = await mkdtemp(path.join(tmpdir(), "tact-mcp-route-"));
  process.env.LOCAL_DATA_DIR = dir;
  const store = localStore(dir);
  const user = await store.upsertUser({ email: `mcp-route-${Math.random()}@example.com` });
  const generated = generateApiKey(keyPepper());
  await store.createApiKey({ userId: user.id, name: "route", hash: generated.hash, prefix: generated.prefix, lastFour: generated.lastFour });
  apiKey = generated.plain;
});

afterAll(async () => {
  if (previous.LOCAL_DATA_DIR === undefined) delete process.env.LOCAL_DATA_DIR;
  else process.env.LOCAL_DATA_DIR = previous.LOCAL_DATA_DIR;
  // Authenticated requests record last-used in the background; let those writes land before removing the directory.
  await new Promise((resolve) => setTimeout(resolve, 100));
  if (dir) await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
});

const INITIALIZE = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "route-test", version: "1.0.0" } },
};

function post(body: unknown, authorization: string | null = `Bearer ${apiKey}`): Request {
  const headers: Record<string, string> = { "content-type": "application/json", accept: ACCEPT };
  if (authorization) headers.authorization = authorization;
  return new Request(ENDPOINT, { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });
}

describe("POST /api/mcp authentication", () => {
  it("challenges a request with no key using the bearer scheme", async () => {
    const response = await POST(post(INITIALIZE, null));
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toMatch(/^Bearer realm="tact", resource_metadata="https?:\/\/[^"]+\/\.well-known\/oauth-protected-resource"$/);
    await expect(response.json()).resolves.toMatchObject({ ok: false, error: { code: "missing_api_key" } });
  });

  it.each([
    ["a malformed key", "Bearer not-a-tact-key", "invalid_api_key"],
    ["a well-formed unknown key", `Bearer tct_live_${"x".repeat(32)}`, "invalid_api_key"],
  ])("challenges %s too, so clients know to send a bearer key", async (_label, authorization, code) => {
    const response = await POST(post(INITIALIZE, authorization));
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toMatch(/^Bearer realm="tact", resource_metadata="https?:\/\/[^"]+\/\.well-known\/oauth-protected-resource"$/);
    await expect(response.json()).resolves.toMatchObject({ ok: false, error: { code } });
  });

  it.each([null, "Bearer not-a-tact-key", `Bearer tct_live_${"x".repeat(32)}`])("gives a full address to open when it turns %s away", async (authorization) => {
    const body = (await (await POST(post(INITIALIZE, authorization))).json()) as { error: { message: string } };
    expect(body.error.message).toMatch(/https?:\/\/[^\s/]+\/dashboard/);
  });

  it("exposes the challenge header to browser clients", async () => {
    const response = await POST(post(INITIALIZE, null));
    expect(response.headers.get("access-control-expose-headers")).toContain("WWW-Authenticate");
  });
});

describe("POST /api/mcp protocol", () => {
  it("answers initialize with the server identity and capabilities", async () => {
    const response = await POST(post(INITIALIZE));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { result: { serverInfo: { name: string }; capabilities: Record<string, unknown> } };
    expect(body.result.serverInfo.name).toBe("tact");
    expect(body.result.capabilities).toHaveProperty("tools");
    expect(body.result.capabilities).toHaveProperty("prompts");
  });

  it("accepts a notification with no body by returning 202", async () => {
    const response = await POST(post({ jsonrpc: "2.0", method: "notifications/initialized" }));
    expect(response.status).toBe(202);
  });

  it("answers a batch in one response", async () => {
    const response = await POST(
      post([
        { jsonrpc: "2.0", id: 2, method: "tools/list" },
        { jsonrpc: "2.0", id: 3, method: "prompts/list" },
      ]),
    );
    expect(response.status).toBe(200);
    const [tools, prompts] = (await response.json()) as { id: number; result: Record<string, unknown[]> }[];
    expect(tools.result.tools.length).toBeGreaterThan(10);
    expect(prompts.result.prompts.length).toBeGreaterThan(0);
  });

  it("rejects malformed JSON with a JSON-RPC parse error", async () => {
    const response = await POST(post("{not json"));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: { code: -32700 } });
  });

  it("runs a tool call through the same pipeline as REST", async () => {
    const response = await POST(
      post({
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: { name: "pick_fonts", arguments: { vibe: "calm, precise", count: 1 } },
      }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { result: { isError?: boolean; structuredContent?: unknown; content: { text: string }[] } };
    expect(body.result.isError).toBeFalsy();
    expect(body.result.structuredContent).toStrictEqual(JSON.parse(body.result.content[0].text));
    expect(JSON.parse(body.result.content[0].text)).toMatchObject({ ok: true, tool: "pick_fonts" });
  });
});

describe("GET and DELETE /api/mcp", () => {
  it("answers GET with 405 and no stream, because the server pushes nothing", async () => {
    const response = await GET(
      new Request(ENDPOINT, { method: "GET", headers: { accept: "text/event-stream", authorization: `Bearer ${apiKey}` } }),
    );
    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("POST, OPTIONS");
    expect(response.headers.get("content-type")).toBeNull();
  });

  it("answers DELETE with 405, because stateless requests have no session to end", async () => {
    const response = await DELETE(new Request(ENDPOINT, { method: "DELETE", headers: { authorization: `Bearer ${apiKey}` } }));
    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("POST, OPTIONS");
  });

  it("still challenges an unauthenticated GET rather than revealing the method refusal", async () => {
    const response = await GET(new Request(ENDPOINT, { method: "GET" }));
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toMatch(/^Bearer realm="tact", resource_metadata="https?:\/\/[^"]+\/\.well-known\/oauth-protected-resource"$/);
  });
});

describe("OPTIONS /api/mcp", () => {
  it("answers the browser preflight with no body", async () => {
    const response = await OPTIONS();
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-headers")).toContain("MCP-Protocol-Version");
  });
});
