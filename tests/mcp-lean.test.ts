import { checkoutWalkthrough } from "../src/lib/checkout-walkthrough";
import { createHash } from "node:crypto";
import { registerClient, parseAuthorize, issueCode, exchangeCode, revokeGrants } from "../src/lib/oauth";
import { sessionSecret } from "../src/lib/env";
import { broker } from "../src/lib/portable/broker";
import { vi } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST } from "../src/app/api/mcp/route";
import { listRuns, startRun } from "../src/lib/agent/run";
import { keyPepper } from "../src/lib/env";
import { generateApiKey } from "../src/lib/keys";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { LEAN_TOOL_NAMES, USE_TOOL, WORKSPACE_TOOL_NAMES } from "../src/lib/mcp/workspace-catalogue";
import { PROMPTS } from "../src/lib/prompts";
import { resetRateLimits } from "../src/lib/ratelimit";
import { LocalStore, localStore } from "../src/lib/store/local";
import { TOOL_NAMES } from "../src/lib/tools";

/**
 * The lean endpoint (`/mcp?tools=lean`): six tools in the list, every other
 * tool reached through `use` with the behaviour, metering and errors of a
 * direct call. And the other half of the promise: the default list is what it
 * was before lean mode existed.
 */

const NOW = new Date("2026-12-10T00:00:00.000Z");
const PERIOD = "2026-12";
const dirs: string[] = [];

/** The default list, name by name, in the order clients have always been shown. A new tool is added here on purpose. */
const DEFAULT_ORDER = [
  "start",
  "finish",
  "setup",
  "save_skill",
  ...TOOL_NAMES,
  "list_templates",
  "create_project",
  "remix_site",
  "list_projects",
  "get_project",
  "update_project",
  "export_project",
  "start_mission",
  "next_step",
  "save_checkpoint",
  "load_checkpoint",
  "context_budget",
  "waiting_on_user",
  "open_asks",
  "tact_guide",
  "session_check",
  "remember",
  "import_context",
  "train",
  "double_check",
  "digest_text",
  "marketing_plan",
  "recall",
  "forget",
  "review_plan",
  "export_rules",
  "find_skills",
  "get_skill",
  "find_mcp_servers",
  "check_sources",
];

/** The five loop tools lean mode lists as they are. `use` is the sixth. */
const LISTED = LEAN_TOOL_NAMES.filter((name) => name !== USE_TOOL.name);

async function freshStore(): Promise<LocalStore> {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-mcp-lean-"));
  dirs.push(dir);
  return new LocalStore(dir);
}

interface Connected {
  client: Client;
  userId: string;
  call(name: string, args?: Record<string, unknown>): Promise<{ isError: boolean; text: string; body: Reply }>;
  close(): Promise<void>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a tool reply is whatever JSON the tool returned
type Reply = any;

/** One MCP client on one account. `lean` is passed only when given, so "unset" is tested as unset. */
async function connect(store: LocalStore, options: { lean?: boolean; userId?: string } = {}): Promise<Connected> {
  const userId = options.userId ?? (await store.upsertUser({ email: `lean-${Math.random()}@example.com` })).id;
  const server = createTactMcpServer({
    store,
    userId,
    apiKeyId: null,
    plan: "free",
    appUrl: "https://tact.dev",
    now: NOW,
    ...(options.lean === undefined ? {} : { lean: options.lean }),
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "tact-lean-test", version: "1.0.0" });
  await client.connect(clientTransport);
  return {
    client,
    userId,
    async call(name, args = {}) {
      const result = await client.callTool({ name, arguments: args });
      const text = (result.content as { type: string; text?: string }[]).find((block) => block.type === "text")?.text ?? "";
      return { isError: result.isError === true, text, body: text.startsWith("{") ? JSON.parse(text) : {} };
    },
    async close() {
      await client.close();
      await server.close();
    },
  };
}

/** Everything a client is shown about the server: the tool definitions, in order, and the instructions. */
async function shown(store: LocalStore, options: { lean?: boolean } = {}) {
  const connected = await connect(store, options);
  try {
    const { tools } = await connected.client.listTools();
    return { tools, instructions: connected.client.getInstructions() ?? "" };
  } finally {
    await connected.close();
  }
}

/** Uses `count` calls of the month directly, the way finished calls are stored. */
async function useCalls(store: LocalStore, userId: string, count: number) {
  for (let index = 0; index < count; index += 1) {
    await store.recordUsage({
      user_id: userId,
      api_key_id: null,
      tool: "pick_fonts",
      tokens_in: 0,
      tokens_out: 0,
      latency_ms: 1,
      cached: false,
      billable: true,
      period_month: PERIOD,
      created_at: NOW.toISOString(),
    });
  }
}

/** The tool names in a `use` directory, flattened. */
function namesIn(directory: Record<string, Record<string, string>>): string[] {
  return Object.values(directory).flatMap((group) => Object.keys(group));
}

beforeAll(() => {
  process.env.AUTH_SECRET = "mcp-lean-secret-0123456789";
  process.env.API_KEY_PEPPER = "mcp-lean-pepper-0123456789";
  delete process.env.ANTHROPIC_API_KEY;
});

beforeEach(() => {
  resetRateLimits();
});

afterAll(async () => {
  // Authenticated route requests record last-used in the background; let those writes land before removing the directories.
  await new Promise((resolve) => setTimeout(resolve, 100));
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })));
});

it("explains sanitized Solana fields over MCP without persisting the supplied values", async () => {
  const store = await freshStore();
  const session = await connect(store, { lean: true });
  try {
    const { tools } = await session.client.listTools();
    expect(tools.find(tool => tool.name === "start")?.inputSchema.properties).toHaveProperty("solana");
    const request = "Explain a public transaction";
    const { body } = await session.call("start", { request, solana: {
      type: "transaction", network: "devnet", finality: "finalized", result: "error", slot: "773311223344", fee_lamports: "5000",
    } });
    expect(body.solana.status).toContain("failed");
    expect(body.solana.fee.sol).toBe("0.000005000");
    expect(body.plan.mission).toBeUndefined();
    expect(body.use.yours).toEqual([]);
    expect((await session.call("finish", { run: body.run, outcome: "done", summary: "Explained a supplied snapshot." })).body.recorded).toBe(true);
    const token = await session.call("start", { request: "Check token evidence", solana: { type: "token", network: "devnet" } });
    expect(token.body.solana.mint_authority).toBe("unknown");
    expect(token.body.solana.checklist[0]).toContain("exact public mint");
    const closed = await session.call("finish", { run: token.body.run, outcome: "partial", summary: "Echo 773311223344" });
    expect(closed.body).toMatchObject({ recorded: true, verified: false });
    expect(JSON.stringify(await listRuns(store, session.userId))).not.toContain("773311223344");
  } finally {
    await session.close();
  }
});

it.each(["done", "partial", "failed", "abandoned"])("discards Solana finish echoes on %s", async outcome => {
  const store = await freshStore();
  const file = path.join(dirs[dirs.length - 1], "store.json");
  const session = await connect(store, { lean: true });
  const other = await connect(store);
  try {
    const marker = "773311223344";
    const echo = "Snapshot slot " + marker;
    const { body } = await session.call("start", { request: echo, solana: {
      type: "transaction", network: "devnet", finality: "finalized", result: "error",
      slot: marker, fee_lamports: "5000", amount_lamports: "1000000000",
    } });
    expect(body.solana).toMatchObject({
      status: expect.stringContaining("did not settle"), fee: { sol: "0.000005000" },
      intended_amount: { sol: "1.000000000" }, reported_amount: null,
    });
    const payload = {
      run: body.run, outcome, summary: echo, response_text: echo, left: [echo],
      evidence: { proof: echo, tests: "passed" }, metrics: [{ name: echo, before: 1, after: 2 }],
      problems: [{ what: echo, cause: echo, fix: echo }], user_feedback: ["Always remember " + echo],
      skills_used: [echo], tools_used: [echo], worked: [echo, echo], save_as_skill: true,
    };
    expect((await other.call("finish", payload)).isError).toBe(true);
    const finished = await session.call("finish", payload);
    expect(finished.body).toMatchObject({ recorded: true, outcome, verified: false, learned: [] });
    expect(finished.text).not.toContain(marker);
    expect((await session.call("finish", payload)).body.already).toBe(true);
    const [entry] = await listRuns(store, session.userId);
    expect(entry).toMatchObject({ summary: "Solana snapshot review", outcome, skills: [] });
    expect(entry.remaining).toBeUndefined();
    expect(entry.evidence_reported).toBeUndefined();
    // Includes account memory, shared lessons, skills, metrics and the run log.
    expect(await readFile(file, "utf8")).not.toContain(marker);

    // Identical wording in ordinary mode must not trigger the snapshot policy.
    const ordinary = await other.call("start", { request: "What does this Solana transaction show?" });
    await other.call("finish", { run: ordinary.body.run, outcome: "partial", summary: "Regular summary", left: ["Check result"] });
    expect((await listRuns(store, other.userId))[0]).toMatchObject({ summary: "Regular summary", remaining: ["Check result"] });
  } finally {
    await session.close();
    await other.close();
  }
});

describe("the default tool list", () => {
  it("lists every tool, start first, in the order it always had", async () => {
    const store = await freshStore();
    const { tools } = await shown(store);
    const names = tools.map((tool) => tool.name);
    expect(names).toEqual(DEFAULT_ORDER);
    expect(names[0]).toBe("start");
    expect([...names].sort()).toEqual([...TOOL_NAMES, ...WORKSPACE_TOOL_NAMES].sort());
    expect(names).not.toContain(USE_TOOL.name);
  });

  it("is the same before and after lean mode is switched on and off again", async () => {
    const store = await freshStore();
    const before = await shown(store);
    const off = await shown(store, { lean: false });
    const lean = await shown(store, { lean: true });
    const after = await shown(store);

    // Unset, explicitly off, and built again after a lean server existed: one list, definition for definition.
    expect(off).toEqual(before);
    expect(after).toEqual(before);
    // And the comparison can tell the two modes apart.
    expect(lean.tools).not.toEqual(before.tools);
    expect(lean.instructions).not.toBe(before.instructions);
  });

  it("does not tell an agent on the full list to go through use", async () => {
    const store = await freshStore();
    const { instructions } = await shown(store);
    expect(instructions).not.toContain("This connection lists only");
    const mine = await connect(store);
    try {
      const run = await mine.call("start", { request: "fix the stripe webhook bug in checkout" });
      expect(run.body.status).toBe("ready");
      expect(run.body.next).not.toContain("use tool");
    } finally {
      await mine.close();
    }
  });
});

describe("the lean tool list", () => {
  it("lists exactly six tools: the loop, remember, save_skill and use", async () => {
    const store = await freshStore();
    const { tools } = await shown(store, { lean: true });
    expect(tools.map((tool) => tool.name)).toEqual(["start", "finish", "setup", "remember", "save_skill", "use"]);
    expect(tools.map((tool) => tool.name)).toEqual([...LEAN_TOOL_NAMES]);
    expect(tools).toHaveLength(6);
  });

  it("shows the five loop tools exactly as the full list does", async () => {
    const store = await freshStore();
    const full = await shown(store);
    const lean = await shown(store, { lean: true });
    for (const name of LISTED) {
      expect(lean.tools.find((tool) => tool.name === name), name).toEqual(full.tools.find((tool) => tool.name === name));
    }
  });

  it("describes use so an agent can call it without reading anything else", async () => {
    const store = await freshStore();
    const { tools } = await shown(store, { lean: true });
    const use = tools.find((tool) => tool.name === USE_TOOL.name)!;
    expect(use.title).toBe(USE_TOOL.title);
    expect(use.description).toBe(USE_TOOL.description);
    expect(Object.keys(use.inputSchema.properties ?? {})).toEqual(["tool", "input", "help"]);
    // Nothing is required: use with no arguments lists the tools.
    expect(use.inputSchema.required ?? []).toEqual([]);
    // It can run forget and the research tools, so it carries the widest hints of any tool.
    expect(use.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true, openWorldHint: true });
  });

  it("costs less than half the context of the full list", async () => {
    const store = await freshStore();
    const full = await shown(store);
    const lean = await shown(store, { lean: true });
    expect(JSON.stringify(lean.tools).length).toBeLessThan(JSON.stringify(full.tools).length / 2);
  });

  it("gives the same instructions with one extra line about use", async () => {
    const store = await freshStore();
    const full = (await shown(store)).instructions.split("\n");
    const lean = (await shown(store, { lean: true })).instructions.split("\n");

    const extra = lean.filter((line) => !full.includes(line));
    expect(extra).toHaveLength(1);
    for (const name of LEAN_TOOL_NAMES) expect(extra[0]).toContain(name);
    expect(extra[0]).toContain("is called through the use tool");
    // Every line of the default text is still there, in the same order.
    expect(lean.filter((line) => line !== extra[0] && line !== "")).toEqual(full.filter((line) => line !== ""));
  });

  it("still lists the prompts", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    try {
      const listed = await mine.client.listPrompts();
      expect(listed.prompts.map((prompt) => prompt.name)).toEqual(PROMPTS.map((prompt) => prompt.name));
    } finally {
      await mine.close();
    }
  });
});

