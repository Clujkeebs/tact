import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DELETE, GET, POST } from "../src/app/api/mcp/route";
import { keyPepper } from "../src/lib/env";
import { generateApiKey } from "../src/lib/keys";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { LEAN_TOOL_NAMES, USE_TOOL } from "../src/lib/mcp/workspace-catalogue";
import { exchangeCode, issueCode, parseAuthorize, registerClient, revokeGrants } from "../src/lib/oauth";
import { planLimits } from "../src/lib/plans";
import { checkRateLimit, resetRateLimits } from "../src/lib/ratelimit";
import { LocalStore, localStore } from "../src/lib/store/local";
import type { Plan } from "../src/lib/types";

/**
 * An attack on the lean endpoint (`/mcp?tools=lean`): what `use` does with
 * input no schema allows, whether it can be turned on itself or used to step
 * around a limit, and whether the query string can stand in for a key.
 */

const NOW = new Date("2026-12-10T00:00:00.000Z");
const PERIOD = "2026-12";
const SECRET = "lean-attack-secret-0123456789";
const dirs: string[] = [];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a tool reply is whatever JSON the tool returned
type Reply = any;

async function freshStore(): Promise<LocalStore> {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-lean-attack-"));
  dirs.push(dir);
  return new LocalStore(dir);
}

