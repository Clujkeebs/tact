import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadAccount } from "../src/lib/account";
import { adminEmails, isAdmin } from "../src/lib/leads";
import { ADMIN_PROJECT_LIMIT, createProject, PROJECT_LIMIT, projectLimit } from "../src/lib/projects/service";
import { LocalStore } from "../src/lib/store/local";
import { OWNER_EMAIL } from "../src/lib/support";
import { executeTool } from "../src/lib/tools/execute";
import { currentPeriod } from "../src/lib/usage";

const dirs: string[] = [];

beforeAll(() => {
  process.env.AUTH_SECRET = "test-session-secret-abcdefghijklmnop";
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.ADMIN_EMAILS;
});

afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

async function freshStore(): Promise<LocalStore> {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-owner-"));
  dirs.push(dir);
  return new LocalStore(dir);
}

describe("owner account", () => {
  it("is always an admin, whatever ADMIN_EMAILS says", () => {
    expect(OWNER_EMAIL).toBe("clujkeebs@aol.com");
    expect(isAdmin("Clujkeebs@AOL.com")).toBe(true);
    process.env.ADMIN_EMAILS = "ops@example.com";
    expect(adminEmails()).toEqual(["clujkeebs@aol.com", "ops@example.com"]);
    expect(isAdmin("ops@example.com")).toBe(true);
    delete process.env.ADMIN_EMAILS;
    expect(isAdmin("someone@example.com")).toBe(false);
  });

  it("gets the top plan without a subscription; everyone else stays on free", async () => {
    const store = await freshStore();
    const owner = await store.upsertUser({ email: OWNER_EMAIL });
    const other = await store.upsertUser({ email: "someone@example.com" });
    expect(await loadAccount(store, owner)).toMatchObject({ plan: "builder", admin: true });
    expect(await loadAccount(store, other)).toMatchObject({ plan: "free", admin: false });
  });

  it("runs tools without counting them against the monthly cap", async () => {
    const store = await freshStore();
    const owner = await store.upsertUser({ email: OWNER_EMAIL });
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
    const owner = await store.upsertUser({ email: OWNER_EMAIL });
    for (let i = 0; i <= PROJECT_LIMIT; i += 1) {
      await createProject(store, owner.id, { kind: "waitlist", by: "user", admin: true });
    }
    expect((await store.listProjects(owner.id)).length).toBe(PROJECT_LIMIT + 1);
  });
});
