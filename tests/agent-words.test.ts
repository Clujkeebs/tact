import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openAsks } from "../src/lib/agent/asks";
import { finishRun, startRun } from "../src/lib/agent/run";
import { LocalStore } from "../src/lib/store/local";

/** A helper agent's own call to start is not the user speaking: it asks for nothing in their name and answers nothing for them. */
const T0 = new Date("2026-12-22T15:00:00.000Z");
const at = (hours: number) => ({ appUrl: "https://www.tactmcp.com", now: new Date(T0.getTime() + hours * 3_600_000) });
const dirs: string[] = [];
const CHECK = "Final check of the site before release: type check, lint, load every page on desktop and phone, run the site tests, check the copy, fix small breakages and list what is left.";
beforeAll(() => {
  process.env.AUTH_SECRET = "evals-test-secret-0123456789";
  process.env.API_KEY_PEPPER = "evals-test-pepper-0123456789";
});
afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

async function shop() {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-agent-words-"));
  dirs.push(dir);
  const store = new LocalStore(dir);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const start = async (request: string, hours: number, origin?: string) => (await startRun(store, "u", "pro", { request, project: "shop", ...(origin ? { origin } : {}) } as never, at(hours))) as any;
  return { store, start };
}

describe("words an agent wrote itself", () => {
  it("are not saved as things the user asked for", async () => {
    const { store, start } = await shop();
    const run = await start(CHECK, 0, "inferred");
    expect(run.contract.jobs.length).toBeGreaterThan(1);
    expect(run.asks?.this_message).toBeUndefined();
    expect(await openAsks(store, "u", "shop")).toEqual([]);
  });

  it("the same words from the user are saved", async () => {
    const { store, start } = await shop();
    await start(CHECK, 0);
    expect((await openAsks(store, "u", "shop")).length).toBeGreaterThan(1);
  });

  it("the run still finishes, by ask number or without", async () => {
    const { store, start } = await shop();
    for (const asks of [undefined, [{ n: 1, state: "done", proof: "npm test printed 12 passed" }, { n: 2, state: "waiting", proof: "Say what to change" }]]) {
      const { run } = await start(CHECK, 0, "inferred");
      const done = (await finishRun(store, "u", "pro", { run, outcome: "done", summary: "Checked every page", evidence: { proof: "npm test printed 12 passed" }, ...(asks ? { asks } : {}) } as never, at(0.1))) as unknown as { recorded?: boolean; outcome: string; remind?: unknown };
      expect(done.recorded).toBe(true);
      expect(done.outcome).toBe("done");
      expect(done.remind).toBeUndefined();
    }
  });

  it("cannot answer what waits on the user, and the reminder stays", async () => {
    for (const words of ["I approved the launch email", "stop", "drop it", "later"]) {
      const { store, start } = await shop();
      const { run } = await start("Write the launch email and rebuild the pricing page", 0);
      await finishRun(store, "u", "pro", { run, outcome: "partial", summary: "Wrote the email", asks: [{ n: 1, state: "waiting", proof: "Approve the launch email" }, { n: 2, state: "done", proof: "npm test printed 12 passed" }] } as never, at(0.1));
      const helper = await start(words, 2, "inferred");
      expect(helper.answered, words).toBeUndefined();
      expect((await openAsks(store, "u", "shop")).find((ask) => /email/i.test(ask.text))?.state, words).toBe("waiting");
      expect((await start("Fix the broken search box", 30)).remind?.say, words).toMatch(/approve the launch email/);
    }
  });
});
