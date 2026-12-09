import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalStore } from "../src/lib/store/local";
import { hashApiKey } from "../src/lib/keys";

const mocks = vi.hoisted(() => ({ store: { current: null as LocalStore | null } }));

vi.mock("@/lib/store", () => ({
  getStore: () => mocks.store.current,
}));

import { POST as login } from "../src/app/api/auth/login/route";

const dirs: string[] = [];

function freshStore(): LocalStore {
  const dir = mkdtempSync(join(tmpdir(), "tact-delete-"));
  dirs.push(dir);
  const store = new LocalStore(dir);
  mocks.store.current = store;
  return store;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("store — account deletion", () => {
  it("removes keys, usage and the subscription, keeps an unlinked counter and leaves a tombstone", async () => {
    const store = freshStore();
    const user = await store.upsertUser({ email: "owner@tact.test" });
    const hash = hashApiKey("tct_live_delete_me", "pepper-value-long-enough");
    await store.createApiKey({ userId: user.id, name: "default", hash, prefix: "tct_live_del", lastFour: "e_me" });
    await store.recordUsage({
      user_id: user.id,
      api_key_id: null,
      tool: "pick_fonts",
      tokens_in: 0,
      tokens_out: 0,
      latency_ms: 12,
      cached: false,
      billable: true,
      period_month: "2026-12",
      created_at: new Date().toISOString(),
    });
    await store.upsertSubscription({
      user_id: user.id,
      plan: "pro",
      status: "active",
      stripe_customer_id: "cus_owner",
      stripe_subscription_id: "sub_owner",
      current_period_end: null,
      updated_at: new Date().toISOString(),
    });
    await store.recordAnalyticsEvent({ name: "signup", userId: user.id, dedupeKey: `signup:${user.id}` });

    const result = await store.deleteAccount(user.id);

    expect(result).toEqual({ deleted: true, revokedKeys: 1 });
    // The key row is gone, so the plaintext can never authenticate again.
    expect(await store.findApiKeyByHash(hash)).toBeNull();
    expect(await store.listApiKeys(user.id)).toEqual([]);
    expect(await store.countBillableUsage(user.id, "2026-12")).toBe(0);
    expect(await store.usageSummary(user.id, "2026-12")).toMatchObject({ total: 0 });
    expect(await store.getSubscription(user.id)).toBeNull();

    const tombstone = await store.getUserById(user.id);
    expect(tombstone?.email).toBe("owner@tact.test");
    expect(tombstone?.deleted_at).toBeTruthy();

    // Analytics counters survive without the account link, as /privacy promises.
    const raw = JSON.parse(readFileSync(join(dirs[dirs.length - 1], "store.json"), "utf8")) as {
      analytics_events: { user_id: string | null }[];
    };
    expect(raw.analytics_events).toHaveLength(1);
    expect(raw.analytics_events[0].user_id).toBeNull();

    // A retry reports the account as already deleted, not a second transition.
    expect(await store.deleteAccount(user.id)).toEqual({ deleted: false, revokedKeys: 0 });
  });
});

describe("login — a deleted account cannot sign in", () => {
  const ORIGINAL_CODE = process.env.TACT_ACCESS_CODE;

  beforeEach(() => {
    process.env.TACT_ACCESS_CODE = "access-code-long-enough";
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3001";
  });

  afterEach(() => {
    if (ORIGINAL_CODE === undefined) delete process.env.TACT_ACCESS_CODE;
    else process.env.TACT_ACCESS_CODE = ORIGINAL_CODE;
  });

  it("refuses the deleted address before creating an account or sending a code", async () => {
    const store = freshStore();
    const user = await store.upsertUser({ email: "gone@tact.test" });
    await store.deleteAccount(user.id);

    const response = await login(
      new Request("http://localhost:3001/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "gone@tact.test", code: "access-code-long-enough" }),
      }),
    );
    const body = (await response.json()) as { ok?: boolean; error?: { code?: string } };

    expect(response.status).toBe(403);
    expect(body.ok).toBe(false);
    expect(body.error?.code).toBe("account_deleted");

    // Still exactly one row — the tombstone — so nothing was silently recreated.
    const rows = JSON.parse(readFileSync(join(dirs[dirs.length - 1], "store.json"), "utf8")) as {
      users: { email: string; deleted_at?: string | null }[];
    };
    expect(rows.users).toHaveLength(1);
    expect(rows.users[0].deleted_at).toBeTruthy();
  });
});
