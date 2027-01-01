import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { applyMigrations } from "../scripts/db-migrate.mjs";
import { hashPassword, passwordProblem, verifyPassword } from "../src/lib/auth/password";
import { authMode, driver } from "../src/lib/env";
import { PostgresStore, type SqlExecutor } from "../src/lib/store/postgres";

/**
 * Password sign-in, end to end through the real login route and the real
 * Postgres adapter on PGlite. Only the cookie write is stubbed (next/headers
 * needs a request scope); every account and digest is real.
 */

const mocks = vi.hoisted(() => ({
  store: { current: null as PostgresStore | null },
  sessions: [] as string[],
  /** The account the calling browser is signed in to. */
  browser: { current: null as string | null },
}));

vi.mock("@/lib/store", () => ({ getStore: () => mocks.store.current }));
vi.mock("@/lib/auth/server", () => ({
  setSessionCookie: async (userId: string) => {
    mocks.sessions.push(userId);
  },
  getSessionUser: async () => (mocks.browser.current ? mocks.store.current!.getUserById(mocks.browser.current) : null),
}));

import { POST as login } from "../src/app/api/auth/login/route";

const SAVED = { ...process.env };
let store: PostgresStore;
let ip = 0;

function post(body: Record<string, unknown>, headers: Record<string, string> = {}) {
  ip += 1;
  return login(
    new Request("http://localhost:3001/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": `10.0.0.${ip}`, ...headers },
      body: JSON.stringify(body),
    }),
  );
}

async function read(response: Response) {
  return {
    status: response.status,
    body: (await response.json()) as {
      ok?: boolean;
      step?: string;
      existing?: boolean;
      next?: string;
      mode?: string;
      error: { code?: string };
    },
  };
}

beforeAll(async () => {
  for (const key of [
    "NEXT_PUBLIC_SUPABASE_URL",
    "SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "TACT_ACCESS_CODE",
    "POSTGRES_URL",
  ]) {
    delete process.env[key];
  }
  process.env.DATABASE_URL = "postgres://user:pass@db.example.com/tact";
  const db = new PGlite();
  await applyMigrations(db);
  store = new PostgresStore({ query: (text, params) => db.query(text, params) } as SqlExecutor);
  mocks.store.current = store;
}, 60_000);

afterAll(() => {
  process.env = SAVED;
});

describe("password digests", () => {
  it("verifies the right password only, with a fresh salt each time", async () => {
    const digest = await hashPassword("correct horse battery");
    expect(digest).toMatch(/^scrypt\$32768\$8\$1\$[\w-]+\$[\w-]+$/);
    expect(await hashPassword("correct horse battery")).not.toBe(digest);
    expect(await verifyPassword("correct horse battery", digest)).toBe(true);
    expect(await verifyPassword("correct horse batterY", digest)).toBe(false);
  });

  it("treats a corrupted digest as a mismatch instead of throwing", async () => {
    for (const digest of ["", "bcrypt$x", "scrypt$3$8$1$c2FsdA$aGFzaA", "scrypt$1099511627776$8$1$c2FsdA$aGFzaA"]) {
      expect(await verifyPassword("anything at all", digest)).toBe(false);
    }
  });

  it("asks for a usable length", () => {
    expect(passwordProblem("short")).toMatch(/at least 10/);
    expect(passwordProblem("x".repeat(201))).toMatch(/at most 200/);
    expect(passwordProblem("long enough password")).toBeNull();
  });
});

