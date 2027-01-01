import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTactMcpServer, WORKSPACE_TOOL_NAMES } from "../src/lib/mcp/server";
import { LocalStore } from "../src/lib/store/local";
import * as envelope from "../src/lib/api/envelope";
import { TOOL_NAMES, TOOLS } from "../src/lib/tools";
import type { UsageRecord } from "../src/lib/types";
import { currentPeriod } from "../src/lib/usage";

const dirs: string[] = [];
/** The server's clock. Usage rows use the same month, or the quota test stops working when a new month begins. */
const NOW = new Date("2026-12-01T00:00:00.000Z");

beforeAll(() => {
  process.env.AUTH_SECRET = "mcp-test-secret-0123456789";
  process.env.API_KEY_PEPPER = "mcp-test-pepper-0123456789";
  delete process.env.ANTHROPIC_API_KEY;
});

afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

async function connect(store: LocalStore, userId: string) {
  const server = createTactMcpServer({
    store,
    userId,
    apiKeyId: null,
    plan: "free",
    appUrl: "https://tact.dev",
    now: NOW,
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "tact-test", version: "1.0.0" });
  await client.connect(clientTransport);
  return { client, server };
}

async function fresh(): Promise<{ store: LocalStore; userId: string; dir: string }> {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-mcp-"));
  dirs.push(dir);
  const store = new LocalStore(dir);
  const user = await store.upsertUser({ email: `mcp-${Date.now()}-${Math.random()}@example.com` });
  return { store, userId: user.id, dir };
}

function textOf(result: unknown): string {
  const content = (result as { content?: { type: string; text?: string }[] }).content ?? [];
  const text = content.find((block) => block.type === "text")?.text;
  if (!text) throw new Error("no text content in tool result");
  return text;
}

describe("MCP server", () => {
  it("lists every registered tool with schemas and descriptions", async () => {
    const { store, userId } = await fresh();
    const { client, server } = await connect(store, userId);
    try {
      const listed = await client.listTools();
      const names = listed.tools.map((tool) => tool.name).sort();
      expect(names).toEqual([...TOOL_NAMES, ...WORKSPACE_TOOL_NAMES].sort());
      for (const tool of listed.tools) {
        expect(tool.description && tool.description.length > 40).toBe(true);
        expect(tool.inputSchema?.type).toBe("object");
      }
    } finally {
      await client.close();
      await server.close();
    }
  });

  it("calls a tool and returns the same JSON envelope as REST", async () => {
    const { store, userId } = await fresh();
    const { client, server } = await connect(store, userId);
    try {
      const result = await client.callTool({
        name: "pick_fonts",
        arguments: { vibe: "technical, editorial", industry: "developer tools", count: 1 },
      });
      expect(result.isError).toBeFalsy();
      const payload = JSON.parse(textOf(result)) as {
        ok: boolean;
        tool: string;
        data: { pairs: { heading: { family: string } }[] };
        meta: { usage: { plan: string } };
      };
      expect(payload.ok).toBe(true);
      expect(payload.tool).toBe("pick_fonts");
      expect(payload.data.pairs).toHaveLength(1);
      expect(payload.meta.usage.plan).toBe("free");
    } finally {
      await client.close();
      await server.close();
    }
  });

  it("keeps the exact legacy text and validates the registered font output on misses and hits", async () => {
    const { store, userId } = await fresh();
    const { client, server } = await connect(store, userId);
    const serializer = vi.spyOn(envelope, "toolEnvelope");
    try {
      // Discovery populates the official client's output validators.
      const { tools } = await client.listTools();
      const request = { name: "pick_fonts", arguments: { vibe: "technical, editorial", count: 1 } };
      for (const cached of [false, true]) {
        const result = await client.callTool(request);
        const original = serializer.mock.results.at(-1)?.value;
        expect(original).toMatchObject({ ok: true, tool: request.name, meta: { cached } });
        expect(result.content).toStrictEqual([{ type: "text", text: JSON.stringify(original) }]);
        const legacy = JSON.parse(textOf(result));
        expect(result.structuredContent).toStrictEqual(legacy);
        expect(TOOLS.pick_fonts.outputSchema.safeParse(legacy.data).success).toBe(true);
      }
      expect(tools.filter(t => t.outputSchema).map(t => t.name)).toEqual(["pick_fonts"]);
      expect(tools.find(t => t.name === request.name)?.outputSchema).toMatchObject({
        type: "object", properties: { data: { properties: { pairs: { type: "array" } } } },
      });
      const invalid = await client.callTool({ name: request.name, arguments: { count: 999 } });
      expect(invalid.isError).toBe(true);
      expect(invalid.structuredContent).toBeUndefined();
      expect(textOf(invalid)).toContain("Invalid arguments");
    } finally {
      serializer.mockRestore();
      await client.close();
      await server.close();
    }
  });

  it("returns a tool error with an upgrade path when the quota is exhausted", async () => {
    const { store, userId } = await fresh();
    for (let i = 0; i < 50; i += 1) {
      const record: Omit<UsageRecord, "id" | "completed_at"> = {
        user_id: userId,
        api_key_id: null,
        tool: "pick_fonts",
        tokens_in: 0,
        tokens_out: 0,
        latency_ms: 1,
        cached: false,
        billable: true,
        period_month: currentPeriod(NOW),
        created_at: new Date().toISOString(),
      };
      await store.recordUsage(record);
    }

    const { client, server } = await connect(store, userId);
    try {
      await client.listTools();
      const denied = await client.callTool({ name: "pick_fonts", arguments: { vibe: "editorial" } });
      expect(denied.isError).toBe(true);
      expect(denied.structuredContent).toBeUndefined();
      expect(JSON.parse(textOf(denied))).toMatchObject({ ok: false, error: { code: "usage_limit_exceeded" } });
      const result = await client.callTool({ name: "pick_colors", arguments: { scheme: "dark", count: 1 } });
      expect(result.isError).toBe(true);
      const payload = JSON.parse(textOf(result)) as {
        ok: boolean;
        error: { code: string; upgrade: { url: string; message: string } };
      };
      expect(payload.ok).toBe(false);
      expect(payload.error.code).toBe("usage_limit_exceeded");
      expect(payload.error.upgrade.url).toContain("buy=pro");
      expect(payload.error.upgrade.message).toContain("Monthly quota reached");
    } finally {
      await client.close();
      await server.close();
    }
  });

  it("reports our schema failures as structured JSON tool errors", async () => {
    const { store, userId } = await fresh();
    const { client, server } = await connect(store, userId);
    try {
      // Both fields pass the SDK's shape check, then fail our exactly-one refine.
      const result = await client.callTool({
        name: "audit_page",
        arguments: { url: "https://example.com", html: `<html><body>${"x".repeat(80)}</body></html>` },
      });
      expect(result.isError).toBe(true);
      const payload = JSON.parse(textOf(result)) as { ok: boolean; error: { code: string; message: string } };
      expect(payload.ok).toBe(false);
      expect(payload.error.code).toBe("invalid_input");
      expect(payload.error.message).toContain("exactly one");
    } finally {
      await client.close();
      await server.close();
    }
  });

  it("surfaces protocol-level argument errors without crashing the server", async () => {
    const { store, userId } = await fresh();
    const { client, server } = await connect(store, userId);
    try {
      const result = await client.callTool({ name: "pick_fonts", arguments: { vibe: "x", count: 9 } });
      expect(result.isError).toBe(true);
      expect(textOf(result).toLowerCase()).toContain("validation");
    } finally {
      await client.close();
      await server.close();
    }
  });
});
