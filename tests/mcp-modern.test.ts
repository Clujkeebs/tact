import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client as ModernClient, StreamableHTTPClientTransport as ModernTransport } from "@modelcontextprotocol/client";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DELETE, GET, POST } from "../src/app/api/mcp/route";
import { keyPepper } from "../src/lib/env";
import { generateApiKey } from "../src/lib/keys";
import { resetRateLimits } from "../src/lib/ratelimit";
import { localStore } from "../src/lib/store/local";

/**
 * Protocol 2026-07-28 on the live route, with the official client. Claude and ChatGPT ask for it first, and each
 * refusal used to cost them a failed request, a handshake and a notification before every connection's first call.
 */
let dir: string;
let apiKey: string;
const before = process.env.LOCAL_DATA_DIR;
const seen: { method: string; status: number }[] = [];

beforeAll(async () => {
  process.env.AUTH_SECRET = "mcp-modern-secret-0123456789";
  process.env.API_KEY_PEPPER = "mcp-modern-pepper-0123456789";
  dir = await mkdtemp(path.join(tmpdir(), "tact-mcp-modern-"));
  process.env.LOCAL_DATA_DIR = dir;
  const store = localStore(dir);
  const user = await store.upsertUser({ email: "modern@example.com" });
  const key = generateApiKey(keyPepper());
  await store.createApiKey({ userId: user.id, name: "modern", hash: key.hash, prefix: key.prefix, lastFour: key.lastFour });
  apiKey = key.plain;
});
beforeEach(() => {
  resetRateLimits();
  seen.length = 0;
});
afterAll(async () => {
  if (before === undefined) delete process.env.LOCAL_DATA_DIR;
  else process.env.LOCAL_DATA_DIR = before;
  await new Promise((resolve) => setTimeout(resolve, 100));
  await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
});

const viaRoute = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
  const request = new Request(url as string, init);
  const sent = request.method === "POST" ? ((await request.clone().json()) as { method?: string }) : {};
  const response = await (request.method === "POST" ? POST : request.method === "DELETE" ? DELETE : GET)(request);
  seen.push({ method: sent.method ?? request.method, status: response.status });
  return response;
};
const options = () => ({ fetch: viaRoute as typeof fetch, requestInit: { headers: { authorization: `Bearer ${apiKey}` } } });
const url = (query = "") => new URL(`http://localhost:3001/api/mcp${query}`);