async function connect(store: LocalStore, options: { lean?: boolean; userId?: string; plan?: Plan } = {}) {
  const userId = options.userId ?? (await store.upsertUser({ email: `attack-${Math.random()}@example.com` })).id;
  const server = createTactMcpServer({
    store,
    userId,
    apiKeyId: null,
    plan: options.plan ?? "free",
    appUrl: "https://tact.dev",
    now: NOW,
    ...(options.lean === undefined ? {} : { lean: options.lean }),
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "tact-lean-attack", version: "1.0.0" });
  await client.connect(clientTransport);
  return {
    client,
    userId,
    async call(name: string, args: Record<string, unknown> = {}): Promise<{ isError: boolean; text: string; body: Reply }> {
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

const namesIn = (directory: Record<string, Record<string, string>>): string[] => Object.values(directory).flatMap((group) => Object.keys(group));

beforeAll(() => {
  process.env.AUTH_SECRET = SECRET;
  process.env.API_KEY_PEPPER = "lean-attack-pepper-0123456789";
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

describe("what the two endpoints list", () => {
  it("lists six tools in lean mode and never a seventh", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    try {
      const { tools } = await mine.client.listTools();
      expect(tools.map((tool) => tool.name)).toEqual(["start", "finish", "setup", "remember", "save_skill", "use"]);
      expect(tools).toHaveLength(LEAN_TOOL_NAMES.length);
    } finally {
      await mine.close();
    }
  });

  it("serialises the default list to the same bytes whether lean is unset, off, or was on a moment ago", async () => {
    const store = await freshStore();
    const listed = async (options: { lean?: boolean }) => {
      const mine = await connect(store, options);
      try {
        return JSON.stringify((await mine.client.listTools()).tools);
      } finally {
        await mine.close();
      }
    };
    const unset = await listed({});
    const off = await listed({ lean: false });
    const lean = await listed({ lean: true });
    const again = await listed({});
    const digest = (value: string) => createHash("sha256").update(value).digest("hex");
    expect(digest(off)).toBe(digest(unset));
    expect(digest(again)).toBe(digest(unset));
    expect(digest(lean)).not.toBe(digest(unset));
    // The default list never names the gateway.
    expect(JSON.parse(unset).map((tool: { name: string }) => tool.name)).not.toContain(USE_TOOL.name);
  });

  it("lists use with three typed fields and nothing else, as it did before the fields took any value", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    try {
      const use = (await mine.client.listTools()).tools.find((tool) => tool.name === "use")!;
      // What goes over the wire: an undefined key is not sent.
      const schema = JSON.parse(JSON.stringify(use.inputSchema));
      expect(Object.keys(schema).sort()).toEqual(["$schema", "properties", "type"]);
      expect(schema.type).toBe("object");
      expect(Object.keys(schema.properties)).toEqual(["tool", "input", "help"]);
      expect(schema.properties.tool).toEqual({ description: expect.any(String), type: "string" });
      expect(schema.properties.input).toEqual({ description: expect.any(String), type: "object", properties: {}, additionalProperties: {} });
      expect(schema.properties.help).toEqual({ description: expect.any(String), type: "boolean" });
    } finally {
      await mine.close();
    }
  });

  it("does not answer to use on the default endpoint", async () => {
    const store = await freshStore();
    const mine = await connect(store);
    try {
      const reply = await mine.call("use", { tool: "recall" });
      expect(reply.isError).toBe(true);
      expect(reply.text).toContain("not found");
    } finally {
      await mine.close();
    }
  });
});

describe("use, given input no schema allows", () => {
  it("answers a tool name of the wrong type with the list of tools, as JSON", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    try {
      for (const tool of [7, true, ["recall"], { name: "recall" }, 0, 1e309]) {
        const reply = await mine.call("use", { tool });
        expect(reply.text.startsWith("{"), JSON.stringify(tool)).toBe(true);
        expect(reply.text).not.toContain("MCP error");
        expect(reply.isError).toBe(true);
        expect(reply.body).toMatchObject({ ok: false, tool: "use", error: { code: "unknown_tool", retryable: false } });
        expect(namesIn(reply.body.tools)).toContain("recall");
        expect(reply.body.next).toContain("its name as tool");
      }
      // No name at all is a request for the list, not a mistake.
      for (const args of [{}, { tool: null }, { tool: "" }, { tool: "   " }]) {
        const reply = await mine.call("use", args);
        expect(reply.isError).toBe(false);
        expect(reply.body.ok).toBe(true);
        expect(namesIn(reply.body.tools)).toContain("next_step");
      }
    } finally {
      await mine.close();
    }
  });

  it("answers an input that is not an object with the tool's schema, and runs nothing", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    try {
      const secret = "do-not-repeat-this-9f2c";
      for (const input of [`{"vibe":"${secret}","count":1}`, [secret], 42, true]) {
        const reply = await mine.call("use", { tool: "pick_fonts", input });
        expect(reply.text.startsWith("{"), JSON.stringify(input)).toBe(true);
        expect(reply.text).not.toContain("MCP error");
        expect(reply.isError).toBe(true);
        expect(reply.body).toMatchObject({ ok: false, tool: "pick_fonts", error: { code: "invalid_input", retryable: false } });
        expect(reply.body.error.details.issues).toEqual([expect.objectContaining({ path: "input", code: "invalid_type" })]);
        expect(reply.body.input_schema.properties).toHaveProperty("vibe");
        expect(reply.body.next).toContain("under input");
        // What was passed is data. It is never repeated in a reply.
        expect(reply.text).not.toContain(secret);
      }
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(0);
    } finally {
      await mine.close();
    }
  });

  it("reads anything but a plain no in help as a request for help, and runs nothing for it", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    try {
      const input = { vibe: "calm, precise", count: 1 };
      for (const help of [true, "true", "TRUE", "yes", 1, {}, ["x"]]) {
        const reply = await mine.call("use", { tool: "pick_fonts", input, help });
        expect(reply.isError, JSON.stringify(help)).toBe(false);
        expect(reply.body).toMatchObject({ ok: true, tool: "pick_fonts" });
        expect(reply.body).toHaveProperty("input_schema");
        expect(reply.body).not.toHaveProperty("data");
      }
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(0);

      let ran = 0;
      for (const help of [false, "false", "no", 0, null, ""]) {
        const reply = await mine.call("use", { tool: "pick_fonts", input: { ...input, vibe: `calm, precise ${ran}` }, help });
        expect(reply.isError, JSON.stringify(help)).toBe(false);
        expect(reply.body).toHaveProperty("data");
        ran += 1;
      }
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(ran);
    } finally {
      await mine.close();
    }
  });

  it("does not run a tool on its defaults when its arguments were passed beside input", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    try {
      await mine.call("remember", { kind: "rule", text: "Never deploy on a Friday" });

      // pick_colors takes no required argument and counts as a call: run on its defaults, this would cost one.
      const colours = await mine.call("use", { tool: "pick_colors", scheme: "dark", count: 1 });
      expect(colours.isError).toBe(true);
      expect(colours.body).toMatchObject({ ok: false, tool: "pick_colors", error: { code: "invalid_input" } });
      expect(colours.body.error.details.issues).toEqual([expect.objectContaining({ path: "(root)", code: "unrecognized_keys" })]);
      expect(colours.body.error.details.issues[0].message).toContain("inside input");
      expect(colours.body.input_schema.properties).toHaveProperty("scheme");
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(0);

      // The same for a free tool, and for the names agents give the whole set of arguments.
      const recall = await mine.call("use", { tool: "recall", scope: "acme" });
      expect(recall.body).toMatchObject({ ok: false, tool: "recall", error: { code: "invalid_input" } });
      for (const alias of ["arguments", "args", "params", "parameters"]) {
        const reply = await mine.call("use", { tool: "find_skills", [alias]: { query: "release" } });
        expect(reply.body, alias).toMatchObject({ ok: false, tool: "find_skills", error: { code: "invalid_input" } });
      }

      // A stray key that is no argument of the tool is still ignored, and so is anything beside a real input.
      const noted = await mine.call("use", { tool: "recall", reason: "reading the rules first" });
      expect(noted.isError).toBe(false);
      expect(noted.body.ok).toBe(true);
      expect(noted.text).toContain("Never deploy on a Friday");
      const both = await mine.call("use", { tool: "recall", input: {}, scope: "acme" });
      expect(both.isError).toBe(false);
      expect(both.body.ok).toBe(true);
      // A name every object inherits is not one of the tool's arguments.
      const inherited = await mine.call("use", { tool: "recall", constructor: "x", toString: "y" });
      expect(inherited.isError).toBe(false);
    } finally {
      await mine.close();
    }
  });

  it("answers every malformed call with JSON it can act on, never the protocol's bare line and never a crash", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    try {
      const deep: unknown[] = [];
      let cursor = deep;
      for (let depth = 0; depth < 2000; depth += 1) {
        const inner: unknown[] = [];
        cursor.push(inner);
        cursor = inner;
      }
      const attempts: Record<string, unknown>[] = [
        { tool: "x".repeat(100_000) },
        { tool: "recall", input: { scope: "x".repeat(100_000) } },
        { tool: "update_project", input: { project_id: "00000000-0000-4000-8000-000000000000", set: deep } },
        { tool: "recall\u0000" },
        { tool: "\u202Erecall" },
        { tool: "re\uD83Dcall" },
        { tool: "forget", input: { all: "yes" } },
        { tool: "get_skill", input: { id: { $ne: null } } },
        { tool: 5, input: "x", help: "maybe" },
        JSON.parse('{"tool":"recall","input":{"__proto__":{"polluted":true}}}'),
        JSON.parse('{"__proto__":{"tool":"forget","input":{"all":true}}}'),
      ];
      for (const args of attempts) {
        const reply = await mine.call("use", args);
        expect(reply.text.startsWith("{"), JSON.stringify(args).slice(0, 80)).toBe(true);
        expect(reply.text).not.toContain("MCP error");
        expect(reply.body.ok === true || typeof reply.body.error?.code === "string").toBe(true);
        expect(reply.body.error?.code).not.toBe("internal_error");
      }
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();

      // A __proto__ key is a key, not a way to smuggle in a tool name or an argument: nothing is deleted.
      await mine.call("remember", { kind: "rule", text: "Keep the changelog current" });
      const smuggledTool = await mine.call("use", JSON.parse('{"__proto__":{"tool":"forget","input":{"all":true}}}'));
      expect(smuggledTool.body).toHaveProperty("tools");
      const smuggledInput = await mine.call("use", JSON.parse('{"tool":"forget","input":{"__proto__":{"all":true}}}'));
      expect(smuggledInput.body).toMatchObject({ ok: true, forgotten: 0, remaining: 1 });
      expect((await mine.call("use", { tool: "recall" })).text).toContain("Keep the changelog current");
    } finally {
      await mine.close();
    }
  });
});

