import { readFileSync, readdirSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { randomUUID } from "node:crypto";
import { Client as Database } from "pg";
import { expect, it } from "vitest";
import { applyMigrations, MIGRATIONS_DIR } from "../scripts/db-migrate.mjs";
import { PostgresStore } from "../src/lib/store/postgres";
import { clearUserSkills, listUserSkills, saveSkill } from "../src/lib/agent/user-skills";

const socket = process.env.TACT_SKILL_TEST_SOCKET;
const options = { appUrl: "https://tact.test" };
const skill = (title: string) => ({ title, when: "Review an example", steps: ["Check the fixture"], check: "Pass the example" });

// Force both writers to read the same snapshot. Exercise the actual save service
// below the single-process MCP queue, as two separate servers would.
async function collide(a: PostgresStore, b: PostgresStore, user: string) {
  let release!: () => void;
  const both = new Promise<void>(resolve => { release = resolve; });
  let reads = 0;
  const save = async (store: PostgresStore, title: string) => {
    const original = store.cacheGet.bind(store);
    store.cacheGet = async key => {
      const snapshot = await original(key);
      if (++reads === 2) release();
      await both;
      return snapshot;
    };
    try { return await saveSkill(store, user, "pro", skill(title), options); }
    finally { store.cacheGet = original; }
  };
  const results = await Promise.all([save(a, "Review captions"), save(b, "Review contrast")]);
  expect(results.map(r => r.saved)).toEqual([true, true]);
  return reads;
}

it.skipIf(!socket)("retains both independent PostgreSQL saves", async () => {
  expect(socket).toMatch(/^\/tmp\/tact-skills\.[A-Za-z0-9]{8}\/socket$/);
  const config = { host: socket, user: "postgres", database: "tact_cas_test" };
  const first = new Database(config);
  const second = new Database(config);
  try {
    await Promise.all([first.connect(), second.connect()]);
    const pids = await Promise.all([first, second].map(async db => (await db.query("select pg_backend_pid() as id")).rows[0].id));
    expect(new Set(pids).size).toBe(2);
    expect((await first.query("select current_database() as db, inet_server_addr() as ip, to_regclass('public.cache') as existing")).rows[0])
      .toMatchObject({ db: "tact_cas_test", ip: null, existing: null });
    const migration = "0015_saved_skill_revision.sql";
    const files = readdirSync(MIGRATIONS_DIR).filter(name => /^\d{4}_.*\.sql$/.test(name) && name < migration).sort();
    await applyMigrations(first, { files });
    const a = new PostgresStore(first);
    const b = new PostgresStore(second);
    const user = randomUUID();
    const key = "uskill:v1:" + user;
    const legacy = { ...skill("Existing example"), id: "my.existing", uses: 0, wins: 0, scope: "global", tools: [],
      created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    const legacyWrite = (output: unknown[]) => a.cacheSet({ key, output, tool: "user_skills", ttlSeconds: 3600 });
    await legacyWrite([legacy]);
    const original = async () => (await first.query("select output, created_at, expires_at from cache where key=$1", [key])).rows[0];
    const before = await original();
    expect((await applyMigrations(first)).applied).toContain(migration);
    expect((await applyMigrations(first)).applied).toEqual([]);
    await first.query(readFileSync(MIGRATIONS_DIR + "/" + migration, "utf8"));
    expect(await original()).toEqual(before);

    const activate = readFileSync("scripts/activate-saved-skill-fence.sql", "utf8");
    const prepare = readFileSync(MIGRATIONS_DIR + "/0016_saved_skill_fence.sql", "utf8");
    const rejected = { code: "40001" };
    // Preparation is inert for old binaries, but prevents early CAS writes.
    await legacyWrite([legacy]);
    await expect(saveSkill(b, user, "pro", skill("Premature"), options)).rejects.toMatchObject({ code: "55000" });
    expect(await listUserSkills(b, user)).toEqual([legacy]);

    // A legacy cache read increments hits and holds a write lock until commit.
    // A busy cutover must time out atomically, never strand a half-switched guard.
    await first.query("begin");
    const previous = await a.cacheGet(key);
    await expect(second.query(activate)).rejects.toMatchObject({ code: "55P03" });
    await second.query("rollback");
    await first.query("commit");
    await legacyWrite([legacy]);
    await second.query(activate.replace("commit;", "rollback;"));
    await legacyWrite([legacy]);
    await second.query(activate);
    await second.query(activate);
    await second.query("begin; " + prepare + " commit;");
    await expect(legacyWrite([])).rejects.toMatchObject(rejected);
    await expect(a.cacheSet({ key: "uskill:v1:" + randomUUID(), tool: "user_skills", output: [], ttlSeconds: 60 }))
      .rejects.toMatchObject(rejected);
    await a.cacheSet({ key: "other:" + user, tool: "example", output: [], ttlSeconds: 60 });
    await b.cacheSet({ key: "other:" + user, tool: "example", output: [1], ttlSeconds: 60 });
    expect((await a.cacheGet("other:" + user))?.output).toEqual([1]);

    expect(await collide(a, b, user)).toBe(3);
    expect((await listUserSkills(a, user)).map(s => s.title).sort()).toEqual(["Existing example", "Review captions", "Review contrast"]);
    const outsider = randomUUID();
    expect(await listUserSkills(b, outsider)).toEqual([]);
    expect(await collide(a, b, outsider)).toBe(3);
    expect(await listUserSkills(b, outsider)).toHaveLength(2);

    // Exercise the registered save/read tools with two separate connections.
    const call = async (store: PostgresStore, tool: string, args: object) => {
      const server = createTactMcpServer({ store, userId: user, plan: "pro", apiKeyId: null, appUrl: options.appUrl, now: new Date() });
      const [left, right] = InMemoryTransport.createLinkedPair();
      const client = new Client({ name: "independent-session", version: "1" });
      await server.connect(right);
      await client.connect(left);
      try {
        const result = await client.callTool({ name: tool, arguments: { ...args } });
        const text = (result.content as { text: string }[])[0].text;
        return JSON.parse(text);
      } finally { await client.close(); await server.close(); }
    };
    const saved = await call(a, "save_skill", skill("Check handoff"));
    expect(saved).toMatchObject({ saved: true, count: 4 });
    expect(await call(b, "get_skill", { id: saved.id })).toMatchObject({ skill: { title: "Check handoff" } });
    const current = await a.cacheGet(key);
    expect(await b.compareAndSetSkills(outsider, current, [], 60)).toBe(false);
    expect(await b.compareAndSetSkills(user, current, (await listUserSkills(b, user)), 3600)).toBe(true);
    expect(await a.compareAndSetSkills(user, current, [], 3600)).toBe(false); // same body, stale revision
    expect(await listUserSkills(a, user)).toHaveLength(4);

    // An old process resumes its pre-cutover snapshot after a new commit.
    // A rolled-back binary can read, but neither upsert nor clear the array.
    const stale = await listUserSkills(a, user);
    await saveSkill(b, user, "pro", skill("Newer edit"), options);
    const retained = await original();
    expect(retained.output).toHaveLength(5);
    await expect(legacyWrite(previous!.output as unknown[])).rejects.toMatchObject(rejected);
    await expect(legacyWrite(stale)).rejects.toMatchObject(rejected);
    await expect(legacyWrite([])).rejects.toMatchObject(rejected);
    await expect(first.query("update cache set output='[]' where key=$1", [key])).rejects.toMatchObject(rejected);
    expect(await original()).toEqual(retained);
    expect(await listUserSkills(a, user)).toHaveLength(5);
    expect(await clearUserSkills(b, outsider)).toBe(2);
    expect(await listUserSkills(a, outsider)).toEqual([]);
    await expect(b.cacheSet({ key: "uskill:v1:" + outsider, tool: "user_skills", output: stale, ttlSeconds: 60 }))
      .rejects.toMatchObject(rejected);
    expect(await listUserSkills(a, outsider)).toEqual([]);
    expect(await original()).toEqual(retained);
  } finally {
    await Promise.all([first.end(), second.end()]);
  }
}, 60000);
