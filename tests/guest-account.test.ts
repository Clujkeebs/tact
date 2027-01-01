import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { applyMigrations } from "../scripts/db-migrate.mjs";
import { createKeepToken, guestEmail, GUESTS_PER_ADDRESS, isGuest, KEEP_DAYS, readKeepToken } from "../src/lib/auth/guest";
import { ensureReferralCode, readReferralCookie, referralStanding, REFERRAL_COOKIE } from "../src/lib/referrals";
import { trialFor } from "../src/lib/billing/trial";
import { createSessionValue, verifySessionValue } from "../src/lib/auth/session";
import { isInternal } from "../src/lib/activation-counts";
import { contributeLesson } from "../src/lib/agent/commons";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { currentPeriod } from "../src/lib/usage";
import { PostgresStore, type SqlExecutor } from "../src/lib/store/postgres";

/** A guest starts with no email, works, and adds one later without losing anything. Real routes, real Postgres adapter. */
const mocks = vi.hoisted(() => ({ store: { current: null as PostgresStore | null }, browser: { current: null as string | null } }));
vi.mock("@/lib/store", () => ({ getStore: () => mocks.store.current }));
vi.mock("@/lib/auth/server", () => ({
  setSessionCookie: async (id: string) => { mocks.browser.current = id; },
  getSessionUser: async () => (mocks.browser.current ? mocks.store.current!.getUserById(mocks.browser.current) : null),
}));

import { POST as guestStart } from "../src/app/api/auth/guest/route";
import { POST as login } from "../src/app/api/auth/login/route";
import { POST as checkout } from "../src/app/api/stripe/checkout/route";

const SAVED = { ...process.env };
const SECRET = "guest-test-secret-0123456789abcdef0123456789";
const PASSWORD = "a long enough password";
let store: PostgresStore;
let n = 0;