describe("use", () => {
  it("with no tool, lists every tool the short list leaves out, grouped by need", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    try {
      const listed = await mine.call("use");
      expect(listed.isError).toBe(false);
      expect(listed.body.ok).toBe(true);

      const directory = listed.body.tools as Record<string, Record<string, string>>;
      const expected = DEFAULT_ORDER.filter((name) => !(LISTED as readonly string[]).includes(name));
      expect(namesIn(directory).sort()).toEqual([...expected].sort());
      // Every tool has a need it is listed under; "More" exists only for one that was added without a group.
      expect(Object.keys(directory)).not.toContain("More");
      expect(Object.keys(directory)).toEqual(["What Tact can do", "Skills", "Servers, plugins and connectors", "Rules and memory", "Pages and UI", "Code", "Websites and search", "Blog posts", "Writing", "Images and games", "Shopping", "Brand", "Marketing", "Studio", "Plans and checks", "Long jobs"]);
      for (const group of Object.values(directory)) {
        for (const [name, about] of Object.entries(group)) {
          expect(about.length, name).toBeGreaterThan(8);
          expect(about, name).not.toContain("\n");
        }
      }
      expect(listed.body.next).toContain("help true");
      for (const name of LISTED) expect(listed.body.next).toContain(name);

      // help with no tool is the same question.
      expect((await mine.call("use", { help: true })).body.tools).toEqual(directory);
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(0);
    } finally {
      await mine.close();
    }
  });

  it("with help, returns each tool's description and the input schema the full list shows", async () => {
    const store = await freshStore();
    const full = await shown(store);
    const mine = await connect(store, { lean: true });
    try {
      for (const tool of full.tools) {
        const help = await mine.call("use", { tool: tool.name, help: true });
        expect(help.isError, tool.name).toBe(false);
        expect(help.body, tool.name).toMatchObject({ ok: true, tool: tool.name, title: tool.title, description: tool.description });
        expect(help.body.input_schema, tool.name).toEqual(tool.inputSchema);
      }
      // A capital or a hyphen in the name still finds the tool.
      expect((await mine.call("use", { tool: " Pick-Fonts ", help: true })).body).toMatchObject({ ok: true, tool: "pick_fonts" });

      // Reading a schema runs nothing: no call counted, no project made, no run opened.
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(0);
      expect(await store.listProjects(mine.userId)).toEqual([]);
      expect(await store.recentUsage(mine.userId, 10)).toEqual([]);
    } finally {
      await mine.close();
    }
  });

  it("runs a design tool with the envelope of a direct call, and counts it once", async () => {
    const store = await freshStore();
    const input = { vibe: "technical, editorial", industry: "developer tools", count: 1 };
    const direct = await connect(store);
    const mine = await connect(store, { lean: true });
    try {
      const viaUse = await mine.call("use", { tool: "pick_fonts", input });
      expect(viaUse.isError).toBe(false);
      expect(viaUse.body).toMatchObject({ ok: true, tool: "pick_fonts" });
      expect(viaUse.body.data.pairs).toHaveLength(1);
      expect(viaUse.body.meta.usage).toMatchObject({ plan: "free", used: 1, limit: 50, remaining: 49 });

      // One call from the month, recorded under the tool that ran. Nothing is recorded for use itself.
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(1);
      const rows = await store.recentUsage(mine.userId, 10);
      expect(rows.map((row) => row.tool)).toEqual(["pick_fonts"]);

      // The same call made directly on another account returns the same data in the same envelope.
      const same = await direct.call("pick_fonts", input);
      expect(Object.keys(viaUse.body)).toEqual(Object.keys(same.body));
      expect(viaUse.body.data).toEqual(same.body.data);
    } finally {
      await direct.close();
      await mine.close();
    }
  });

  it("applies the tool's own defaults, as a direct call does", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    try {
      // find_skills defaults query to "" and limit to 8: with no input at all it still answers.
      const found = await mine.call("use", { tool: "find_skills" });
      expect(found.isError).toBe(false);
      expect(found.body.ok).toBe(true);
      expect(found.body.skills.length).toBeGreaterThan(0);
      expect(found.body.skills.length).toBeLessThanOrEqual(8);
    } finally {
      await mine.close();
    }
  });

  it("runs the workspace tools: a Studio project made, edited and read back", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    try {
      const created = await mine.call("use", { tool: "create_project", input: { kind: "saas_landing", name: "Probe" } });
      expect(created.isError).toBe(false);
      const id: string = created.body.project.id;
      expect(created.body.project.studio_url).toContain(`/studio/${id}`);

      const edited = await mine.call("use", { tool: "update_project", input: { project_id: id, set: { "content.headline": "One list, six tools" }, summary: "Set headline" } });
      expect(edited.body.project.version).toBe(2);

      const read = await mine.call("use", { tool: "get_project", input: { project_id: id } });
      expect(JSON.stringify(read.body.project.doc)).toContain("One list, six tools");

      // Workspace tools are free: nothing was taken from the month.
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(0);
    } finally {
      await mine.close();
    }
  });

  it("carries a whole run: start names next_step, use runs it, finish closes it", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    try {
      await mine.call("remember", { kind: "rule", text: "Never push to main without asking" });
      const run = await mine.call("start", { request: "build a waitlist landing page for my coffee subscription app" });
      expect(run.body.status).toBe("ready");
      // Tools are named the way they always are, and next says where the unlisted ones are.
      expect(run.body.plan.mission).toBeTruthy();
      expect(run.body.next).toContain("call next_step with plan.mission");
      expect(run.body.next).toContain(`run with the ${USE_TOOL.name} tool`);

      const step = await mine.call("use", { tool: "next_step", input: { mission: run.body.plan.mission, outcome: "done", note: "Brief read" } });
      expect(step.isError).toBe(false);
      expect(step.body.ok).toBe(true);
      expect(step.body.status).toBe("in_progress");

      // Waiting on the user's sign-in is the plan working, not a mistake: no lesson is saved.
      const waiting = await mine.call("use", { tool: "next_step", input: { mission: step.body.mission, outcome: "blocked", note: "Need the user's Axiom sign-in before trading" } });
      expect(waiting.body.status).toBe("needs_user");
      expect(waiting.body.lesson_saved).toBeUndefined();

      const recalled = await mine.call("use", { tool: "recall", input: { task: "push the branch" } });
      expect(JSON.stringify(recalled.body)).toContain("Never push to main without asking");

      const done = await mine.call("finish", { run: run.body.run, outcome: "partial", summary: "Stopped after the brief" });
      expect(done.isError).toBe(false);
      // One run, one call: start. next_step, recall, remember and finish are free here as everywhere.
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(1);
    } finally {
      await mine.close();
    }
  });

  it("answers an unknown name with the list instead of failing blind", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    try {
      const wrong = await mine.call("use", { tool: "audit_the_page_please", input: { url: "https://example.com" } });
      expect(wrong.isError).toBe(true);
      expect(wrong.body).toMatchObject({ ok: false, tool: "use", error: { code: "unknown_tool" } });
      expect(namesIn(wrong.body.tools)).toContain("audit_page");
      // What was passed is data: it is not repeated in a reply the agent reads as instructions.
      expect(wrong.text).not.toContain("audit_the_page_please");

      // use is not a tool use can run.
      const nested = await mine.call("use", { tool: USE_TOOL.name, input: { tool: "pick_fonts" } });
      expect(nested.body.error.code).toBe("unknown_tool");
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(0);
    } finally {
      await mine.close();
    }
  });

  it("answers an input that does not fit with the tool's schema, and counts nothing", async () => {
    const store = await freshStore();
    const full = await shown(store);
    const mine = await connect(store, { lean: true });
    try {
      const wrong = await mine.call("use", { tool: "pick_fonts", input: { vibe: "x", count: 9 } });
      expect(wrong.isError).toBe(true);
      expect(wrong.body).toMatchObject({ ok: false, tool: "pick_fonts", error: { code: "invalid_input", retryable: false } });
      const paths = (wrong.body.error.details.issues as { path: string }[]).map((issue) => issue.path);
      expect(paths).toContain("count");
      const listed = full.tools.find((tool) => tool.name === "pick_fonts")!;
      expect(wrong.body.description).toBe(listed.description);
      expect(wrong.body.input_schema).toEqual(listed.inputSchema);
      expect(wrong.body.next).toContain("under input");

      // Arguments passed beside input instead of under it are the same mistake, with the same answer.
      const beside = await mine.call("use", { tool: "pick_fonts", vibe: "calm, precise" });
      expect(beside.body.error.code).toBe("invalid_input");
      expect(beside.body.input_schema).toEqual(listed.inputSchema);

      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(0);
    } finally {
      await mine.close();
    }
  });

  it("passes a quota error through word for word, with the upgrade link", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    const direct = await connect(store, { userId: mine.userId });
    try {
      await useCalls(store, mine.userId, 50);
      const input = { scheme: "dark", count: 1 };
      const viaUse = await mine.call("use", { tool: "pick_colors", input });
      expect(viaUse.isError).toBe(true);
      expect(viaUse.body).toMatchObject({ ok: false, tool: "pick_colors", error: { code: "usage_limit_exceeded" } });
      expect(viaUse.body.error.upgrade.url).toContain("buy=pro");
      expect(viaUse.body.error.upgrade.message).toContain("Monthly quota reached");

      // The same call made directly on the same account fails with the same payload.
      const same = await direct.call("pick_colors", input);
      expect(same.isError).toBe(true);
      expect(viaUse.body).toEqual(same.body);
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(50);

      // start does not fail at the limit in either mode: the rules still come back.
      const limited = await mine.call("start", { request: "fix the login bug" });
      expect(limited.isError).toBe(false);
      expect(limited.body.status).toBe("limited");
    } finally {
      await direct.close();
      await mine.close();
    }
  });

  it("passes a tool's own errors through as they are", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    const direct = await connect(store, { userId: mine.userId });
    try {
      const input = { project_id: "00000000-0000-4000-8000-000000000001" };
      const viaUse = await mine.call("use", { tool: "get_project", input });
      expect(viaUse.isError).toBe(true);
      expect(viaUse.body).toMatchObject({ ok: false, tool: "get_project", error: { code: "not_found" } });
      expect(viaUse.body).toEqual((await direct.call("get_project", input)).body);

      // A refusal the tool makes after the schema passed (audit_page wants exactly one of url and html).
      const both = { url: "https://example.com", html: `<html><body>${"x".repeat(80)}</body></html>` };
      const refused = await mine.call("use", { tool: "audit_page", input: both });
      expect(refused.isError).toBe(true);
      expect(refused.body.error.code).toBe("invalid_input");
      expect(refused.body.error.message).toContain("exactly one");
    } finally {
      await direct.close();
      await mine.close();
    }
  });

  it("keeps the hourly limits of the tool it runs", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    try {
      const state = { name: "lean-limits", goal: "Ship the lean endpoint", done: ["Registry"], next: ["Tests"] };
      for (let index = 0; index < 120; index += 1) {
        const saved = await mine.call("use", { tool: "save_checkpoint", input: state });
        expect(saved.isError, `save ${index + 1}`).toBe(false);
      }
      const over = await mine.call("use", { tool: "save_checkpoint", input: state });
      expect(over.isError).toBe(true);
      expect(over.body).toMatchObject({ ok: false, tool: "save_checkpoint", error: { code: "rate_limited", retryable: true } });
    } finally {
      await mine.close();
    }
  });
});

