import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { readAsks } from "../src/lib/agent/asks";
import { addOwnerActions, openOwnerActions } from "../src/lib/agent/owner-actions";
import { digestText } from "../src/lib/agent/digest";
import { withAccountLock } from "../src/lib/agent/lock";
import { marketingBrief, marketingPlan } from "../src/lib/agent/marketing";
import { listCheckpoints, saveCheckpoint } from "../src/lib/agent/context";
import { readInventory, syncSetup } from "../src/lib/agent/inventory";
import { readAccountSkillStats, readSkillStats, recordSkillOutcome } from "../src/lib/agent/learning";
import { readMemories, remember } from "../src/lib/agent/memory";
import { finishRun, listRuns, startRun } from "../src/lib/agent/run";
import { noteStart, sessionCheck } from "../src/lib/agent/session";
import { activeMissions } from "../src/lib/agent/slash";
import { listUserSkills, saveSkill } from "../src/lib/agent/user-skills";
import { LocalStore } from "../src/lib/store/local";
import type { Store } from "../src/lib/store/types";
import type { SubscriptionRecord, UserRecord } from "../src/lib/types";

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  clearSessionCookie: vi.fn(),
  getStripe: vi.fn(),
  getStore: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({
  getSessionUser: mocks.getSessionUser,
  clearSessionCookie: mocks.clearSessionCookie,
}));
vi.mock("@/lib/billing/stripe", () => ({ getStripe: mocks.getStripe }));
vi.mock("@/lib/store", () => ({ getStore: mocks.getStore }));

import { POST } from "../src/app/api/account/delete/route";

const USER: UserRecord = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "owner@tact.test",
  created_at: "2026-12-01T00:00:00.000Z",
  stripe_customer_id: "cus_owner",
};

const SUBSCRIPTION: SubscriptionRecord = {
  id: "22222222-2222-4222-8222-222222222222",
  user_id: USER.id,
  plan: "pro",
  status: "active",
  stripe_customer_id: "cus_owner",
  stripe_subscription_id: "sub_owner",
  current_period_end: "2027-01-01T00:00:00.000Z",
  updated_at: "2026-12-01T00:00:00.000Z",
};

function fakeStore(subscription: SubscriptionRecord | null = null) {
  const calls = { deleteAccount: [] as string[], getSubscription: [] as string[] };
  const store = {
    cacheGet: async () => null,
    cacheSet: async () => {},
    getSubscription: async (userId: string) => {
      calls.getSubscription.push(userId);
      return subscription;
    },
    deleteAccount: async (userId: string) => {
      calls.deleteAccount.push(userId);
      return { deleted: true, revokedKeys: 2 };
    },
  } as unknown as Store;
  return { store, calls };
}

function fakeStripe(options: { cancelError?: unknown } = {}) {
  const canceled: string[] = [];
  const customerUpdates: Array<{ id: string; params: Record<string, unknown> }> = [];
  const stripe = {
    subscriptions: {
      cancel: async (id: string) => {
        if (options.cancelError) throw options.cancelError;
        canceled.push(id);
        return { id, status: "canceled" };
      },
    },
    customers: {
      update: async (id: string, params: Record<string, unknown>) => {
        customerUpdates.push({ id, params });
        return { id };
      },
    },
  };
  return { stripe, canceled, customerUpdates };
}

function request(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost:3001/api/account/delete", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  mocks.getSessionUser.mockReset();
  mocks.clearSessionCookie.mockReset();
  mocks.getStripe.mockReset();
  mocks.getStore.mockReset();
  mocks.getSessionUser.mockResolvedValue(USER);
  mocks.getStripe.mockReturnValue(null);
  vi.spyOn(console, "error").mockImplementation(() => {});
  process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3001";
});

