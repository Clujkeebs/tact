import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "../src/lib/ratelimit";
import { LocalStore } from "../src/lib/store/local";

const mocks = vi.hoisted(() => ({ getStore: vi.fn() }));
vi.mock("@/lib/store", () => ({ getStore: mocks.getStore }));

import { POST } from "../src/app/api/demo/[tool]/route";

// The home page opens on one demo call. A visitor who only looked at the page
// must still have every call of the day left, so an answer served from cache
// costs nothing; only a call that did the work counts.

const dirs: string[] = [];
afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
  delete process.env.DEMO_CALLS_PER_DAY;
});

beforeEach(async () => {
  resetRateLimits();
  process.env.DEMO_CALLS_PER_DAY = "3";
  const dir = await mkdtemp(path.join(tmpdir(), "tact-demo-"));
  dirs.push(dir);
  mocks.getStore.mockReturnValue(new LocalStore(dir));
});

async function call(tool: string, body: unknown, ip = "198.51.100.9") {
  const response = await POST(
    new Request(`https://tact.test/api/demo/${tool}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ tool }) },
  );
  return { status: response.status, body: (await response.json()) as { ok: boolean; error?: { code: string; message: string; upgrade?: string }; meta?: { cached: boolean; demo: { calls_remaining_today: number; calls_limit_per_day: number } } } };
}

const fonts = (vibe: string) => ({ vibe, count: 1 });

describe("demo route", () => {
  it("counts a call that did the work and gives a cached answer for free", async () => {
    const first = await call("pick_fonts", fonts("editorial, confident"));
    expect(first.status).toBe(200);
    expect(first.body.meta).toMatchObject({ cached: false, demo: { calls_remaining_today: 2, calls_limit_per_day: 3 } });

    for (let i = 0; i < 6; i += 1) {
      const again = await call("pick_fonts", fonts("editorial, confident"));
      expect(again.status).toBe(200);
      expect(again.body.meta).toMatchObject({ cached: true, demo: { calls_remaining_today: 2 } });
    }
  });

  it("stops new work at the day's limit and still serves what is cached", async () => {
    for (const vibe of ["warm and human", "sharp and technical", "calm and premium"]) {
      expect((await call("pick_fonts", fonts(vibe))).status).toBe(200);
    }
    const over = await call("pick_fonts", fonts("playful and loud"));
    expect(over.status).toBe(429);
    expect(over.body.error?.code).toBe("demo_limit_reached");

    // The upgrade link is its own field, so the sentence a visitor reads carries no address.
    expect(over.body.error?.message).not.toMatch(/https?:/);
    expect(over.body.error?.upgrade).toMatch(/\/login$/);

    const saved = await call("pick_fonts", fonts("warm and human"));
    expect(saved.status).toBe(200);
    expect(saved.body.meta).toMatchObject({ cached: true, demo: { calls_remaining_today: 0 } });

    // Another visitor is not affected.
    expect((await call("pick_fonts", fonts("playful and loud"), "203.0.113.4")).status).toBe(200);
  });

  it("explains input the tool cannot read and does not count it", async () => {
    for (let i = 0; i < 5; i += 1) expect((await call("pick_fonts", { count: "many" })).status).toBe(400);
    const next = await call("pick_fonts", fonts("editorial, confident"));
    expect(next.body.meta).toMatchObject({ cached: false, demo: { calls_remaining_today: 2 } });
  });

  it("has a per-minute ceiling that cached answers do not get around", async () => {
    await call("pick_fonts", fonts("editorial, confident"));
    let last = 200;
    for (let i = 0; i < 30; i += 1) last = (await call("pick_fonts", fonts("editorial, confident"))).status;
    expect(last).toBe(429);
    const blocked = await call("pick_fonts", fonts("editorial, confident"));
    expect(blocked.body.error?.code).toBe("rate_limited");
  });

  it("refuses a tool that needs a key, and an unknown one", async () => {
    expect((await call("optimize_copy", { kind: "headline", product: "x" })).status).toBe(403);
    expect((await call("nope", {})).status).toBe(404);
  });
});