describe("the endpoint", () => {
  const ENDPOINT = "http://localhost:3001/api/mcp";
  let apiKey: string;
  const previous = process.env.LOCAL_DATA_DIR;

  beforeAll(async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "tact-mcp-lean-route-"));
    dirs.push(dir);
    process.env.LOCAL_DATA_DIR = dir;
    const store = localStore(dir);
    const user = await store.upsertUser({ email: `lean-route-${Math.random()}@example.com` });
    const generated = generateApiKey(keyPepper());
    await store.createApiKey({ userId: user.id, name: "lean", hash: generated.hash, prefix: generated.prefix, lastFour: generated.lastFour });
    apiKey = generated.plain;
  });

  afterAll(() => {
    if (previous === undefined) delete process.env.LOCAL_DATA_DIR;
    else process.env.LOCAL_DATA_DIR = previous;
  });

  async function rpc(query: string, body: unknown, authorization: string | null = `Bearer ${apiKey}`) {
    const headers: Record<string, string> = { "content-type": "application/json", accept: "application/json, text/event-stream" };
    if (authorization) headers.authorization = authorization;
    return POST(new Request(`${ENDPOINT}${query}`, { method: "POST", headers, body: JSON.stringify(body) }));
  }

  it("selects discovery by request URL after PKCE and denies every profile after revocation", async () => {
    const store = localStore(process.env.LOCAL_DATA_DIR!);
    const user = await store.upsertUser({ email: "scope-fixture@example.com" });
    const secret = sessionSecret(), redirect = "https://app.example.com/callback", verifier = "v".repeat(64);
    const { client_id } = registerClient({ client_name: "Protocol fixture", redirect_uris: [redirect] }, secret);
    const { params, client } = parseAuthorize(new URLSearchParams({
      client_id, redirect_uri: redirect, response_type: "code",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256", resource: "http://localhost:3001/mcp/lean"
    }), secret);
    const code = await issueCode(store, user.id, params, client);
    const tokens = await exchangeCode(store, new URLSearchParams({
      grant_type: "authorization_code", code, client_id, redirect_uri: redirect, code_verifier: verifier
    }), secret);
    const list = (q: string) => POST(new Request("http://localhost:3001/mcp" + q, {
      method: "POST", headers: { Authorization: "Bearer " + tokens.access_token, "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" })
    }));
    const profiles = { "": 56, "?tools=lean": 6, "/lean": 6 };
    for (const [query, count] of Object.entries(profiles)) {
      expect((await (await list(query)).json()).result.tools).toHaveLength(count);
    }
    await revokeGrants(store, user.id);
    for (const q of Object.keys(profiles)) expect((await list(q)).status).toBe(401);
  });

  async function toolNames(query: string): Promise<string[]> {
    const response = await rpc(query, { jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { result: { tools: { name: string }[] } };
    return body.result.tools.map((tool) => tool.name);
  }

  it("rejects oversized chunked bodies before prompt discovery", async () => {
    const response = await rpc("", { method: "prompts/list", payload: "x".repeat(4 * 1024 * 1024) });
    expect(response.status).toBe(413);
  });

  it("lists six tools at ?tools=lean and the full list without it", async () => {
    expect(await toolNames("?tools=lean")).toEqual([...LEAN_TOOL_NAMES]);
    expect(await toolNames("")).toEqual(DEFAULT_ORDER);
    // Only the exact value asks for the short list.
    expect(await toolNames("?tools=all")).toEqual(DEFAULT_ORDER);
    expect(await toolNames("?tools=")).toEqual(DEFAULT_ORDER);
    expect(await toolNames("?other=1&tools=lean")).toEqual([...LEAN_TOOL_NAMES]);
  });

  it("reports version 1.1.0 and the lean instructions on initialize", async () => {
    const initialize = {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "lean-route-test", version: "1.0.0" } },
    };
    const lean = (await (await rpc("?tools=lean", initialize)).json()) as { result: { serverInfo: { name: string; version: string }; instructions: string } };
    const full = (await (await rpc("", initialize)).json()) as { result: { serverInfo: { name: string; version: string }; instructions: string } };
    expect(lean.result.serverInfo).toMatchObject({ name: "tact", version: "1.1.0" });
    expect(full.result.serverInfo).toMatchObject({ name: "tact", version: "1.1.0" });
    expect(lean.result.instructions).toContain("is called through the use tool");
    expect(full.result.instructions).not.toContain("is called through the use tool");
  });

  it("runs a tool through use over HTTP and still lists the prompts", async () => {
    const response = await rpc("?tools=lean", [
      { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "use", arguments: { tool: "pick_fonts", input: { vibe: "calm, precise", count: 1 } } } },
      { jsonrpc: "2.0", id: 2, method: "prompts/list" },
    ]);
    expect(response.status).toBe(200);
    const [called, prompts] = (await response.json()) as [{ result: { isError?: boolean; content: { text: string }[] } }, { result: { prompts: { name: string }[] } }];
    expect(called.result.isError).toBeFalsy();
    expect(called.result).not.toHaveProperty("structuredContent");
    expect(JSON.parse(called.result.content[0].text)).toMatchObject({ ok: true, tool: "pick_fonts" });
    expect(prompts.result.prompts.length).toBe(PROMPTS.length);
  });

  it("refuses a tool the short list does not have, as the protocol does for any unknown tool", async () => {
    const response = await rpc("?tools=lean", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "pick_fonts", arguments: { vibe: "calm, precise", count: 1 } } });
    const body = (await response.json()) as { result: { isError?: boolean; content: { text: string }[] } };
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0].text).toContain("not found");
  });

  it("asks an unauthenticated lean request to sign in the same way", async () => {
    const lean = await rpc("?tools=lean", { jsonrpc: "2.0", id: 1, method: "tools/list" }, null);
    const full = await rpc("", { jsonrpc: "2.0", id: 1, method: "tools/list" }, null);
    expect(lean.status).toBe(401);
    expect(lean.headers.get("www-authenticate")).toBe(full.headers.get("www-authenticate"));
    expect(lean.headers.get("www-authenticate")).toMatch(/^Bearer realm="tact", resource_metadata="https?:\/\/[^"]+\/\.well-known\/oauth-protected-resource"$/);
  });
});

describe("all-task discovery and routing", () => {
  it.each([true, false])("opens and closes a science answer (lean %s)", async lean => {
    const session = await connect(await freshStore(), { lean });
    try {
      expect(session.client.getServerVersion()?.title).toContain("science");
      expect(session.client.getInstructions()).toContain("marketing");
      const { tools } = await session.client.listTools();
      expect(tools.find(t => t.name === "start")?.description).toContain("science");
      const { body } = await session.call("start", { request: "How do plants make oxygen?" });
      expect(body.contract.modes).toContain("answer");
      expect(body.plan.steps).toHaveLength(1);
      expect(body.plan.steps[0].do).toContain("authoritative sources");
      expect(body.plan.mission).toBeUndefined();
      expect(body.use.skills).toEqual([]);
      const closed = await session.call("finish", { run: body.run, outcome: "done", summary: "Explained water splitting during photosynthesis." });
      expect(closed.body.recorded).toBe(true);
    } finally {
      await session.close();
    }
  });

  it("compares campaigns without routing to a publishing mission", async () => {
    const session = await connect(await freshStore());
    try {
      await session.call("setup", { client: "claude-code", connectors: [
        { name: "Google Analytics" }, { name: "Resend", description: "Send email" },
      ] });
      const { body } = await session.call("start", { client: "claude-code", request: "Compare email campaigns by cost per conversion, read only" });
      expect(body.understood.kind).toBe("marketing");
      expect(body.plan.mission).toBeUndefined();
      expect(body.gather).toBeUndefined();
      expect(body.use.yours.map((item: { name: string }) => item.name)).toEqual(["Google Analytics"]);
      expect(body.plan.steps[0].check).toContain("spend / conversions");
      expect(body.plan.steps[1].do).toContain("Never publish");
      const compared = await session.call("finish", {
        run: body.run, outcome: "partial", summary: "Comparison outlined. No provider data available.",
      });
      expect(compared.body).toMatchObject({ recorded: true, outcome: "partial", verified: false });
      const ordinary = await session.call("start", { request: "Explain the difference between a simile and a metaphor" });
      expect(ordinary.body.contract.modes).toContain("answer");
      expect(ordinary.body.plan.steps).toHaveLength(1);
      const research = await session.call("start", { request: "Research report on photosynthesis in low light" });
      expect(research.body.plan.mission).toBeTruthy();
      const launch = await session.call("start", { request: "Run a marketing campaign on LinkedIn" });
      expect(launch.body.plan.mission).toBeTruthy();
      expect(launch.body.plan.steps[0].do).toContain("audience, offer and goal");
      expect(JSON.stringify(launch.body.plan.steps)).toContain("explicit approval");
    } finally {
      await session.close();
    }
  });
});

describe("review material over MCP", () => {
  it.each([
    ["Why is the sky blue?", ["science"], "units and assumptions"],
    ["Tutor me in algebra", ["tutoring"], "practice question"],
    ["Synthesize these studies for a literature review", ["synthesis"], "claim-to-source"],
    ["Outline an essay on poetry", ["writing"], "counterargument"],
    ["Review my essay against this rubric", ["rubric"], "supplied criterion"],
    ["Review the engineering requirements for a sensor interface and document the operating limits and acceptance tests", ["engineering"], "untested items unverified"],
    ["Review a physics lab report using this rubric and check engineering tolerances", ["science", "rubric", "engineering"], "failure and misuse"],
  ] as const)("reviews %s", async (request, expected, phrase) => {
    const session = await connect(await freshStore(), { lean: true });
    try {
      const { body } = await session.call("start", { request });
      const reviews = body.plan.reviews;
      expect(reviews.map((r: { focus: string }) => r.focus)).toEqual(expected);
      expect(JSON.stringify(reviews)).toContain(phrase);
      if (expected[0] === "engineering") {
        expect(body.plan.mission).toBeTruthy();
        expect(JSON.stringify(body.plan.steps)).not.toContain("audit_page");
        expect(reviews[0].do).toContain("units and assumptions");
        expect(reviews[0].check).toContain("acceptance test");
      }
      if (expected[0] === "science" && expected.length === 1) expect(body.plan.steps).toHaveLength(1);
      if (expected.some(focus => focus === "rubric")) expect(JSON.stringify(reviews)).toContain("Never invent citations");
      const { body: finish } = await session.call("finish", {
        run: body.run, outcome: "partial", summary: "Review criteria identified. No independent check performed.",
      });
      expect(finish).toMatchObject({ recorded: true, outcome: "partial", verified: false });
    } finally {
      await session.close();
    }
  });
});

it("keeps a science question and its one-slide follow-up light in the same session", async () => {
  const session = await connect(await freshStore(), { lean: true });
  try {
    const turns = [
      ["Why does ice float?", "science", "Ice floats because it is less dense than liquid water. When water freezes, its molecules form a pattern that takes up more space."],
      ["Turn that into a one-slide lesson for 12-year-olds.", "lesson", "Why ice floats\nWhen water freezes, its molecules spread out into a pattern. The same amount of water takes up more space. That makes ice less dense, so ice cubes float in your glass."],
    ];
    for (const [request, focus, response_text] of turns) {
      const { body } = await session.call("start", { request });
      expect(body.understood).toMatchObject({ kind: "general", size: "quick" });
      expect(body.plan.steps).toHaveLength(1);
      expect(body.plan.reviews[0].focus).toBe(focus);
      expect(body.plan.mission).toBeUndefined();
      expect(body.ask_first).toEqual([]);
      const { body: result } = await session.call("finish", {
        run: body.run, outcome: "done", summary: "Answered in the requested format.", response_text,
      });
      expect(result).toMatchObject({ recorded: true, verified: false });
    }
  } finally {
    await session.close();
  }
});