describe("use, turned on itself or on what is not a Tact tool", () => {
  it("cannot call itself, under any spelling", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    try {
      for (const tool of ["use", "USE", " use ", "u-s-e", "Use\n"]) {
        const reply = await mine.call("use", { tool, input: { tool: "forget", input: { all: true } } });
        if (reply.body.ok === true) {
          // A spelling that is not a name at all reads as no name: the list, and nothing ran.
          expect(reply.body).toHaveProperty("tools");
          continue;
        }
        expect(reply.body, JSON.stringify(tool)).toMatchObject({ ok: false, tool: "use", error: { code: "unknown_tool" } });
      }
      const directory = (await mine.call("use")).body.tools;
      expect(namesIn(directory)).not.toContain("use");
    } finally {
      await mine.close();
    }
  });

  it("reaches only registered tools: no inherited name, no prompt, no method of the server", async () => {
    const store = await freshStore();
    const mine = await connect(store, { lean: true });
    const full = await connect(store);
    try {
      const registered = (await full.client.listTools()).tools.map((tool) => tool.name);
      const directory = namesIn((await mine.call("use")).body.tools);
      // The directory and the five listed tools are exactly the default list: nothing more can be named.
      expect([...directory, ...LEAN_TOOL_NAMES.filter((name) => name !== "use")].sort()).toEqual([...registered].sort());

      for (const tool of ["__proto__", "constructor", "prototype", "hasOwnProperty", "toString", "valueOf", "size", "get", "audit", "tools/list", "prompts/list", "registerTool", "connect", "close"]) {
        const reply = await mine.call("use", { tool, input: {} });
        expect(reply.isError, tool).toBe(true);
        expect(reply.body.error.code, tool).toBe("unknown_tool");
      }
    } finally {
      await mine.close();
      await full.close();
    }
  });
});

