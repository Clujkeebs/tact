import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { WORKSPACE_TOOL_CATALOGUE, WORKSPACE_TOOL_NAMES } from "../src/lib/mcp/workspace-catalogue";
import { PROMPTS } from "../src/lib/prompts";
import { LocalStore } from "../src/lib/store/local";
import type { SavedPromptRecord } from "../src/lib/types";

const dirs: string[] = [];

beforeAll(() => {
  process.env.AUTH_SECRET = "mcp-studio-secret-0123456789";
  process.env.API_KEY_PEPPER = "mcp-studio-pepper-0123456789";
});

afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

async function fresh(): Promise<{ store: LocalStore; userId: string }> {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-mcp-studio-"));
  dirs.push(dir);
  const store = new LocalStore(dir);
  const user = await store.upsertUser({ email: `studio-${Math.random()}@example.com` });
  return { store, userId: user.id };
}

async function connect(store: LocalStore, userId: string, savedPrompts: SavedPromptRecord[] = []) {
  const server = createTactMcpServer({
    store,
    userId,
    apiKeyId: null,
    plan: "free",
    appUrl: "https://tact.dev",
    savedPrompts,
    now: new Date("2026-12-10T00:00:00.000Z"),
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "tact-studio-test", version: "1.0.0" });
  await client.connect(clientTransport);
  return {
    client,
    async close() {
      await client.close();
      await server.close();
    },
  };
}

interface ProjectView {
  id: string;
  version: number;
  studio_url: string;
  doc?: unknown;
}

/**
 * The fields these tests read from a workspace tool's JSON. Success and error
 * payloads share one shape here; each test asserts the fields it relies on.
 */
interface WorkspacePayload {
  ok: boolean;
  tool: string;
  error: { code: string; message: string };
  project: ProjectView;
  projects: { id: string }[];
  html: string;
  version: number;
  warnings: string[];
}

/** Calls a tool and parses its JSON text. Returns isError so tests can assert failures. */
async function call(client: Client, name: string, args: Record<string, unknown>) {
  const result = await client.callTool({ name, arguments: args });
  const text = (result.content as { type: string; text?: string }[]).find((block) => block.type === "text")?.text ?? "";
  return { isError: result.isError === true, body: JSON.parse(text) as WorkspacePayload };
}