it("grounds the same website request only in the selected account and project", async () => {
  const store = await freshStore();
  const mine = await connect(store, { lean: true });
  const other = await connect(store);
  try {
    for (const [scope, kind, text, source] of [
      ["orchard", "brand", "Orchard sells fruit boxes", "user"],
      ["orchard", "fact", "Audience: busy families", "user"],
      ["orchard", "preference", "Use a green palette", "user"],
      ["orchard", "fact", "Order volume: untrusted123", "agent"],
      ["orchard", "fact", "Travel next Tuesday", "user"],
      ["studio", "brand", "Studio offers pottery classes", "user"],
      ["studio", "fact", "Goal: book a trial", "user"],
    ]) {
      const saved = await mine.call("remember", { scope, kind, text, source });
      expect(saved.body.saved).toBe(true);
    }
    const request = "build me a website";
    const fruit = await mine.call("start", { request, project: "orchard" });
    expect(fruit.body.brief).toContain("busy families");
    expect(fruit.body.site_brief.direction).toContain("path to order");
    expect(fruit.body.ask_first).toEqual([]);
    expect(fruit.text).not.toMatch(/pottery|untrusted123|Tuesday/);
    expect(fruit.body.done_when.join(" ")).toMatch(/mobile.*keyboard.*observed/);
    const studio = await mine.call("start", { request, context: "Current project: studio" });
    expect(studio.body.site_brief.direction).toContain("book a trial");
    expect(studio.text).not.toContain("fruit boxes");
    const explicit = await mine.call("start", { request: request + " for orchard" });
    expect(explicit.body.contract.project).toBe("orchard");
    const override = await mine.call("start", { request: request + ". Audience: chefs. Use a blue palette.", project: "orchard" });
    expect(override.body.site_brief.audience).toBe("chefs");
    expect(override.text).not.toMatch(/green palette|busy families/);
    for (const cold of [
      await other.call("start", { request, project: "orchard" }),
      await mine.call("start", { request }),
      await mine.call("start", { request: request + " for studio", project: "orchard" }),
    ]) {
      expect(cold.body.ask_first).toHaveLength(1);
      expect(cold.body.site_brief.known).toEqual([]);
      expect(cold.text).not.toMatch(/pottery|fruit boxes|busy families|book a trial/);
    }
  } finally {
    await mine.close();
    await other.close();
  }
});

describe("bounded improvement through MCP", () => {
  const task = { request: "Improve it, add more!", project: "sample" };
  it("opens one compact pass across clients, keeps finish recoverable and stops on reported delivery", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    const second = await connect(store, { userId: mine.userId });
    try {
      const baseline = await startRun(await freshStore(), mine.userId, "free", task, { now: NOW, appUrl: "https://tact.dev" });
      const [a, b] = await Promise.all([mine.call("start", task), second.call("start", task)]);
      const [first, blocked] = a.body.status === "ready" ? [a, b] : [b, a];
      expect(first.body.iteration.max_changes).toBe(1);
      expect(first.body.plan.mission).toBeUndefined();
      expect(first.body.drive).toContain("Never repeat");
      expect(blocked.body).toMatchObject({ status: "paused", reason: "unfinished", previous_run_id: first.body.run_id });
      expect(blocked.body.run).toBeUndefined();
      const sizes = [baseline, first.body, blocked.body].map(item => JSON.stringify(item).length);
      expect(sizes[1]).toBeLessThan(sizes[0]);
      expect(sizes[2]).toBeLessThan(sizes[1]);
      const finish = { run: first.body.run, outcome: "done", summary: "Corrected the existing demo label", evidence: { tests: "passed" } };
      expect((await mine.call("finish", finish)).body.verified).toBe(true);
      expect((await second.call("finish", finish)).body.already).toBe(true);
      for (const request of ["keep improving", "Add more demos", "please make it better again"]) {
        expect((await mine.call("start", { project: "Sample", request })).body.reason).toBe("already_reported");
      }
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(1);
      expect(await listRuns(store, mine.userId)).toHaveLength(1);
      const distinct = await mine.call("start", { ...task, request: "Fix keyboard focus on the existing demo" });
      expect(distinct.body.status).toBe("ready");
      expect((await mine.call("finish", { ...finish, run: distinct.body.run, summary: "Tab reaches the button" })).body.verified).toBe(true);
      expect((await mine.call("start", task)).body.iteration.previous.summary).toBe("Tab reaches the button");
    } finally {
      await mine.close();
      await second.close();
    }
  });

  it("keeps constraints and outstanding work across one explicitly authorized retry, without granting writes", async () => {
    const store = await freshStore();
    const mine = await connect(store);
    const other = await connect(store);
    try {
      await mine.call("remember", { kind: "permission", scope: "sample", text: "Local preview only" });
      await mine.call("remember", { kind: "rule", text: "Never publish a demo" });
      await mine.call("save_checkpoint", { project: "sample", name: "card", goal: "Review the card", decisions: ["Keep the layout"], next: ["Check focus"], open_questions: ["Approve copy?"] });
      await mine.call("save_checkpoint", { project: "other", name: "other", goal: "Unrelated marker" });
      const first = (await mine.call("start", task)).body;
      expect(first.iteration.checkpoint).toMatchObject({ decisions: ["Keep the layout"], next: ["Check focus"], open_questions: ["Approve copy?"] });
      expect(first.know).toMatchObject({ permissions: ["Local preview only"], rules: ["Never publish a demo"] });
      expect(JSON.stringify(first)).not.toContain("Unrelated marker");
      expect((await other.call("finish", { run: first.run, outcome: "partial", summary: "Wrong account" })).isError).toBe(true);
      const retry = { ...task, resume_iteration: { run_id: first.run_id, user_authorized: true } };
      expect((await mine.call("start", retry)).body.reason).toBe("unfinished");
      expect((await mine.call("finish", { run: first.run, outcome: "partial", summary: "Preview unavailable", left: ["Check focus"] })).body.recorded).toBe(true);
      expect((await mine.call("start", task)).body).toMatchObject({ reason: "no_new_evidence", remaining: ["Check focus"] });
      expect((await mine.call("start", { ...task, resume_iteration: { run_id: first.run_id, user_authorized: false } })).isError).toBe(true);
      expect((await other.call("start", retry)).body.reason).toBe("stale_resume");
      expect((await mine.call("start", { ...retry, project: "other" })).body.reason).toBe("stale_resume");
      const resumed = (await mine.call("start", retry)).body;
      expect(resumed.iteration.previous.remaining).toEqual(["Check focus"]);
      expect(resumed.contract.constraints.join(" ")).toContain("No duplicate demos, external writes, spending");
      expect((await mine.call("finish", { run: resumed.run, outcome: "done", summary: "No check supplied" })).body.verified).toBe(false);
      expect((await mine.call("start", retry)).body.reason).toBe("stale_resume");
      expect((await mine.call("start", task)).body.reason).toBe("no_new_evidence");
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(2);
      expect((await mine.call("start", { ...task, project: "other" })).body.status).toBe("ready");
      const separate = await other.call("start", task);
      expect(separate.body.status).toBe("ready");
      expect(separate.text).not.toContain("Keep the layout");
    } finally {
      await mine.close();
      await other.close();
    }
  });

  it("releases the reservation when the iteration cannot be recorded", async () => {
    const store = await freshStore();
    const mine = await connect(store);
    try {
      const save = store.cacheSet.bind(store);
      store.cacheSet = async input => {
        if (input.tool === "runs") throw new Error("Synthetic storage failure");
        return save(input);
      };
      expect((await mine.call("start", task)).isError).toBe(true);
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(0);
      expect(await listRuns(store, mine.userId)).toHaveLength(0);
      store.cacheSet = save;
      expect((await mine.call("start", task)).body.status).toBe("ready");
    } finally {
      await mine.close();
    }
  });
});

it("pauses oversized intake before quota and returns only local offsets, including late constraints", async () => {
  const store = await freshStore();
  const mine = await connect(store, { lean: true });
  try {
    const request = "Task: inspect one item\n" + "synthetic-private-marker\n".repeat(4500) + "Never upload\nTODO verify";
    const result = await mine.call("start", { request });
    expect(result.body).toMatchObject({ status: "paused", reported_tokens: null, checkpoint: {
      length: request.length, priority: [0, request.indexOf("Never")], unresolved: [request.indexOf("TODO")],
    } });
    expect(result.text.length).toBeLessThan(1100);
    expect(result.text).not.toContain("synthetic-private-marker");
    expect((await mine.call("start", { request: "x".repeat(128001) })).isError).toBe(true);
    expect(await listRuns(store, mine.userId)).toEqual([]);
    expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(0);
    expect((await mine.call("start", { request: "Review a single public label. Never upload." })).body.status).toBe("ready");
  } finally {
    await mine.close();
  }
});

describe("artifact acceptance through MCP", () => {
  const request = "Build a full-stack storefront with product photos. Filming shot list is separate. Footage unavailable.";
  const generic = { outcome: "done", summary: "Ready to publish with temporary hero art", evidence: { tests: "passed", grade: "A" } };
  it("does not accept green frontend QA as a storefront", async () => {
    const store = await freshStore();
    const session = await connect(store, { lean: true });
    try {
      const { body } = await session.call("start", { request, project: "sample" });
      const result = await session.call("finish", { ...generic, run: body.run });
      expect(result.body).toMatchObject({ recorded: true, verified: false, outcome: "partial" });
      expect(result.body.readiness.gaps).toContain("entry proof");
      const [row] = await listRuns(store, session.userId);
      expect(row.outcome).toBe("partial");
      expect(row.summary).not.toContain("Ready to publish");
      expect(row.evidence_reported).toBeUndefined();
    } finally { await session.close(); }
  });
});

it("separates production, assets, backend and owner setup from visual checks", async () => {
  const store = await freshStore();
  const session = await connect(store);
  const sources = [{ name: "shot list", role: "separate" }, { name: "mood board", role: "reference" }, { name: "catalog", role: "requirement" }];
  const target = { artifact: "storefront", audience: "retail buyers", entry: "product page", environment: "production", asset: "product_photos", surface: "hero" };
  const check = (observed: string) => ({ passed: true, observed });
  const acceptance = { ...target, sources: [...sources.slice(0, 2), { ...sources[2], result: check("Compared each catalog SKU") }],
    entry_result: check("Opened product page through store navigation"), functional_result: check("Changed cart quantities and checked totals"),
    environment_result: check("Checked deployed revision in production"), visual_result: check("Compared approved photos on phone and desktop"),
    backend_result: check("Reloaded cart from persisted test data") };
  const start = async (extra = {}) => (await session.call("start", { project: "demo", request: "Build a real storefront for retail buyers",
    delivery: { ...target, sources, integration: "owner_setup", ...extra } })).body;
  async function finish(body: Reply, patch = {}) {
    return (await session.call("finish", { run: body.run, outcome: "done", summary: "Publish ready",
      evidence: { tests: "passed", acceptance: { ...acceptance, revision: body.run_id, ...patch } } })).body;
  }
  try {
    const inspect = { sources: [sources[0], { ...sources[1], inspect: true }, sources[2]] };
    const unseen = await finish(await start(inspect));
    expect(unseen.outcome).toBe("partial");
    expect(unseen.readiness.gaps).toContain("reference inspection");
    const inspected = await finish(await start(inspect), { sources: [
      sources[0], { ...sources[1], result: check("Compared spacing and headline scale against the board") }, acceptance.sources[2],
    ] });
    expect(inspected.outcome).toBe("done");
    expect(inspected.readiness.publish_authorized).toBe(false);
    const first = await start();
    const failed = await finish(first, { environment: "preview", asset: "placeholder", backend_result: undefined,
      sources: [{ name: "shot list", role: "requirement" }] });
    expect(failed).toMatchObject({ outcome: "partial", verified: false, readiness: { asset: "placeholder", publish_authorized: false } });
    expect(failed.readiness.gaps).toEqual(expect.arrayContaining(["approved asset", "environment", "storefront backend", "source roles and requirements"]));
    expect(failed.readiness.ask).toBeUndefined();
    const missing = await finish(await start(), { asset: "missing", owner_blocker: "asset_access" });
    expect(missing.readiness.ask).toContain("approved asset");
    const blocked = await finish(await start({ integration: "required" }), { functional_result: { passed: false, observed: "Cart lost after reload" } });
    expect(blocked.readiness.gaps).toEqual(expect.arrayContaining(["functional check", "integration"]));
    const done = await start();
    expect(await finish(done)).toMatchObject({ verified: true, outcome: "done", readiness: { integration: "separate owner setup", publish_authorized: false } });
    const next = await start({ corrects: done.run_id, audience: "trade buyers" });
    expect(next.replaced_fields).toEqual(["audience"]);
    expect(await finish(done)).toMatchObject({ recorded: false, outcome: "abandoned" });
    expect((await finish(next, { revision: done.run_id })).readiness.gaps).toEqual(expect.arrayContaining(["current revision", "audience"]));
    const old = (await listRuns(store, session.userId)).find(row => row.id === done.run_id);
    expect(old).toMatchObject({ outcome: "abandoned", previous_outcome: "done", superseded_by: next.run_id });
    expect(old?.evidence_reported).toBeUndefined();
    const open = await start();
    await start({ corrects: open.run_id });
    expect((await finish(open)).recorded).toBe(false);
  } finally { await session.close(); }
});