describe("account deletion route: gating", () => {
  it("rejects a cross-origin request before touching the store", async () => {
    const fake = fakeStore();
    mocks.getStore.mockReturnValue(fake.store);

    const response = await POST(
      request({ confirm_email: USER.email }, { origin: "https://evil.test", "sec-fetch-site": "cross-site" }),
    );
    const body = (await response.json()) as { error?: { code?: string } };

    expect(response.status).toBe(403);
    expect(body.error?.code).toBe("invalid_origin");
    expect(fake.calls.deleteAccount).toEqual([]);
  });

  it("rejects a signed-out request", async () => {
    mocks.getSessionUser.mockResolvedValue(null);
    const fake = fakeStore();
    mocks.getStore.mockReturnValue(fake.store);

    const response = await POST(request({ confirm_email: USER.email }));

    expect(response.status).toBe(401);
    expect(fake.calls.deleteAccount).toEqual([]);
  });

  it("requires the email confirmation and deletes nothing without it", async () => {
    const fake = fakeStore();
    mocks.getStore.mockReturnValue(fake.store);

    const missing = await POST(request({}));
    expect(missing.status).toBe(400);

    const wrong = await POST(request({ confirm_email: "someone-else@tact.test" }));
    const body = (await wrong.json()) as { error?: { message?: string } };

    expect(wrong.status).toBe(400);
    expect(body.error?.message).toContain("Nothing was deleted");
    expect(fake.calls.deleteAccount).toEqual([]);
    expect(mocks.clearSessionCookie).not.toHaveBeenCalled();
  });
});

describe("account deletion route: the deletion itself", () => {
  it("completes cleanly when Stripe is not configured", async () => {
    const fake = fakeStore();
    mocks.getStore.mockReturnValue(fake.store);
    mocks.getStripe.mockReturnValue(null);

    const response = await POST(request({ confirm_email: " Owner@Tact.test " }));
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      ok: true,
      deleted: true,
      revoked_keys: 2,
      subscription_canceled: false,
    });
    expect(fake.calls.deleteAccount).toEqual([USER.id]);
    expect(mocks.clearSessionCookie).toHaveBeenCalledTimes(1);
  });

  it("cancels the subscription before deleting when Stripe is configured", async () => {
    const fake = fakeStore(SUBSCRIPTION);
    mocks.getStore.mockReturnValue(fake.store);
    const stripe = fakeStripe();
    mocks.getStripe.mockReturnValue(stripe.stripe);

    const response = await POST(request({ confirm_email: USER.email }));
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ ok: true, subscription_canceled: true });
    expect(stripe.canceled).toEqual(["sub_owner"]);
    expect(stripe.customerUpdates).toHaveLength(1);
    expect(stripe.customerUpdates[0].id).toBe("cus_owner");
    expect(stripe.customerUpdates[0].params.metadata).toMatchObject({ tact_account_id: USER.id });
    expect(fake.calls.deleteAccount).toEqual([USER.id]);
  });

  it("refuses to delete when the subscription could not be cancelled", async () => {
    const fake = fakeStore(SUBSCRIPTION);
    mocks.getStore.mockReturnValue(fake.store);
    mocks.getStripe.mockReturnValue(
      fakeStripe({ cancelError: Object.assign(new Error("stripe down"), { code: "api_error" }) }).stripe,
    );

    const response = await POST(request({ confirm_email: USER.email }));
    const body = (await response.json()) as { error?: { code?: string } };

    expect(response.status).toBe(502);
    expect(body.error?.code).toBe("subscription_cancel_failed");
    expect(fake.calls.deleteAccount).toEqual([]);
    expect(mocks.clearSessionCookie).not.toHaveBeenCalled();
  });

  it("treats an already-cancelled Stripe subscription as nothing left to bill", async () => {
    const fake = fakeStore(SUBSCRIPTION);
    mocks.getStore.mockReturnValue(fake.store);
    mocks.getStripe.mockReturnValue(
      fakeStripe({ cancelError: Object.assign(new Error("No such subscription"), { code: "resource_missing" }) })
        .stripe,
    );

    const response = await POST(request({ confirm_email: USER.email }));

    expect(response.status).toBe(200);
    expect(fake.calls.deleteAccount).toEqual([USER.id]);
  });

  it("does not ask Stripe anything for an account with no subscription", async () => {
    const fake = fakeStore(null);
    mocks.getStore.mockReturnValue(fake.store);
    const stripe = fakeStripe();
    mocks.getStripe.mockReturnValue(stripe.stripe);

    const response = await POST(request({ confirm_email: USER.email }));

    expect(response.status).toBe(200);
    expect(stripe.canceled).toEqual([]);
    expect(stripe.customerUpdates).toHaveLength(1);
    expect(fake.calls.deleteAccount).toEqual([USER.id]);
  });
});

