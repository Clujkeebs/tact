import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as mcpPost } from "../src/app/api/mcp/route";
import { POST as toolPost } from "../src/app/api/v1/[tool]/route";
import { POST as digestPost } from "../src/app/api/v1/digest_text/route";
import { clearDigests, DIGESTS_PER_HOUR } from "../src/lib/agent/digest";
import { clearMarketing, marketingBrief } from "../src/lib/agent/marketing";
import { maxJsonBodyBytes } from "../src/lib/api/http";
import { keyPepper } from "../src/lib/env";
import { generateApiKey } from "../src/lib/keys";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { optimizePrompt } from "../src/lib/prompts/optimize";
import { resetRateLimits } from "../src/lib/ratelimit";
import { LocalStore, localStore } from "../src/lib/store/local";

/** double_check, digest_text and marketing_plan as a client meets them: through the server, the MCP route and REST. */

const NOW = new Date("2026-12-23T09:00:00.000Z");
const dirs: string[] = [];
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a tool reply is whatever JSON the tool returned
type Reply = any;

async function fresh() {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-agent-tools-"));
  dirs.push(dir);
  return { dir, store: new LocalStore(dir) };
}

const closers: (() => Promise<void>)[] = [];

async function connect(store: LocalStore, email = "one@tact.test", lean = false) {
  const { id: userId } = await store.upsertUser({ email });
  const server = createTactMcpServer({ store, userId, apiKeyId: null, plan: "free", appUrl: "https://tact.dev", now: NOW, lean });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: "agent-tools-test", version: "1.0.0" });
  await client.connect(clientSide);
  closers.push(async () => {
    await client.close();
    await server.close();
  });
  return {
    client,
    userId,
    async call(name: string, args: Record<string, unknown> = {}): Promise<{ isError: boolean; text: string; body: Reply }> {
      const result = await client.callTool({ name, arguments: args });
      const text = (result.content as { type: string; text?: string }[]).find((block) => block.type === "text")?.text ?? "";
      return { isError: result.isError === true, text, body: text.startsWith("{") ? JSON.parse(text) : {} };
    },
  };
}

beforeEach(() => resetRateLimits());

afterAll(async () => {
  for (const close of closers) await close();
  await new Promise((resolve) => setTimeout(resolve, 100));
  for (const dir of dirs) await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
});

const contract = (word: string) =>
  Array.from({ length: 40 }, (_, n) => `## Clause ${n + 1}\n\nThe ${word} tenant must send notice ${n + 1} by post within ${n + 10} days.`).join("\n\n");

const PLAN = { product: "Field notes app for gardeners", audience: ["gardeners"], offer: "Free for one garden", goal: { metric: "signups", target: 50 } };
const DRAFT = "Your garden remembers more than you do. Write it down in one tap.";

async function planned(call: (name: string, args?: Record<string, unknown>) => Promise<{ body: Reply }>) {
  expect((await call("marketing_plan", { action: "save", plan: PLAN })).body).toMatchObject({ ok: true, status: "ok" });
  expect((await call("marketing_plan", { action: "campaign", campaign: { channel: "x", name: "Spring" } })).body.ok).toBe(true);
  return (await call("marketing_plan", { action: "creative", creative: { campaign: "spring", id: "one", text: DRAFT } })).body;
}

describe("how the three tools are listed", () => {
  it("says which ones write, and that none reaches outside Tact", async () => {
    const { client } = await connect((await fresh()).store);
    const { tools } = await client.listTools();
    const hints = Object.fromEntries(tools.map((tool) => [tool.name, tool.annotations]));
    expect(hints.double_check).toMatchObject({ readOnlyHint: true, destructiveHint: false, openWorldHint: false });
    expect(hints.digest_text).toMatchObject({ readOnlyHint: false, destructiveHint: false, openWorldHint: false });
    expect(hints.marketing_plan).toMatchObject({ readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false });
    for (const name of ["double_check", "digest_text", "marketing_plan"]) {
      expect(tools.find((tool) => tool.name === name)?.description).toMatch(/Free\.$/);
    }
  });

  it("can be called from the short tool list too, and costs no call", async () => {
    const { store } = await fresh();
    const lean = await connect(store, "lean@tact.test", true);
    const reply = await lean.call("use", { tool: "marketing_plan", input: { action: "save", plan: PLAN } });
    expect(reply.isError).toBe(false);
    expect((await marketingBrief(store, lean.userId, undefined, NOW))?.line).toContain("Field notes app");
    await lean.call("use", { tool: "double_check", input: { moment: "before_reply", draft: "I looked at the page." } });
    await lean.call("use", { tool: "digest_text", input: { text: contract("oak") } });
    expect(await store.countBillableUsage(lean.userId, "2026-12")).toBe(0);
  });
});