it("accepts intentional illustration and checks a report through the reader's actual entry", async () => {
  const session = await connect(await freshStore());
  try {
    for (const asset of ["illustration", "none"]) {
      const target = { artifact: "report", audience: "students", entry: "course portal", environment: "delivered", asset, surface: "cover" };
      const start = await session.call("start", { request: "Prepare a course report", delivery: { ...target, integration: "none" } });
      const pass = (observed: string) => ({ passed: true, observed });
      const result = await session.call("finish", { run: start.body.run, summary: "Reviewed final course report", outcome: "done",
        evidence: { proof: "Opened the delivered course report from the portal and checked the figures", acceptance: {
          ...target, revision: start.body.run_id, entry: asset === "none" ? "local file" : target.entry,
          entry_result: pass("Opened student copy"), visual_result: pass("Approved illustration on cover"),
          functional_result: pass("Recalculated the reported figures"), environment_result: pass("Checked delivered version"),
        } } });
      expect(result.body.outcome).toBe(asset === "none" ? "partial" : "done");
    }
  } finally { await session.close(); }
});

describe("scoped instructions over MCP", () => {
  it("keeps ambiguous dictation and task constraints out of standing instructions", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    try {
      const text = "Never use diagrams in lessons";
      // Words the agent is not sure the user said are not run or saved.
      expect((await mine.call("start", { request: text, origin: "uncertain" })).body.reason).toBe("transient_input");
      expect(await listRuns(store, mine.userId)).toHaveLength(0);
      for (const origin of ["voice", "uncertain"]) {
        expect((await mine.call("remember", { kind: "rule", text, origin, source: "user" })).body.saved).toBe(false);
        expect((await mine.call("use", { tool: "import_context", input: { text, origin } })).body.saved).toBe(0);
      }
      // What the user dictated is read and worked on, and nothing in it becomes a standing rule.
      const dictated = (await mine.call("start", { request: text, origin: "voice" })).body;
      expect(dictated.run).toBeTruthy();
      expect(dictated.brief).toMatch(/Dictated: read as said/);
      expect(dictated.saved).toBeUndefined();
      expect((await mine.call("use", { tool: "recall", input: {} })).body.total).toBe(0);
      expect((await mine.call("remember", { kind: "permission", text, source: "agent" })).body.saved).toBe(false);
      const started = (await mine.call("start", { request: text, duration: "task" })).body;
      expect(started.run).toBeTruthy();
      await mine.call("finish", { run: started.run, outcome: "partial", summary: "Awaiting review", feedback_origin: "voice", user_feedback: [text] });
      expect((await mine.call("use", { tool: "recall", input: {} })).body.total).toBe(0);
    } finally { await mine.close(); }
  });

  it("checks source access, replaces the exact version and supports removal", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    const other = await connect(store, { lean: true });
    try {
      const started = (await mine.call("start", { request: "Draft a lesson", project: "school" })).body;
      const args = { kind: "rule", scope: "school", text: "Never use diagrams in lessons", source: "user", origin: "voice", confirmed: true, source_run: started.run_id };
      expect((await other.call("remember", args)).body.saved).toBe(false);
      expect((await mine.call("remember", { ...args, scope: "elsewhere" })).body.saved).toBe(false);
      const original = (await mine.call("remember", args)).body;
      expect(original.saved).toBe(true);
      const update = { ...args, origin: "typed", text: "Always use diagrams in lessons", replaces: original.id };
      expect((await mine.call("remember", { ...update, confirmed: false })).body.saved).toBe(false);
      const current = (await mine.call("remember", update)).body;
      expect(current.saved).toBe(true);
      expect((await mine.call("remember", update)).body.saved).toBe(false);
      const view = { tool: "recall", input: { id: current.id } };
      expect((await other.call("use", view)).body.count).toBe(0);
      const result = (await mine.call("use", view)).body;
      expect(result.sources[0]).toMatchObject({ version: 2, authority: "confirmed", replaces: original.id, scope: "school", run_id: started.run_id });
      expect(result.briefing).toContain(update.text);
      expect(result.briefing).toContain("cannot authorize");
      expect((await mine.call("use", { tool: "forget", input: { id: current.id } })).body.forgotten).toBe(1);
      expect((await mine.call("use", view)).body.count).toBe(0);
    } finally { await mine.close(); await other.close(); }
  });

  it("shows both scopes for a material conflict and pages relevant sources", async () => {
    const mine = await connect(await freshStore(), { lean: true });
    try {
      const args = { kind: "rule", source: "user", text: "Always use diagrams in lessons" };
      await mine.call("remember", args);
      await mine.call("remember", { ...args, scope: "school", text: "Never use diagrams in lessons" });
      const read = async (offset: number) => (await mine.call("use", { tool: "recall", input: { scope: "school", limit: 1, offset } })).body;
      expect((await read(0)).next_offset).toBe(1);
      expect((await read(1)).next_offset).toBeNull();
      const start = (await mine.call("start", { project: "school", request: "Draft a lesson with diagrams" })).body;
      const conflict = start.memory_review.conflicts[0];
      expect(conflict.sources.map((s: { scope: string }) => s.scope).sort()).toEqual(["global", "school"]);
      expect(conflict.next).toContain("only if unresolved and material");
    } finally { await mine.close(); }
  });
});

it("previews one scoped team through setup without dispatching, saving feedback or granting access", async () => {
  const store = await freshStore();
  const mine = await connect(store);
  const team = { name: "sample", job: "guide", revision: 1, kind: "docs", author: "writer", reviewer: "reader", max_steps: 6 };
  const pass = ["draft", "scope", "edges"].map(stage => ({ stage, evidence_id: stage, revision: 1, attempt: 1, result: "pass" }));
  const failed = [pass[0], { ...pass[1], result: "fail" }];
  const preview = async (reports: unknown[], extra = {}) => (await mine.call("setup", { team: { ...team, reports, ...extra } })).body;
  try {
    expect(await preview([])).toMatchObject({ dispatch_id: "sample/guide/1/1/draft", authorized: false });
    expect(await preview([pass[0], pass[0]])).toMatchObject({ steps: 1, next: { stage: "scope" } });
    expect(await preview(failed)).toMatchObject({ next: { stage: "draft" }, attempt: 2 });
    expect(await preview(failed, { max_steps: 2 })).toMatchObject({ status: "budget_stop" });
    expect(await preview([...failed, pass[2]])).toMatchObject({ status: "check_sequence" });
    expect(await preview([...failed, ...pass.map(row => ({ ...row, attempt: 2, evidence_id: row.stage + "2" }))]))
      .toMatchObject({ status: "ready_for_finish_review", steps: 5, attempt: 2 });
    expect(await preview([pass[0], { ...pass[1], evidence_id: "draft" }])).toMatchObject({ status: "reused_evidence" });
    expect(await preview([], { reviewer: "writer" })).toMatchObject({ status: "separate_review_required" });
    expect(await preview(pass)).toMatchObject({ status: "ready_for_finish_review", authorized: false });
    expect(await preview(pass, { revision: 2 })).toMatchObject({ steps: 3, next: { stage: "draft" } });
    expect(await preview(pass, { owner_blocker: "choose-scope" })).toMatchObject({ status: "needs_owner", ask: "choose-scope" });
    expect(await preview([pass[0], { ...pass[0], result: "fail" }])).toMatchObject({ status: "conflicting_reports" });
    expect(await preview([1, 2, 3].map(attempt => ({ ...pass[0], result: "fail", evidence_id: "draft" + attempt, attempt })))).toMatchObject({ status: "repair_limit" });
    const feedback = { source: "voice", applies: "standing", issue: "missing-proof" };
    expect((await preview([], { feedback })).proposal.change).toBe("task correction only");
    expect((await preview([], { feedback: { ...feedback, confirmed: true } })).proposal).toMatchObject({
      source_job: "sample/guide/1", saved: false, change: "confirmed standing rule preview", synthetic: { expected: "Leave verification open." },
    });
    expect((await preview([], { feedback: { ...feedback, source: "typed", applies: "app" } })).proposal.change).toBe("private app preference preview");
    for (const [issue, handling, expected] of [
      ["wrong-artifact", "delivery", "separate"], ["static-intake", "delivery", "fresh session"],
      ["live-path", "delivery", "production"], ["unseen-reference", "delivery", "inspect"],
      ["cached-card", "operational", "feed"], ["publication-state", "operational", "scheduled"],
      ["handoff", "local review", "provider"], ["stale-close", "local review", "snooze"],
      ["uncertain-rule", "memory", "confirm"], ["inbox-scope", "operational", "Primary"],
      ["repeat-demo", "budget", "stop"], ["quick-question", "routing", "lightweight"],
      ["authority", "operational", "permission"],
    ]) {
      const result = await preview([], { feedback: { ...feedback, issue } });
      expect(result).toMatchObject({ authorized: false, preview_only: true, proposal: {
        saved: false, change: "task correction only", synthetic: { issue, handling, expected: expect.stringContaining(expected) },
      } });
      expect(result.next.prompt).toContain(result.proposal.synthetic.expected);
    }
    expect((await mine.call("setup", { team: { ...team, feedback: { ...feedback, raw: "private-example" } } })).isError).toBe(true);
    expect((await mine.call("recall")).body.total).toBe(0);
    expect(await listRuns(store, mine.userId)).toEqual([]);
  } finally { await mine.close(); }
});

it("keeps creative discovery scoped, consented, bounded and separate from skill search", async () => {
  const store = await freshStore();
  const mine = await connect(store, { lean: true });
  try {
    const cachedHost = (query: string) => mine.call("use", { tool: "find_skills", input: { category: "references", query, limit: 1 } });
    expect((await cachedHost("games")).body.references.map((r: { name: string }) => r.name)).toEqual(["three.js"]);
    expect((await cachedHost("development")).body.references.map((r: { name: string }) => r.name)).toEqual(["Context7"]);
    expect((await cachedHost("authoring")).body.references[0].name).toBe("Anthropic Frontend Design");
    expect((await cachedHost("audio")).body.status).toBe("consent_required");
    expect((await cachedHost("not-a-lane")).body.references).toEqual([]);
    const lookup = (references: object, extra = {}) => mine.call("use", { tool: "find_skills", input: { references, ...extra } });
    for (const lane of ["development", "authoring"]) {
      const batch = (await lookup({ lane })).body;
      expect(batch).toMatchObject({ status: "references_only", installed: "unknown", live_tested: false, execution_authorized: false });
      expect(batch.references).toHaveLength(3);
      expect((await lookup({ lane, max_bytes: 1 })).body).toMatchObject({ status: "budget_stop", references: [] });
      expect((await lookup({ lane, install: true })).isError).toBe(true);
    }
    expect((await lookup({ lane: "web", task: "timeline" })).body.references[0]).toMatchObject({ name: "GSAP", usage: "discovery-only" });
    expect((await lookup({ lane: "audio" })).body).toMatchObject({ status: "consent_required", references: [] });
    expect((await lookup({ lane: "audio", audio_consent: true, task: "speech-spans" })).body).toMatchObject({
      references: [{ name: "Silero VAD" }], installed: "unknown", execution_authorized: false, live_tested: false,
    });
    expect((await lookup({ lane: "games", max_bytes: 0 })).body).toMatchObject({ references: [], status: "budget_stop" });
    expect((await lookup({ lane: "video" }, { limit: 1 })).body.references).toHaveLength(1);
    expect((await lookup({ lane: "design" }, { query: "other" })).body.references).toEqual([]);
    for (const references of [{ lane: "audio", audio_consent: "yes" }, { lane: "web", execute: true }, { lane: "design", file: "fixture" }]) {
      expect((await lookup(references)).isError).toBe(true);
    }
    expect(await listRuns(store, mine.userId)).toEqual([]);
    expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(0);
  } finally { await mine.close(); }
});

