import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { LocalStore } from "../src/lib/store/local";
import { TOOL_NAMES, TOOLS } from "../src/lib/tools";

const dirs: string[] = [];

beforeAll(() => {
  process.env.AUTH_SECRET = "mcp-test-secret-0123456789";
  process.env.API_KEY_PEPPER = "mcp-test-pepper-0123456789";
  delete process.env.ANTHROPIC_API_KEY;
});

afterAll(async () => {
  await Promise.all(
    dirs.map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

async function connect(store: LocalStore, userId: string) {
  const server = createTactMcpServer({
    store,
    userId,
    apiKeyId: null,
    plan: "free",
    appUrl: "https://tact.dev",
    now: new Date("2026-12-01T00:00:00.000Z"),
  });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "tact-test", version: "1.0.0" });
  await client.connect(clientTransport);
  return { client, server };
}

async function fresh(): Promise<{
  store: LocalStore;
  userId: string;
  dir: string;
}> {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-mcp-"));
  dirs.push(dir);
  const store = new LocalStore(dir);
  const user = await store.upsertUser({
    email: `mcp-${Date.now()}-${Math.random()}@example.com`,
  });
  return { store, userId: user.id, dir };
}

function textOf(result: unknown): string {
  const content =
    (result as { content?: { type: string; text?: string }[] }).content ?? [];
  const text = content.find((block) => block.type === "text")?.text;
  if (!text) throw new Error("no text content in tool result");
  return text;
}

it("replays the full public tool list against synthetic workflows", async () => {
  const { store, userId } = await fresh();
  const { client, server } = await connect(store, userId);
  vi.stubGlobal("fetch", async () =>
    Response.json({ servers: [], metadata: { count: 0 } }),
  );
  const fetches = await import("../src/lib/fetch-safe");
  vi.spyOn(fetches, "safeFetchHtml").mockResolvedValue({
    status: 200,
    html: "<html><title>Test</title><body>Sample page</body></html>",
    finalUrl: "https://example.com/",
    bytes: 57,
    ttfbMs: 10,
    contentType: "text/html",
  });
  const raw: Record<string, Record<string, unknown>> = {
    start: { request: "Why does ice float?" },
    finish: {
      outcome: "done",
      summary: "Explained density",
      evidence: { proof: "Compared density of solid and liquid water." },
    },
    setup: {},
    save_skill: {
      title: "Check a note",
      when: "When reviewing a weekly note",
      steps: ["Check the dates and sources"],
      check: "Each date links to a source.",
    },
    list_templates: {},
    create_project: { kind: "saas_landing", name: "Test page" },
    remix_site: {
      html: "<h1>Fresh bread</h1><p>Book a baking class in the city.</p>",
    },
    list_projects: {},
    get_project: {},
    update_project: {
      set: { "content.headline": "Book baking classes" },
      summary: "Change title",
    },
    export_project: {},
    start_mission: { goal: "Review a product brief" },
    next_step: { outcome: "blocked", note: "Missing source document." },
    save_checkpoint: { name: "sample", goal: "Verify mobile layout" },
    load_checkpoint: { name: "sample" },
    context_budget: { items: [{ label: "brief", tokens: 100 }] },
    waiting_on_user: { action: "list" },
    open_asks: {},
    tact_guide: {},
    session_check: {},
    remember: { kind: "preference", text: "Prefer compact summaries." },
    import_context: {
      text: "The product is a planner for weekend trips. Keep summaries concise.",
    },
    train: { action: "progress" },
    double_check: {
      moment: "before_reply",
      request: "Review a trip plan",
      draft: "Day one is open.",
    },
    digest_text: { text: "Check hotel times before booking the rail ticket." },
    marketing_plan: { action: "get", project: "Trips" },
    recall: {},
    forget: { all: true },
    review_plan: {
      goal: "Prepare a release",
      steps: ["Test the entry point", "Check deployment"],
    },
    export_rules: {},
    find_skills: { query: "research" },
    get_skill: { id: "research.mcp" },
    find_mcp_servers: { query: "postgres" },
    check_sources: {
      sources: [{ url: "https://example.com/", quote: "Sample page" }],
    },
  };
  const misses: string[] = [];
  try {
    const { tools } = await client.listTools();
    for (const { name } of tools) {
      const args = raw[name] ?? TOOLS[name as keyof typeof TOOLS]?.examples[0];
      const r = await client.callTool({
        name,
        arguments: args as Record<string, unknown>,
      });
      const body = textOf(r);
      if (r.isError) {
        misses.push(name);
        continue;
      }
      if (name === "start") raw.finish.run = JSON.parse(body).run;
      if (name === "create_project")
        for (const n of ["get_project", "update_project", "export_project"])
          raw[n].project_id = JSON.parse(body).project.id;
      if (name === "start_mission")
        raw.next_step.mission = JSON.parse(body).mission;
    }
    expect(tools.map((t) => t.name)).toEqual(
      expect.arrayContaining([...TOOL_NAMES]),
    );
    expect(misses).toEqual([]);
  } finally {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    await client.close();
    await server.close();
  }
}, 60000);