describe("when start offers them", () => {
  it("offers each for the work it fits and not for a request that only shares a word", async () => {
    const { call } = await connect((await fresh()).store);
    const offered = async (request: string) => (await call("start", { request })).body.use.tact as string[];
    expect(await offered("Summarize this contract and list the deadlines")).toContain("digest_text");
    expect(await offered("Our signup page is broken, please double check the fix")).toContain("double_check");
    expect(await offered("Plan a google ads campaign for the bakery")).toContain("marketing_plan");
    for (const request of ["Add error logs to the API", "Fix the call transcript upload bug in the dashboard", "Start a donation campaign page for the school"]) {
      const tools = await offered(request);
      for (const name of ["double_check", "digest_text", "marketing_plan"]) expect(tools, request).not.toContain(name);
    }
  });

  it("stays away from ordinary requests that share a word with it", async () => {
    const { call } = await connect((await fresh()).store);
    for (const request of [
      "Write a birthday message for my mum",
      "Fix the notes page in my app, it loses the last line",
      "Go through the logs folder and delete old files",
      "Add a long text field to the form",
      "The report page is slow, make it faster",
      "Build a contracts table with a status filter",
      "What is the capital of Peru",
      "Are you sure the train leaves at 9?",
      "Write unit tests for the transcript parser",
      "Add a campaign field to the donations model",
      "Launch the app on my iPhone simulator",
      "Run ads.py and tell me why it fails",
      "Fix the email campaigns table migration",
      "Build a double-check dialog before delete",
      "Add a 'are you sure' confirmation modal to the delete button",
      "Summarize my day",
      "Plan a trip to Rome for 4 days",
      "Fix the ad blocker detection bug",
      "How do I start ads.txt on my domain",
      "Review the marketing campaigns API endpoint for bugs",
      "Remove the google campaign tag from the header",
      "Draft a reply to my landlord about the leak",
      "Add a big notes textarea",
      "Write a report on the French revolution",
      "Read the docs and fix the typo",
      "Condense the notes list styles",
      "Build a marketing budget calculator component",
      "Fix the marketing results chart, the axis is wrong",
      "Explain cost per click",
      "The user misunderstood the label, rename it",
      "Create a D&D campaign plan",
      "Refactor the digest email job",
    ]) {
      const offered = (await call("start", { request })).body.use?.tact ?? [];
      const guided = JSON.stringify((await call("tact_guide", { about: request })).body.for_this ?? []);
      for (const name of ["double_check", "digest_text", "marketing_plan"]) {
        expect(offered, request).not.toContain(name);
        expect(guided, request).not.toContain(name);
      }
    }
  }, 60_000);

  it("is offered when the request does call for it", async () => {
    const { call } = await connect((await fresh()).store);
    for (const [request, tool] of [
      ["Summarize this 80 page contract for me", "digest_text"],
      ["go through this transcript and pull out the action items", "digest_text"],
      ["Here is a huge log, what went wrong", "digest_text"],
      ["Run google ads for my bakery", "marketing_plan"],
      ["Promote my app on reddit", "marketing_plan"],
      ["double check your work before you reply", "double_check"],
      ["dont make stuff up, check your facts", "double_check"],
      ["I want more signups, set up a marketing campaign", "marketing_plan"],
      ["help me market my app", "marketing_plan"],
    ]) expect((await call("start", { request })).body.use.tact, request).toContain(tool);
  }, 60_000);
});