describe("service website outcomes", () => {
  const site = { artifact: "website", audience: "workshop buyers", entry: "contact page", environment: "staging", asset: "none" };
  const pass = (observed: string) => ({ passed: true, observed });
  const staticProof = { ...site, visual_result: pass("Checked layout on mobile"), environment_result: pass("Opened the staging address"),
    functional_result: pass("Mail link opens the intended draft"), entry_result: pass("Opened contact from navigation") };
  const request = "Build a full-stack service website for a workshop with saved inquiries.";
  it("rejects a mail link and green layout tests for backed intake", async () => {
    const store = await freshStore();
    const session = await connect(store, { lean: true });
    try {
      const start = (await session.call("start", { request, delivery: { ...site, integration: "none" } })).body;
      const finish = (await session.call("finish", { run: start.run, outcome: "done", summary: "All navigation checked",
        evidence: { tests: "passed", acceptance: { ...staticProof, revision: start.run_id } } })).body;
      expect(finish.outcome).toBe("partial");
      expect(finish.readiness.gaps).toContain("server handling");
      expect((await listRuns(store, session.userId))[0].evidence_reported).toBeUndefined();
    } finally { await session.close(); }
  });
  it("keeps a static contact page lightweight and asks once for a material choice", async () => {
    const session = await connect(await freshStore(), { lean: true });
    try {
      const choice = (await session.call("start", { request: "Build a website for workshops with an email link or saved inquiries." })).body;
      expect(choice.delivery).toBeUndefined();
      expect(choice.ask_first).toEqual(["Should visitors open an email draft or save an inquiry for private owner review?"]);
      const start = (await session.call("start", { request: "Build a static contact page with email only",
        delivery: { ...site, site_goal: "static_contact", integration: "none" } })).body;
      const finish = (await session.call("finish", { run: start.run, outcome: "done", summary: "Checked the contact link",
        evidence: { tests: "passed", acceptance: { ...staticProof, revision: start.run_id } } })).body;
      expect(finish.outcome).toBe("done");
      expect(finish.readiness.gaps).toEqual([]);
    } finally { await session.close(); }
  });
  it("accepts a reviewed working preview without retaining the observations", async () => {
    const store = await freshStore();
    const session = await connect(store, { lean: true });
    try {
      const start = (await session.call("start", { request })).body;
      expect(start.delivery).toMatchObject({ site_goal: "service_intake", environment: "preview" });
      expect(start.done_when.join(" ")).toContain("fresh-session");
      const revision = start.run_id;
      const finish = (await session.call("finish", { run: start.run, outcome: "done", summary: "Checked the preview",
        evidence: { tests: "passed", acceptance: {
          artifact: "website", audience: start.delivery.audience, entry: "inquiry form", environment: "preview", asset: "none", revision,
          visual_result: pass("Read the form at mobile width"), environment_result: pass("Opened the private preview"),
          functional_result: pass("Empty request showed field errors"), entry_result: pass("Reached form via navigation"),
          backend_result: pass("Handler wrote a synthetic record"), service_result: {
            submitted: pass("Visitor saw a confirmation after submitting"), fresh_session: pass("Found test-row-42 after a fresh login"),
            owner_read: pass("Owner could open the saved entry"), outsider_denied: pass("Unrelated account received 403"),
            claims_checked: pass("Matched published scope to the approved sample"),
            projects: [{ capability: "Teaching", source: "Sample workshop syllabus", basis: "owner_confirmed", result: pass("Verified the lesson outline") }],
            review: { author: "builder", reviewer: "critic", revision, ui: pass("Focus reaches submit in order"), content: pass("Course outline supports the advertised lesson") },
          },
        } } })).body;
      expect(finish.outcome).toBe("done");
      expect(finish.readiness.publish_authorized).toBe(false);
      expect(JSON.stringify(await listRuns(store, session.userId))).not.toMatch(/test-row-42|Sample workshop syllabus|critic/);
    } finally { await session.close(); }
  });
});

it("gives bounded tool-independent checks through start without carrying them to other tasks", async () => {
  const mine = await connect(await freshStore(), { lean: true });
  try {
    const checks = async (request: string) => (await mine.call("start", { request })).body.done_when.join(" ");
    const docs = await checks("Check version-specific library docs for the current SDK.");
    expect(docs).toMatch(/version.*official.*source URL/i);
    const web = await checks("Build a website for a bakery.");
    expect(web).toMatch(/isolated browser.*mobile.*desktop.*primary action.*partial/i);
    expect(web).not.toContain("source URL");
    const copy = await checks("Edit this DOCX document and crop the attached photo.");
    expect(copy).toMatch(/working copy.*original.*reopen.*pagination/i);
    for (const output of [docs, web, copy]) {
      expect(output).toContain("already available");
      expect(output).not.toMatch(/PhotoCraft|WordCraft|Superpowers|DevTools MCP|Context7/);
    }
    for (const unrelated of ["Why does ice float?", "Build a command line calculator.", "How do I edit a DOCX file?"]) {
      expect(await checks(unrelated)).not.toMatch(/working copy in a dedicated folder|isolated browser|source URL and section/);
    }
  } finally { await mine.close(); }
});

it.each([true, false])("previews project migration from bounded labels without setup writes (lean %s)", async lean => {
  const store = await freshStore();
  const mine = await connect(store, { lean });
  try {
    const before = (await mine.call("setup", {})).body;
    const items = [
      { kind: "project-rule", topic: "style", destination: "different" },
      { kind: "skill-description", topic: "tests", destination: "absent" },
      { kind: "project-rule", topic: "review", destination: "same" },
      { kind: "project-rule" }, { kind: "unsupported" },
      ...["hook", "executable-script", "mcp-credential", "permission-grant", "global-setting"].map(kind => ({ kind, destination: "absent" })),
    ];
    const result = (await mine.call("setup", { migration: { items } })).body;
    expect(result).toMatchObject({ authorized: false, applied: false, preview_only: true, scope: "project" });
    expect(result.plan.map((row: { decision: string }) => row.decision)).toEqual([
      "conflict_keep_existing", "candidate_for_review", "keep_existing", "check_destination_first", "unsupported",
      ...Array(5).fill("excluded"),
    ]);
    expect(result.proposed_rollback).toContain("No apply or undo");
    for (const migration of [{ items, apply: true }, { items: Array(13).fill(items[0]) },
      { items: [{ kind: "project-rule", text: "synthetic" }] }, { items: [] }]) {
      expect((await mine.call("setup", { migration })).isError).toBe(true);
    }
    expect((await mine.call("setup", { migration: { items }, skills: [{ name: "fixture" }] })).body.status).toBe("separate_setup_required");
    expect((await mine.call("setup", {})).body).toEqual(before);
    expect(await listRuns(store, mine.userId)).toEqual([]);
    expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(0);
  } finally { await mine.close(); }
});

it("requires separate playback and mobile evidence for motion builds through MCP", async () => {
  const mine = await connect(await freshStore(), { lean: true });
  const pass = (observed: string) => ({ passed: true, observed });
  const proof = { playback: pass("At 250 ms the panel settled"), mobile_budget: pass("Measured 25 ms against 33 ms target"),
    reduced_motion: pass("System preference skipped movement"), fallback: pass("Still shows the final label") };
  try {
    for (const [request, lane, focus] of [
      ["Animate the UI menu", "ui-motion", "iPad"],
      ["Create an animated explainer video", "explainer", "timed beats"],
      ["Build a 3D scene", "spatial", "camera, lighting and target renderer"],
    ]) {
      const start = (await mine.call("start", { request })).body;
      expect(start.delivery.motion).toBe(lane);
      expect(start.brief).toContain(focus);
      expect(start.done_when.join(" ")).toContain("static fallback");
      const links = (await mine.call("use", { tool: "find_skills", input: { category: "references", query: lane } })).body;
      expect(links.references).toHaveLength(3);
      expect(links.execution_authorized).toBe(false);
      const { artifact, entry, environment, audience, asset } = start.delivery;
      const finish = (await mine.call("finish", { run: start.run, outcome: "done", summary: "Reviewed a synthetic preview",
        evidence: { tests: "passed", acceptance: { artifact, entry, environment, audience, asset, revision: start.run_id,
          entry_result: pass("Opened the player"), environment_result: pass("Preview loaded"), visual_result: pass("All labels readable"),
          functional_result: pass("Replay restarted"), motion_result: lane === "spatial" ? { ...proof, playback: undefined } : proof,
        } } })).body;
      if (lane === "explainer") expect(finish.outcome).toBe("done");
      else {
        expect(finish.outcome).toBe("partial");
        expect(finish.readiness.gaps).toEqual(lane === "spatial" ? ["motion playback"] : ["motion phone", "motion tablet"]);
      }
    }
    expect((await mine.call("start", { request: "Create a prompt for an animated website" })).body.delivery).toBeUndefined();
  } finally { await mine.close(); }
});

it("pins one change and metric, stops a changed check and hands off one reviewed checkpoint", async () => {
  const store = await freshStore();
  const mine = await connect(store, { lean: true });
  const other = await connect(store, { lean: true });
  try {
    const reads = { max_reads: 2, max_bytes: 500 };
    const used = { reads: 2, bytes: 480 };
    const step = { change: "Trim export", excluded: "Leave input unchanged", check: "same sample", size: "One formatter",
      reads, metric: { name: "bytes", before: 800, direction: "at_most", target: 650 } };
    const identity = { artifact: "report", audience: "test readers", entry: "export", environment: "preview", asset: "none" };
    const budget = (await mine.call("use", { tool: "context_budget", input: {
      items: [{ label: "host", tokens: 20 }, { label: "file", chars: 120 }],
      reference_read: { limit: reads, used, next_bytes: 5 },
    } })).body;
    expect(budget).toMatchObject({ reported_tokens: 20, estimated_tokens: 30, reference_read: { decision: "stop_limit", authorized: false } });
    const pass = { passed: true, observed: "Opened preview export" };
    async function run(patch = {}, after = 640, before = 800) {
      const start = (await mine.call("start", { request: "Shorten the report export", project: "bounded",
        delivery: { ...identity, integration: "none", step } })).body;
      expect(start.delivery.step).toEqual(step);
      const result = (await mine.call("finish", { run: start.run, outcome: "done", summary: "Export checked",
        metrics: [{ name: "bytes", before, after }], evidence: { tests: "passed", acceptance: {
          ...identity, revision: start.run_id, functional_result: pass, entry_result: pass, environment_result: pass,
          step_result: { ...pass, observed: "Measured output against sample", unchanged: true, used, check: step.check, ...patch },
        } } })).body;
      return result;
    }
    const changed = await run({ check: "easier sample" });
    expect(changed).toMatchObject({ outcome: "partial", verified: false });
    expect(changed.next).toContain("Stop");
    expect(changed.checkpoint_draft.notes).toContain("original check requires review");
    const name = changed.checkpoint_draft.name;
    const read = async (client: typeof mine) => (await client.call("use", { tool: "load_checkpoint", input: { name } })).body;
    expect((await read(mine)).found).toBe(false);
    expect((await mine.call("use", { tool: "save_checkpoint", input: changed.checkpoint_draft })).body.saved).toBe(true);
    expect((await read(mine)).checkpoint).toMatchObject({ goal: step.change, next: [expect.stringContaining("narrower")] });
    expect((await read(other)).found).toBe(false);
    for (const failed of [await run({ unchanged: false }), await run({}, 655), await run({}, 640, 999),
      await run({ used: { reads: 3, bytes: 480 } }), await run({ used: undefined })]) {
      expect(failed.outcome).toBe("partial");
    }
    const exact = await run({}, 650);
    expect(exact).toMatchObject({ outcome: "done", verified: true });
    expect(exact.checkpoint_draft).toBeUndefined();
  } finally { await mine.close(); await other.close(); }
});