async function modern(query = "", mode: "auto" | { pin: string } = "auto") {
  const client = new ModernClient({ name: "modern-test", version: "1.0.0" }, { versionNegotiation: { mode } });
  await client.connect(new ModernTransport(url(query), options()));
  return client;
}
async function legacy(query = "") {
  const client = new Client({ name: "legacy-test", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(url(query), options()));
  return client;
}
const textOf = (result: unknown) => JSON.parse((result as { content: { text: string }[] }).content[0].text) as Record<string, unknown>;

describe("protocol 2026-07-28", () => {
  it("connects with no refusal and no handshake, and a call is one request", async () => {
    const client = await modern();
    expect(client.getProtocolEra()).toBe("modern");
    expect(seen).toEqual([{ method: "server/discover", status: 200 }]);
    const reply = textOf(await client.callTool({ name: "start", arguments: { request: "Fix the login bug on the settings page", project: "acme" } }));
    expect(reply.status).toBe("ready");
    expect(seen.filter((entry) => entry.method === "tools/call")).toEqual([{ method: "tools/call", status: 200 }]);
    expect(seen.some((entry) => entry.status >= 400 || entry.method.includes("initialize"))).toBe(false);
    const done = textOf(await client.callTool({ name: "finish", arguments: { run: reply.run as string, outcome: "done", summary: "Fixed the login bug", evidence: { proof: "npm test: 12 passed" } } }));
    expect(done.recorded).toBe(true);
  });

  it.each(["", "?tools=lean"])("lists the same tools as the older protocol %s", async (query) => {
    const shape = (tools: { name: string; description?: string; inputSchema: unknown; outputSchema?: unknown; annotations?: unknown; _meta?: unknown }[]) =>
      tools.map(({ name, description, inputSchema, outputSchema, annotations, _meta }) => ({ name, description, annotations, _meta, input: Object.keys((inputSchema as { properties?: object }).properties ?? {}), required: (inputSchema as { required?: string[] }).required ?? [], output: Boolean(outputSchema) }));
    const [now, then] = [await modern(query), await legacy(query)];
    expect(shape((await now.listTools()).tools)).toEqual(shape((await then.listTools()).tools));
    expect(now.getInstructions()).toBe(then.getInstructions());
  });

  it("answers the same prompts, and a wrong argument is an error the agent can read", async () => {
    const [now, then] = [await modern(), await legacy()];
    expect((await now.listPrompts()).prompts.map((prompt) => prompt.name)).toEqual((await then.listPrompts()).prompts.map((prompt) => prompt.name));
    const wrong = await now.callTool({ name: "start", arguments: { request: 7 as unknown as string } }).catch((error: Error) => ({ isError: true, content: [{ text: error.message }] }));
    expect(wrong.isError).toBe(true);
    expect(JSON.stringify(wrong.content)).toMatch(/request/);
  });

  it("still asks for a key, and names the versions it speaks when it knows none of the client's", async () => {
    const body = (version: string) => ({ jsonrpc: "2.0", id: 1, method: "server/discover", params: { _meta: { "io.modelcontextprotocol/protocolVersion": version, "io.modelcontextprotocol/clientInfo": { name: "x", version: "1" }, "io.modelcontextprotocol/clientCapabilities": {} } } });
    const send = (version: string, key?: string) =>
      POST(new Request(url(), { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": version, "mcp-method": "server/discover", ...(key ? { authorization: `Bearer ${key}` } : {}) }, body: JSON.stringify(body(version)) }));
    const open = await send("2026-07-28");
    expect(open.status).toBe(401);
    expect(open.headers.get("www-authenticate")).toContain("resource_metadata=");
    const future = await send("2031-01-01", apiKey);
    expect(future.status).toBe(400);
    expect(await future.text()).toContain("2026-07-28");
  });

  it("keeps answering clients that mix the two versions", async () => {
    const meta = (version: string) => ({ _meta: { "io.modelcontextprotocol/protocolVersion": version, "io.modelcontextprotocol/clientInfo": { name: "x", version: "1" }, "io.modelcontextprotocol/clientCapabilities": {} } });
    const hello = { protocolVersion: "2026-07-28", capabilities: {}, clientInfo: { name: "x", version: "1" } };
    const send = async (header: string | null, method: string, params: object) => {
      const response = await POST(new Request(url(), { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${apiKey}`, ...(header ? { "mcp-protocol-version": header } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }));
      return { status: response.status, body: (await response.json()) as { result?: { tools?: unknown[]; protocolVersion?: string } } };
    };
    for (const [header, version] of [["2025-06-18", "2025-06-18"], [null, "2025-06-18"], ["2025-06-18", "2026-07-28"], [null, "2026-07-28"]] as const) {
      const reply = await send(header, "tools/list", meta(version));
      expect(reply.status, `${header} header, ${version} body`).toBe(200);
      expect(reply.body.result?.tools?.length).toBeGreaterThan(50);
    }
    const opened = await send("2026-07-28", "initialize", hello);
    expect(opened.status).toBe(200);
    expect(opened.body.result?.protocolVersion).toBe("2025-11-25");
  });

  it("answers a client on the older protocol as before", async () => {
    const client = await legacy();
    expect(seen.slice(0, 2)).toEqual([{ method: "initialize", status: 200 }, { method: "notifications/initialized", status: 202 }]);
    expect(textOf(await client.callTool({ name: "tact_guide", arguments: {} })).ok).toBe(true);
  });
});
