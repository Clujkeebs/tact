import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { authenticateApiRequest } from "../src/lib/api/http";
import { keyPepper } from "../src/lib/env";
import { generateApiKey } from "../src/lib/keys";
import { checkRateLimit, resetRateLimits } from "../src/lib/ratelimit";
import { LocalStore } from "../src/lib/store/local";
import type { Store } from "../src/lib/store/types";
import { executeTool } from "../src/lib/tools/execute";
import type { UsageRecord } from "../src/lib/types";
import { toolEnvelope } from "../src/lib/api/envelope";
import type { ExecutionResult } from "../src/lib/tools/execute";
import { assertQuota, buildUpgradeBlock, currentPeriod, getQuota, UsageLimitError } from "../src/lib/usage";
import { safeFetchHtml } from "../src/lib/fetch-safe";

const dirs: string[] = [];

beforeAll(() => {
  process.env.AUTH_SECRET = "test-session-secret-abcdefghijklmnop";
  process.env.API_KEY_PEPPER = "test-pepper-0123456789";
  delete process.env.ANTHROPIC_API_KEY;
});

afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

async function freshStore(): Promise<{ store: LocalStore; userId: string }> {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-usage-"));
  dirs.push(dir);
  const store = new LocalStore(dir);
  const user = await store.upsertUser({ email: `user-${Date.now()}-${Math.random()}@example.com` });
  return { store, userId: user.id };
}