const call = (route: (request: Request) => Promise<Response>, path: string, body?: object, headers: Record<string, string> = {}) =>
  route(new Request(`http://localhost:3001${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `10.9.${n >> 8}.${++n & 255}`, ...headers },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }));
const signIn = (body: object) => call(login, "/api/auth/login", body);
async function newGuest() {
  mocks.browser.current = null;
  expect((await call(guestStart, "/api/auth/guest")).status).toBe(200);
  return (await store.getUserById(mocks.browser.current!))!;
}

beforeAll(async () => {
  for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "TACT_ACCESS_CODE", "POSTGRES_URL"]) delete process.env[key];
  Object.assign(process.env, { DATABASE_URL: "postgres://user:pass@db.example.com/tact", AUTH_SECRET: SECRET, ADMIN_EMAILS: "operator@example.test" });
  const db = new PGlite();
  await applyMigrations(db);
  store = new PostgresStore({ query: (text, params) => db.query(text, params) } as SqlExecutor);
  mocks.store.current = store;
});
beforeEach(() => { mocks.browser.current = null; });
afterAll(() => { process.env = SAVED; });

describe("starting without an email", () => {
  it("makes one signed-in account and keeps it on a second press", async () => {
    const user = await newGuest();
    expect(isGuest(user.email)).toBe(true);
    expect(isInternal(user.email)).toBe(false);
    await call(guestStart, "/api/auth/guest");
    expect(mocks.browser.current).toBe(user.id);
  });

  it("refuses another site, and too many from one address", async () => {
    expect((await call(guestStart, "/api/auth/guest", undefined, { origin: "https://evil.example" })).status).toBe(403);
    expect(mocks.browser.current).toBeNull();
    for (let i = 0; i <= GUESTS_PER_ADDRESS; i++) {
      mocks.browser.current = null;
      const { status } = await call(guestStart, "/api/auth/guest", undefined, { "x-forwarded-for": "10.77.0.1" });
      expect(status).toBe(i < GUESTS_PER_ADDRESS ? 200 : 429);
    }
  });

  it("nobody can sign up or in with a guest address", async () => {
    const user = await newGuest();
    mocks.browser.current = null;
    expect((await signIn({ email: user.email, password: PASSWORD })).status).toBe(400);
    expect((await signIn({ email: guestEmail(), password: PASSWORD })).status).toBe(400);
  });
});

describe("adding an email", () => {
  it("keeps the same account from the browser that made it", async () => {
    const user = await newGuest();
    const body = await (await signIn({ email: "Kept@People.dev", password: PASSWORD })).json();
    expect(body).toMatchObject({ ok: true, created: true, kept: true });
    expect((await store.getUserById(user.id))?.email).toBe("kept@people.dev");
    mocks.browser.current = null;
    expect((await signIn({ email: "kept@people.dev", password: PASSWORD })).status).toBe(200);
    expect(mocks.browser.current).toBe(user.id);
  });

  it("keeps it from another browser with the link, once", async () => {
    const user = await newGuest();
    mocks.browser.current = null;
    const keep = createKeepToken(user.id, SECRET);
    expect((await signIn({ email: "phone@people.dev", password: PASSWORD, keep })).status).toBe(200);
    expect(mocks.browser.current).toBe(user.id);
    mocks.browser.current = null;
    expect((await signIn({ email: "second@people.dev", password: PASSWORD, keep })).status).toBe(400);
    expect(await store.getUserByEmail("second@people.dev")).toBeNull();
    expect((await store.getUserById(user.id))?.email).toBe("phone@people.dev");
  });

  it("names what is already connected before anyone adds an email through a link", async () => {
    const user = await newGuest();
    const keep = createKeepToken(user.id, SECRET);
    await store.createApiKey({ userId: user.id, name: "k", hash: `h-${user.id}`, prefix: "tct_x", lastFour: "abcd" });
    mocks.browser.current = null;
    expect(await (await signIn({ email: "look@people.dev", keep })).json()).toMatchObject({ connected: ["an API key"] });
    expect(await (await signIn({ email: "look@people.dev" })).json()).not.toHaveProperty("connected");
  });

  it("gives the friend who invited them credit, even from another browser and after many calls", async () => {
    const inviter = await store.upsertUser({ email: "inviter@people.dev" });
    const code = await ensureReferralCode(store, inviter.id);
    const cookie = `${REFERRAL_COOKIE}=${code}`;
    expect(readReferralCookie(cookie)).toBe(code);
    mocks.browser.current = null;
    await call(guestStart, "/api/auth/guest", undefined, { cookie });
    const id = mocks.browser.current!;
    for (let i = 0; i < 9; i++) await store.recordUsage({ user_id: id, api_key_id: null, tool: "start", tokens_in: 0, tokens_out: 0, latency_ms: 1, cached: false, billable: true, period_month: currentPeriod(), created_at: new Date().toISOString() });
    mocks.browser.current = null;
    await signIn({ email: "friend@people.dev", password: PASSWORD, keep: createKeepToken(id, SECRET) });
    expect(await referralStanding(store, id)).toMatchObject({ referred: true });
    expect(await referralStanding(store, inviter.id)).toMatchObject({ active_referrals: 1 });
  });

  it("gets no trial while it is a guest", () => {
    process.env.TRIAL_STARTS_AT = "2026-01-01T00:00:00Z";
    const created_at = new Date().toISOString();
    expect(trialFor({ created_at, email: guestEmail() }, null)).toBeNull();
    expect(trialFor({ created_at, email: "a@people.dev" }, null)).toMatchObject({ active: true });
    delete process.env.TRIAL_STARTS_AT;
  });

  it("never takes over an account that exists", async () => {
    await signIn({ email: "owner@people.dev", password: PASSWORD });
    const owner = mocks.browser.current;
    const user = await newGuest();
    expect((await signIn({ email: "owner@people.dev", password: "not their password" })).status).toBe(400);
    expect(mocks.browser.current).toBe(user.id);
    expect((await store.getUserByEmail("owner@people.dev"))?.id).toBe(owner);
    expect(await store.claimGuest(user.id, { email: "owner@people.dev", hash: "x" })).toBeNull();
    expect(await store.claimGuest(owner!, { email: "new@people.dev", hash: "x" })).toBeNull();
  });

  it("a keep link is not a session, a session is not a keep link, and both end", () => {
    const keep = createKeepToken("u1", SECRET, 0);
    expect(readKeepToken(keep, SECRET, 1)).toBe("u1");
    expect(readKeepToken("", SECRET, 1)).toBeNull();
    expect(readKeepToken(keep, SECRET, KEEP_DAYS * 86_400_000)).toBeNull();
    expect(readKeepToken(keep.replace(/.$/, (c) => (c === "A" ? "B" : "A")), SECRET, 1)).toBeNull();
    expect(verifySessionValue(keep, SECRET, 1)).toBeNull();
    expect(readKeepToken(createSessionValue("u1", SECRET, 0), SECRET, 1)).toBeNull();
  });
});

describe("what the agent is told", () => {
  async function tools(keepUrl?: string) {
    const user = await newGuest();
    const server = createTactMcpServer({ store, userId: user.id, apiKeyId: null, plan: "free", appUrl: "https://tact.dev", ...(keepUrl ? { keepUrl } : {}) });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await server.connect(a);
    const client = new Client({ name: "t", version: "1" });
    await client.connect(b);
    return async (name: string, args: Record<string, unknown>) =>
      JSON.parse(((await client.callTool({ name, arguments: args })).content as { text: string }[])[0].text) as Record<string, unknown> & { guest?: { say: string } };
  }

  it("finish gives a guest the link once the work is done, and start stays as it is", async () => {
    const tool = await tools("https://tact.dev/login?keep=1#keep=abc");
    const begun = await tool("start", { request: "fix the footer link on the about page", project: "site" });
    expect(begun.guest).toBeUndefined();
    const ended = await tool("finish", { run: begun.run, outcome: "done", summary: "Fixed the link", evidence: { proof: "curl /about: 200" } });
    expect(ended.ok).toBe(true);
    expect(ended.guest?.say).toContain("https://tact.dev/login?keep=1#keep=abc");
  });

  it("an account with an email never sees it", async () => {
    const tool = await tools();
    const begun = await tool("start", { request: "fix the footer link on the about page", project: "site" });
    expect((await tool("finish", { run: begun.run, outcome: "done", summary: "Fixed the link" })).guest).toBeUndefined();
  });

  it("at the monthly limit, start says to add an email before upgrading", async () => {
    const tool = await tools("https://tact.dev/login?keep=1#keep=abc");
    const id = mocks.browser.current!;
    for (let i = 0; i < 50; i++) {
      await store.recordUsage({ user_id: id, api_key_id: null, tool: "start", tokens_in: 0, tokens_out: 0, latency_ms: 1, cached: false, billable: true, period_month: currentPeriod(), created_at: new Date().toISOString() });
    }
    const limited = await tool("start", { request: "fix the footer link on the about page", project: "site" });
    expect(limited.status).toBe("limited");
    expect(limited.guest?.say).toContain("https://tact.dev/login?keep=1#keep=abc");
    const text = JSON.stringify(limited);
    expect(text).toContain("https://tact.dev/login?keep=1&next=%2Fpricing%3Fbuy%3Dpro#keep=abc");
    expect(text).not.toContain("/pricing?buy=");
    // The same on any other tool, where the limit is an error.
    expect(JSON.stringify(await tool("pick_fonts", { vibe: "editorial" }))).toContain("/login?keep=1&next=");
  });
});

describe("what a guest cannot do, and how it is counted", () => {
  it("cannot open checkout: the button reads a 401 and asks for an email", async () => {
    await newGuest();
    expect((await call(checkout, "/api/stripe/checkout", { plan: "pro" })).status).toBe(401);
  });

  it("does not add to the lessons other people see", async () => {
    const user = await newGuest();
    const lesson = { text: "When the build fails because the lockfile is stale. Fix: run npm install and commit the lockfile.", kind: "bugfix" };
    expect(await contributeLesson(store, user.id, lesson)).toBe(false);
    await store.claimGuest(user.id, { email: "shares@people.dev", hash: "x" });
    expect(await contributeLesson(store, user.id, lesson)).toBe(true);
  });

  it("shows as a guest in the operator's counts until an email is added", async () => {
    const count = async () => (await store.activationCounts({ actor: "operator@example.test", until: new Date(Date.now() + 1000).toISOString(), tools: ["start"] }))[0];
    const before = await count();
    const user = await newGuest();
    const made = await count();
    expect([made.outside - before.outside, made.guests - before.guests]).toEqual([1, 1]);
    await store.claimGuest(user.id, { email: "counted@people.dev", hash: "x" });
    const kept = await count();
    expect([kept.outside - before.outside, kept.guests - before.guests]).toEqual([1, 0]);
  });
});
