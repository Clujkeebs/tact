import { it, expect, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { applyMigrations } from "../scripts/db-migrate.mjs";
import { crm, requestSchema } from "../src/lib/crm";
import { PostgresStore, type SqlExecutor } from "../src/lib/store/postgres";

it("joins leads without duplication and keeps CAS history isolated from subscriptions and erased accounts", async () => {
  const db = new PGlite();
  vi.stubEnv("ADMIN_EMAILS", "owner@example.test");
  try {
    await applyMigrations(db);
    expect((await applyMigrations(db)).applied).toEqual([]);
    const sql = db as unknown as SqlExecutor;
    const store = new PostgresStore(sql);
    const owner = await store.upsertUser({ email: "owner@example.test" });
    const email = "buyer@example.test";
    const user = await store.upsertUser({ email });
    await db.query("insert into leads(kind,email,name) values ('contact',$1,'Buyer'),('waitlist',$1,null)", [
      email,
    ]);
    const list = { action: "list", q: "buyer", stage: "All", sort: "Recent", page: 0 };
    const save = {
      action: "save",
      email,
      revision: 0,
      create: false,
      stage: "Qualified",
      label: "Buyer",
      task: "Check scope",
      due: "2020-01-01",
      note: "<b>plain</b>",
    };
    const run = (v: unknown) => crm(sql, owner, v);
    await expect(crm(sql, user, list)).rejects.toThrow("Forbidden");
    await expect(crm(sql, user, save)).rejects.toThrow("Forbidden");
    expect(await run(list)).toMatchObject({ total: 1, rows: [{ registered: true, leads: 2, started: false }] });
    expect(await run({ ...save, create: true })).toEqual({ saved: false });
    expect(await Promise.all([run(save), run(save)])).toEqual(expect.arrayContaining([{ saved:true },{ saved:false }]));
    expect(await run(save)).toEqual({ saved: false });
    expect(await run({ ...list, stage: "Due", sort: "Follow-up" })).toMatchObject({
      total: 1,
      counts: { Qualified: 1, Due: 1 },
    });
    expect(await run({ ...save, revision: 1, stage: "Won", task: "", due: "" })).toEqual({ saved: true });
    expect(await run(list)).toMatchObject({ counts: { Won: 1, Due: 0 } });
    expect((await db.query("select count(*)::int n from subscriptions")).rows).toEqual([{ n: 0 }]);
    const history = { action: "history", email, before: 10 };
    expect(await run(history)).toMatchObject({ events: [{ revision: 2 }, { revision: 1, note: save.note }] });
    expect(requestSchema.safeParse({ ...save, due: "2026-02-30" }).success).toBe(false);
    await store.deleteAccount(user.id);
    expect(await run(history)).toEqual({ events: [] });
    expect(await run({ ...save, revision: 2 })).toEqual({ saved: false });
    expect(await run({ ...save, create: true })).toEqual({ saved: false });
    expect(await run({ ...save, email: "manual@example.test", create: true })).toEqual({ saved: true });
    expect(await run({ ...list, q: "manual", sort: "Email" })).toMatchObject({
      total: 1,
      rows: [{ registered: false, source: "Manual" }],
    });
  } finally {
    vi.unstubAllEnvs();
    await db.close();
  }
}, 60000);

it("requires an admin session for every operation and rejects foreign origins", async () => {
  const auth = await import("../src/lib/auth/server");
  const session = vi.spyOn(auth, "getSessionUser");
  const { POST } = await import("../src/app/api/admin/crm/route");
  const request = (origin: string, action: string) =>
    new Request("http://localhost:3000/api/admin/crm", {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify({ action }),
    });
  try {
    for (const action of ["list", "save", "history"]) {
      session.mockResolvedValue(null);
      expect((await POST(request("http://localhost:3000", action))).status).toBe(401);
      session.mockResolvedValue({ email: "regular@example.test" } as NonNullable<
        Awaited<ReturnType<typeof auth.getSessionUser>>
      >);
      expect((await POST(request("http://localhost:3000", action))).status).toBe(404);
      expect((await POST(request("https://foreign.example", action))).status).toBe(403);
    }
  } finally {
    session.mockRestore();
  }
}, 30000);

it("is named on the privacy page, with how long its notes stay", async () => {
  const { readFileSync } = await import("node:fs");
  const page = readFileSync("src/app/privacy/page.tsx", "utf8").replace(/\s+/g, " ");
  expect(page).toMatch(/Our notes on contacts/);
  expect(page).toMatch(/those notes stay until you ask us to delete them/);
});