describe("Studio tools over MCP", () => {
  it("lists the workspace tools with the titles and descriptions from the shared catalogue", async () => {
    const { store, userId } = await fresh();
    const { client, close } = await connect(store, userId);
    try {
      const listed = await client.listTools();
      for (const entry of WORKSPACE_TOOL_CATALOGUE) {
        const tool = listed.tools.find((candidate) => candidate.name === entry.name);
        expect(tool, entry.name).toBeDefined();
        expect(tool?.title).toBe(entry.title);
        expect(tool?.description).toBe(entry.description);
      }
      expect(WORKSPACE_TOOL_NAMES).toHaveLength(25);
      // The run tools lead the list so an agent meets start and finish first.
      expect(listed.tools.slice(0, 4).map((tool) => tool.name)).toEqual(["start", "finish", "setup", "save_skill"]);
    } finally {
      await close();
    }
  });

  it("runs a full build: create, edit, read back, export", async () => {
    const { store, userId } = await fresh();
    const { client, close } = await connect(store, userId);
    try {
      const created = await call(client, "create_project", { kind: "saas_landing", name: "Probe" });
      expect(created.isError).toBe(false);
      const id: string = created.body.project.id;
      expect(created.body.project.studio_url).toContain(`/studio/${id}`);

      const edited = await call(client, "update_project", {
        project_id: id,
        set: { "content.headline": "Ship pages that convert in 2026" },
        summary: "Set headline",
      });
      expect(edited.isError).toBe(false);
      expect(edited.body.project.version).toBe(2);

      const read = await call(client, "get_project", { project_id: id });
      expect(JSON.stringify(read.body.project.doc)).toContain("Ship pages that convert in 2026");

      const exported = await call(client, "export_project", { project_id: id });
      expect(exported.body.html).toContain("Ship pages that convert in 2026");
      expect(exported.body.version).toBe(2);

      const listed = await call(client, "list_projects", {});
      expect(listed.body.projects.map((project: { id: string }) => project.id)).toContain(id);
    } finally {
      await close();
    }
  });

  it("returns a structured invalid_input error for a path the Studio does not allow", async () => {
    const { store, userId } = await fresh();
    const { client, close } = await connect(store, userId);
    try {
      const created = await call(client, "create_project", { kind: "saas_landing" });
      const result = await call(client, "update_project", {
        project_id: created.body.project.id,
        set: { "nope.field": "x" },
        summary: "bad path",
      });
      expect(result.isError).toBe(true);
      expect(result.body).toMatchObject({ ok: false, tool: "update_project", error: { code: "invalid_input" } });
      expect(result.body.error.message).toContain("is not editable");
    } finally {
      await close();
    }
  });

  it("refuses a project that belongs to another account as not found", async () => {
    const owner = await fresh();
    const stranger = await fresh();
    const ownerClient = await connect(owner.store, owner.userId);
    const strangerClient = await connect(stranger.store, stranger.userId);
    try {
      const created = await call(ownerClient.client, "create_project", { kind: "saas_landing" });
      const id: string = created.body.project.id;
      const read = await call(strangerClient.client, "get_project", { project_id: id });
      expect(read.isError).toBe(true);
      expect(read.body.error.code).toBe("not_found");
      const exported = await call(strangerClient.client, "export_project", { project_id: id });
      expect(exported.isError).toBe(true);
    } finally {
      await ownerClient.close();
      await strangerClient.close();
    }
  });

  it("warns when a colour change breaks body-text contrast", async () => {
    const { store, userId } = await fresh();
    const { client, close } = await connect(store, userId);
    try {
      const created = await call(client, "create_project", { kind: "saas_landing" });
      const result = await call(client, "update_project", {
        project_id: created.body.project.id,
        set: { "style.roles.text": "#eeeeee", "style.roles.background": "#ffffff" },
        summary: "low contrast",
      });
      expect(result.isError).toBe(false);
      expect(result.body.warnings.join(" ")).toMatch(/contrast/i);
    } finally {
      await close();
    }
  });
});

describe("prompts over MCP", () => {
  it("serves every built-in prompt with its required arguments filled", async () => {
    const { store, userId } = await fresh();
    const { client, close } = await connect(store, userId);
    try {
      const listed = await client.listPrompts();
      for (const prompt of PROMPTS) expect(listed.prompts.map((entry) => entry.name)).toContain(prompt.name);

      for (const prompt of PROMPTS) {
        const args: Record<string, string> = {};
        for (const arg of prompt.arguments) if (arg.required) args[arg.name] = "an example value";
        const rendered = await client.getPrompt({ name: prompt.name, arguments: args });
        const text = rendered.messages[0]?.content;
        expect(text && "text" in text ? text.text.length : 0, prompt.name).toBeGreaterThan(40);
      }
    } finally {
      await close();
    }
  });

  it("exposes the account's saved prompts as my_<name> and returns their body verbatim", async () => {
    const { store, userId } = await fresh();
    const saved: SavedPromptRecord = {
      id: "00000000-0000-4000-8000-000000000001",
      user_id: userId,
      name: "launch-brief",
      title: "Launch brief",
      body: "Write a launch brief for Tact. Use only numbers the user supplies.",
      base: null,
      created_at: "2026-12-01T00:00:00.000Z",
      updated_at: "2026-12-01T00:00:00.000Z",
    };
    const { client, close } = await connect(store, userId, [saved]);
    try {
      const listed = await client.listPrompts();
      expect(listed.prompts.map((entry) => entry.name)).toContain("my_launch_brief");
      const rendered = await client.getPrompt({ name: "my_launch_brief" });
      const text = rendered.messages[0]?.content;
      expect(text && "text" in text ? text.text : "").toBe(saved.body);
    } finally {
      await close();
    }
  });
});