describe("double_check", () => {
  it("names what a restatement dropped, and stores nothing", async () => {
    const { dir, store } = await fresh();
    const { call } = await connect(store);
    const reply = await call("double_check", {
      moment: "before_work",
      request: "Rename the pricing page to Plans. Add a zebracorn FAQ with 5 questions. Do not touch the checkout.",
      restatement: { goal: "Rename the pricing page to Plans", asks: ["Rename the pricing page to Plans"] },
    });
    expect(reply.isError).toBe(false);
    expect(reply.body.ok).toBe(true);
    expect(reply.body.verdict).toBe("fix_first");
    expect(reply.text).toMatch(/FAQ/);
    expect(await readFile(path.join(dir, "store.json"), "utf8")).not.toContain("zebracorn");
  });

  it("checks an action against this account's rules and nobody else's", async () => {
    const { store } = await fresh();
    const mine = await connect(store, "mine@tact.test");
    const other = await connect(store, "other@tact.test");
    await mine.call("remember", { kind: "rule", text: "Never email the wholesale list without asking me" });
    const action = { moment: "before_action", action: "Send the price update to the wholesale list by email" };
    expect((await mine.call("double_check", action)).text).toContain("wholesale list without asking me");
    expect((await other.call("double_check", action)).text).not.toContain("without asking me");
  });

  it("answers a call with a missing part as a tool error that says what is missing", async () => {
    const { call } = await connect((await fresh()).store);
    const reply = await call("double_check", { moment: "before_work", request: "Fix the header" });
    expect(reply.isError).toBe(true);
    expect(reply.text).toContain("invalid_input");
    expect(reply.text).toContain("restatement");
  });
});

describe("digest_text", () => {
  it("returns an outline, then a section word for word, to the same account only", async () => {
    const { store } = await fresh();
    const mine = await connect(store, "mine@tact.test");
    const other = await connect(store, "other@tact.test");
    const first = await mine.call("digest_text", { text: contract("oak"), purpose: "notice periods" });
    expect(first.isError).toBe(false);
    const id = first.body.doc_id as string;
    expect(id).toBeTruthy();
    const found = await mine.call("digest_text", { doc_id: id, find: "within 25 days" });
    expect(found.text).toContain("oak tenant must send notice 16");
    const stranger = await other.call("digest_text", { doc_id: id, find: "within 25 days" });
    expect(stranger.text).not.toContain("oak tenant");
  });

  it("answers a bad call as a tool error and stops at the hourly limit", async () => {
    const { call } = await connect((await fresh()).store);
    const bad = await call("digest_text", {});
    expect(bad.isError).toBe(true);
    expect(bad.text).toContain("invalid_input");
    for (let n = 1; n < DIGESTS_PER_HOUR; n += 1) await call("digest_text", {});
    expect((await call("digest_text", { text: "short", keep: false })).text).toContain("digests this hour");
  });

  it("keeps every document when several arrive at once", async () => {
    const { call } = await connect((await fresh()).store);
    const words = ["oak", "elm", "ash", "yew"];
    const ids = (await Promise.all(words.map((word) => call("digest_text", { text: contract(word) })))).map((reply) => reply.body.doc_id as string);
    expect(new Set(ids).size).toBe(4);
    for (const [index, id] of ids.entries()) expect((await call("digest_text", { doc_id: id, find: "within 25 days" })).text).toContain(`${words[index]} tenant`);
  });

  it("clears for a deleted account with an output the database accepts", async () => {
    const { dir, store } = await fresh();
    const { call, userId } = await connect(store);
    await call("digest_text", { text: contract("oak") });
    const set = vi.spyOn(store, "cacheSet");
    await clearDigests(store, userId);
    expect(set).toHaveBeenCalled();
    // cache.output is NOT NULL in Postgres.
    for (const [input] of set.mock.calls) expect(input.output).not.toBeNull();
    expect(await readFile(path.join(dir, "store.json"), "utf8")).not.toContain("oak tenant");
  });
});

