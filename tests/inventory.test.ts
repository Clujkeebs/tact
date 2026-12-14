import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { clearInventory, readInventory, recordToolUse, routeForGoal, syncSetup } from "../src/lib/agent/inventory";
import { LocalStore } from "../src/lib/store/local";

const store = () => new LocalStore(mkdtempSync(join(tmpdir(), "tact-setup-")));
const NOW = new Date("2026-12-10T00:00:00.000Z");
const options = { appUrl: "https://tact.dev", now: NOW };

const SETUP = {
  client: "claude-code",
  model: "a-coding-model",
  mcp_servers: [
    { name: "Supabase", tools: ["execute_sql", "list_tables"] },
    { name: "Neon", description: "Serverless Postgres" },
    { name: "Stripe" },
  ],
  skills: [{ name: "systematic-debugging", description: "Use when encountering any bug, test failure or unexpected behaviour" }],
  plugins: [{ name: "vercel", description: "Deploy and manage projects on Vercel" }],
  connectors: [{ name: "Slack" }],
};

const itemsOf = async (s: LocalStore, userId: string, client = "claude-code") => (await readInventory(s, userId)).clients[client]?.items ?? [];

describe("setup", () => {
  it("saves what a client has installed and reports coverage, overlaps and gaps", async () => {
    const s = store();
    const result = await syncSetup(s, "u1", "pro", SETUP, options);

    expect(result.saved).toBe(true);
    expect(result.client).toBe("claude-code");
    expect(result.counts).toEqual({ mcp_servers: 3, skills: 1, plugins: 1, connectors: 1 });
    expect(result.tool_count_total).toBe(2);
    expect(result.changes.added).toEqual(expect.arrayContaining(["Supabase", "Neon", "Stripe", "Slack", "vercel", "systematic-debugging"]));
    expect(result.changes.removed).toEqual([]);
    expect(result.next).toContain("Saved.");

    const have = Object.fromEntries(result.coverage.map((entry) => [entry.capability, entry.have]));
    expect(have.database).toEqual(["Supabase", "Neon"]);
    expect(have.payments).toEqual(["Stripe"]);
    expect(have.deploy).toEqual(["vercel"]);
    expect(have.messaging).toEqual(["Slack"]);

    // Two servers do the same job: the report says which one start will use.
    expect(result.overlaps).toHaveLength(1);
    expect(result.overlaps[0].capability).toBe("database");
    expect(result.overlaps[0].items).toEqual(["Supabase", "Neon"]);
    expect(result.overlaps[0].advice).toContain("start will use Supabase");

    // Nothing here reads docs, drives a browser, hosts code or searches the web.
    expect(result.gaps.map((gap) => gap.capability)).toEqual(["docs_lookup", "browser", "code_host", "web_search"]);
    for (const gap of result.gaps) {
      expect(gap.why.length).toBeGreaterThan(10);
      expect(gap.find.length).toBeGreaterThan(1);
    }

    const saved = (await readInventory(s, "u1")).clients["claude-code"];
    expect(saved.model).toBe("a-coding-model");
    expect(saved.synced_at).toBe(NOW.toISOString());
    expect(saved.items.find((item) => item.name === "Supabase")).toMatchObject({ type: "mcp_server", tool_count: 2, uses: 0, wins: 0 });
    expect(saved.items.find((item) => item.name === "Supabase")?.caps).toContain("database");
  });

  it("reads the saved setup back when no list is passed", async () => {
    const s = store();
    await syncSetup(s, "u1", "pro", SETUP, options);

    const one = await syncSetup(s, "u1", "pro", { client: "claude-code" }, options);
    expect(one.saved).toBe(false);
    expect(one.counts.mcp_servers).toBe(3);
    expect(one).toMatchObject({ synced_at: NOW.toISOString() });
    expect(one.next).toContain("This is the saved setup");

    const all = await syncSetup(s, "u1", "pro", {}, options);
    expect(all.client).toBe("all");
    expect(all.counts.skills).toBe(1);
    expect(all).toMatchObject({ clients: [{ client: "claude-code", synced_at: NOW.toISOString(), items: 6 }] });

    const other = await syncSetup(s, "u1", "pro", { client: "cursor" }, options);
    expect(other.saved).toBe(false);
    expect(other.counts).toEqual({ mcp_servers: 0, skills: 0, plugins: 0, connectors: 0 });
    expect(other.next).toContain("Nothing is saved for this client yet");

    // Reading changed nothing.
    expect(await itemsOf(s, "u1")).toHaveLength(6);
    expect(Object.keys((await readInventory(s, "u1")).clients)).toEqual(["claude-code"]);
  });

  it("keeps the usage counts of items that stay when a setup is replaced", async () => {
    const s = store();
    await syncSetup(s, "u1", "pro", SETUP, options);
    expect(await recordToolUse(s, "u1", "claude-code", ["stripe"], true, NOW)).toEqual(["Stripe"]);

    const replaced = await syncSetup(
      s,
      "u1",
      "pro",
      { client: "claude-code", mcp_servers: [{ name: "Supabase" }, { name: "Stripe" }, { name: "Linear" }] },
      options,
    );
    expect(replaced.saved).toBe(true);
    expect(replaced.changes.added).toEqual(["Linear"]);
    expect(replaced.changes.removed).toEqual(expect.arrayContaining(["Neon", "Slack", "vercel", "systematic-debugging"]));
    expect(replaced.next).toContain("updated list");

    const stripe = (await itemsOf(s, "u1")).find((item) => item.name === "Stripe");
    expect(stripe).toMatchObject({ uses: 1, wins: 1, last_used: NOW.toISOString() });
    expect((await itemsOf(s, "u1")).find((item) => item.name === "Linear")).toMatchObject({ uses: 0, wins: 0 });
  });

  it("lists an item once however often the agent repeats it", async () => {
    const s = store();
    const result = await syncSetup(s, "u1", "pro", { mcp_servers: [{ name: "Stripe" }, { name: "stripe" }, { name: "Stripe" }] }, options);
    expect(result.client).toBe("default");
    expect(result.counts.mcp_servers).toBe(1);
  });

  it("keeps one setup on Free and names the upgrade for a second client", async () => {
    const s = store();
    expect((await syncSetup(s, "u1", "free", { client: "claude-code", mcp_servers: [{ name: "Stripe" }] }, options)).saved).toBe(true);

    const second = await syncSetup(s, "u1", "free", { client: "cursor", mcp_servers: [{ name: "Linear" }] }, options);
    expect(second.saved).toBe(false);
    expect(second.next).toContain("Not saved");
    // The saved client's name is data: it is listed under clients and never written into the instruction.
    expect(second.next).not.toContain("claude-code");
    expect(second).toMatchObject({ clients: [{ client: "claude-code", items: 1 }] });
    expect(second).toMatchObject({ note: expect.stringContaining("https://tact.dev/pricing?buy=pro") });
    expect(Object.keys((await readInventory(s, "u1")).clients)).toEqual(["claude-code"]);

    // The client that is already saved can always be synced again.
    expect((await syncSetup(s, "u1", "free", { client: "claude-code", mcp_servers: [{ name: "Linear" }] }, options)).saved).toBe(true);
    // Pro keeps five.
    expect((await syncSetup(s, "u2", "pro", { client: "claude-code", mcp_servers: [{ name: "Stripe" }] }, options)).saved).toBe(true);
    expect((await syncSetup(s, "u2", "pro", { client: "cursor", mcp_servers: [{ name: "Linear" }] }, options)).saved).toBe(true);
  });

  it("keeps the plan's number of items, servers before skills, and says what was left out", async () => {
    const s = store();
    const skills = Array.from({ length: 85 }, (_, index) => ({ name: `skill-${index + 1}`, description: "A way of working" }));
    const result = await syncSetup(s, "u1", "free", { mcp_servers: [{ name: "Stripe" }, { name: "Supabase" }], skills }, options);

    expect(result.saved).toBe(true);
    expect(result).toMatchObject({ truncated: 7, note: expect.stringContaining("https://tact.dev/pricing?buy=pro") });
    expect(result.next).toContain("7 items were left out");
    expect(result.counts).toEqual({ mcp_servers: 2, skills: 78, plugins: 0, connectors: 0 });

    const items = await itemsOf(s, "u1", "default");
    expect(items).toHaveLength(80);
    expect(items.slice(0, 2).map((item) => item.name)).toEqual(["Stripe", "Supabase"]);

    // The same list fits on Pro, with no note.
    const pro = await syncSetup(s, "u2", "pro", { mcp_servers: [{ name: "Stripe" }, { name: "Supabase" }], skills }, options);
    expect(pro).not.toHaveProperty("truncated");
    expect(pro).not.toHaveProperty("note");
  });

  it("cleans and cuts what the agent sends before it is stored", async () => {
    const s = store();
    const bell = String.fromCharCode(7);
    const zeroWidth = String.fromCharCode(0x200b);
    const override = String.fromCharCode(0x202e);
    await syncSetup(
      s,
      "u1",
      "pro",
      {
        mcp_servers: [
          {
            name: `Str${zeroWidth}ipe${bell}\n`,
            description: `Payments${override} ${"x".repeat(400)}`,
            tools: [`create_payment_link${bell}`, "y".repeat(200)],
          },
        ],
      },
      options,
    );

    const [item] = await itemsOf(s, "u1", "default");
    expect(item.name).toBe("Str ipe");
    expect(item.description).toHaveLength(240);
    expect(item.description?.startsWith("Payments x")).toBe(true);
    expect(JSON.stringify(item)).not.toMatch(/[\p{Cc}\p{Cf}]/u);
    expect(item.tool_count).toBe(2);
  });

  it("refuses a client name that is not a plain name", async () => {
    const s = store();
    await expect(syncSetup(s, "u1", "pro", { client: "<script>", mcp_servers: [] }, options)).rejects.toThrow();
  });

  it("keeps accounts apart", async () => {
    const s = store();
    await syncSetup(s, "u1", "pro", SETUP, options);
    expect((await readInventory(s, "u2")).clients).toEqual({});
    expect((await syncSetup(s, "u2", "pro", {}, options)).counts.mcp_servers).toBe(0);
    expect(routeForGoal(await readInventory(s, "u2"), "claude-code", "fix the stripe webhook", "bugfix").synced).toBe(false);
    expect(await recordToolUse(s, "u2", "claude-code", ["Stripe"], true)).toEqual([]);
    expect((await itemsOf(s, "u1")).find((item) => item.name === "Stripe")?.uses).toBe(0);
  });

  it("points at what never gets used once there are ten finished runs", async () => {
    const s = store();
    await syncSetup(s, "u1", "pro", SETUP, options);
    await recordToolUse(s, "u1", "claude-code", ["Stripe"], true, NOW);

    const early = await syncSetup(s, "u1", "pro", { client: "claude-code" }, { ...options, finishedRuns: 9 });
    expect(early.unused).toEqual([]);

    const later = await syncSetup(s, "u1", "pro", { client: "claude-code" }, { ...options, finishedRuns: 10 });
    const names = later.unused.map((item) => item.name);
    expect(names).toEqual(expect.arrayContaining(["Supabase", "Neon", "Slack", "vercel"]));
    expect(names).not.toContain("Stripe");
    // A skill is instructions, not a loaded server.
    expect(names).not.toContain("systematic-debugging");
    expect(later.next).toContain("switch off the unused ones");
  });

  it("deletes one client's setup, or all of them", async () => {
    const s = store();
    await syncSetup(s, "u1", "pro", SETUP, options);
    await syncSetup(s, "u1", "pro", { client: "cursor", mcp_servers: [{ name: "Linear" }] }, options);

    expect(await clearInventory(s, "u1", "windsurf")).toBe(0);
    expect(await clearInventory(s, "u1", "cursor")).toBe(1);
    expect(Object.keys((await readInventory(s, "u1")).clients)).toEqual(["claude-code"]);
    expect(await clearInventory(s, "u1")).toBe(1);
    expect((await readInventory(s, "u1")).clients).toEqual({});
  });
});

