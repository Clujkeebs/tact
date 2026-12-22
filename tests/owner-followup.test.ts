import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openAsks, readAsks, settleAsks } from "../src/lib/agent/asks";
import { openOwnerActions } from "../src/lib/agent/owner-actions";
import { waitingOnUserTool as waitingOnUser } from "../src/lib/agent/owner-sync";
import { sessionCheck } from "../src/lib/agent/session";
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

type Asks = { waiting_on_user?: { id: string }[]; this_message?: { ids: string[] } };
type Started = { asks?: Asks; contract: { modes: string[]; real_goal: string }; run: string; brief: string; next: string; remind?: { say: string; rule: string }; answered?: { what: string; as: string; next: string }[] };
type Finished = { next: string; remind?: { say: string } };

/** A shop with one ask that waits on the user: the launch email needs their yes. */
async function waiting(note = "Approve the launch email") {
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
        { n: 1, state: "waiting", proof: note },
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

const email = async (store: LocalStore) => (await readAsks(store, "u")).find((ask) => /email/i.test(ask.text))!;
const remark = (store: LocalStore, id: string, hours: number, proof: string) => settleAsks(store, "u", { updates: [{ id, state: "waiting", proof }] }, at(hours).now);

describe("a reminder is tied to its ask, not to its wording", () => {
  for (const note of ["Approve the launch email \u2014 it is in Resend", "Pick 3\u20135 photos for the launch email,", `Approve the launch email and ${"check every single link ".repeat(9)}`]) {
    it(`keeps going for: ${note.slice(0, 40)}`, async () => {
      const { start, finished } = await waiting(note);
      expect(finished.remind?.say).toBeTruthy();
      for (const hours of [2, 4, 6]) expect((await start("Fix the broken search box", hours)).remind?.say).toBeTruthy();
      expect((await start("Fix the broken search box", 8)).remind?.say).toMatch(/^Reminder 5/);
    });
  }

  it("moves the ask on when the note has odd punctuation", async () => {
    const { store, start } = await waiting("Approve the launch email \u2014 it is in Resend");
    expect((await start("I approved the launch email", 2)).answered?.[0].as).toBe("done");
    expect((await email(store)).state).toBe("open");
    expect((await start("Fix the broken search box", 24)).remind).toBeUndefined();
  });

  it("keeps the count when the agent rewords it", async () => {
    const { store, start } = await waiting();
    await start("Fix the broken search box", 2);
    await remark(store, (await email(store)).id, 2.5, "Please approve the launch email in the outbox");
    expect((await start("Fix the broken search box", 4)).remind?.say).toMatch(/^Still waiting on you: please approve the launch email in the outbox/);
  });

  it("comes back at once when the approval did not take", async () => {
    const { store, start } = await waiting();
    await start("I approved the launch email", 2);
    await remark(store, (await email(store)).id, 2.5, "Approve the launch email");
    expect((await start("Fix the broken search box", 3)).remind?.say).toMatch(/launch email/);
  });

  it("settles both asks that wait on the same thing", async () => {
    const { store, start } = await waiting();
    const second = await start("Write the launch post and add tests for the cart", 1);
    await finishRun(store, "u", "pro", { run: second.run, outcome: "partial", summary: "Wrote the post", asks: [{ n: 1, state: "waiting", proof: "Please approve the launch email." }, { n: 2, state: "done", proof: "npm test printed 12 passed" }] } as never, at(1.1));
    await start("I approved the launch email", 3);
    expect((await readAsks(store, "u")).filter((ask) => ask.state === "waiting")).toEqual([]);
    expect((await start("Fix the broken search box", 24)).remind).toBeUndefined();
  });

  it("falls back to plain words when the note cannot be kept", async () => {
    const { finished } = await waiting("Approve the launch email at https://resend.com/broadcasts/8f3b2c1d9e7a4f6b8c0d1e2f3a4b5c6d");
    expect(finished.remind).toBeUndefined();
    expect(finished.next).toMatch(/1 ask waits on the user/);
  });
});

describe("the tool moves the ask too", () => {
  it("done and stop do not come back", async () => {
    for (const [action, state] of [["done", "open"], ["stop", "dropped"]] as const) {
      const { store, start } = await waiting();
      await waitingOnUser(store, "u", { action, said: "that email is sorted, leave it", project: "shop" }, { now: at(2).now });
      expect((await email(store)).state).toBe(state);
      expect((await start("Fix the broken search box", 24 * 32)).remind).toBeUndefined();
    }
  });
});

describe("new work beside an answer", () => {
  it("is recorded, and the approval does not turn it into a loop", async () => {
    for (const [answer, work] of [["I approved the launch email.", "Build a landing page for the shop with a hero, pricing and FAQ"], ["I approved the launch email this morning,", "now fix login and checkout"]]) {
      const { store, start } = await waiting();
      const reply = await start(`${answer} ${work}`, 3);
      expect(reply.answered?.[0].as).toBe("done");
      expect(reply.contract.modes).not.toContain("loop");
      expect(reply.contract.real_goal).not.toMatch(/approved/);
      const texts = (await openAsks(store, "u", "shop")).map((ask) => ask.text).join(" | ");
      expect(texts).toMatch(work.startsWith("Build") ? /landing page/ : /login/);
    }
  });
});

describe("ordinary messages are not answers", () => {
  const ITEMS = ["Approve the launch email", "Pay the hosting invoice", "Add the DNS record for mail"];
  for (const message of [
    "Shut up and fix the build",
    "Quit asking for approval, just make all of the changes",
    "The email was approved but the app still says pending, fix it",
    "The invoice is paid but the dashboard says unpaid",
    "I paid the invoice for the photographer, add her photos to the gallery",
    "I approved the email from legal, add the terms to the footer",
    "I added mail icons to the footer, align them",
    "I added the record in Airtable, sync it to the site",
  ]) {
    it(message, async () => {
      const dir = await mkdtemp(path.join(tmpdir(), "tact-followup-"));
      dirs.push(dir);
      const store = new LocalStore(dir);
      await waitingOnUser(store, "u", { action: "add", items: ITEMS.map((what) => ({ what })), project: "shop" }, { now: at(0).now });
      const reply = (await startRun(store, "u", "pro", { request: message, project: "shop" }, at(2))) as unknown as Started;
      expect(reply.answered).toBeUndefined();
      expect(await openOwnerActions(store, "u", "shop", at(2).now)).toHaveLength(3);
    });
  }
});

describe("projects stay apart", () => {
  it("stops, counts and shows only its own", async () => {
    const { store, start } = await waiting();
    await waitingOnUser(store, "u", { action: "add", items: [{ what: "Pick the header photo" }], project: "blog" }, { now: at(1).now });
    for (const hours of [2, 4, 6]) expect((await start("Fix the broken search box", hours)).remind?.say).not.toMatch(/more\)/);
    await start("stop reminding me", 7);
    expect((await start("Fix the header on phones", 8, "blog")).remind?.say).toMatch(/^Still needed from you: pick the header photo\.$/);
  });

  it("shows an account-wide item in a project with nothing of its own", async () => {
    const { store, start } = await waiting();
    await waitingOnUser(store, "u", { action: "add", items: [{ what: "Sign in to Railway" }], project: "global" }, { now: at(1).now });
    expect((await start("Fix the header on phones", 2, "docs")).remind?.say).toMatch(/sign in to Railway/i);
  });
});

describe("later means quiet everywhere", () => {
  it("leaves it out of the asks and the stop check, and still hears that it was done", async () => {
    const { store, start } = await waiting();
    const later = await start("later", 2);
    expect(later.asks?.waiting_on_user).toBeUndefined();
    const next = "Fix the broken search box";
    expect((await start(next, 3)).asks?.waiting_on_user).toBeUndefined();
    await sessionCheck(store, "u", { event: "start", session: "s1", request: next }, at(3).now);
    expect(JSON.stringify(await sessionCheck(store, "u", { event: "stop", session: "s1" }, at(3).now))).not.toMatch(/launch email/i);
    expect((await start("I approved the launch email", 4)).answered?.[0].as).toBe("done");
    expect((await start(next, 48)).remind).toBeUndefined();
  });
});
