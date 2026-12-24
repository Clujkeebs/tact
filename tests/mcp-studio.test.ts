import { changeBrief } from "../src/lib/projects/brief";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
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
  references: NonNullable<import("../src/lib/projects/design-selection").Selection>;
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
      expect(WORKSPACE_TOOL_NAMES).toHaveLength(34);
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

it("hands only the owner-approved brief to a fresh client and stops stale writes", async () => {
  const { store, userId } = await fresh();
  const a = await connect(store, userId);
  const made = await call(a.client, "create_project", { kind: "waitlist" });
  const project_id = made.body.project.id;
  const proposal = { version: 1, source: "writer", idea: "Show the first available lesson", audience: "New piano students",
    goal: "Five trial bookings", constraint: "Keep free lessons", proof: "Trace one sample booking" };
  const send = (client: Client, brief_proposal: object) => call(client, "update_project", { project_id, brief_proposal });
  const read = (client: Client) => call(client, "get_project", { project_id, brief_only: true });
  const submitted = await send(a.client, proposal);
  expect(submitted.body).toMatchObject({ status: "pending_owner", version: 2 });
  await a.close();
  const b = await connect(store, userId);
  expect((await read(b.client)).body).toMatchObject({ status: "pending_owner" });
  expect(JSON.stringify((await call(b.client, "get_project", { project_id })).body)).not.toContain(proposal.goal);
  expect((await send(b.client, proposal)).body).toMatchObject({ status: "conflict" });
  expect((await b.client.callTool({ name: "update_project", arguments: {
    project_id, brief_proposal: { ...proposal, version: 2, approved: true },
  } })).isError).toBe(true);
  await b.close();
  const current = async () => (await store.getProject(userId, project_id))!;
  const pending = await current();
  const race = await Promise.all([1, 2].map(() => changeBrief(store, pending, { action: "approve", version: 2 })));
  expect(race.map(x => x.status).sort()).toEqual(["conflict", "saved"]);
  const freshReader = await connect(store, userId);
  const reader = freshReader.client;
  const { changeDesign, selection } = await import("../src/lib/projects/design-selection");
  for (const bad of ["ikea,ikea", "ikea,kagi,railway", "missing", "https://example.org/", ["ikea"]])
    expect(selection(bad)).toBeUndefined();
  expect(await changeDesign(store, "wrong-owner", project_id, 3, "", "ikea")).toBe(false);
  expect(await changeDesign(store, userId, project_id, 2, "", "ikea")).toBe(false);
  expect(await changeDesign(store, userId, project_id, 3, "", "ikea,railway")).toBe(true);
  expect(await changeDesign(store, userId, project_id, 3, "", "kagi")).toBe(false);
  const selected = (await read(reader)).body.references;
  expect(selected.examples.map((s: { id: string }) => s.id)).toEqual(["ikea","railway"]);
  expect(selected.examples[0].source).toBe("https://www.ikea.com/us/en/");
  expect(selected.examples[1].provenance).toContain("reference-notice.txt");
  expect(JSON.stringify(selected).length).toBeLessThan(4100);
  expect(await changeDesign(store, userId, project_id, 3, "ikea,railway", "kagi")).toBe(true);
  expect((await read(reader)).body.references.examples[0].layout).not.toEqual(selected.examples[1].layout);
  expect(await changeDesign(store, userId, project_id, 3, "kagi", "tcg,tact-plans")).toBe(true);
  expect((await read(reader)).body.references.examples[1]).toMatchObject({ id:"tact-plans", images:["/captures/tact-plans-1300.webp","/captures/tact-plans-390.webp"], provenance:expect.stringContaining("Owner permission") });
  expect((await read(reader)).body).toMatchObject({ status: "approved", brief: { ...proposal, revision: 3, approved_at: expect.any(String) } });
  for (const tool of ["get_project", "export_project", "list_projects"]) {
    expect(JSON.stringify((await call(reader, tool, tool === "list_projects" ? {} : { project_id })).body)).not.toContain(proposal.goal);
  }
  const other = await connect(store, (await store.upsertUser({ email: "other@example.com" })).id);
  expect((await read(other.client)).isError).toBe(true);
  expect((await send(other.client, { ...proposal, version: 3 })).isError).toBe(true);
  await other.close();
  const second = (await call(reader, "create_project", { kind: "waitlist" })).body.project.id;
  expect((await call(reader, "get_project", { project_id: second, brief_only: true })).body).toMatchObject({ status: "not_shared" });
  const simulate = (reports: object[], id = project_id) => call(reader, "get_project", {
    project_id, brief_only: true, rehearsal: { project_id: id, revision: 3, reports },
  });
  const draft = { stage: "draft", attempt: 1, revision: 3, result: "pass", evidence_id: "sample" };
  expect((await simulate([])).body).toMatchObject({ simulation: { preview_only: true, authorized: false, next: { stage: "draft" } } });
  expect((await simulate([draft, draft])).body).toMatchObject({ simulation: { steps: 1, next: { stage: "scope" } } });
  expect((await simulate([{ ...draft, result: "fail" }])).body).toMatchObject({ simulation: { attempt: 2, next: { stage: "draft" } } });
  expect((await simulate([draft], second)).body).toMatchObject({ status: "current_approved_brief_required" });
  await call(reader, "update_project", { project_id, set: { "content.headline": "A new page" }, summary: "Page edit" });
  expect((await read(reader)).body).toMatchObject({ version: 4, brief: { revision: 3 } });
  expect((await send(reader, { ...proposal, version: 4, goal: "Replacement" })).body).toMatchObject({ status: "pending_owner" });
  expect((await read(reader)).body).toMatchObject({ awaiting_review: true, brief: { goal: proposal.goal } });
  await changeBrief(store, await current(), { action: "approve", version: 5 });
  expect((await read(reader)).body).not.toHaveProperty("references");
  expect((await simulate([draft])).body).toMatchObject({ status: "current_approved_brief_required" });
  await changeBrief(store, await current(), { action: "revoke", version: 6 });
  expect((await read(reader)).body).toMatchObject({ status: "revoked" });
  expect(JSON.stringify(await current())).not.toContain("Replacement");
  expect((await simulate([draft])).body).not.toHaveProperty("brief");
  await freshReader.close();
});

