import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET } from "../src/app/api/v1/me/route";
import { keyPepper } from "../src/lib/env";
import { generateApiKey } from "../src/lib/keys";
import { getStore } from "../src/lib/store";
import { currentPeriod } from "../src/lib/usage";
import type { UsageRecord } from "../src/lib/types";

const dirs: string[] = [];
let previousDir: string | undefined;
let previousPepper: string | undefined;
let previousSupabaseUrl: string | undefined;
let previousServiceKey: string | undefined;
let previousAnonKey: string | undefined;

beforeAll(() => {
  previousDir = process.env.LOCAL_DATA_DIR;
  previousPepper = process.env.API_KEY_PEPPER;
  previousSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  previousServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  previousAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  process.env.API_KEY_PEPPER = "test-pepper-call-reporting";
  // Hermetic: the route must use the temp local store even on a configured CI.
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_ANON_KEY;
});

afterAll(async () => {
  if (previousDir === undefined) delete process.env.LOCAL_DATA_DIR;
  else process.env.LOCAL_DATA_DIR = previousDir;
  if (previousPepper === undefined) delete process.env.API_KEY_PEPPER;
  else process.env.API_KEY_PEPPER = previousPepper;
  if (previousSupabaseUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = previousSupabaseUrl;
  if (previousServiceKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  else process.env.SUPABASE_SERVICE_ROLE_KEY = previousServiceKey;
  if (previousAnonKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = previousAnonKey;
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

function usage(
  userId: string,
  createdAt = new Date().toISOString(),
): Omit<UsageRecord, "id" | "completed_at"> {
  return {
    user_id: userId,
    api_key_id: null,
    tool: "pick_fonts",
    tokens_in: 0,
    tokens_out: 0,
    latency_ms: 4,
    cached: false,
    billable: true,
    period_month: currentPeriod(),
    created_at: createdAt,
  };
}

async function account() {
  const dir = await mkdtemp(path.join(tmpdir(), "taste-reporting-"));
  dirs.push(dir);
  process.env.LOCAL_DATA_DIR = dir;
  const store = getStore();
  const user = await store.upsertUser({ email: `reporting-${Date.now()}@example.com` });
  const generated = generateApiKey(keyPepper());
  await store.createApiKey({
    userId: user.id,
    name: "reporting",
    hash: generated.hash,
    prefix: generated.prefix,
    lastFour: generated.lastFour,
  });
  return { store, user, generated };
}

function meRequest(plain: string) {
  return new Request("https://taste.dev/api/v1/me", {
    headers: { authorization: `Bearer ${plain}` },
  });
}

describe("/api/v1/me", () => {
  it("labels the quota meter and reports completed calls with the 14-day window", async () => {
    const { store, user, generated } = await account();
    const period = currentPeriod();

    await store.reserveUsage(usage(user.id), 50); // in flight, billable
    const completed = await store.reserveUsage(usage(user.id), 50);
    await store.completeUsage({ id: completed.id!, ...usage(user.id) }, {
      tokensIn: 0,
      tokensOut: 0,
      latencyMs: 9,
    });
    const old = new Date(Date.now() - 20 * 86_400_000).toISOString();
    await store.recordUsage({ ...usage(user.id, old), period_month: period });

    const response = await GET(meRequest(generated.plain));
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      usage: {
        quota: { used: number; basis: string; window: string; summary?: unknown };
        calls: {
          basis: string;
          summary_window: string;
          days_window: number;
          summary: { total: number };
          days: { calls: number }[];
          used?: unknown;
        };
      };
    };

    // One hold + one completed + one 20-day-old completed call.
    expect(body.usage.quota).toMatchObject({ used: 3, basis: "quota", window: "month" });
    expect(body.usage.calls.basis).toBe("completed");
    expect(body.usage.calls.summary_window).toBe("month");
    expect(body.usage.calls.days_window).toBe(14);
    expect(body.usage.calls.summary.total).toBe(2);
    // The old call is in the monthly summary but outside the 14-day window.
    expect(body.usage.calls.days.reduce((sum, day) => sum + day.calls, 0)).toBe(1);
    expect(body.usage.quota.summary).toBeUndefined();
    expect(body.usage.calls.used).toBeUndefined();
  });
});
