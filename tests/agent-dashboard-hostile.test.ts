import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AgentSection } from "../src/components/agent-section";
import { learned } from "../src/components/agent-view";
import { cleanText, cutText, type Memory } from "../src/lib/agent/memory";
import { loadAgentData } from "../src/lib/dashboard";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { localStore, type LocalStore } from "../src/lib/store/local";
import type { Plan } from "../src/lib/types";

/**
 * The dashboard's "Your agent" section shows text an agent wrote. Here an
 * agent writes the worst it can through the real tools (remember, start,
 * setup, save_skill), the page loads it the way the dashboard does, for one
 * account at a time, and the section renders it. Every string must come out as
 * plain text: no markup, no direction overrides, no half emoji, no unbounded
 * word, and nothing from another account.
 */

const HTML = '<img src=x onerror="alert(1)">';
const SCRIPT = "<script>alert(document.cookie)</script>";
const RLO = "invoice\u202Etxt.exe";
const ISOLATES = "\u2066left\u2069 \u2067right\u2069 \u2068first\u2069";
const LONE = "half\uD800pair\uDC00end";
const EMOJI = "👩\u200D💻 ship it 🚀 ❤\uFE0F\u200D🔥 👍🏽";
const ZERO_WIDTH = "zero\u200Bwidth\uFEFFhere";
const WORD = "W".repeat(5000);

const BIDI_CONTROLS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

const dirs: string[] = [];
const saved: Record<string, string | undefined> = {};
const ENV = ["LOCAL_DATA_DIR", "AUTH_SECRET", "API_KEY_PEPPER", "DATABASE_URL", "POSTGRES_URL", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
let store: LocalStore;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a tool reply is whatever JSON the tool returned
type Reply = any;

beforeAll(async () => {
  for (const key of ENV) saved[key] = process.env[key];
  const dir = await mkdtemp(path.join(tmpdir(), "tact-dashboard-hostile-"));
  dirs.push(dir);
  // Hermetic: the dashboard loader reads the same temp local store the tools write to.
  process.env.LOCAL_DATA_DIR = dir;
  process.env.AUTH_SECRET = "dashboard-hostile-secret-0123456789";
  process.env.API_KEY_PEPPER = "dashboard-hostile-pepper-0123456789";
  for (const key of ["DATABASE_URL", "POSTGRES_URL", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) delete process.env[key];
  store = localStore();
});

afterAll(async () => {
  for (const key of ENV) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })));
});

async function connect(userId: string, plan: Plan) {
  const server = createTactMcpServer({ store, userId, apiKeyId: null, plan, appUrl: "https://tact.dev" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "tact-dashboard-hostile", version: "1.0.0" });
  await client.connect(clientTransport);
  return {
    async call(name: string, args: Record<string, unknown>): Promise<{ isError: boolean; body: Reply }> {
      const result = await client.callTool({ name, arguments: args });
      const text = (result.content as { type: string; text?: string }[]).find((block) => block.type === "text")?.text ?? "";
      return { isError: result.isError === true, body: text.startsWith("{") ? JSON.parse(text) : { text } };
    },
    async close() {
      await client.close();
      await server.close();
    },
  };
}

async function render(userId: string, plan: Plan): Promise<string> {
  const data = await loadAgentData(userId);
  return renderToStaticMarkup(React.createElement(AgentSection, { plan, ...data }));
}

/** Every string anywhere in a value, so a check reads them as stored, not as JSON escapes them. */
function everyString(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(everyString);
  if (value && typeof value === "object") return Object.values(value).flatMap(everyString);
  return [];
}

/** The longest run of one character in the page: how far a single unbroken word can stretch it. */
function longestRun(html: string, character: string): number {
  return Math.max(0, ...(html.match(new RegExp(`${character}+`, "g")) ?? []).map((run) => run.length));
}