describe("marketing_plan", () => {
  it("is one plan for every client of the account, and invisible to another account", async () => {
    const { store } = await fresh();
    const claude = await connect(store, "mine@tact.test");
    const cursor = await connect(store, "mine@tact.test");
    const other = await connect(store, "other@tact.test");
    await planned(claude.call);
    expect((await cursor.call("marketing_plan", { action: "get" })).body).toMatchObject({ ok: true, status: "ok", plan: { product: PLAN.product } });
    const stranger = await other.call("marketing_plan", { action: "get" });
    expect(stranger.body.status).toBe("empty");
    expect(stranger.text).not.toContain("gardeners");
    await clearMarketing(store, claude.userId);
    expect((await cursor.call("marketing_plan", { action: "get" })).body.status).toBe("empty");
  });

  it("approves a draft only with the exact text the user saw", async () => {
    const { call } = await connect((await fresh()).store);
    await planned(call);
    const approve = (approved_text?: string) => call("marketing_plan", { action: "creative", creative: { campaign: "spring", id: "one", status: "approved", ...(approved_text ? { approved_text } : {}) } });
    expect((await approve()).body).toMatchObject({ ok: false, status: "invalid" });
    expect((await approve(`${DRAFT} Now half price.`)).body).toMatchObject({ ok: false, status: "invalid" });
    expect((await call("marketing_plan", { action: "creative", creative: { campaign: "spring", id: "one", status: "live" } })).body).toMatchObject({ ok: false, status: "invalid" });
    expect((await approve(DRAFT)).body).toMatchObject({ ok: true, status: "ok" });
  });

  it("loses no write when several assistants write at once", async () => {
    const { store } = await fresh();
    const { call } = await connect(store);
    await planned(call);
    await Promise.all(Array.from({ length: 6 }, (_, n) => call("marketing_plan", { action: "creative", creative: { campaign: "spring", id: `d${n}`, text: `Draft number ${"abcdef"[n]} about field notes.` } })));
    const read = await call("marketing_plan", { action: "get" });
    expect(read.body.campaigns[0].creatives.draft).toBe(7);
  });

  it("comes back in start for marketing work, and only then", async () => {
    const { store } = await fresh();
    const mine = await connect(store, "mine@tact.test");
    const other = await connect(store, "other@tact.test");
    await planned(mine.call);
    const request = "Plan the marketing for our spring campaign and draft three posts";
    // The work names its repo; the plan was saved without a name, so it is still the account's plan.
    const run = (await mine.call("start", { request, project: "garden-site", kind: "marketing" })).body;
    expect(run.marketing.line).toContain("Field notes app");
    expect(run.marketing.waiting.length).toBeGreaterThan(0);
    expect(run.marketing.how).toContain("without the user's yes");
    expect(run.use.tact).toContain("marketing_plan");
    expect((await other.call("start", { request, kind: "marketing" })).body.marketing).toBeUndefined();
    expect((await mine.call("start", { request: "Fix the login button on the settings page", project: "garden-site" })).body.marketing).toBeUndefined();
    // With a second plan the project has to match.
    await mine.call("marketing_plan", { action: "save", project: "bakery", plan: { product: "Bread by post" } });
    expect((await mine.call("start", { request, project: "garden-site", kind: "marketing" })).body.marketing).toBeUndefined();
    expect((await mine.call("start", { request, project: "bakery", kind: "marketing" })).body.marketing.line).toContain("Bread by post");
  });
});

describe("over HTTP", () => {
  let key: string;
  const before = { ...process.env };

  beforeAll(async () => {
    process.env.AUTH_SECRET = "agent-tools-secret-0123456789";
    process.env.API_KEY_PEPPER = "agent-tools-pepper-0123456789";
    const dir = await mkdtemp(path.join(tmpdir(), "tact-agent-tools-http-"));
    dirs.push(dir);
    process.env.LOCAL_DATA_DIR = dir;
    const store = localStore(dir);
    const user = await store.upsertUser({ email: "http@tact.test" });
    const made = generateApiKey(keyPepper());
    await store.createApiKey({ userId: user.id, name: "http", hash: made.hash, prefix: made.prefix, lastFour: made.lastFour });
    key = made.plain;
  });

  afterAll(() => {
    for (const name of ["AUTH_SECRET", "API_KEY_PEPPER", "LOCAL_DATA_DIR"]) {
      if (before[name] === undefined) delete process.env[name];
      else process.env[name] = before[name];
    }
  });

  const request = (url: string, body: string, headers: Record<string, string> = {}) =>
    new Request(`http://localhost:3001${url}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}`, ...headers }, body });

  // The largest text the tool takes, in a script that is three bytes a character.
  const long = `# Notes\n\n${"\u6587\u5b57\u5217 ".repeat(100_000)}`.slice(0, 400_000);

  it("takes 400,000 characters over the MCP route", async () => {
    const response = await mcpPost(
      request("/api/mcp", JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "digest_text", arguments: { text: long } } }), { accept: "application/json, text/event-stream" }),
    );
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).toContain("doc_id");
    expect(text).not.toContain("isError\":true");
  });

  it("takes 400,000 characters over REST, escaped as heavily as JSON allows", async () => {
    const escaped = `{"text":"${Array.from(long, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`).join("")}"}`;
    expect(escaped.length).toBeGreaterThan(2_399_000);
    const response = await digestPost(request("/api/v1/digest_text", escaped));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ ok: true });
    const over = await digestPost(request("/api/v1/digest_text", JSON.stringify({ text: `${long}x` })));
    expect(over.status).toBe(400);
  });

  it("leaves the body limit of every other endpoint where it was", async () => {
    expect(maxJsonBodyBytes("pick_fonts")).toBe(1_100_000);
    expect(maxJsonBodyBytes("verify_fix")).toBe(4_000_000);
    const response = await toolPost(request("/api/v1/pick_fonts", JSON.stringify({ text: "a".repeat(1_200_000) })), { params: Promise.resolve({ tool: "pick_fonts" }) });
    expect(response.status).toBe(400);
    expect(await response.text()).toContain("too large");
  });

  it("asks for a key and names a bad field", async () => {
    expect((await digestPost(request("/api/v1/digest_text", "{}", { authorization: "" }))).status).toBe(401);
    const bad = await digestPost(request("/api/v1/digest_text", "{}"));
    expect(bad.status).toBe(400);
    expect((await bad.json()).error.code).toBe("invalid_input");
  });
});

