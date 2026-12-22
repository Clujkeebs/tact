import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openAsks, readAsks } from "../src/lib/agent/asks";
import { waitingOnUser } from "../src/lib/agent/owner-actions";
import { finishRun, startRun } from "../src/lib/agent/run";
import { LocalStore } from "../src/lib/store/local";

/** "When there's an email that needs to be approved, they're gonna keep telling me till I tell them to shut up." */
const T0 = new Date("2026-12-22T15:00:00.000Z");
const at = (hours: number) => ({ appUrl: "https://www.tactmcp.com", now: new Date(T0.getTime() + hours * 3_600_000) });
const dirs: string[] = [];
beforeAll(() => {
  process.env.AUTH_SECRET = "evals-test-secret-0123456789";
  process.env.API_KEY_PEPPER = "evals-test-pepper-0123456789";
});
afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

type Started = { run: string; brief: string; next: string; remind?: { say: string; rule: string }; answered?: { what: string; as: string; next: string }[] };
type Finished = { next: string; remind?: { say: string } };

/** A shop with one ask that waits on the user: the launch email needs their yes. */
async function waiting() {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-followup-"));
  dirs.push(dir);
  const store = new LocalStore(dir);
  const start = async (request: string, hours: number, project = "shop") => (await startRun(store, "u", "pro", { request, project }, at(hours))) as unknown as Started;
  const first = await start("Write the launch email and rebuild the pricing page", 0);
  const finished = (await finishRun(
    store,
    "u",
    "pro",
    {
      run: first.run,
      outcome: "partial",
      summary: "Wrote the email, rebuilt the page",
      asks: [
        { n: 1, state: "waiting", proof: "Approve the launch email" },
        { n: 2, state: "done", proof: "npm test printed 12 passed" },
      ],
    } as never,
    at(0.1),
  )) as unknown as Finished;
  return { store, start, finished };
}

describe("the agent keeps on at the user until it is done", () => {
  it("says it at finish, and at the end of every later reply", async () => {
    const { start, finished } = await waiting();
    expect(finished.remind?.say).toMatch(/Still needed from you: approve the launch email\./);
    const second = await start("Fix the broken search box", 2);
    expect(second.remind?.say).toMatch(/approve the launch email/);
    expect(second.remind?.rule).toMatch(/end your reply/i);
    const third = await start("Add a size filter to the shop page", 4);
    expect(third.remind?.say).toMatch(/^Still waiting on you: approve the launch email/);
  });

  it("stops the moment the user has done it, and hands the job back to the agent", async () => {
    const { store, start } = await waiting();
    const reply = await start("I approved the launch email", 3);
    expect(reply.remind).toBeUndefined();
    expect(reply.answered?.[0]).toMatchObject({ what: "Approve the launch email", as: "done" });
    const email = (await openAsks(store, "u", "shop")).find((ask) => /email/i.test(ask.text));
    expect(email?.state).toBe("open");
    expect((await start("Fix the broken search box", 30)).remind).toBeUndefined();
  });

  it("stops when told to, and the ask is dropped in the user's words", async () => {
    const { store, start } = await waiting();
    const reply = await start("stop reminding me about the launch email", 3);
    expect(reply.remind).toBeUndefined();
    expect(reply.answered?.[0]).toMatchObject({ as: "stopped" });
    const email = (await readAsks(store, "u")).find((ask) => /email/i.test(ask.text));
    expect(email).toMatchObject({ state: "dropped", note: expect.stringMatching(/stop reminding me/) });
    expect((await start("Fix the broken search box", 30)).remind).toBeUndefined();
  });

  it("waits when told later, then comes back", async () => {
    const { start } = await waiting();
    expect((await start("later", 3)).remind).toBeUndefined();
    expect((await start("Fix the broken search box", 5)).remind).toBeUndefined();
    expect((await start("Add a size filter to the shop page", 40)).remind?.say).toMatch(/launch email/);
  });

  it("goes quiet when the agent closes the ask with proof", async () => {
    const { store, start } = await waiting();
    const next = await start("Fix the broken search box", 2);
    const email = (await openAsks(store, "u", "shop")).find((ask) => /email/i.test(ask.text))!;
    const done = (await finishRun(store, "u", "pro", { run: next.run, outcome: "done", summary: "Search fixed", evidence: { proof: "npm test printed 14 passed" }, asks: [{ id: email.id, state: "done", proof: "The email went out: provider shows 1 sent" }] } as never, at(2.1))) as unknown as Finished;
    expect(done.remind).toBeUndefined();
    expect((await start("Add a size filter to the shop page", 9)).remind).toBeUndefined();
  });

  it("does not bring one project's reminder into another", async () => {
    const { start } = await waiting();
    expect((await start("Fix the broken search box", 2, "blog")).remind).toBeUndefined();
  });

  it("does not let a done in one project close what waits in another", async () => {
    const { start } = await waiting();
    expect((await start("done", 2, "blog")).answered).toBeUndefined();
    expect((await start("Fix the broken search box", 3)).remind?.say).toMatch(/launch email/);
  });

  it("carries what the agent stored itself through the tool", async () => {
    const { store, start } = await waiting();
    await waitingOnUser(store, "u", { action: "add", items: [{ what: "Add the DNS record for mail" }], project: "blog" }, { now: at(1).now });
    expect((await start("Fix the header on phones", 2, "blog")).remind?.say).toMatch(/DNS record for mail/);
  });

  it("does not take ordinary work for an answer", async () => {
    const { start } = await waiting();
    const reply = await start("Stop the cart from losing items when the page reloads", 3);
    expect(reply.answered).toBeUndefined();
    expect(reply.remind?.say).toMatch(/launch email/);
  });
});