describe("hostile text an agent writes, as the dashboard shows it", () => {
  it("renders as text, bounded, with emoji whole and nothing from another account", async () => {
    const mine = (await store.upsertUser({ email: `hostile-${Math.random()}@example.com` })).id;
    const theirs = (await store.upsertUser({ email: `other-${Math.random()}@example.com` })).id;

    const agent = await connect(mine, "pro");
    try {
      const lesson = await agent.call("remember", { kind: "lesson", text: `${HTML} ${SCRIPT} ${RLO} ${LONE} ${EMOJI}` });
      expect(lesson.isError).toBe(false);
      expect(lesson.body.saved).toBe(true);
      const preference = await agent.call("remember", { kind: "preference", text: `${ISOLATES} ${ZERO_WIDTH} ${EMOJI}` });
      expect(preference.body.saved).toBe(true);

      // Too long for a memory or a request: refused as input, never thrown, nothing stored.
      for (const [tool, args] of [
        ["remember", { kind: "lesson", text: WORD }],
        ["start", { request: WORD }],
      ] as const) {
        const refused = await agent.call(tool, args);
        expect(refused.isError, tool).toBe(true);
      }

      const started = await agent.call("start", { request: `${SCRIPT} fix the ${RLO} login ${LONE} ${EMOJI}` });
      expect(started.isError).toBe(false);
      // A long request is kept, and its goal is cut to the run log's length between two characters.
      const long = await agent.call("start", { request: `x${"🚀".repeat(990)}` });
      expect(long.isError).toBe(false);

      const setup = await agent.call("setup", {
        client: "claude-code",
        model: `${HTML} ${EMOJI}`.slice(0, 60),
        skills: [{ name: WORD }, { name: SCRIPT, description: `${RLO} ${LONE}` }],
      });
      expect(setup.isError).toBe(false);
      expect(setup.body.saved).toBe(true);

      const skill = await agent.call("save_skill", {
        title: `${EMOJI} ${WORD}`,
        when: `When ${SCRIPT} ships`,
        steps: [`Run ${RLO} the suite`],
        check: "CI is green",
      });
      expect(skill.isError).toBe(false);
      expect(skill.body.saved).toBe(true);
    } finally {
      await agent.close();
    }

    const other = await connect(theirs, "free");
    try {
      await other.call("remember", { kind: "lesson", text: "OTHER-ACCOUNT lesson that only they should see" });
      await other.call("start", { request: "OTHER-ACCOUNT fix their checkout" });
      await other.call("setup", { client: "other-account-client", skills: [{ name: "other-skill" }] });
      await other.call("save_skill", { title: "OTHER-ACCOUNT release list", when: "Before their release", steps: ["Run their suite"], check: "green" });
    } finally {
      await other.close();
    }

    const html = await render(mine, "pro");

    // Markup arrives escaped.
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;alert(document.cookie)&lt;/script&gt;");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    // No direction override or isolate can flip the text around it, and no half of a surrogate pair is left.
    expect(html).not.toMatch(BIDI_CONTROLS);
    expect(html).not.toMatch(LONE_SURROGATE);
    expect(html).not.toMatch(/[\u200B\uFEFF]/);
    // Emoji, joined ones included, come out whole.
    for (const emoji of ["👩\u200D💻", "❤\uFE0F\u200D🔥", "👍🏽", "🚀"]) expect(html).toContain(emoji);
    expect(html).not.toContain("👩 💻");
    // The 5,000-character word was cut where it was written: a skill title keeps 80 units, emoji first.
    expect(cleanText(EMOJI)).toBe(EMOJI);
    expect(longestRun(html, "W")).toBe(80 - EMOJI.length - 1);
    expect(html).toContain(`${EMOJI} ${"W".repeat(80 - EMOJI.length - 1)}<`);
    // The long request's goal is 160 units at most, cut between two rockets.
    const rockets = html.match(/x(🚀)+/)?.[0] ?? "";
    expect(rockets.length).toBeLessThanOrEqual(160);
    expect(rockets.length).toBeGreaterThan(100);
    expect(rockets).not.toMatch(LONE_SURROGATE);
    // Every string the agent wrote is set inside an isolate.
    expect(html).toMatch(/<bdi>[^<]*fix the invoice txt\.exe login/);

    // Only this account.
    expect(html).not.toContain("OTHER-ACCOUNT");
    expect(html).not.toContain("other-account-client");
    const theirsHtml = await render(theirs, "free");
    expect(theirsHtml).toContain("OTHER-ACCOUNT");
    expect(theirsHtml).not.toContain("alert(");
    expect(theirsHtml).not.toContain("🚀");

    // What was stored is clean too: the page is not the only reader.
    const data = await loadAgentData(mine);
    const strings = everyString(data);
    expect(strings.length).toBeGreaterThan(20);
    for (const value of strings) {
      expect(value).not.toMatch(BIDI_CONTROLS);
      expect(value).not.toMatch(LONE_SURROGATE);
    }
    expect(data.inventory.clients["claude-code"]?.items.find((item) => item.name.startsWith("W"))?.name).toHaveLength(80);
  });

  it("cleans a memory written before remember cleaned its text", async () => {
    const userId = (await store.upsertUser({ email: `legacy-${Math.random()}@example.com` })).id;
    const legacy: Memory = {
      id: "legacy-1",
      kind: "lesson",
      text: `Old ${RLO} lesson\n\twith ${LONE} and ${ZERO_WIDTH} 👩\u200D💻`,
      scope: "global",
      source: "agent",
      created_at: new Date().toISOString(),
    };
    await store.cacheSet({ key: `mem:v1:${userId}`, tool: "memory", output: [legacy], ttlSeconds: 3600 });

    const html = await render(userId, "free");
    expect(html).toContain("Old invoice txt.exe lesson with half pair end and zero width here 👩\u200D💻");
    expect(html).not.toMatch(BIDI_CONTROLS);
    expect(html).not.toMatch(LONE_SURROGATE);
    expect(learned([legacy]).items[0]?.text).toBe("Old invoice txt.exe lesson with half pair end and zero width here 👩\u200D💻");
  });
});