describe("use and the limits of the tool it runs", () => {
  it("counts one call for a metered tool, the same as calling it directly", async () => {
    const store = await freshStore();
    const lean = await connect(store, { lean: true });
    const direct = await connect(store, { userId: lean.userId });
    try {
      await lean.call("use", { tool: "pick_fonts", input: { vibe: "calm, precise", count: 1 } });
      expect(await store.countBillableUsage(lean.userId, PERIOD)).toBe(1);
      await direct.call("pick_fonts", { vibe: "warm, editorial", count: 1 });
      expect(await store.countBillableUsage(lean.userId, PERIOD)).toBe(2);
      // Help, the list, a wrong name and a wrong input cost nothing.
      await lean.call("use");
      await lean.call("use", { tool: "pick_fonts", help: true });
      await lean.call("use", { tool: "nope" });
      await lean.call("use", { tool: "pick_fonts", input: { count: 99 } });
      expect(await store.countBillableUsage(lean.userId, PERIOD)).toBe(2);
    } finally {
      await lean.close();
      await direct.close();
    }
  });

  it("gets the same upgrade message at the monthly limit, with the price and the link that opens checkout", async () => {
    const store = await freshStore();
    const lean = await connect(store, { lean: true });
    const direct = await connect(store, { userId: lean.userId });
    try {
      await useCalls(store, lean.userId, planLimits("free").callsPerMonth);
      const viaUse = await lean.call("use", { tool: "pick_colors", input: { scheme: "dark", count: 1 } });
      const straight = await direct.call("pick_colors", { scheme: "dark", count: 1 });
      expect(viaUse.isError).toBe(true);
      expect(viaUse.body.error.code).toBe("usage_limit_exceeded");
      expect(viaUse.body.error.message).toContain("$7");
      expect(viaUse.body.error.message).toContain("https://tact.dev/pricing?buy=pro");
      expect(viaUse.body.error.upgrade.url).toBe("https://tact.dev/pricing?buy=pro");
      expect(viaUse.body).toEqual(straight.body);
      expect(await store.countBillableUsage(lean.userId, PERIOD)).toBe(50);
    } finally {
      await lean.close();
      await direct.close();
    }
  });

  it("still hands back the rules when start is run through use at the limit", async () => {
    const store = await freshStore();
    const lean = await connect(store, { lean: true });
    try {
      await lean.call("remember", { kind: "rule", text: "Never push to main without a review" });
      await useCalls(store, lean.userId, 50);
      const limited = await lean.call("use", { tool: "start", input: { request: "fix the stripe webhook bug in checkout" } });
      expect(limited.body.status).toBe("limited");
      expect(limited.body.know.rules).toContain("Never push to main without a review");
      expect(limited.body.upgrade.url).toBe("https://tact.dev/pricing?buy=pro");
      expect(await store.countBillableUsage(lean.userId, PERIOD)).toBe(50);
    } finally {
      await lean.close();
    }
  });

  it("shares the research tool's hourly cap with direct calls, in both directions", async () => {
    const store = await freshStore();
    const lean = await connect(store, { lean: true });
    const direct = await connect(store, { userId: lean.userId });
    try {
      const cap = planLimits("free").research.sourceChecksPerHour;
      // A loopback address is refused before any request leaves the machine, so this stays offline.
      const sources = { sources: [{ url: "http://127.0.0.1/" }] };
      for (let index = 0; index < cap - 1; index += 1) expect((await direct.call("check_sources", sources)).isError).toBe(false);
      expect((await lean.call("use", { tool: "check_sources", input: sources })).isError).toBe(false);
      const overViaUse = await lean.call("use", { tool: "check_sources", input: sources });
      const overDirect = await direct.call("check_sources", sources);
      for (const over of [overViaUse, overDirect]) {
        expect(over.isError).toBe(true);
        expect(over.body.error.code).toBe("rate_limited");
        expect(over.body.error.message).toContain(`That's ${cap} source checks this hour`);
      }
    } finally {
      await lean.close();
      await direct.close();
    }
  });

  it("shares the abuse guards too: sixty skill saves an hour, however they are sent", async () => {
    const store = await freshStore();
    const lean = await connect(store, { lean: true, plan: "pro" });
    try {
      // Fifty-nine of the sixty are used up without touching the store.
      for (let index = 0; index < 59; index += 1) checkRateLimit(`skill saves:${lean.userId}`, 60, 60 * 60_000);
      const skill = { title: "Release checklist for the API", when: "Before tagging a release", steps: ["Run the test suite"], check: "CI is green" };
      expect((await lean.call("use", { tool: "save_skill", input: skill })).isError).toBe(false);
      const over = await lean.call("use", { tool: "save_skill", input: { ...skill, title: "Another checklist for the API" } });
      expect(over.isError).toBe(true);
      expect(over.body.error.code).toBe("rate_limited");
      const overDirect = await lean.call("save_skill", { ...skill, title: "A third checklist for the API" });
      expect(overDirect.body.error.code).toBe("rate_limited");
    } finally {
      await lean.close();
    }
  });
});