describe("routing a request to what is installed", () => {
  it("says nothing is synced when there is no setup", async () => {
    const route = routeForGoal(await readInventory(store(), "u1"), undefined, "fix the stripe webhook", "bugfix");
    expect(route).toEqual({ yours: [], your_skills: [], missing: [], synced: false, client: null, age_days: null, items: 0 });
  });

  it("names the installed item for each capability the request needs", async () => {
    const s = store();
    await syncSetup(s, "u1", "pro", SETUP, options);
    const route = routeForGoal(await readInventory(s, "u1"), "claude-code", "fix the stripe webhook bug in checkout", "bugfix", NOW);

    expect(route.synced).toBe(true);
    expect(route.client).toBe("claude-code");
    expect(route.items).toBe(6);
    expect(route.yours).toEqual([{ name: "Stripe", type: "mcp_server", for: "Payments", why: "the request mentions stripe" }]);
    // A test runner belongs to the project: it is never reported as missing.
    expect(route.missing).toEqual([]);
  });

  it("suggests an installed skill whose name fits the request", async () => {
    const s = store();
    await syncSetup(s, "u1", "pro", SETUP, options);
    const inventory = await readInventory(s, "u1");

    expect(routeForGoal(inventory, "claude-code", "fix the login bug on the settings screen", "bugfix").your_skills).toEqual([
      { name: "systematic-debugging", why: expect.stringContaining("bug") },
    ]);
    expect(routeForGoal(inventory, "claude-code", "write the changelog entry", "docs").your_skills).toEqual([]);
  });

  it("reports a capability nothing installed provides, with what to search for", async () => {
    const s = store();
    await syncSetup(s, "u1", "pro", { client: "claude-code", mcp_servers: [{ name: "Stripe" }] }, options);
    const route = routeForGoal(await readInventory(s, "u1"), "claude-code", "deploy the api to vercel and post in slack", "ops");

    expect(route.yours).toEqual([]);
    expect(route.missing.map((gap) => gap.capability)).toEqual(["deploy", "messaging"]);
    expect(route.missing[0]).toMatchObject({ label: "Hosting and deploys", find: "deploy", why: "the request mentions deploy" });
  });

  it("does not list Tact's own design judgement as one of the agent's tools, or as missing", async () => {
    const s = store();
    await syncSetup(s, "u1", "pro", { client: "claude-code", mcp_servers: [{ name: "Tact" }, { name: "Playwright" }] }, options);
    const route = routeForGoal(await readInventory(s, "u1"), "claude-code", "build a landing page for my coffee app", "build");
    expect(route.yours.map((item) => item.name)).toEqual(["Playwright"]);
    expect(route.missing).toEqual([]);

    await syncSetup(s, "u2", "pro", { client: "claude-code", mcp_servers: [{ name: "Stripe" }] }, options);
    const bare = routeForGoal(await readInventory(s, "u2"), "claude-code", "build a landing page for my coffee app", "build");
    expect(bare.missing.map((gap) => gap.capability)).toEqual(["browser"]);
  });

  it("prefers the item that has worked, once a run reports using it", async () => {
    const s = store();
    await syncSetup(s, "u1", "pro", SETUP, options);
    const goal = "add a postgres migration for the users table";
    const database = async () => routeForGoal(await readInventory(s, "u1"), "claude-code", goal, "feature").yours.find((item) => item.for === "Database");

    expect((await database())?.name).toBe("Supabase");

    // A run that used Neon and was not verified counts a use, which already outranks an item never used.
    expect(await recordToolUse(s, "u1", "claude-code", ["neon"], false, NOW)).toEqual(["Neon"]);
    expect((await database())?.name).toBe("Neon");

    // A verified run with Supabase outranks any number of unverified uses.
    await recordToolUse(s, "u1", "claude-code", ["Supabase"], true, NOW);
    expect((await database())?.name).toBe("Supabase");

    const overlap = (await syncSetup(s, "u1", "pro", { client: "claude-code" }, options)).overlaps[0];
    expect(overlap.advice).toContain("most verified wins");
  });

  it("falls back to the most recently synced setup, and reports its age", async () => {
    const s = store();
    await syncSetup(s, "u1", "pro", { client: "cursor", mcp_servers: [{ name: "Linear" }] }, { ...options, now: new Date("2026-12-01T00:00:00.000Z") });
    await syncSetup(s, "u1", "pro", SETUP, options);

    const route = routeForGoal(await readInventory(s, "u1"), "windsurf", "fix the stripe webhook", "bugfix", new Date("2026-12-13T12:00:00.000Z"));
    expect(route.client).toBe("claude-code");
    expect(route.age_days).toBe(3);
    expect(routeForGoal(await readInventory(s, "u1"), "cursor", "fix the stripe webhook", "bugfix", NOW).client).toBe("cursor");
  });

  it("never throws from recording tool use", async () => {
    const saved = { v: 1, clients: { a: { client: "a", synced_at: NOW.toISOString(), items: [{ name: "Stripe", type: "mcp_server", caps: [], uses: 0, wins: 0 }] } } };
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const broken = { cacheGet: async () => ({ output: saved }), cacheSet: async () => Promise.reject(new Error("down")) };
      await expect(recordToolUse(broken as never, "u1", "a", ["Stripe"], true)).resolves.toEqual([]);
      expect(warn).toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });
});