/** Hold both cache lookups until each request has missed, so the race is real. */
function withCacheBarrier(store: Store): Store {
  let misses = 0;
  let open!: () => void;
  const gate = new Promise<void>((resolve) => {
    open = resolve;
  });
  return new Proxy(store, {
    get(target, prop) {
      if (prop === "cacheGet") {
        return async (key: string) => {
          misses += 1;
          if (misses === 2) open();
          await gate;
          return target.cacheGet(key);
        };
      }
      const value = Reflect.get(target, prop) as unknown;
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

function usage(userId: string, tool = "pick_fonts"): Omit<UsageRecord, "id" | "completed_at"> {
  return {
    user_id: userId,
    api_key_id: null,
    tool,
    tokens_in: 0,
    tokens_out: 0,
    latency_ms: 4,
    cached: false,
    billable: true,
    period_month: currentPeriod(),
    created_at: new Date().toISOString(),
  };
}

describe("quotas", () => {
  it("blocks the 51st billable call on Free and returns a quotable upgrade message", async () => {
    const { store, userId } = await freshStore();
    for (let i = 0; i < 50; i += 1) await store.recordUsage(usage(userId));

    const quota = await getQuota(store, userId, "free", "pick_fonts");
    expect(quota.used).toBe(50);
    expect(quota.limit).toBe(50);
    expect(quota.remaining).toBe(0);
    expect(quota.allowed).toBe(false);

    await expect(assertQuota(store, userId, "free", "pick_fonts", "https://tact.dev")).rejects.toBeInstanceOf(
      UsageLimitError,
    );

    try {
      await assertQuota(store, userId, "free", "pick_fonts", "https://tact.dev");
      throw new Error("expected a limit error");
    } catch (error) {
      const limit = error as UsageLimitError;
      expect(limit.code).toBe("usage_limit_exceeded");
      expect(limit.details.upgrade.message).toContain("$7");
      expect(limit.details.upgrade.url).toBe("https://tact.dev/pricing?buy=pro");
      expect(limit.details.upgrade.plans.map((plan) => plan.plan)).toEqual(["pro", "builder"]);
      expect(limit.details.resets_at).toMatch(/^\d{4}-\d{2}-01T/);
    }
  });

  it("reserves the final unit atomically when two calls race", async () => {
    const { store, userId } = await freshStore();
    for (let i = 0; i < 49; i += 1) await store.recordUsage(usage(userId));
    const barred = withCacheBarrier(store);

    const settled = await Promise.allSettled([
      executeTool({
        tool: "pick_fonts",
        input: { vibe: "editorial and sharp", count: 1 },
        store: barred,
        userId,
        apiKeyId: null,
        plan: "free",
        appUrl: "https://tact.dev",
      }),
      executeTool({
        tool: "pick_fonts",
        input: { vibe: "warm and human", count: 1 },
        store: barred,
        userId,
        apiKeyId: null,
        plan: "free",
        appUrl: "https://tact.dev",
      }),
    ]);

    const fulfilled = settled.filter((result) => result.status === "fulfilled");
    const rejected = settled.filter((result) => result.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(UsageLimitError);
    expect(await store.countBillableUsage(userId, currentPeriod())).toBe(50);
  });

  it("allows both calls when two units remain", async () => {
    const { store, userId } = await freshStore();
    for (let i = 0; i < 48; i += 1) await store.recordUsage(usage(userId));
    const barred = withCacheBarrier(store);

    const settled = await Promise.all([
      executeTool({
        tool: "pick_fonts",
        input: { vibe: "quiet editorial", count: 1 },
        store: barred,
        userId,
        apiKeyId: null,
        plan: "free",
        appUrl: "https://tact.dev",
      }),
      executeTool({
        tool: "pick_fonts",
        input: { vibe: "bright technical", count: 1 },
        store: barred,
        userId,
        apiKeyId: null,
        plan: "free",
        appUrl: "https://tact.dev",
      }),
    ]);

    expect(settled.map((result) => result.quota.used).sort()).toEqual([49, 50]);
    expect(await store.countBillableUsage(userId, currentPeriod())).toBe(50);
  });

  it("reserves atomically when identical calls both miss the cache", async () => {
    const { store, userId } = await freshStore();
    for (let i = 0; i < 49; i += 1) await store.recordUsage(usage(userId));
    const barred = withCacheBarrier(store);
    const input = { vibe: "identical cache race", count: 1 };

    const settled = await Promise.allSettled([
      executeTool({ tool: "pick_fonts", input, store: barred, userId, apiKeyId: null, plan: "free", appUrl: "https://tact.dev" }),
      executeTool({ tool: "pick_fonts", input, store: barred, userId, apiKeyId: null, plan: "free", appUrl: "https://tact.dev" }),
    ]);

    expect(settled.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejected = settled.filter((result) => result.status === "rejected");
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(UsageLimitError);
    expect(await store.countBillableUsage(userId, currentPeriod())).toBe(50);
  });

  it("releases a failed handler's unit and restores capacity", async () => {
    const { store, userId } = await freshStore();
    for (let i = 0; i < 49; i += 1) await store.recordUsage(usage(userId));

    await expect(
      executeTool({
        tool: "audit_page",
        input: { url: "http://127.0.0.1:9/" },
        store,
        userId,
        apiKeyId: null,
        plan: "free",
        appUrl: "https://tact.dev",
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(await store.countBillableUsage(userId, currentPeriod())).toBe(49);

    const next = await executeTool({
      tool: "pick_fonts",
      input: { vibe: "after a failed handler", count: 1 },
      store,
      userId,
      apiKeyId: null,
      plan: "free",
      appUrl: "https://tact.dev",
    });
    expect(next.quota.used).toBe(50);
    expect(await store.countBillableUsage(userId, currentPeriod())).toBe(50);
  });

  it("releases a reservation idempotently without double-counting", async () => {
    const { store, userId } = await freshStore();
    for (let i = 0; i < 49; i += 1) await store.recordUsage(usage(userId));

    const reservation = await store.reserveUsage(usage(userId), 50);
    expect(reservation.allowed).toBe(true);
    expect(reservation.id).toBeTruthy();
    expect(await store.countBillableUsage(userId, currentPeriod())).toBe(50);

    await store.releaseUsage(reservation.id!);
    await store.releaseUsage(reservation.id!);
    expect(await store.countBillableUsage(userId, currentPeriod())).toBe(49);

    const replacement = await store.reserveUsage(usage(userId), 50);
    expect(replacement.allowed).toBe(true);
    expect(replacement.used).toBe(50);
    expect(await store.countBillableUsage(userId, currentPeriod())).toBe(50);
  });

  it("still allows a cached call at the limit, because cache hits are free", async () => {
    const { store, userId } = await freshStore();
    const input = { vibe: "editorial, confident", industry: "media", count: 1 };

    const first = await executeTool({
      tool: "pick_fonts",
      input,
      store,
      userId,
      apiKeyId: null,
      plan: "free",
      appUrl: "https://tact.dev",
    });
    expect(first.cached).toBe(false);

    for (let i = 0; i < 49; i += 1) await store.recordUsage(usage(userId));
    expect((await getQuota(store, userId, "free", "pick_fonts")).used).toBe(50);

    const cached = await executeTool({
      tool: "pick_fonts",
      input,
      store,
      userId,
      apiKeyId: null,
      plan: "free",
      appUrl: "https://tact.dev",
    });
    expect(cached.cached).toBe(true);
    expect(await store.countBillableUsage(userId, currentPeriod())).toBe(50);

    await expect(
      executeTool({
        tool: "pick_fonts",
        input: { vibe: "warm and human", count: 1 },
        store,
        userId,
        apiKeyId: null,
        plan: "free",
        appUrl: "https://tact.dev",
      }),
    ).rejects.toBeInstanceOf(UsageLimitError);
  });

  it("does not double-bill a repeat call (cache hit)", async () => {
    const { store, userId } = await freshStore();
    const input = { mood: "calm, premium", scheme: "dark" as const, count: 1 };
    const args = {
      tool: "pick_colors" as const,
      input,
      store,
      userId,
      apiKeyId: null,
      plan: "free" as const,
      appUrl: "https://tact.dev",
    };
    const one = await executeTool(args);
    const two = await executeTool(args);
    expect(one.cached).toBe(false);
    expect(two.cached).toBe(true);
    expect(await store.countBillableUsage(userId, currentPeriod())).toBe(1);
    expect(two.quota.used).toBe(1);
  });

  it("stores formula-built copy for ten minutes, not the tool's week", async () => {
    const { store, userId } = await freshStore();
    const set = vi.spyOn(store, "cacheSet");
    const args = {
      tool: "optimize_copy" as const,
      input: { kind: "headline" as const, product: "Ledgerline, bookkeeping for freelancers", count: 2 },
      store,
      userId,
      apiKeyId: null,
      plan: "free" as const,
      appUrl: "https://tact.dev",
    };
    const one = await executeTool(args);
    expect(one.cached).toBe(false);
    expect(set).toHaveBeenCalledTimes(1);
    expect(set.mock.calls[0][0].ttlSeconds).toBe(600);
    // A repeat inside the ten minutes is still a free cache hit.
    const two = await executeTool(args);
    expect(two.cached).toBe(true);
    expect(await store.countBillableUsage(userId, currentPeriod())).toBe(1);
    set.mockRestore();
  });

  it("treats audit_page as unlimited on Builder while other tools still count", async () => {
    const stub = { countBillableUsage: async () => 99_999 } as unknown as Store;
    const builderAudit = await getQuota(stub, "user", "builder", "audit_page");
    expect(builderAudit.unlimited).toBe(true);
    expect(builderAudit.allowed).toBe(true);
    await expect(assertQuota(stub, "user", "builder", "audit_page", "https://tact.dev")).resolves.toBeTruthy();

    await expect(assertQuota(stub, "user", "builder", "pick_fonts", "https://tact.dev")).rejects.toBeInstanceOf(
      UsageLimitError,
    );
    await expect(assertQuota(stub, "user", "pro", "audit_page", "https://tact.dev")).rejects.toBeInstanceOf(
      UsageLimitError,
    );
  });
});

describe("upgrade messaging", () => {
  const base = {
    plan: "free" as const,
    used: 50,
    limit: 50,
    period: "2026-12",
    appUrl: "https://tact.dev",
    tool: "pick_fonts",
  };

  it("uses the next calendar month, not the current one, as the reset date", () => {
    const block = buildUpgradeBlock(base);
    expect(block.resets_at).toBe("2027-01-01T00:00:00.000Z");
    expect(block.message).toContain("resets 2027-01-01");
    expect(block.message).toContain("$7");
    expect(block.url).toBe("https://tact.dev/pricing?buy=pro");
  });

  it("does not tell a Builder customer to upgrade to Builder", () => {
    const block = buildUpgradeBlock({ ...base, plan: "builder", used: 10_000, limit: 10_000 });
    expect(block.recommended_plan).toBeNull();
    expect(block.plans).toEqual([]);
    expect(block.url).toBe("https://tact.dev/pricing");
    expect(block.message).toContain("highest self-serve plan");
    expect(block.message).not.toContain("upgrade to Builder");
  });

  it("only advertises an upgrade once the quota is actually exhausted", () => {
    const almost = {
      plan: "free" as const,
      period: "2026-12",
      used: 45,
      limit: 50,
      remaining: 5,
      unlimited: false,
      allowed: true,
      resets_at: "2027-01-01T00:00:00.000Z",
    };
    const result = {
      tool: "pick_fonts",
      output: { pairs: [] },
      cached: false,
      latencyMs: 1,
      tokensIn: 0,
      tokensOut: 0,
      model: null,
      quota: almost,
      requestId: "req",
      version: "2026-12-01",
    } as unknown as ExecutionResult;

    expect("upgrade" in toolEnvelope(result, "https://tact.dev").meta).toBe(false);

    const exhausted = { ...almost, used: 50, remaining: 0, allowed: false };
    const envelope = toolEnvelope({ ...result, quota: exhausted }, "https://tact.dev");
    expect("upgrade" in envelope.meta).toBe(true);
    expect(envelope.meta.usage.remaining).toBe(0);
    // The field is a monthly quota meter, not a completed-call count.
    expect(envelope.meta.usage.basis).toBe("quota");
    expect(envelope.meta.usage.window).toBe("month");
  });
});

describe("api key auth", () => {
  it("accepts a valid key, rejects revocation and unknown keys", async () => {
    const { store, userId } = await freshStore();
    const generated = generateApiKey(keyPepper());
    await store.createApiKey({
      userId,
      name: "test",
      hash: generated.hash,
      prefix: generated.prefix,
      lastFour: generated.lastFour,
    });

    const request = new Request("https://tact.dev/api/v1/pick_fonts", {
      method: "POST",
      headers: { authorization: `Bearer ${generated.plain}` },
    });
    const auth = await authenticateApiRequest(request, store);
    expect(auth.ok).toBe(true);
    if (auth.ok) {
      expect(auth.user.id).toBe(userId);
      expect(auth.account.plan).toBe("free");
      expect(auth.rate.limit).toBe(30);
    }

    const unknown = await authenticateApiRequest(
      new Request("https://tact.dev/api/v1/pick_fonts", {
        headers: { authorization: `Bearer tct_live_${"a".repeat(32)}` },
      }),
      store,
    );
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.response.status).toBe(401);

    const missing = await authenticateApiRequest(new Request("https://tact.dev/api/v1/pick_fonts"), store);
    expect(missing.ok).toBe(false);

    await store.revokeApiKeys(userId);
    const revoked = await authenticateApiRequest(request, store);
    expect(revoked.ok).toBe(false);
    if (!revoked.ok) {
      const body = (await revoked.response.json()) as { error: { code: string } };
      expect(body.error.code).toBe("revoked_api_key");
    }
  });
});

describe("rate limiting", () => {
  it("blocks beyond the per-minute ceiling and reports a retry", () => {
    resetRateLimits();
    const now = Date.now();
    for (let i = 0; i < 30; i += 1) {
      expect(checkRateLimit("unit-test", 30, 60_000, now).allowed).toBe(true);
    }
    const blocked = checkRateLimit("unit-test", 30, 60_000, now);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });
});

describe("SSRF protection", () => {
  it("refuses loopback, link-local and non-http URLs before any request", async () => {
    await expect(safeFetchHtml("http://127.0.0.1:3000")).rejects.toThrow(/private/i);
    await expect(safeFetchHtml("http://localhost:3000")).rejects.toThrow(/local/i);
    await expect(safeFetchHtml("http://169.254.169.254/latest/meta-data")).rejects.toThrow(/private/i);
    await expect(safeFetchHtml("http://10.0.0.5/admin")).rejects.toThrow(/private/i);
    await expect(safeFetchHtml("file:///etc/passwd")).rejects.toThrow(/http/i);
  });

  it("rejects IPv6 forms that embed a private IPv4 address", async () => {
    await expect(safeFetchHtml("http://[::1]/")).rejects.toThrow(/private/i);
    await expect(safeFetchHtml("http://[::ffff:127.0.0.1]/")).rejects.toThrow(/private/i);
    await expect(safeFetchHtml("http://[::ffff:7f00:1]/")).rejects.toThrow(/private/i);
    await expect(safeFetchHtml("http://[::127.0.0.1]/")).rejects.toThrow(/private/i);
    await expect(safeFetchHtml("http://[64:ff9b::7f00:1]/")).rejects.toThrow(/private/i);
    await expect(safeFetchHtml("http://[2002:7f00:1::]/")).rejects.toThrow(/private/i);
  });

  it("re-checks a redirect target instead of following it blindly", async () => {
    const originalFetch = globalThis.fetch;
    const calls = vi.fn(async () =>
      new Response(null, {
        status: 302,
        headers: { location: "http://127.0.0.1/private" },
      }),
    );
    vi.stubGlobal("fetch", calls);

    try {
      await expect(safeFetchHtml("http://93.184.216.34/")).rejects.toThrow(/private/i);
      expect(calls).toHaveBeenCalledTimes(1);
    } finally {
      vi.stubGlobal("fetch", originalFetch);
    }
  });
});

describe("self-hosted deployments (TACT_UNMETERED)", () => {
  it("lifts the monthly quota for every account only when TACT_UNMETERED=true", async () => {
    const { store, userId } = await freshStore();
    for (let i = 0; i < 50; i += 1) await store.recordUsage(usage(userId));
    const metered = await getQuota(store, userId, "free", "pick_fonts");
    expect(metered.allowed).toBe(false);

    vi.stubEnv("TACT_UNMETERED", "true");
    try {
      const own = await getQuota(store, userId, "free", "pick_fonts");
      expect(own.unlimited).toBe(true);
      expect(own.allowed).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }

    vi.stubEnv("TACT_UNMETERED", "1");
    try {
      expect((await getQuota(store, userId, "free", "pick_fonts")).allowed).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
