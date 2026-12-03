import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { LocalStore } from "../src/lib/store/local";
import { executeTool } from "../src/lib/tools/execute";
import type { Store } from "../src/lib/store/types";
import { currentPeriod } from "../src/lib/usage";
import type { UsageRecord } from "../src/lib/types";

const dirs: string[] = [];

/**
 * A real LocalStore with only the completion failures injected. `before`
 * failures happen before the write; `after` failures happen after the write
 * committed, simulating a lost response.
 */
class FlakyCompletionStore extends LocalStore {
  failuresBefore: number;
  failuresAfter: number;

  constructor(dir: string, before: number, after: number) {
    super(dir);
    this.failuresBefore = before;
    this.failuresAfter = after;
  }

  override async completeUsage(
    record: Omit<UsageRecord, "completed_at">,
    input: { tokensIn: number; tokensOut: number; latencyMs: number },
  ): Promise<void> {
    if (this.failuresBefore > 0) {
      this.failuresBefore -= 1;
      throw new Error("completion write failed before commit");
    }
    await super.completeUsage(record, input);
    if (this.failuresAfter > 0) {
      this.failuresAfter -= 1;
      throw new Error("completion response lost after commit");
    }
  }
}

async function fresh(before: number, after = 0) {
  const dir = await mkdtemp(path.join(tmpdir(), "taste-completion-"));
  dirs.push(dir);
  const store = new FlakyCompletionStore(dir, before, after);
  const user = await store.upsertUser({ email: `recovery-${Date.now()}-${Math.random()}@example.com` });
  return { store, userId: user.id };
}

function run(store: Store, userId: string) {
  return executeTool({
    tool: "pick_fonts",
    input: { vibe: "recovery, editorial", industry: "developer tools", use_case: "landing", count: 1 },
    store,
    userId,
    apiKeyId: null,
    plan: "free",
    appUrl: "https://taste.dev",
  });
}

afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("a successful call is never left unrecorded", () => {
  it("records the call on the retry after the first completion write fails", async () => {
    const { store, userId } = await fresh(1);
    const result = await run(store, userId);
    expect(result.cached).toBe(false);

    const recent = await store.recentUsage(userId, 5);
    expect(recent).toHaveLength(1);
    expect(recent[0].completed_at).toBeTruthy();
    expect(await store.countBillableUsage(userId, currentPeriod())).toBe(1);
    expect((await store.usageSummary(userId, currentPeriod())).total).toBe(1);
  });

  it("updates the same row when the first write committed but its response was lost", async () => {
    const { store, userId } = await fresh(0, 1);
    const result = await run(store, userId);
    expect(result.cached).toBe(false);

    const recent = await store.recentUsage(userId, 5);
    expect(recent).toHaveLength(1);
    expect(recent[0].completed_at).toBeTruthy();
    expect(await store.countBillableUsage(userId, currentPeriod())).toBe(1);
  });

  it("never returns a second row when both committed writes lose their responses", async () => {
    const { store, userId } = await fresh(0, 2);

    await expect(run(store, userId)).rejects.toMatchObject({
      status: 503,
      code: "usage_unrecorded",
      retryable: true,
    });

    // The upsert is keyed by the reservation id, so the committed row is the
    // only one. No 200 was returned, so this is an explicit retryable failure.
    const recent = await store.recentUsage(userId, 5);
    expect(recent).toHaveLength(1);
    expect(recent[0].completed_at).toBeTruthy();
    expect(await store.countBillableUsage(userId, currentPeriod())).toBe(1);

    // The 503 promised a free retry: it is served from cache and records a
    // completed, non-billable row, so quota still counts one unit.
    const retry = await run(store, userId);
    expect(retry.cached).toBe(true);
    expect(await store.recentUsage(userId, 5)).toHaveLength(2);
    expect(await store.countBillableUsage(userId, currentPeriod())).toBe(1);
    expect((await store.usageSummary(userId, currentPeriod())).billable).toBe(1);
  });

  it("does not return 200 when neither completion attempt can write", async () => {
    const { store, userId } = await fresh(2);

    await expect(run(store, userId)).rejects.toMatchObject({
      status: 503,
      code: "usage_unrecorded",
      retryable: true,
    });
    expect(await store.recentUsage(userId, 5)).toEqual([]);
    // The reservation stays a hold: deleting it could erase a write that
    // actually committed. Quota therefore counts one unit (G9).
    expect(await store.countBillableUsage(userId, currentPeriod())).toBe(1);
  });
});
