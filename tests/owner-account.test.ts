import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadAccount } from "../src/lib/account";
import { adminEmails, isAdmin, isOwner } from "../src/lib/leads";
import { ADMIN_PROJECT_LIMIT, createProject, PROJECT_LIMIT, projectLimit } from "../src/lib/projects/service";
import { LocalStore } from "../src/lib/store/local";
import { OWNER_EMAIL_SHA256 } from "../src/lib/support";
import { executeTool } from "../src/lib/tools/execute";
import { currentPeriod } from "../src/lib/usage";

const dirs: string[] = [];
/** The operator account these tests act as. The real owner is matched by hash and is never written here. */
const ADMIN = "operator@example.com";

beforeAll(() => {
  process.env.AUTH_SECRET = "test-session-secret-abcdefghijklmnop";
  delete process.env.ANTHROPIC_API_KEY;
  process.env.ADMIN_EMAILS = ADMIN;
});

afterAll(async () => {
  delete process.env.ADMIN_EMAILS;
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

async function freshStore(): Promise<LocalStore> {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-owner-"));
  dirs.push(dir);
  return new LocalStore(dir);
}

describe("owner account", () => {
  it("is matched by hash, so the repository never spells the address out", () => {
    expect(OWNER_EMAIL_SHA256).toMatch(/^[0-9a-f]{64}$/);
    const standIn = createHash("sha256").update("owner@example.com").digest("hex");
    expect(isOwner("owner@example.com", standIn)).toBe(true);
    expect(isOwner("  Owner@Example.COM ", standIn)).toBe(true);
    expect(isOwner("someone@example.com", standIn)).toBe(false);
    expect(isOwner(null)).toBe(false);
    expect(isOwner("someone@example.com")).toBe(false);
  });

  it("makes ADMIN_EMAILS addresses admins too, and nobody else", () => {
    process.env.ADMIN_EMAILS = "ops@example.com, Second@Example.com";
    expect(adminEmails()).toEqual(["ops@example.com", "second@example.com"]);
    expect(isAdmin("ops@example.com")).toBe(true);
    expect(isAdmin("OPS@example.com")).toBe(true);
    process.env.ADMIN_EMAILS = ADMIN;
    expect(isAdmin("ops@example.com")).toBe(false);
    expect(isAdmin("someone@example.com")).toBe(false);
    expect(isAdmin(undefined)).toBe(false);
  });

  it("gets the top plan without a subscription; everyone else stays on free", async () => {
    const store = await freshStore();
    const owner = await store.upsertUser({ email: ADMIN });
    const other = await store.upsertUser({ email: "someone@example.com" });
    expect(await loadAccount(store, owner)).toMatchObject({ plan: "builder", admin: true });
    expect(await loadAccount(store, other)).toMatchObject({ plan: "free", admin: false });
  });

  it("runs tools without counting them against the monthly cap", async () => {
    const store = await freshStore();
    const owner = await store.upsertUser({ email: ADMIN });
    const result = await executeTool({
      tool: "pick_fonts",
      input: { vibe: "editorial and sharp", count: 1 },
      store,
      userId: owner.id,
      apiKeyId: null,
      plan: "builder",
      unmetered: true,
      appUrl: "https://tact.dev",
    });
    expect(result.quota.unlimited).toBe(true);
    expect(await store.countBillableUsage(owner.id, currentPeriod())).toBe(0);
    expect((await store.recentUsage(owner.id, 5)).length).toBe(1);
  });

  it("keeps more Studio projects", async () => {
    expect(projectLimit(true)).toBe(ADMIN_PROJECT_LIMIT);
    expect(projectLimit(false)).toBe(PROJECT_LIMIT);
    const store = await freshStore();
    const owner = await store.upsertUser({ email: ADMIN });
    for (let i = 0; i <= PROJECT_LIMIT; i += 1) {
      await createProject(store, owner.id, { kind: "waitlist", by: "user", admin: true });
    }
    expect((await store.listProjects(owner.id)).length).toBe(PROJECT_LIMIT + 1);
  });
});