describe("password sign-in", () => {
  it("is the auth mode whenever a plain Postgres database is the store", () => {
    expect(driver()).toBe("postgres");
    expect(authMode()).toBe("password");
  });

  it("creates an account on first sign-in and signs it in again with the same password", async () => {
    const first = await read(await post({ email: "New@Tact.test" }));
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ step: "password", existing: false, mode: "password" });

    const weak = await read(await post({ email: "new@tact.test", password: "short" }));
    expect(weak.status).toBe(400);
    expect(weak.body.error.code).toBe("weak_password");
    expect(await store.getUserByEmail("new@tact.test")).toBeNull();

    const created = await read(await post({ email: "new@tact.test", password: " a long passphrase " }));
    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({ step: "done", next: "/dashboard" });
    const user = await store.getUserByEmail("new@tact.test");
    expect(mocks.sessions.at(-1)).toBe(user!.id);
    expect(await store.getPasswordHash(user!.id)).toMatch(/^scrypt\$/);

    const again = await read(await post({ email: "new@tact.test" }));
    expect(again.body).toMatchObject({ step: "password", existing: true });

    const sessionsBefore = mocks.sessions.length;
    const wrong = await read(await post({ email: "new@tact.test", password: "a long passphrase" }));
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.code).toBe("invalid_password");
    expect(mocks.sessions.length).toBe(sessionsBefore);

    // Spaces are part of the password; it was never trimmed.
    const right = await read(await post({ email: "new@tact.test", password: " a long passphrase " }));
    expect(right.status).toBe(200);
    expect(mocks.sessions.at(-1)).toBe(user!.id);
  });

  it("lets only one of two simultaneous sign-ups for one address set the password", async () => {
    const [a, b] = await Promise.all([
      post({ email: "race@tact.test", password: "first racer password" }).then(read),
      post({ email: "race@tact.test", password: "second racer password" }).then(read),
    ]);
    // The loser either lost the digest race (400) or found the account between
    // its insert and digest write (403); it never gets a session either way.
    expect([a, b].filter((r) => r.status === 200)).toHaveLength(1);
    expect([400, 403]).toContain([a, b].find((r) => r.status !== 200)?.status);
    const user = await store.getUserByEmail("race@tact.test");
    const digest = (await store.getPasswordHash(user!.id))!;
    const winner = a.status === 200 ? "first racer password" : "second racer password";
    expect(await verifyPassword(winner, digest)).toBe(true);
  });

  it("will not let anyone claim an existing account that has no password", async () => {
    await store.upsertUser({ email: "legacy@tact.test" });
    const attempt = await read(await post({ email: "legacy@tact.test", password: "attacker password" }));
    expect(attempt.status).toBe(403);
    expect(attempt.body.error.code).toBe("password_not_set");
    const user = await store.getUserByEmail("legacy@tact.test");
    expect(await store.getPasswordHash(user!.id)).toBeNull();
  });

  it("refuses a deleted account and a cross-origin request", async () => {
    await post({ email: "gone@tact.test", password: "a long passphrase" });
    const gone = await store.getUserByEmail("gone@tact.test");
    await store.deleteAccount(gone!.id);
    const deleted = await read(await post({ email: "gone@tact.test", password: "a long passphrase" }));
    expect(deleted.status).toBe(403);
    expect(deleted.body.error.code).toBe("account_deleted");

    const foreign = await read(
      await post({ email: "x@tact.test", password: "a long passphrase" }, { origin: "https://evil.example" }),
    );
    expect(foreign.status).toBe(403);
    expect(foreign.body.error.code).toBe("invalid_origin");
  });

  it("caps password attempts per address", async () => {
    await post({ email: "brute@tact.test", password: "the real password" });
    const statuses: number[] = [];
    for (let i = 0; i < 10; i += 1) {
      statuses.push((await post({ email: "brute@tact.test", password: `guess number ${i}` })).status);
    }
    expect(statuses.slice(0, 9).every((status) => status === 400)).toBe(true);
    expect(statuses[9]).toBe(429);
  });

  it("counts a new account under the source the form carried, without storing it on the account", async () => {
    const { channelReport } = await import("../src/lib/channels");
    await post({ email: "via@tact.test" });
    await post({ email: "via@tact.test", password: "a long passphrase here", via: "X / Social / Launch Week" });
    const [month] = await channelReport(store, new Date());
    expect(month.rows.find((entry) => entry.channel === "x / social / launch-week")?.signups).toBe(1);
    const user = await store.getUserByEmail("via@tact.test");
    expect(user?.acquisition ?? null).toBeNull();
  });
});