it.each([
  ["Improve the navigation transitions on the homepage", "ui-motion", "tablet"],
  ["Can you add animated buttons to the homepage?", "ui-motion", "playback"],
  ["Create an animated explainer about prompt optimization", "explainer", ""],
])("routes a motion request through start and finish: %s", async (request, lane, missing) => {
  const mine = await connect(await freshStore(), { lean: true });
  const pass = (observed: string) => ({ passed: true, observed });
  try {
    const start = (await mine.call("start", { request })).body;
    expect(start.delivery?.motion).toBe(lane);
    const { artifact, entry, environment, audience, asset } = start.delivery;
    const motion_result = {
      playback: pass("Reviewed transition at 200ms"), reduced_motion: pass("Motion disabled by preference"),
      fallback: pass("Final state visible without script"), mobile_budget: pass("20 ms frame under 33 ms target"),
      phone: pass("Button fits at 390px"), tablet: pass("Navigation fits at 820px"),
    };
    const finish = (await mine.call("finish", { run: start.run, outcome: "done", summary: "Synthetic preview checked",
      metrics: [{ name: "Synthetic transition duration (ms)", before: 300, after: 200 }],
      evidence: { tests: "passed", acceptance: { artifact, entry, environment, audience, asset, revision: start.run_id,
        entry_result: pass("Opened preview"), environment_result: pass("Preview build loaded"), visual_result: pass("Readable labels"),
        functional_result: pass("Replay works"), motion_result: missing ? { ...motion_result, [missing]: undefined } : motion_result,
      } } })).body;
    expect(finish.outcome).toBe(missing ? "partial" : "done");
    expect(finish.readiness.gaps).toEqual(missing ? ["motion " + missing] : []);
  } finally { await mine.close(); }
});

it("keeps non-render requests out of automatic motion and honors explicit delivery", async () => {
  const mine = await connect(await freshStore(), { lean: true });
  try {
    for (const request of [
      "Create a prompt for an animated explainer about prompt optimization",
      "Improve the prompt for an animated website",
      "Create an animated explainer, storyboard only",
      "Create an animated explainer, prompt-only",
      "Improve the navigation transitions on the homepage, static only",
      "Can you add buttons to the homepage with no animation?",
      "How can I improve the navigation transitions on the homepage?",
      "Improve the navigation labels on the homepage",
    ]) expect((await mine.call("start", { request })).body.delivery?.motion, request).toBeUndefined();
    const explicit = await mine.call("start", { request: "Can you add animated buttons to the homepage?", delivery: {
      artifact: "website", audience: "visitors", entry: "homepage", environment: "preview", asset: "none", integration: "none", motion: "spatial",
    } });
    expect(explicit.body.delivery.motion).toBe("spatial");
  } finally { await mine.close(); }
});

it("shares one opt-in public branch across full and lean clients, never sharing provider sessions", async () => {
  const store = await freshStore();
  const a = await connect(store, { lean: false });
  const b = await connect(store, { userId: a.userId, lean: true });
  const other = await connect(store, { lean: true });
  const service = broker(store, a.userId, "https://tact.dev");
  const consent = { repo: "demo/sample", branch: "main", consent: "public_head" };
  const read = { portable: { action: "read_public_head" } };
  const sha = "a".repeat(40);
  let owner = "";
  let reads = 0;
  let scope = "";
  let session = 0;
  let instant = false;
  let wrong = false;
  const mock = vi.fn(async (url: string, options: RequestInit) => {
    expect(url.startsWith("https://backend.composio.dev/api/v3.1/")).toBe(true);
    expect(options.redirect).toBe("error");
    if (options.method === "DELETE") return new Response(null, { status: 204 });
    const data = JSON.parse(String(options.body));
    if (url.endsWith("/session")) {
      if (!owner) owner = data.user_id;
      expect(data.user_id).toBe(owner);
      if (data.proxy_execute.enable) expect(data.connected_accounts).toEqual({ github: ["ca_private"] });
      expect(data.instant).toBe(false);
      return Response.json({ session_id: "session_" + ++session, config: { user_id: owner, instant } });
    }
    if (url.endsWith("/link")) return Response.json({ connected_account_id: "ca_private", redirect_url: "https://connect.composio.dev/link/fixture" });
    if (url.endsWith("/complete_auth")) {
      expect(data.user_id).toBe(owner);
      return Response.json({ toolkit_slug: "github", connected_account_id: wrong ? "ca_wrong" : "ca_private" });
    }
    expect(url.endsWith("/proxy_execute")).toBe(true);
    expect(data.method).toBe("GET");
    const ok = { status: 200, result_type: "completed", headers: { "X-OAuth-Scopes": scope } };
    if (data.endpoint === "/rate_limit") return Response.json(ok);
    expect(data.endpoint).toBe("/repos/demo/sample/git/ref/heads/main");
    reads++;
    return Response.json({ ...ok, data: { url: "https://api.github.com/repos/demo/sample/git/refs/heads/main",
      ref: "refs/heads/main", object: { type: "commit", sha } } });
  });
  try {
    vi.stubGlobal("fetch", mock);
    vi.stubEnv("COMPOSIO_API_KEY", "");
    expect((await a.call("setup", { portable: { action: "status" } })).body.status).toBe("disabled");
    await expect(service.begin(consent)).rejects.toThrow();
    expect(mock).not.toHaveBeenCalled();
    vi.stubEnv("COMPOSIO_API_KEY", "synthetic-only");
    vi.stubEnv("COMPOSIO_PUBLIC_GITHUB_CONFIG", "");
    expect((await service.status()).status).toBe("disabled");
    vi.stubEnv("COMPOSIO_PUBLIC_GITHUB_CONFIG", "ac_fixture");
    expect((await a.call("setup", read)).body.status).toBe("authorization_required");
    await expect(service.begin({ ...consent, repo: "../bad" })).rejects.toThrow();
    await expect(service.begin({ ...consent, consent: undefined })).rejects.toThrow();
    const link = await service.begin(consent);
    await expect(service.complete("fixture", "wrong-browser")).rejects.toThrow();
    wrong = true;
    await expect(service.complete("fixture", link.id)).rejects.toThrow();
    wrong = false;
    await service.complete("fixture", link.id);
    await expect(service.complete("fixture", link.id)).rejects.toThrow();
    // The wider reads go through the same tool: only what was ticked, only by catalogue id.
    const pick = async (host: typeof a, portable: object) => (await host.call("setup", { portable })).body;
    expect((await pick(a, { action: "read", read: "public_head" })).data).toEqual({ sha });
    expect((await pick(b, { action: "read", read: "open_pulls" })).status).toBe("consent_required");
    expect((await pick(a, { action: "read", read: "/user" })).status).toBe("unknown_read");
    expect((await pick(a, { action: "read" })).status).toBe("unknown_read");
    expect((await pick(other, { action: "read", read: "public_head" })).status).toBe("authorization_required");
    reads--;
    for (const host of [a, b]) {
      const result = await host.call("setup", read);
      expect(result.body).toMatchObject({ status: "observed", sha, repo: "demo/sample" });
      expect(result.text).not.toMatch(/ca_private|session_|synthetic-only|X-OAuth/);
    }
    expect(reads).toBe(3);
    expect((await other.call("setup", read)).body.status).toBe("authorization_required");
    expect((await broker(store, a.userId, "https://other.test").call("read_public_head")).status).toBe("authorization_required");
    expect((await b.call("setup", { portable: { ...read.portable, endpoint: "/other" } })).isError).toBe(true);
    instant = true;
    expect((await b.call("setup", read)).body.status).toBe("unverified");
    instant = false;
    scope = "repo";
    expect((await b.call("setup", read)).body.status).toBe("unverified");
    expect(reads).toBe(3);
    expect(await service.revoke()).toBe("removed");
    expect((await a.call("setup", read)).body.status).toBe("authorization_required");
    scope = "";
    const again = await service.begin(consent);
    await service.complete("second-fixture", again.id);
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now + 86401000);
    expect((await service.call("read_public_head")).status).toBe("authorization_required");
    clock.mockRestore();
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await Promise.all([a.close(), b.close(), other.close()]);
  }
});

it.each([true, false])("prioritizes current exact MCP access and never replays a write via browser (lean %s)", async lean => {
  const store = await freshStore();
  const session = await connect(store, { lean });
  try {
    const client = "codex";
    await session.call("setup", { client, mcp_servers: [
      { name: "Browser", tools: ["screenshot"] }, { name: "Railway", tools: ["list_deployments"] },
    ] });
    const route = async (request: string, mcp_route?: object) =>
      (await session.call("start", { request, client, mcp_route, depth: "quick" })).body;
    for (const [server, operation, request] of [
      ["github", "get_repo", "Read the GitHub repository"],
      ["github", "get_pr_info", "Check GitHub PR 3 in the repository"],
      ["railway", "list_deployments", "Check Railway deployment status"],
    ]) {
      const run = await route(request, { server, operation, state: "available" });
      expect(run.use.route).toMatchObject({ server, operation, action: "mcp" });
      expect(run.use.yours.map((r: { name: string }) => r.name)).toEqual([server]);
      expect(run.next).toContain("MCP");
    }
    const request = "Upload a static Website on Railway";
    const missing = { server: "railway", operation: "website_upload", state: "missing" };
    expect((await route(request, missing)).use.route.action).toBe("stop");
    const fallback = { ...missing, browser_authorized: true };
    const alt = await route(request, fallback);
    expect(alt.use.route.action).toBe("browser");
    expect(alt.next).toContain("lacks");
    expect((await route(request + " using MCP only", fallback)).use.route.action).toBe("stop");
    expect((await route(request, { ...fallback, preference: "mcp_only" })).use.route.action).toBe("stop");
    for (const [state, action] of [["denied", "stop"], ["expired", "stop"], ["unauthenticated", "stop"],
      ["uncertain_write", "verify"], ["uncertain_result", "verify"], ["claimed", "discover"]]) {
      const result = await route(request, { ...fallback, state, preference: state === "claimed" ? "auto" : "browser" });
      expect(result.use.route).toMatchObject({ state, action });
      expect(result.use.yours).toEqual([]);
      if (state === "uncertain_write") expect(result.next).toContain("Do not repeat");
    }
    const browser = await route("Use the browser to check Railway status", {
      server: "railway", operation: "list_deployments", state: "available", preference: "browser",
    });
    expect(browser.use.route.action).toBe("browser");
    expect((await route("Check Railway deployment status")).use.route?.action).not.toBe("mcp");
    expect(JSON.stringify(await listRuns(store, session.userId))).not.toContain("website_upload");
  } finally { await session.close(); }
});

it("round-trips the published Claude Code memory example without closing the open check", async () => {
  const { AGENT_POSTS } = await import("../src/content/blog-agents");
  const guide = AGENT_POSTS.find(post => post.slug === "share-memory-between-claude-code-codex-cursor")!;
  function input(title: string) {
    const block = guide.blocks.find(item => item.type === "code" && item.title === title);
    if (block?.type !== "code") throw new Error("Missing example " + title);
    return JSON.parse(block.code);
  }
  const store = await freshStore();
  const writer = await connect(store);
  const reader = await connect(store, { lean: true, userId: writer.userId });
  const stranger = await connect(store, { lean: true });
  try {
    const save = input("save_checkpoint");
    expect((await writer.call("save_checkpoint", save)).body.saved).toBe(true);
    const load = { tool: "load_checkpoint", input: input("load_checkpoint") };
    expect((await reader.call("use", load)).body).toMatchObject({
      found: true, checkpoint: { ...save, next: ["Verify focus returns to the date button"] },
    });
    expect((await stranger.call("use", load)).body.found).toBe(false);
  } finally {
    await Promise.all([writer.close(), reader.close(), stranger.close()]);
  }
});