describe("account deletion route: what the agent manager kept", () => {
  const dirs: string[] = [];
  const options = { appUrl: "https://tact.dev", now: new Date("2026-12-10T00:00:00.000Z") };
  const SKILL = {
    title: "Release checklist for the API",
    when: "Before tagging a release of the API",
    steps: ["Run the full test suite", "Tag the release and push the tag"],
    check: "CI is green and the changelog has an entry",
    scope: "global",
  };

  afterAll(async () => {
    await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
  });

  async function kept(store: LocalStore, userId: string) {
    return {
      setups: Object.keys((await readInventory(store, userId)).clients),
      runs: (await listRuns(store, userId)).length,
      skills: (await listUserSkills(store, userId)).map((skill) => skill.id),
      stats: Object.keys(await readAccountSkillStats(store, userId)),
    };
  }

  it("clears the setup, the run log, the saved skills and the account's own skill counts, and nobody else's", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "tact-account-delete-"));
    dirs.push(dir);
    const store = new LocalStore(dir);
    const leaving = await store.upsertUser({ email: "leaving@tact.test" });
    const staying = await store.upsertUser({ email: "staying@tact.test" });

    for (const account of [leaving, staying]) {
      await syncSetup(store, account.id, "pro", { client: "claude-code", mcp_servers: [{ name: "Stripe" }] }, options);
      await startRun(store, account.id, "pro", { request: "fix the stripe webhook bug in checkout" }, options);
      await saveSkill(store, account.id, "pro", SKILL, options);
      await recordSkillOutcome(store, ["design.contrast-pass"], true, account.id);
    }
    const before = { setups: ["claude-code"], runs: 1, skills: ["my.release-checklist-for-the-api"], stats: ["design.contrast-pass"] };
    expect(await kept(store, leaving.id)).toEqual(before);
    expect(await kept(store, staying.id)).toEqual(before);

    mocks.getSessionUser.mockResolvedValue(leaving);
    mocks.getStore.mockReturnValue(store);
    const response = await POST(request({ confirm_email: leaving.email }));
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ ok: true, deleted: true });
    expect(await kept(store, leaving.id)).toEqual({ setups: [], runs: 0, skills: [], stats: [] });
    expect(await kept(store, staying.id)).toEqual(before);
    // The shared counts carry no account link, so they stay: both wins are still there.
    expect((await readSkillStats(store))["design.contrast-pass"]).toMatchObject({ wins: 2 });
  });

  it("leaves none of the account's own words in the store: memory, lessons, saved jobs, setup, runs and saved skills", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "tact-account-delete-"));
    dirs.push(dir);
    const store = new LocalStore(dir);
    const leaving = await store.upsertUser({ email: "leaving@tact.test" });
    const staying = await store.upsertUser({ email: "staying@tact.test" });
    const onDisk = async () => readFile(path.join(dir, "store.json"), "utf8");

    // One word per account, in everything the account can write.
    const fill = async (userId: string, word: string) => {
      await remember(store, userId, "pro", { kind: "rule", text: `Never deploy the ${word} service on a Friday` }, options);
      await syncSetup(store, userId, "pro", { client: `${word}-client`, mcp_servers: [{ name: `${word} server`, description: `Runs the ${word} jobs`, tools: [`${word}_run`] }] }, options);
      await saveSkill(store, userId, "pro", { ...SKILL, title: `Release checklist for ${word}` }, options);
      // The name is part of the cache key, which outlives its content by a second, so it carries no word of the account's.
      await saveCheckpoint(store, userId, { name: "release-job", goal: `Ship the ${word} release`, done: [`Tagged ${word}`], next: [`Announce ${word}`] });
      await marketingPlan(store, userId, { action: "save", plan: { product: `The ${word} planner for small shops` } }, options.now);
      await digestText(store, userId, { text: Array.from({ length: 30 }, (_, n) => `# Part ${n + 1}\n\nThe ${word} contract says that notice ${n + 1} must be sent by post.`).join("\n\n") }, options);
      const run = await startRun(store, userId, "pro", { request: `fix the ${word} webhook bug in checkout`, client: `${word}-client` }, options);
      await finishRun(
        store,
        userId,
        "pro",
        {
          run: run.run,
          outcome: "done",
          summary: `The ${word} webhook now verifies the raw body`,
          problems: [{ what: `The ${word} signature check failed`, fix: `Verify the ${word} signature against the raw body` }],
          skills_used: ["design.contrast-pass"],
          tools_used: [`${word} server`],
          evidence: { tests: "passed" },
        },
        options,
      );
    };
    await fill(leaving.id, "zebracorn");
    await fill(staying.id, "quokkafly");
    expect(await onDisk()).toContain("zebracorn");

    mocks.getSessionUser.mockResolvedValue(leaving);
    mocks.getStore.mockReturnValue(store);
    const response = await POST(request({ confirm_email: leaving.email }));
    expect(response.status).toBe(200);

    expect(await onDisk()).not.toContain("zebracorn");
    expect(await readMemories(store, leaving.id)).toEqual([]);
    expect(await listCheckpoints(store, leaving.id)).toEqual([]);
    expect(await kept(store, leaving.id)).toEqual({ setups: [], runs: 0, skills: [], stats: [] });

    // The other account lost nothing.
    expect(await onDisk()).toContain("quokkafly");
    expect(await marketingBrief(store, leaving.id, undefined, options.now)).toBeNull();
    expect((await marketingBrief(store, staying.id, undefined, options.now))?.line).toContain("quokkafly planner");
    expect(await onDisk()).toContain("quokkafly contract");
    expect((await readMemories(store, staying.id)).map((memory) => memory.kind).sort()).toEqual(["lesson", "rule"]);
    expect((await listCheckpoints(store, staying.id)).map((entry) => entry.goal)).toEqual(["Ship the quokkafly release"]);
    expect(await kept(store, staying.id)).toEqual({ setups: ["quokkafly-client"], runs: 1, skills: ["my.release-checklist-for-quokkafly"], stats: ["design.contrast-pass"] });
  });

  it("clears the open asks, the missions and the session links, and nobody else's", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "tact-account-delete-"));
    dirs.push(dir);
    const store = new LocalStore(dir);
    const leaving = await store.upsertUser({ email: "leaving@tact.test" });
    const staying = await store.upsertUser({ email: "staying@tact.test" });
    const ask = "Rename the zebracorn plan on the pricing page. Add tests for the zebracorn cart. Write a zebracorn launch post.";
    for (const account of [leaving, staying]) {
      const run = await startRun(store, account.id, "pro", { request: ask, project: "shop" }, options);
      await noteStart(store, account.id, ask, run.run_id, false, options.now);
      await sessionCheck(store, account.id, { event: "start", session: `session-of-${account.id}`, request: ask }, options.now);
      await addOwnerActions(store, account.id, "shop", [{ what: "Approve the zebracorn email" }], { source: "agent", now: options.now });
    }
    const held = (userId: string) => sessionCheck(store, userId, { event: "stop", session: `session-of-${userId}` }, options.now);
    expect(await readAsks(store, leaving.id)).toHaveLength(3);
    expect(await held(leaving.id)).toMatchObject({ decision: "block" });

    mocks.getSessionUser.mockResolvedValue(leaving);
    mocks.getStore.mockReturnValue(store);
    expect((await POST(request({ confirm_email: leaving.email }))).status).toBe(200);

    expect(await readAsks(store, leaving.id)).toEqual([]);
    expect(await openOwnerActions(store, leaving.id, "shop", options.now)).toEqual([]);
    expect(await openOwnerActions(store, staying.id, "shop", options.now)).toHaveLength(1);
    expect(await activeMissions(store, leaving.id)).toEqual([]);
    expect((await store.cacheGet(`session:v1:${leaving.id}`))?.output).toEqual({ sessions: [], starts: [] });
    expect(await held(leaving.id)).toEqual({});
    expect(await readAsks(store, staying.id)).toHaveLength(3);
    expect(await activeMissions(store, staying.id)).toHaveLength(1);
    expect(await held(staying.id)).toMatchObject({ decision: "block" });
  });

  it("clears after a finish that was still being recorded, not before it", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "tact-account-delete-"));
    dirs.push(dir);
    const store = new LocalStore(dir);
    const leaving = await store.upsertUser({ email: "leaving@tact.test" });
    await syncSetup(store, leaving.id, "pro", { client: "claude-code", mcp_servers: [{ name: "Stripe" }] }, options);
    const run = await startRun(store, leaving.id, "pro", { request: "fix the zebracorn webhook bug in checkout", client: "claude-code" }, options);

    mocks.getSessionUser.mockResolvedValue(leaving);
    mocks.getStore.mockReturnValue(store);
    const [done, response] = await Promise.all([
      finishRun(
        store,
        leaving.id,
        "pro",
        {
          run: run.run,
          outcome: "done",
          summary: "The zebracorn webhook now verifies the raw body",
          problems: [{ what: "The zebracorn signature check failed", fix: "Verify the zebracorn signature against the raw body" }],
          skills_used: ["design.contrast-pass"],
          tools_used: ["Stripe"],
          evidence: { tests: "passed" },
        },
        options,
      ),
      POST(request({ confirm_email: leaving.email })),
    ]);

    expect(done.recorded).toBe(true);
    expect(response.status).toBe(200);
    expect(await readFile(path.join(dir, "store.json"), "utf8")).not.toContain("zebracorn");
    expect(await readMemories(store, leaving.id)).toEqual([]);
    expect(await kept(store, leaving.id)).toEqual({ setups: [], runs: 0, skills: [], stats: [] });
  });

  it("reports an incomplete skill clear while retaining deletion intent and isolating the account", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "tact-skill-delete-"));
    dirs.push(dir);
    const store = new LocalStore(dir);
    const leaving = await store.upsertUser({ email: "leaving@tact.test" });
    const staying = await store.upsertUser({ email: "staying@tact.test" });
    for (const account of [leaving, staying]) await saveSkill(store, account.id, "pro", SKILL, options);
    const write = store.cacheSet.bind(store);
    let rejected = 0;
    store.cacheSet = async input => {
      if (input.key !== "uskill:v1:" + leaving.id) return write(input);
      rejected++;
      throw Object.assign(new Error("private database detail"), { code: "40001" });
    };
    mocks.getSessionUser.mockResolvedValue(leaving);
    mocks.getStore.mockReturnValue(store);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const response = await POST(request({ confirm_email: leaving.email }));
    expect(response.status).toBe(409);
    const body = await response.json();
    expect(body).toMatchObject({ ok: false, deleted: true, error: { code: "saved_skill_cleanup_incomplete" } });
    expect(body.error.message).toContain("Do not retry");
    expect(JSON.stringify([body, warn.mock.calls])).not.toContain("private database detail");
    expect(rejected).toBe(1);
    expect(mocks.clearSessionCookie).toHaveBeenCalledTimes(1);
    const reopened = new LocalStore(dir);
    expect((await reopened.getUserById(leaving.id))?.deleted_at).toBeTruthy();
    expect(await reopened.getUserById(staying.id)).toEqual(staying);
    expect(await listUserSkills(reopened, staying.id)).toHaveLength(1);
    expect(await listUserSkills(reopened, leaving.id)).toHaveLength(1);
  });

  it("clears a document and a plan written by a call that was still waiting its turn", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "tact-late-write-"));
    dirs.push(dir);
    const store = new LocalStore(dir);
    const leaving = await store.upsertUser({ email: "leaving@tact.test" });
    const now = new Date();
    const remove = store.deleteAccount.bind(store);
    let late: Promise<unknown> = Promise.resolve();
    store.deleteAccount = async (userId) => {
      // Passed its key check before the deletion, queued behind the first clearing.
      late = withAccountLock(userId, async () => {
        await digestText(store, userId, { text: "The zebracorn memo. ".repeat(400) }, { now });
        await marketingPlan(store, userId, { action: "save", plan: { product: "zebracorn feed" } }, now);
      });
      return remove(userId);
    };
    mocks.getSessionUser.mockResolvedValue(leaving);
    mocks.getStore.mockReturnValue(store);
    expect((await POST(request({ confirm_email: leaving.email }))).status).toBe(200);
    await late;
    expect(await marketingBrief(store, leaving.id, undefined, now)).toBeNull();
    for (const file of await readdir(dir)) expect(await readFile(path.join(dir, file), "utf8"), file).not.toContain("zebracorn");
  });

  it("still deletes the account when the cleanup cannot reach the store", async () => {
    const calls: string[] = [];
    const store = {
      getSubscription: async () => null,
      cacheGet: async () => {
        throw new Error("cache offline");
      },
      cacheSet: async () => {
        throw new Error("cache offline");
      },
      deleteAccount: async (userId: string) => {
        calls.push(userId);
        return { deleted: true, revokedKeys: 0 };
      },
    } as unknown as Store;
    mocks.getStore.mockReturnValue(store);
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const response = await POST(request({ confirm_email: USER.email }));

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ deleted: true, error: { code: "saved_skill_cleanup_incomplete" } });
    expect(calls).toEqual([USER.id]);
  });
});