describe("the text helpers every write goes through", () => {
  it("keeps the joiner inside an emoji and removes it everywhere else", () => {
    expect(cleanText("👩\u200D💻 👨\u200D👩\u200D👧 ❤\uFE0F\u200D🔥 🧑🏽\u200D🚀")).toBe("👩\u200D💻 👨\u200D👩\u200D👧 ❤\uFE0F\u200D🔥 🧑🏽\u200D🚀");
    expect(cleanText("a\u200Db")).toBe("a b");
    expect(cleanText("\u200D👩")).toBe("👩");
    expect(cleanText("👩\u200D")).toBe("👩");
    expect(cleanText("👩\u200D\u200D💻")).toBe("👩 💻");
    // Direction controls, zero-width spaces, line separators and halves of surrogate pairs still go.
    expect(cleanText(`${RLO} ${ISOLATES} ${ZERO_WIDTH} ${LONE} a\u2028b`)).toBe("invoice txt.exe left right first zero width here half pair end a b");
  });

  it("cuts between two characters as a reader sees them, within the budget", () => {
    const text = `ab👩\u200D💻cd`;
    expect(cutText(text, 100)).toBe(text);
    // The emoji is 5 units: a cut inside it drops the whole emoji.
    for (let max = 2; max < 7; max += 1) expect(cutText(text, max), String(max)).toBe("ab");
    expect(cutText(text, 7)).toBe("ab👩\u200D💻");
    expect(cutText(`x${"🚀".repeat(10)}`, 4)).toBe("x🚀");
    // A letter and its accent stay together.
    expect(cutText("e\u0301e\u0301", 3)).toBe("e\u0301");
    // A single character longer than the budget is cut by code point, never to half a pair.
    const piled = `a${"\u0301".repeat(50)}`;
    expect(cutText(piled, 10)).toHaveLength(10);
    expect(cutText(`👍${"\u0301".repeat(50)}`, 3)).toBe("👍\u0301");
    for (let max = 0; max < 30; max += 1) {
      const cut = cutText(`🚀a👩\u200D💻${"🚀".repeat(10)}`, max);
      expect(cut.length, String(max)).toBeLessThanOrEqual(max);
      expect(cut, String(max)).not.toMatch(LONE_SURROGATE);
      expect(cut.endsWith("\u200D"), String(max)).toBe(false);
    }
  });
});