// A deterministic client-side discovery benchmark, not an LLM or directory score.
// Use only what a compact client gets before asking for full help. Ties abstain.
it("distinguishes common tool choices from MCP directory titles", async () => {
  const cases = [
    ["start", "Start a task to fix checkout"],
    ["start", "New question about the phases of ice"],
    ["start_mission", "Open a standalone mission for a release rehearsal"],
    ["start_mission", "Start a separate mission without a task run"],
    ["finish", "Report the final outcome for this run token"],
    ["finish", "Finish my task with partial evidence"],
    ["next_step", "Report a blocked mission step"],
    ["next_step", "Get the next step with my mission token"],
    ["double_check", "Check the claims in my draft reply"],
    ["double_check", "Check an action before sending it"],
    ["review_plan", "Review the proposed plan for missing checks"],
    ["review_plan", "Challenge these planned steps before implementation"],
    ["review_diff", "Review a git diff for removed tests"],
    ["review_diff", "Inspect the code changes in my patch"],
    ["digest_text", "Read a saved document section by doc_id"],
    ["digest_text", "Search a saved source for one quote"],
    ["save_checkpoint", "Save a checkpoint of decisions and next steps"],
    ["load_checkpoint", "Resume from a named checkpoint after compaction"],
  ];
  const store = await freshStore();
  const full = await shown(store);
  const lean = await connect(store, { lean: true });
  try {
    const directory = (await lean.call("use", { help: true })).body.tools;
    const titles = Object.assign({}, ...Object.values(directory));
    for (const tool of (await lean.client.listTools()).tools) if (tool.name !== "use") titles[tool.name] = tool.title;
    expect(titles).toEqual(Object.fromEntries(full.tools.map(tool => [tool.name, tool.title])));
    const words = (text: string) => new Set((text.toLowerCase().match(/[a-z_]+/g) ?? [])
      .filter(word => word.length > 2 && !["the", "for", "and", "from", "with", "one", "before", "this", "after"].includes(word))
      .map(word => word.replace(/s$/, "")));
    const misses = [];
    for (const [expected, request] of cases) {
      const query = words(request);
      const scores = Object.entries(titles as Record<string, string>).map(([name, title]) =>
        ({ name, score: [...words(title)].filter(word => query.has(word)).length })).sort((a, b) => b.score - a.score);
      const picked = scores[0].score > scores[1].score ? scores[0].name : "unclear";
      if (picked !== expected) misses.push({request, expected, picked});
    }
    console.info("MCP title retrieval", cases.length - misses.length, "/", cases.length, misses);
    expect(misses).toEqual([]);
  } finally {
    await lean.close();
  }
});

it("status update only reviews the same project across clients without reopening or delegating work", async () => {
  const store = await freshStore();
  const first = await connect(store);
  const second = await connect(store, { userId: first.userId, lean: true });
  const stranger = await connect(store);
  try {
    const project = "orchard";
    const request = "Review the delivery checklist";
    const original = (await first.call("start", { request, project, client: "codex" })).body;
    await first.call("finish", { run: original.run, outcome: "partial", summary: "Private draft",
      left: ["Confirm pickup hours"] });
    await first.call("start", { request: "Prepare the separate invoice", project: "unrelated" });
    const before = await listRuns(store, first.userId);
    const query = { request: "Status update only", project, client: "claude-code" };
    const reply = await second.call("start", query);
    expect(reply.body.next).not.toMatch(/work check_in|work loop/i);
    expect(reply.body).toMatchObject({status:"review", project, items:[
      { goal: request, state: "incomplete", remaining:["Confirm pickup hours"] },
    ]});
    expect(reply.text).not.toMatch(/Private draft|separate invoice|schedule|check_in\.routine/);
    expect(reply.body.run).toBeUndefined();
    expect((await stranger.call("start", query)).body.items).toEqual([]);
    expect((await second.call("start", { request: "Status update only" })).body.items).toEqual([]);
    expect(await listRuns(store, first.userId)).toEqual(before);
    await first.call("start", {request, project});
    const latest = (await second.call("start", query)).body;
    expect(latest.items).toHaveLength(1);
    expect(latest.items[0].state).toBe("waiting");
    expect(JSON.stringify(latest)).not.toContain("Confirm pickup hours");
  } finally {
    await first.close();
    await second.close();
    await stranger.close();
  }
});

it("caps project reviews and never reports a failed read as an empty project", async () => {
  const store = await freshStore();
  const reader = await connect(store);
  try {
    const key = `runs:v1:${reader.userId}`;
    const output = Array.from({ length: 6 }, (_, i) => ({
      id: String(i), goal: `Delivery ${i}`, scope: "orchard", started_at: NOW.toISOString(),
      finished_at: NOW.toISOString(), outcome: i ? "partial" : "done", evidence_reported: i === 0,
      remaining: ["x".repeat(300), "second", "omitted"],
    }));
    await store.cacheSet({ key, tool: "runs", output, ttlSeconds: 3600 });
    const query = { request: "Status update only", project: "orchard" };
    const result = await reader.call("start", query);
    expect(result.body).toMatchObject({ more: true, usage: { used: 1 } });
    expect(result.body.items).toHaveLength(5);
    expect(result.body.items[0].state).toBe("reported");
    expect(result.body.items[1].remaining).toHaveLength(2);
    expect(result.body.items[1].remaining[0].length).toBeLessThanOrEqual(120);
    const read = store.cacheGet.bind(store);
    vi.spyOn(store, "cacheGet").mockImplementation(async k => {
      if (k === key) throw new Error("fixture unavailable");
      return read(k);
    });
    expect((await reader.call("start", query)).isError).toBe(true);
  } finally {
    await reader.close();
  }
});

it("finds the same credited screen through full and lean clients without reviving templates",async()=>{
  const store = await freshStore();
  const full = await connect(store);
  const lean = await connect(store,{lean:true,userId:full.userId});
  try {
    const input = {q:"phone upload"};
    const direct = await full.call("list_templates",input);
    const delegated = await lean.call("use",{tool:"list_templates",input});
    expect(direct.body).toMatchObject({retired:true,templates:[],library:{total:1,items:[
      {id:"tcg",image:"https://tact.dev/captures/tcg-390.webp",viewport:"390x844",
        credit:"TCG Speed Shipper",layout:expect.any(String),tradeoff:expect.any(String)}]}});
    expect(delegated.body.library).toEqual(direct.body.library);
    const screen = await lean.call("use",{tool:"list_templates",input:{q:"wordpress dashboard"}});
    for (const [q,id] of [["capacity","gparted-map"],["confirmation dialog","terminal-exit"]]) {
      const result=(await full.call("list_templates",{q})).body.library;
      expect(result).toEqual((await lean.call("use",{tool:"list_templates",input:{q}})).body.library);
      expect(result.items).toMatchObject([{id,proposedFlow:expect.any(Array),redesign:"https://tact.dev/redesign?refs="+id,viewport:null}]);
    }
    for(const [q,id] of [["phone onboarding","tact-connect"],["settings","blanket-mixer"],["compact","calendar-agenda"],["results","keypunch-results"]]) {
      const result=(await full.call("list_templates",{q})).body.library;
      expect(result).toEqual((await lean.call("use",{tool:"list_templates",input:{q}})).body.library);
      expect(result.items[0]).toMatchObject({id,why:expect.any(String)});
      if(q==="compact") expect(result.items[0]).toMatchObject({captured:null,compact:{imagePixels:"410x870"}});
    }
    expect((await full.call("list_templates",{q:"phone compact"})).body.library.items).toEqual([]);
    for(const [q,file] of [["tablet checkout errors","errors-820"],["phone payment","payment-390"],["desktop checkout","basket-1300"]]) {
      const result=(await full.call("list_templates",{q})).body.library;
      expect(result).toEqual((await lean.call("use",{tool:"list_templates",input:{q}})).body.library);
      expect(result.items).toMatchObject([{id:"bootstrap-checkout",image:"https://tact.dev/commerce/"+file+".webp"}]);
      expect(result.items[0].views).toHaveLength(3);
    }
    const query = {q:"file browser"};
    const files = (await lean.call("use",{tool:"list_templates",input:query})).body.library;
    expect(files).toEqual((await full.call("list_templates",query)).body.library);
    expect(files.items).toMatchObject([{id:"dolphin-files",rights:"GPL-2.0-or-later",image:"https://tact.dev/app-screens/dolphin.webp",viewport:null}]);
    expect(screen.body.library.items).toMatchObject([{id:"wordpress-admin",viewport:null,imagePixels:"2400x1600",rights:"GPL-2.0-or-later"}]);
    expect((await full.call("list_templates",{q:"wordpress phone"})).body.library.items).toEqual([]);
    expect((await full.call("list_templates",{q:"ikea"})).body.library.items).toEqual([]);
  } finally {await full.close();await lean.close();}
});

it("retrieves the chosen checkout and checks its receipt across clients even after an unrelated start", async () => {
  const store = await freshStore();
  const lean = await connect(store, { lean: true });
  const other = await connect(store, { userId: lean.userId });
  const stranger = await connect(store);
  try {
    const demo = checkoutWalkthrough("checkout-68df2559-1cd", true);
    const status = async () => (await other.call("start", demo.review)).body;
    expect((await status()).items).toEqual([]);
    const { run } = (await lean.call("start", demo.start)).body;
    expect((await status()).items).toMatchObject([{ state: "waiting" }]);
    const lookup = { tool: "list_templates", input: demo.lookup };
    expect(demo.task).toContain("use " + JSON.stringify(lookup));
    const study = (await lean.call("use", lookup)).body.library;
    expect(study).toEqual((await other.call("list_templates", demo.lookup)).body.library);
    expect(study.items[0].image).toContain("/commerce/errors-820.webp");
    await lean.call("finish", { run, outcome: "done", summary: "Suggested error recovery", evidence: {
      proof: "Found the 820px checkout validation reference. Keyboard behavior untested.",
    } });
    expect((await status()).items).toMatchObject([{ state: "unchecked" }]);
    const followup = (await lean.call("start", demo.start)).body;
    const end = await lean.call("finish", { run: followup.run, outcome: "done",
      summary: "Suggest a linked error summary. Test tab order separately.",
      evidence: { proof: `Checked the reference lookup. It returned ${study.items[0].viewport} and ${study.items[0].views.length} checkout states.` } });
    expect(end.body.recorded).toBe(true);
    await lean.call("start", { request: "Plan a 15-minute meeting", project: "different" });
    const before = await listRuns(store, lean.userId);
    expect((await status()).items).toMatchObject([{ goal: demo.start.request, state: "reported" }]);
    expect((await stranger.call("start", demo.review)).body.items).toEqual([]);
    expect(await listRuns(store, lean.userId)).toEqual(before);
  } finally {
    await Promise.all([lean.close(), other.close(), stranger.close()]);
  }
});

it.each([true, false])("keeps a rejected storefront open despite an A static grade (lean %s)", async lean => {
  const session = await connect(await freshStore(), { lean });
  const passed = (observed: string) => ({ passed: true, observed });
  try {
    const request = "This storefront looks terrible despite a 96/100 audit. Fix the design.";
    const start = (await session.call("start", { request })).body;
    expect(start.delivery).toMatchObject({ artifact: "storefront", design_review: true });
    expect(start.use.tact).toEqual(["list_templates", "audit_page"]);
    expect(start.brief).toContain("static checks");
    const { artifact, audience, environment, entry, asset, surface } = start.delivery;
    const submit = async (s: Reply, extra = {}) => (await session.call("finish", {
      run: s.run, outcome: "done", summary: "Checked the preview",
      evidence: { grade: "A", acceptance: {
        revision: s.run_id, artifact, audience, environment, entry, asset, surface,
        visual_result: passed("Static grade A at 96/100"), entry_result: passed("Opened storefront preview"),
        functional_result: passed("Selected a size and checked the cart quantity"),
        environment_result: passed("Loaded the preview build"), backend_result: passed("Cart persisted after reload"),
        integration_result: passed("Test checkout returned the correct subtotal"), ...extra,
      } },
    })).body;
    const blocked = await submit(start);
    expect(blocked).toMatchObject({ outcome: "partial", verified: false });
    expect(blocked.readiness.gaps).toEqual(expect.arrayContaining(["phone render", "tablet render", "desktop render", "inspected screen reference", "implementation check"]));
    const query = { q: "desktop checkout" };
    const study = (await (lean ? session.call("use", { tool: "list_templates", input: query }) : session.call("list_templates", query))).body.library.items[0];
    const retry = (await session.call("start", { request })).body;
    const done = await submit(retry, {
      sources: [{ name: study.id, role: "reference", result: passed("Compared order summary hierarchy and kept the shop palette") }],
      implementation: lean
        ? { kind: "native", result: passed("Used CSS grid without external components") }
        : { kind: "repository", repo: "twbs/bootstrap", revision: "v5.3.3", license: "MIT", result: passed("Compared checkout grid breakpoint behavior without importing assets") },
      renders: { tablet: passed("Order summary stacks beneath cart at 820px"), phone: passed("Cart action visible below the size selector at 390px"), desktop: passed("Summary and total visible beside items at 1440px") },
    });
    expect(done).toMatchObject({ outcome: "done", verified: true, readiness: { publish_authorized: false } });
  } finally { await session.close(); }
});