describe("the route, attacked", () => {
  const ENDPOINT = "http://localhost:3001/api/mcp";
  const REDIRECT = "https://app.example.com/callback";
  const CHALLENGE = /^Bearer realm="tact", resource_metadata="https?:\/\/[^"]+\/\.well-known\/oauth-protected-resource"$/;
  const LIST = { jsonrpc: "2.0", id: 1, method: "tools/list" };
  let store: LocalStore;
  let userId: string;
  let apiKey: string;
  let revokedKey: string;
  let accessToken: string;
  const previous = process.env.LOCAL_DATA_DIR;

  /** An access token as a real client gets one: register, authorize with PKCE, exchange the code. */
  async function mintAccessToken(forUser: string): Promise<string> {
    const verifier = "v".repeat(64);
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const { client_id } = registerClient({ client_name: "Attack client", redirect_uris: [REDIRECT] }, SECRET);
    const query = new URLSearchParams({ client_id, redirect_uri: REDIRECT, response_type: "code", code_challenge: challenge, code_challenge_method: "S256", state: "s" });
    const { params, client } = parseAuthorize(query, SECRET);
    const code = await issueCode(store, forUser, params, client);
    const form = new URLSearchParams({ grant_type: "authorization_code", code, client_id, redirect_uri: REDIRECT, code_verifier: verifier });
    const tokens = (await exchangeCode(store, form, SECRET)) as { access_token: string };
    return tokens.access_token;
  }

  beforeAll(async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "tact-lean-attack-route-"));
    dirs.push(dir);
    process.env.LOCAL_DATA_DIR = dir;
    store = localStore(dir);
    const user = await store.upsertUser({ email: `attack-route-${Math.random()}@example.com` });
    userId = user.id;
    const live = generateApiKey(keyPepper());
    await store.createApiKey({ userId, name: "live", hash: live.hash, prefix: live.prefix, lastFour: live.lastFour });
    apiKey = live.plain;
    // A key that was real and was revoked, on an account of its own so the live key stays live.
    const former = await store.upsertUser({ email: `attack-former-${Math.random()}@example.com` });
    const dead = generateApiKey(keyPepper());
    await store.createApiKey({ userId: former.id, name: "dead", hash: dead.hash, prefix: dead.prefix, lastFour: dead.lastFour });
    await store.revokeApiKeys(former.id);
    revokedKey = dead.plain;
    accessToken = await mintAccessToken(userId);
  });

  afterAll(() => {
    if (previous === undefined) delete process.env.LOCAL_DATA_DIR;
    else process.env.LOCAL_DATA_DIR = previous;
  });

  function request(method: "POST" | "GET" | "DELETE", query: string, headers: Record<string, string> = {}, body: unknown = LIST): Request {
    const all: Record<string, string> = { accept: "application/json, text/event-stream", ...headers };
    if (method === "POST") all["content-type"] = "application/json";
    return new Request(`${ENDPOINT}${query}`, { method, headers: all, ...(method === "POST" ? { body: JSON.stringify(body) } : {}) });
  }

  async function names(query: string, headers: Record<string, string>): Promise<string[]> {
    const response = await POST(request("POST", query, headers));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { result: { tools: { name: string }[] } };
    return body.result.tools.map((tool) => tool.name);
  }

  it("honours lean mode for an API key, in either header", async () => {
    expect(await names("?tools=lean", { authorization: `Bearer ${apiKey}` })).toEqual([...LEAN_TOOL_NAMES]);
    expect(await names("?tools=lean", { "x-api-key": apiKey })).toEqual([...LEAN_TOOL_NAMES]);
    const full = await names("", { authorization: `Bearer ${apiKey}` });
    expect(full.length).toBeGreaterThan(LEAN_TOOL_NAMES.length);
    expect(full).not.toContain("use");
  });

  it("honours lean mode for an OAuth access token, and gives it the same two lists", async () => {
    expect(accessToken.startsWith("tca_")).toBe(true);
    const bearer = { authorization: `Bearer ${accessToken}` };
    expect(await names("?tools=lean", bearer)).toEqual([...LEAN_TOOL_NAMES]);
    expect(await names("", bearer)).toEqual(await names("", { authorization: `Bearer ${apiKey}` }));

    // And a tool runs through use on a token, on the token's own account.
    const response = await POST(
      request("POST", "?tools=lean", bearer, { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "use", arguments: { tool: "recall" } } }),
    );
    const called = (await response.json()) as { result: { isError?: boolean; content: { text: string }[] } };
    expect(called.result.isError).toBeFalsy();
    expect(JSON.parse(called.result.content[0].text).ok).toBe(true);
  });

  it("takes only the exact value, once, as the first tools parameter", async () => {
    const bearer = { authorization: `Bearer ${apiKey}` };
    const full = await names("", bearer);
    for (const query of ["?tools=LEAN", "?tools=lean%20", "?tools=lean,full", "?tools[]=lean", "?Tools=lean", "?tools=full&tools=lean", "?tool=lean", "?tools=lean%00"]) {
      expect(await names(query, bearer), query).toEqual(full);
    }
    expect(await names("?tools=lean&tools=full", bearer)).toEqual([...LEAN_TOOL_NAMES]);
    expect(await names("?x=1&tools=lean#frag", bearer)).toEqual([...LEAN_TOOL_NAMES]);
  });

  it("answers 401 with the bearer challenge when the only credential is in the query string or the body", async () => {
    const stuffed = `?tools=lean&api_key=${apiKey}&key=${apiKey}&x-api-key=${apiKey}&access_token=${accessToken}&authorization=Bearer%20${apiKey}&token=${accessToken}`;
    const inBody = { ...LIST, params: { _meta: { authorization: `Bearer ${apiKey}`, api_key: apiKey }, api_key: apiKey, access_token: accessToken } };
    const attempts: [string, Request][] = [
      ["a key in the query string", request("POST", stuffed)],
      ["a key in the body", request("POST", "?tools=lean", {}, inBody)],
      ["a key as basic auth", request("POST", "?tools=lean", { authorization: `Basic ${Buffer.from(`${apiKey}:`).toString("base64")}` })],
      ["an empty bearer", request("POST", "?tools=lean", { authorization: "Bearer " })],
      ["a key in a cookie", request("POST", "?tools=lean", { cookie: `api_key=${apiKey}; tact_session=${accessToken}` })],
      ["a key in a look-alike header", request("POST", "?tools=lean", { "x-api-token": apiKey, "proxy-authorization": `Bearer ${apiKey}` })],
    ];
    for (const [label, attempt] of attempts) {
      const response = await POST(attempt);
      expect(response.status, label).toBe(401);
      expect(response.headers.get("www-authenticate"), label).toMatch(CHALLENGE);
      const body = (await response.json()) as { ok: boolean; error: { code: string }; result?: unknown };
      expect(body.ok, label).toBe(false);
      expect(body.result, label).toBeUndefined();
    }
  });

  it("answers 401 with the challenge for a key or token that is wrong, revoked or forged, lean or not", async () => {
    const forged = `${accessToken.slice(0, -4)}${accessToken.endsWith("AAAA") ? "BBBB" : "AAAA"}`;
    const credentials: [string, string][] = [
      ["a revoked key", `Bearer ${revokedKey}`],
      ["an unknown key", `Bearer tct_live_${"x".repeat(32)}`],
      ["a malformed key", "Bearer lean"],
      ["a forged token", `Bearer ${forged}`],
      ["a token prefix alone", "Bearer tca_"],
      ["a token with a key appended", `Bearer tca_${apiKey}`],
    ];
    for (const [label, authorization] of credentials) {
      for (const query of ["?tools=lean", ""]) {
        for (const [method, handler] of [["POST", POST], ["GET", GET], ["DELETE", DELETE]] as const) {
          const response = await handler(request(method, query, { authorization }));
          expect(response.status, `${label} ${method} ${query}`).toBe(401);
          expect(response.headers.get("www-authenticate"), `${label} ${method} ${query}`).toMatch(CHALLENGE);
        }
      }
    }
    // No credential at all: the same answer on all three methods.
    for (const [method, handler] of [["POST", POST], ["GET", GET], ["DELETE", DELETE]] as const) {
      const response = await handler(request(method, "?tools=lean"));
      expect(response.status, method).toBe(401);
      expect(response.headers.get("www-authenticate"), method).toMatch(CHALLENGE);
    }
  });

  it("stops serving a token the moment its connection is revoked", async () => {
    const other = await store.upsertUser({ email: `attack-revoked-${Math.random()}@example.com` });
    const token = await mintAccessToken(other.id);
    expect(await names("?tools=lean", { authorization: `Bearer ${token}` })).toEqual([...LEAN_TOOL_NAMES]);
    await revokeGrants(store, other.id);
    const response = await POST(request("POST", "?tools=lean", { authorization: `Bearer ${token}` }));
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toMatch(CHALLENGE);
  });

  it("offers no stream and no session in lean mode either: 405 once signed in", async () => {
    for (const handler of [GET, DELETE]) {
      const response = await handler(request(handler === GET ? "GET" : "DELETE", "?tools=lean", { authorization: `Bearer ${apiKey}` }));
      expect(response.status).toBe(405);
      expect(response.headers.get("allow")).toBe("POST, OPTIONS");
      expect(await response.text()).toBe("");
    }
  });
});
