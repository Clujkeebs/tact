import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { leadsCsv } from "../src/lib/leads";
import { resetRateLimits } from "../src/lib/ratelimit";
import { LocalStore } from "../src/lib/store/local";
import type { LeadRecord, UserRecord } from "../src/lib/types";

const mocks = vi.hoisted(() => ({ getSessionUser: vi.fn(), getStore: vi.fn() }));
vi.mock("@/lib/auth/server", () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock("@/lib/store", () => ({ getStore: mocks.getStore }));

import { PATCH } from "../src/app/api/admin/leads/[id]/route";
import { GET as adminList } from "../src/app/api/admin/leads/route";
import { POST as submit } from "../src/app/api/leads/route";

const dirs: string[] = [];
afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
  delete process.env.ADMIN_EMAILS;
});

let store: LocalStore;
let owner: UserRecord;

beforeEach(async () => {
  resetRateLimits();
  const dir = await mkdtemp(path.join(tmpdir(), "tact-leads-"));
  dirs.push(dir);
  store = new LocalStore(dir);
  owner = await store.upsertUser({ email: "owner@leads.test" });
  mocks.getStore.mockReturnValue(store);
  mocks.getSessionUser.mockResolvedValue(owner);
  process.env.ADMIN_EMAILS = "Owner@Leads.test, other@x.test";
});

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request("https://tact.test/api/leads", {
    method: "POST",
    headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", "x-forwarded-for": "198.51.100.7", ...headers },
    body: JSON.stringify(body),
  });
}

describe("POST /api/leads", () => {
  it("adds a waitlist sign-up once and reports the repeat as a duplicate", async () => {
    const first = await submit(post({ kind: "waitlist", email: "Ada@Example.com", plan: "builder", source: "pricing" }));
    expect(first.status).toBe(200);
    expect((await first.json()).duplicate).toBe(false);
    const again = await submit(post({ kind: "waitlist", email: "ada@example.com" }));
    expect((await again.json()).duplicate).toBe(true);
    const leads = await store.listLeads({ kind: "waitlist", limit: 10 });
    expect(leads).toHaveLength(1);
    expect(leads[0]).toMatchObject({ email: "ada@example.com", plan: "builder", source: "pricing", status: "new" });
  });

  it("stores contact messages and validates them", async () => {
    const ok = await submit(post({ kind: "contact", email: "b@example.com", name: "Bo", topic: "sales", message: "Do you offer annual billing?" }));
    expect(ok.status).toBe(200);
    expect((await store.listLeads({ kind: "contact", limit: 10 }))[0]).toMatchObject({ name: "Bo", topic: "sales" });
    expect((await submit(post({ kind: "contact", email: "b@example.com", name: "Bo", message: "hi" }))).status).toBe(400);
    expect((await submit(post({ kind: "waitlist", email: "not-an-email" }))).status).toBe(400);
    expect((await submit(post({ kind: "other", email: "b@example.com" }))).status).toBe(400);
  });

  it("silently drops honeypot submissions, refuses cross-origin posts and rate-limits", async () => {
    const bot = await submit(post({ kind: "waitlist", email: "bot@example.com", website: "http://spam" }));
    expect(bot.status).toBe(200);
    expect(await store.countLeads()).toEqual({ waitlist: 0, contact: 0 });
    expect((await submit(post({ kind: "waitlist", email: "x@example.com" }, { "sec-fetch-site": "cross-site", origin: "https://evil.test" }))).status).toBe(403);
    let status = 0;
    for (let i = 0; i < 6; i += 1) status = (await submit(post({ kind: "waitlist", email: `r${i}@example.com` }))).status;
    expect(status).toBe(429);
  });

  it("does not count a mistyped form against the limit on real messages, but still stops a flood of them", async () => {
    const typo = () => submit(post({ kind: "waitlist", email: "not-an-email" }));
    for (let i = 0; i < 6; i += 1) expect((await typo()).status).toBe(400);
    expect((await submit(post({ kind: "waitlist", email: "fixed@example.com" }))).status).toBe(200);
    let status = 0;
    for (let i = 0; i < 30; i += 1) status = (await typo()).status;
    expect(status).toBe(429);
  });

  it("removes a deleted account's leads", async () => {
    await submit(post({ kind: "waitlist", email: "owner@leads.test" }));
    await store.deleteAccount(owner.id);
    expect(await store.countLeads()).toEqual({ waitlist: 0, contact: 0 });
  });
});

describe("admin leads", () => {
  it("is invisible to non-admins and to signed-out visitors", async () => {
    mocks.getSessionUser.mockResolvedValue({ ...owner, email: "someone@else.test" });
    expect((await adminList(new Request("https://tact.test/api/admin/leads"))).status).toBe(404);
    mocks.getSessionUser.mockResolvedValue(null);
    expect((await adminList(new Request("https://tact.test/api/admin/leads"))).status).toBe(401);
  });

  it("lists, filters, exports CSV and toggles status for an admin", async () => {
    await submit(post({ kind: "waitlist", email: "w@example.com", plan: "pro" }));
    await submit(post({ kind: "contact", email: "c@example.com", name: "Cy", message: "=HYPERLINK(\"http://x\") please call" }));
    const listed = await (await adminList(new Request("https://tact.test/api/admin/leads?kind=contact"))).json();
    expect(listed.leads).toHaveLength(1);
    const csv = await adminList(new Request("https://tact.test/api/admin/leads?format=csv"));
    expect(csv.headers.get("content-type")).toContain("text/csv");
    const text = await csv.text();
    expect(text.split("\r\n")[0]).toBe("created_at,kind,status,email,name,topic,plan,message,source");
    expect(text).toContain(`"'=HYPERLINK(""http://x"") please call"`);

    const id = listed.leads[0].id;
    const patch = (status: string, headers: Record<string, string> = { "sec-fetch-site": "same-origin" }) =>
      PATCH(new Request(`https://tact.test/api/admin/leads/${id}`, { method: "PATCH", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ status }) }), { params: Promise.resolve({ id }) });
    expect((await patch("done")).status).toBe(200);
    expect((await store.listLeads({ kind: "contact", limit: 1 }))[0].status).toBe("done");
    expect((await patch("archived")).status).toBe(400);
    expect((await patch("new", { "sec-fetch-site": "cross-site", origin: "https://evil.test" })).status).toBe(403);
  });
});

describe("leadsCsv", () => {
  it("quotes commas, quotes and newlines", () => {
    const lead = { created_at: "t", kind: "contact", status: "new", email: "a@b.c", name: "A, B", topic: null, plan: null, message: 'He said "hi"\nbye', source: null } as unknown as LeadRecord;
    expect(leadsCsv([lead]).split("\r\n")[1]).toBe('t,contact,new,a@b.c,"A, B",,,"He said ""hi""\nbye",');
  });
});
