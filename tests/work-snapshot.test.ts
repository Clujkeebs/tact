import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../src/app/api/v1/work/route";
import { saveCheckpoint } from "../src/lib/agent/context";
import { startRun, type RunEntry } from "../src/lib/agent/run";
import { keyPepper } from "../src/lib/env";
import { generateApiKey } from "../src/lib/keys";
import { resetRateLimits } from "../src/lib/ratelimit";
import { getStore } from "../src/lib/store";
import { currentPeriod } from "../src/lib/usage";

let directory: string;
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "tact-work-snapshot-"));
  vi.stubEnv("LOCAL_DATA_DIR", directory);
  vi.stubEnv("API_KEY_PEPPER", "test-pepper-work-snapshot");
  for (const name of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_ANON_KEY", "ANTHROPIC_API_KEY"]) vi.stubEnv(name, undefined);
  resetRateLimits();
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(directory, { recursive: true, force: true });
});

async function setup() {
  const store = getStore();
  const user = await store.upsertUser({ email: "one@example.com" });
  const another = await store.upsertUser({ email: "two@example.com" });
  const key = generateApiKey(keyPepper());
  await store.createApiKey({ userId: user.id, name: "test", hash: key.hash, prefix: key.prefix, lastFour: key.lastFour });
  const request = new Request(`https://tact.example/api/v1/work?account=${another.id}`, {
    headers: { authorization: `Bearer ${key.plain}` },
  });
  return { store, user, another, request };
}

describe("read-only /api/v1/work", () => {
  it("requires a Tact key", async () => {
    expect((await GET(new Request("https://tact.example/api/v1/work"))).status).toBe(401);
  });

  it("returns a cache-disabled empty snapshot for a new account", async () => {
    const { request } = await setup();
    const response = await GET(request);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({ ok: true, basis: "retained_history", work: [] });
  });

  it("does not pass off malformed stored history as an empty snapshot", async () => {
    const { request, store, user } = await setup();
    await store.cacheSet({ key: `runs:v1:${user.id}`, tool: "runs", ttlSeconds: 3600, output: { invalid: true } });
    const suppressed = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const response = await GET(request);
      expect(response.status).toBe(500);
      expect(await response.json()).toMatchObject({ ok: false, error: { code: "internal_error" } });
    } finally {
      suppressed.mockRestore();
    }
  });

  it("uses the caller's retained work without writing runs or reserving calls", async () => {
    const { store, user, another, request } = await setup();
    const options = { appUrl: "https://tact.example" };
    await startRun(store, user.id, "free", { request: "write payment notices for mobile" }, options);
    await startRun(store, another.id, "free", { request: "verify the supplier account data" }, options);
    const logKey = `runs:v1:${user.id}`;
    const entry = await store.cacheGet(logKey);
    const [open] = entry?.output as RunEntry[];
    expect(open).toBeTruthy();
    const now = new Date().toISOString();
    const older = new Date(Date.now() - 8 * 86_400_000).toISOString();
    await store.cacheSet({
      key: logKey, tool: "runs", ttlSeconds: 3600,
      output: [
        { ...open, id: "closed", goal: "release customer guide", outcome: "done", finished_at: now },
        { ...open, id: "old", goal: "release customer guide" },
        { ...open, id: "left", goal: `patch dashboard ${generateApiKey(keyPepper()).plain}`, outcome: "partial", finished_at: now, summary: "private summary", remaining: ["private remaining item"] },
        { ...open, id: "failed", goal: "verify refund timing", outcome: "failed", finished_at: now },
        { ...open, id: "stale", goal: "stale typo cleanup", started_at: older },
        open,
      ],
    });
    await saveCheckpoint(store, user.id, { name: "help-center", goal: "review help center", done: [], decisions: [], next: ["private checkpoint"], files: [] });
    const before = (await store.cacheGet(logKey))?.output;
    const usageBefore = await store.usageSummary(user.id, currentPeriod());
    const response = await GET(request);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.work.map(({ title, state }: { title: string; state: string }) => [title, state])).toEqual(expect.arrayContaining([
      ["write payment notices for mobile", "open"], ["patch dashboard [redacted]", "partial"],
      ["verify refund timing", "failed"], ["review help center", "saved"],
    ]));
    expect(JSON.stringify(body)).not.toMatch(/release customer guide|stale typo cleanup|supplier account data|private summary|private remaining|private checkpoint|tct_live_/);
    expect((await store.cacheGet(logKey))?.output).toEqual(before);
    expect(await store.usageSummary(user.id, currentPeriod())).toEqual(usageBefore);
  });
});
