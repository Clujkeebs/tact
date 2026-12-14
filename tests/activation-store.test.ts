import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { loadActivation, loadDashboardData, windowTotals } from "../src/lib/dashboard";
import { getStore } from "../src/lib/store";
import { LocalStore } from "../src/lib/store/local";
import { currentPeriod } from "../src/lib/usage";
import type { UsageRecord } from "../src/lib/types";

const dirs: string[] = [];

async function fresh() {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-activation-"));
  dirs.push(dir);
  process.env.LOCAL_DATA_DIR = dir;
  const store = getStore();
  const user = await store.upsertUser({
    email: `activation-${Date.now()}-${Math.random()}@example.com`,
  });
  return { store, userId: user.id };
}

/** A usage row for the agent's `start` call unless a test names another tool. */
function hold(userId: string, tool = "start"): Omit<UsageRecord, "id" | "completed_at"> {
  return {
    user_id: userId,
    api_key_id: null,
    tool,
    tokens_in: 0,
    tokens_out: 0,
    latency_ms: 0,
    cached: false,
    billable: true,
    period_month: currentPeriod(),
    created_at: new Date().toISOString(),
  };
}

afterAll(async () => {
  delete process.env.LOCAL_DATA_DIR;
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("activation counts completed calls, not quota holds", () => {
  it("does not activate on a reservation, even though quota is consumed", async () => {
    const { store, userId } = await fresh();
    const reservation = await store.reserveUsage(hold(userId), 50);
    expect(reservation.allowed).toBe(true);
    expect(reservation.id).toBeTruthy();

    expect(await loadActivation(userId)).toEqual({ activated: false, latest: null });
    const data = await loadDashboardData(userId, "free");
    expect(data.activated).toBe(false);
    expect(data.recent).toEqual([]);
    // The hold is not a call anywhere a call is reported.
    expect(data.summary.total).toBe(0);
    expect(data.summary.billable).toBe(0);
    const today = new Date().toISOString().slice(0, 10);
    expect(data.days.find((day) => day.date === today)?.calls ?? 0).toBe(0);
    expect(windowTotals(data.days)).toEqual({ total: 0, billable: 0 });
    // The hold still protects the monthly cap.
    expect(data.quota.used).toBe(1);
  });

  it("activates on the completed call and ignores a later released hold", async () => {
    const { store, userId } = await fresh();
    const first = await store.reserveUsage(hold(userId), 50);
    await store.completeUsage({ id: first.id!, ...hold(userId) }, { tokensIn: 0, tokensOut: 0, latencyMs: 12 });

    const snapshot = await loadActivation(userId);
    expect(snapshot.activated).toBe(true);
    expect(snapshot.latest).toMatchObject({ tool: "start", latency_ms: 12, billable: true });
    expect((await store.recentUsage(userId, 5))[0]?.completed_at).toBeTruthy();
    const summary = await store.usageSummary(userId, currentPeriod());
    expect(summary.total).toBe(1);
    expect(summary.billable).toBe(1);
    const data = await loadDashboardData(userId, "free");
    expect(windowTotals(data.days)).toEqual({ total: 1, billable: 1 });
    expect(data.days.at(-1)?.calls).toBe(1);

    const second = await store.reserveUsage(hold(userId), 50);
    await store.releaseUsage(second.id!);
    expect((await store.recentUsage(userId, 5)).map((row) => row.id)).toEqual([first.id]);
    expect((await loadActivation(userId)).activated).toBe(true);
  });

  it("treats a cache hit as completed at insert", async () => {
    const { store, userId } = await fresh();
    await store.recordUsage({ ...hold(userId), cached: true, billable: false, latency_ms: 3 });

    const snapshot = await loadActivation(userId);
    expect(snapshot).toMatchObject({
      activated: true,
      latest: { cached: true, billable: false, latency_ms: 3 },
    });
  });

  it("stays inactive after a failed call releases its hold", async () => {
    const { store, userId } = await fresh();
    const reservation = await store.reserveUsage(hold(userId), 50);
    await store.releaseUsage(reservation.id!);

    expect(await loadActivation(userId)).toEqual({ activated: false, latest: null });
    expect((await loadDashboardData(userId, "free")).recent).toEqual([]);
  });

  it("recreates a released reservation as completed under the same id", async () => {
    const { store, userId } = await fresh();
    const reservation = await store.reserveUsage(hold(userId), 50);
    await store.releaseUsage(reservation.id!);

    await store.completeUsage(
      { id: reservation.id!, ...hold(userId) },
      { tokensIn: 0, tokensOut: 0, latencyMs: 5 },
    );
    const recent = await store.recentUsage(userId, 5);
    expect(recent).toHaveLength(1);
    expect(recent[0].id).toBe(reservation.id);
  });

  it("keeps a completed call outside the 14-day total while the month keeps it", async () => {
    const { store, userId } = await fresh();
    const old = new Date(Date.now() - 20 * 86_400_000).toISOString();
    await store.recordUsage({ ...hold(userId), created_at: old });

    const data = await loadDashboardData(userId, "free");
    expect(data.summary.total).toBe(1);
    expect(windowTotals(data.days)).toEqual({ total: 0, billable: 0 });
  });
});

describe("activation is the agent's first start, not any call", () => {
  it("stays inactive after a design tool call on its own", async () => {
    const { store, userId } = await fresh();
    await store.recordUsage(hold(userId, "pick_fonts"));

    expect(await loadActivation(userId)).toEqual({ activated: false, latest: null });
    const data = await loadDashboardData(userId, "free");
    expect(data.activated).toBe(false);
    // The call still happened: it is listed and counted, it just proves no agent.
    expect(data.recent.map((row) => row.tool)).toEqual(["pick_fonts"]);
    expect(data.summary.total).toBe(1);
  });

  it("finds the start call beneath newer design tool calls and reports it, not them", async () => {
    const { store, userId } = await fresh();
    const now = Date.now();
    await store.recordUsage({ ...hold(userId), latency_ms: 21, created_at: new Date(now - 60_000).toISOString() });
    for (let index = 0; index < 3; index += 1) {
      await store.recordUsage({ ...hold(userId, "audit_page"), created_at: new Date(now - index * 1000).toISOString() });
    }

    const snapshot = await loadActivation(userId);
    expect(snapshot.activated).toBe(true);
    expect(snapshot.latest).toMatchObject({ tool: "start", latency_ms: 21 });
    expect((await loadDashboardData(userId, "free")).activated).toBe(true);
  });

  it("lists eight recent calls however far back the activation check reads", async () => {
    const { store, userId } = await fresh();
    const now = Date.now();
    for (let index = 0; index < 12; index += 1) {
      await store.recordUsage({ ...hold(userId, "pick_fonts"), created_at: new Date(now - index * 1000).toISOString() });
    }

    const data = await loadDashboardData(userId, "free");
    expect(data.recent).toHaveLength(8);
    expect(data.summary.total).toBe(12);
    expect(data.activated).toBe(false);
  });
});

describe("the completed marker survives the disk", () => {
  async function dir() {
    const created = await mkdtemp(path.join(tmpdir(), "tact-activation-disk-"));
    dirs.push(created);
    return created;
  }

  it("keeps a completed call visible after the store reopens", async () => {
    const dataDir = await dir();
    const store = new LocalStore(dataDir);
    const user = await store.upsertUser({ email: `reopen-${Date.now()}@example.com` });
    const reservation = await store.reserveUsage(hold(user.id), 50);
    await store.completeUsage({ id: reservation.id!, ...hold(user.id) }, { tokensIn: 0, tokensOut: 0, latencyMs: 40 });

    const reopened = new LocalStore(dataDir);
    const [row] = await reopened.recentUsage(user.id, 5);
    expect(row.id).toBe(reservation.id);
    expect(row.completed_at).toBeTruthy();
  });

  it("backfills a row written before the marker existed", async () => {
    const dataDir = await dir();
    const store = new LocalStore(dataDir);
    const user = await store.upsertUser({ email: `legacy-${Date.now()}@example.com` });
    await store.recordUsage(hold(user.id));

    const file = path.join(dataDir, "store.json");
    const raw = JSON.parse(await readFile(file, "utf8")) as {
      version?: number;
      usage_logs: { completed_at?: string }[];
    };
    raw.version = 1;
    delete raw.usage_logs[0].completed_at;
    await writeFile(file, JSON.stringify(raw));

    const [row] = await new LocalStore(dataDir).recentUsage(user.id, 5);
    expect(row.completed_at).toBe(row.created_at);
  });

  it("never turns a hold written after the marker into a call", async () => {
    const dataDir = await dir();
    const store = new LocalStore(dataDir);
    const user = await store.upsertUser({ email: `hold-kept-${Date.now()}@example.com` });
    const reservation = await store.reserveUsage(hold(user.id), 50);
    expect(reservation.id).toBeTruthy();

    const reopened = new LocalStore(dataDir);
    expect(await reopened.recentUsage(user.id, 5)).toEqual([]);
    expect((await reopened.usageSummary(user.id, currentPeriod())).total).toBe(0);
    expect((await reopened.usageByDay(user.id, 14)).reduce((sum, day) => sum + day.calls, 0)).toBe(0);
    // Quota still counts the hold; it is capacity, not a completed call.
    expect(await reopened.countBillableUsage(user.id, currentPeriod())).toBe(1);
  });
});
