import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { routeForGoal } from "../src/lib/agent/inventory";
import { listRuns } from "../src/lib/agent/run";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { resetRateLimits } from "../src/lib/ratelimit";
import { LocalStore } from "../src/lib/store/local";
import type { Plan } from "../src/lib/types";

/**
 * What start costs: one call from the month when it returns a run, and
 * nothing when it fails. The routing step is replaced by a spy so one start
 * can be made to fail part way through, after its call was reserved.
 */
vi.mock("../src/lib/agent/inventory", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lib/agent/inventory")>();
  return { ...actual, routeForGoal: vi.fn(actual.routeForGoal) };
});

const dirs: string[] = [];
const NOW = new Date("2026-12-10T00:00:00.000Z");
const PERIOD = "2026-12";
const BUG = "fix the stripe webhook bug in checkout";

async function freshStore(): Promise<LocalStore> {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-metering-"));
  dirs.push(dir);
  return new LocalStore(dir);
}

async function connect(store: LocalStore, options: { plan?: Plan; admin?: boolean } = {}) {
  const user = await store.upsertUser({ email: `metering-${Math.random()}@example.com` });
  const server = createTactMcpServer({ store, userId: user.id, apiKeyId: null, plan: options.plan ?? "free", appUrl: "https://tact.dev", now: NOW, admin: options.admin });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "tact-metering-test", version: "1.0.0" });
  await client.connect(clientTransport);
  return {
    userId: user.id,
    async call(name: string, args: Record<string, unknown>) {
      const result = await client.callTool({ name, arguments: args });
      const text = (result.content as { type: string; text?: string }[]).find((block) => block.type === "text")?.text ?? "";
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a tool reply is whatever JSON the tool returned
      return { isError: result.isError === true, text, body: (text.startsWith("{") ? JSON.parse(text) : {}) as any };
    },
    async close() {
      await client.close();
      await server.close();
    },
  };
}

/** Uses `count` calls of the month directly, the way finished calls are stored. */
async function useCalls(store: LocalStore, userId: string, count: number) {
  for (let index = 0; index < count; index += 1) {
    await store.recordUsage({
      user_id: userId,
      api_key_id: null,
      tool: "start",
      tokens_in: 0,
      tokens_out: 0,
      latency_ms: 0,
      cached: false,
      billable: true,
      period_month: PERIOD,
      created_at: NOW.toISOString(),
    });
  }
}

beforeAll(() => {
  process.env.AUTH_SECRET = "metering-test-secret-0123456789";
  process.env.API_KEY_PEPPER = "metering-test-pepper-0123456789";
  delete process.env.ANTHROPIC_API_KEY;
});

beforeEach(() => {
  resetRateLimits();
});

afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("what start costs", () => {
  it("gives the call back when start fails part way through", async () => {
    const store = await freshStore();
    const mine = await connect(store);
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      vi.mocked(routeForGoal).mockImplementationOnce(() => {
        throw new Error("routing broke");
      });
      const failed = await mine.call("start", { request: BUG });
      expect(failed.isError).toBe(true);
      expect(failed.body).toMatchObject({ ok: false, error: { code: "internal_error" } });
      expect(failed.text).not.toContain("routing broke");
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(0);
      expect(await listRuns(store, mine.userId)).toEqual([]);

      // The next start is the first one counted, not the second.
      const run = await mine.call("start", { request: BUG });
      expect(run.body.usage).toMatchObject({ used: 1, limit: 50, remaining: 49 });
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(1);
    } finally {
      errors.mockRestore();
      await mine.close();
    }
  });

  it("gives the last call of the month back too, so the retry is a full run", async () => {
    const store = await freshStore();
    const mine = await connect(store);
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await useCalls(store, mine.userId, 49);
      vi.mocked(routeForGoal).mockImplementationOnce(() => {
        throw new Error("routing broke");
      });
      expect((await mine.call("start", { request: BUG })).isError).toBe(true);
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(49);

      const last = await mine.call("start", { request: BUG });
      expect(last.body.status).toBe("ready");
      expect(last.body.usage).toMatchObject({ used: 50, remaining: 0 });
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(50);

      const over = await mine.call("start", { request: BUG });
      expect(over.body.status).toBe("limited");
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(50);
    } finally {
      errors.mockRestore();
      await mine.close();
    }
  });

  it("takes exactly one call for each run, also when several start at once", async () => {
    const store = await freshStore();
    const mine = await connect(store);
    try {
      const runs = await Promise.all(Array.from({ length: 5 }, () => mine.call("start", { request: BUG })));
      expect(runs.every((run) => run.body.status === "ready")).toBe(true);
      expect(runs.map((run) => run.body.usage.used).sort()).toEqual([1, 2, 3, 4, 5]);
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(5);
    } finally {
      await mine.close();
    }
  });

  it("at the limit, still returns the account's rules, permissions and known traps, with the price and the link", async () => {
    const store = await freshStore();
    const mine = await connect(store);
    try {
      await mine.call("remember", { kind: "rule", text: "Never push to main without asking" });
      await mine.call("remember", { kind: "permission", text: "You may run the test suite without asking" });
      await mine.call("remember", { kind: "fact", text: "The API runs on Railway" });
      const problem = { what: "The webhook signature check failed on the parsed body", fix: "Verify the signature against the raw body" };
      for (let round = 0; round < 2; round += 1) {
        const run = await mine.call("start", { request: BUG });
        await mine.call("finish", { run: run.body.run, outcome: "done", summary: "The webhook now verifies the raw body", problems: [problem], evidence: { tests: "passed" } });
      }
      await useCalls(store, mine.userId, 48);
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(50);

      const limited = await mine.call("start", { request: BUG });
      expect(limited.isError).toBe(false);
      expect(limited.body.status).toBe("limited");
      expect(limited.body.know.rules).toEqual(["Never push to main without asking"]);
      expect(limited.body.know.permissions).toEqual(["You may run the test suite without asking"]);
      expect(limited.body.know.traps).toHaveLength(1);
      expect(limited.body.know.traps[0]).toContain("Verify the signature against the raw body");
      expect(limited.body.know).not.toHaveProperty("facts");
      expect(limited.body.upgrade.message).toMatch(/\(\$\d+ a month, [\d,]+ calls\) or wait for next month\. Upgrade: https:\/\/tact\.dev\/pricing\?buy=pro$/);
      expect(limited.body.next).toContain(limited.body.upgrade.message);
      expect(limited.body.upgrade.url).toBe("https://tact.dev/pricing?buy=pro");
      expect(limited.body).not.toHaveProperty("run");
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(50);
    } finally {
      await mine.close();
    }
  });

  it("costs nothing to finish, sync a setup, save a skill or read the record, even at the limit", async () => {
    const store = await freshStore();
    const mine = await connect(store);
    try {
      const run = await mine.call("start", { request: BUG });
      await useCalls(store, mine.userId, 49);
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(50);

      const replies = [
        await mine.call("setup", { client: "claude-code", mcp_servers: [{ name: "Stripe" }] }),
        await mine.call("setup", {}),
        await mine.call("save_skill", { title: "Stripe webhook bug routine", when: "A stripe webhook bug", steps: ["Replay the event"], check: "The replay passes" }),
        await mine.call("finish", { run: run.body.run, outcome: "done", summary: "The webhook now verifies the raw body", evidence: { tests: "passed" } }),
        await mine.call("finish", { run: run.body.run, outcome: "done", summary: "The same run again" }),
      ];
      for (const reply of replies) expect(reply.isError, reply.text.slice(0, 200)).toBe(false);
      expect(replies[3].body).toMatchObject({ recorded: true });
      expect(replies[4].body).toMatchObject({ recorded: false, already: true });
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(50);
    } finally {
      await mine.close();
    }
  });

  it("never meters an admin account, and a failed start leaves nothing behind for it either", async () => {
    const store = await freshStore();
    const mine = await connect(store, { admin: true });
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await useCalls(store, mine.userId, 50);
      vi.mocked(routeForGoal).mockImplementationOnce(() => {
        throw new Error("routing broke");
      });
      expect((await mine.call("start", { request: BUG })).isError).toBe(true);

      const run = await mine.call("start", { request: BUG });
      expect(run.body.status).toBe("ready");
      expect(run.body.usage).toMatchObject({ unlimited: true });
      expect(await store.countBillableUsage(mine.userId, PERIOD)).toBe(50);
    } finally {
      errors.mockRestore();
      await mine.close();
    }
  });
});
