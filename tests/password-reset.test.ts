import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { applyMigrations } from "../scripts/db-migrate.mjs";
import { hashPassword, verifyPassword } from "../src/lib/auth/password";
import { createResetToken, readResetToken } from "../src/lib/auth/reset";
import { createSessionValue, verifySessionValue } from "../src/lib/auth/session";
import { PostgresStore, type SqlExecutor } from "../src/lib/store/postgres";

const mocks = vi.hoisted(() => ({ store: null as unknown, actor: null as { id: string; email: string } | null }));
vi.mock("@/lib/store", () => ({ getStore: () => mocks.store }));
vi.mock("@/lib/auth/server", () => ({ getSessionUser: async () => mocks.actor }));

import { POST as make } from "../src/app/api/admin/reset/route";
import { POST as reset } from "../src/app/api/auth/reset/route";

const SAVED = { ...process.env };
const SECRET = "test-secret-of-thirty-two-characters!!";
let store: PostgresStore;
let pg: PGlite;
let ip = 0;
const send = (route: (request: Request) => Promise<Response>, body: unknown, headers: Record<string, string> = {}) =>
  route(new Request("http://localhost:3001/api/x", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost:3001", host: "localhost:3001", "x-forwarded-for": `10.1.0.${(ip += 1)}`, ...headers },
    body: JSON.stringify(body),
  }));
const tokenFor = async (email: string) => {
  const response = await send(make, { email });
  expect(response.status).toBe(200);
  return ((await response.json()) as { link: string }).link.split("#")[1];
};

beforeAll(async () => {
  Object.assign(process.env, { TACT_SESSION_SECRET: SECRET, SESSION_SECRET: SECRET, ADMIN_EMAILS: "owner@example.com" });
  pg = new PGlite();
  await applyMigrations(pg as never);
  store = new PostgresStore({ query: async (text: string, params?: unknown[]) => (await pg.query(text, params as never[])) as never } as unknown as SqlExecutor);
  mocks.store = store;
  mocks.actor = await store.upsertUser({ email: "owner@example.com" });
});
afterAll(async () => {
  process.env = SAVED;
  await pg.close();
});

describe("a password reset link", () => {
  it("sets the new password once, and then is dead", async () => {
    const user = await store.upsertUser({ email: "locked@example.com" });
    await store.setPasswordHashIfUnset(user.id, await hashPassword("the-old-password"));
    const [token, twin] = [await tokenFor("Locked@Example.com"), await tokenFor("locked@example.com")];
    expect((await send(reset, { token, password: "short" })).status).toBe(400);
    expect((await send(reset, { token, password: "a-brand-new-one" })).status).toBe(200);
    const digest = (await store.getPasswordHash(user.id))!;
    expect(await verifyPassword("a-brand-new-one", digest)).toBe(true);
    expect(await verifyPassword("the-old-password", digest)).toBe(false);
    for (const dead of [token, twin]) expect((await send(reset, { token: dead, password: "someone-elses-pick" })).status).toBe(400);
    expect(await store.getPasswordHash(user.id)).toBe(digest);
  });

  it("lets only one of two simultaneous uses win", async () => {
    const user = await store.upsertUser({ email: "twice@example.com" });
    const token = await tokenFor("twice@example.com");
    const statuses = await Promise.all(["first-password", "second-password"].map(async (password) => (await send(reset, { token, password })).status));
    expect(statuses.sort()).toEqual([200, 400]);
    expect(await store.getPasswordHash(user.id)).not.toBeNull();
  });

  it("is refused when expired, altered or really a session", async () => {
    const user = await store.upsertUser({ email: "safe@example.com" });
    const token = createResetToken(user.id, null, SECRET, 0);
    expect(readResetToken(token, SECRET)).toBeNull();
    const good = createResetToken(user.id, null, SECRET);
    const [body, signature] = good.split(".");
    const other = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url").toString()), uid: "someone" })).toString("base64url");
    expect(readResetToken(`${other}.${signature}`, SECRET)).toBeNull();
    expect(readResetToken(createSessionValue(user.id, SECRET), SECRET)).toBeNull();
    expect(verifySessionValue(good, SECRET)).toBeNull();
    for (const bad of [undefined, 7, "", "a.b", "x"]) expect((await send(reset, { token: bad, password: "a-long-password" })).status).toBe(400);
  });

  it("is made only by an operator, never for an operator, and never across sites", async () => {
    const owner = mocks.actor;
    expect((await send(make, { email: "owner@example.com" })).status).toBe(404);
    expect((await send(make, { email: "nobody@example.com" })).status).toBe(404);
    expect((await send(make, { email: "locked@example.com" }, { origin: "https://evil.example" })).status).toBe(403);
    mocks.actor = await store.upsertUser({ email: "ordinary@example.com" });
    expect((await send(make, { email: "locked@example.com" })).status).toBe(404);
    mocks.actor = null;
    expect((await send(make, { email: "locked@example.com" })).status).toBe(401);
    mocks.actor = owner;
  });

  it("does not reopen a deleted account", async () => {
    const user = await store.upsertUser({ email: "gone@example.com" });
    const token = await tokenFor("gone@example.com");
    await pg.query("update users set deleted_at = now() where id = $1", [user.id]);
    expect((await send(reset, { token, password: "a-long-password" })).status).toBe(400);
  });
});