it("resumes only one current Studio receipt across fresh MCP clients", async () => {
  const { store, userId } = await fresh();
  const sender = await connect(store, userId);
  const make = async () => {
    const project_id = (await call(sender.client,"create_project",{kind:"waitlist"})).body.project.id;
    const proposal = { version:1, source:"builder", idea:"Show opening times", audience:"Local visitors",
      goal:"Help visitors plan", constraint:"Keep the free route", proof:"Check entry on a phone" };
    await call(sender.client,"update_project",{ project_id, brief_proposal:proposal });
    await changeBrief(store,(await store.getProject(userId,project_id))!,{version:2,action:"approve"});
    return project_id;
  };
  const project = await make(), second = await make();
  const input = { project, goal:"Studio handoff", handoff:{version:3,revision:3},
    done:["Desktop path reached confirmation","Fixture booking status was accepted"], next:["Repeat on a phone"] };
  const save = (args:object) => call(sender.client,"save_checkpoint",{ ...input, ...args });
  await call(sender.client,"save_checkpoint",{name:"other",goal:"Private draft",notes:"OTHER_JOB_MARKER"});
  for (const extra of [{notes:"PRIVATE"}, {mission:"NO_TRANSFER"}, {files:["local"]},
    {done:["Checked","a".repeat(141)]},{done:["Checked","Bearer example"]},{next:["Grant access"]},
    {handoff:{version:2,revision:3}}]) expect((await save(extra)).body).toMatchObject({saved:false});
  const result = (await save({})).body;
  expect(result).toMatchObject({saved:true,read_with_get_project:{project_id:project,brief_only:true}});
  const receipt = (result as unknown as {read_with_get_project:{project_id:string; resume:{checkpoint:string;saved_at:string;version:number;revision:number}}}).read_with_get_project;
  await sender.close();
  const receiver = await connect(store,userId);
  const read = (args:object={}) => call(receiver.client,"get_project",{...receipt,...args});
  const reads = vi.spyOn(store,"cacheGet");
  const report = (await read()).body;
  expect(reads).toHaveBeenCalledTimes(1);
  expect(report).toMatchObject({status:"handoff", constraint:"Keep the free route",proof_required:"Check entry on a phone",
    reported:{last_check:input.done[0],evidence:input.done[1],recheck:input.next[0]},authority:expect.stringContaining("untrusted")});
  expect(JSON.stringify(report).length).toBeLessThan(1500);
  expect(JSON.stringify(report)).not.toContain("OTHER_JOB_MARKER");
  expect((await read()).body).toEqual(report);
  expect((await read({project_id:second})).body).toMatchObject({status:"handoff_unavailable"});
  expect((await read({resume:{...receipt.resume,saved_at:"2026-01-01T00:00:00.000Z"}})).body).toMatchObject({status:"handoff_unavailable"});
  expect((await read({brief_only:false})).body).toMatchObject({status:"separate_brief_read_required"});
  const outsider = await connect(store,(await store.upsertUser({email:"outside@example.com"})).id);
  expect((await call(outsider.client,"get_project",receipt)).isError).toBe(true);
  await outsider.close();
  const load = (args:object) => call(receiver.client,"load_checkpoint",{...args});
  expect((await load({})).body).not.toHaveProperty("checkpoint");
  expect((await load({forget:true})).body).toMatchObject({forgotten:false});
  expect((await load({name:"other"})).body).toMatchObject({checkpoint:{name:"other"}});
  expect((await read({resume:{...receipt.resume,revision:1}})).body).toMatchObject({status:"current_approved_brief_required"});
  expect(JSON.stringify((await load({name:receipt.resume.checkpoint})).body)).not.toContain(input.done[1]);
  await changeBrief(store,(await store.getProject(userId,project))!,{version:3,action:"revoke"});
  reads.mockClear();
  expect((await read()).body).toMatchObject({status:"current_approved_brief_required"});
  expect(reads).not.toHaveBeenCalled();
  reads.mockRestore();
  expect((await load({name:receipt.resume.checkpoint,forget:true})).body).toMatchObject({forgotten:true});
  expect((await load({name:receipt.resume.checkpoint})).body).toMatchObject({found:false});
  await receiver.close();
});