describe("the prompt optimizer", () => {
  it("drops filler and shouting and applies a correction", () => {
    expect(optimizePrompt("make the damn header blue, actually green").goal).toBe("make the header green");
    expect(optimizePrompt("fix the login page, like, you know, it basically NEVER WORKS!!!").goal).toBe("fix the login page, it never works!");
  });

  it("keeps a request as said when polishing would drop a version, a time or code", () => {
    for (const request of ["Keep v2, actually v3 for staging only.", "Rename `foo  bar` in src/a.ts, no wait, src/b.ts"]) expect(optimizePrompt(request).goal).toBe(request);
    const pasted = "Rewrite this prompt: um, NEVER use the the word sale!!!";
    expect(optimizePrompt(pasted).goal).toContain("um, NEVER use the the word sale!!!");
  });

  it.each([
    "add a banner that says SALE ENDS TODAY in red",
    "change the title to WELCOME HOME and the button to BUY NOW",
    "The button should say GET STARTED FREE",
    "The env vars are HOME, PATH and USER, print them",
    "Print HOME and USER from the shell",
    "Use ADD COLUMN not DROP TABLE in the migration",
    "Fix the SELECT query with ORDER BY and LIMIT",
    "Find why INNER JOIN on orders doubles rows, LEFT JOIN is fine",
    "Our brand is FIRST LIGHT, write a tagline",
    "My company is called OPEN TABLE GROUP, write a bio",
    "The error says ACCESS DENIED FOR USER, fix it",
    "It prints SEGMENTATION FAULT when i run it",
    "Reply YES to STOP texts and NO to HELP texts",
    "add DARK MODE and LIGHT MODE toggles",
    "Count the words in: the the cat sat sat down",
    "Fix the duplicate word in this sentence: I went to the the store",
    "Proofread this: Um, I seen him go to the the store. LOL!!!",
    "Translate: I mean, you know, whatever",
    "Write a song with the chorus no no no no no and hey hey hey",
    "What does the word basically mean and when to use it",
    "Write dialogue where the pirate says damn it, give me the fucking map",
    "The colour is red, actually orange in dark mode only, why?",
    "um 5 Uhr, bitte das Meeting eintragen",
  ])("leaves wording the user means as wording: %s", (request) => {
    expect(optimizePrompt(request).goal).toBe(request);
  });

  it("still calms a shouted order", () => {
    expect(optimizePrompt("NEVER deploy on Fridays, ONLY on Mondays").goal).toBe("Never deploy on Fridays, only on Mondays");
  });

  it("reads 128,000 characters with no space in them without stalling", () => {
    const started = performance.now();
    for (const unit of ["a", "-", "a_"]) optimizePrompt(unit.repeat(128_000 / unit.length));
    expect(performance.now() - started).toBeLessThan(3_000);
  });
});
