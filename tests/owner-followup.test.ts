import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openAsks, readAsks, settleAsks } from "../src/lib/agent/asks";
import { openOwnerActions } from "../src/lib/agent/owner-actions";
import { waitingOnUserTool as waitingOnUser } from "../src/lib/agent/owner-sync";
import { noteStart, sessionCheck } from "../src/lib/agent/session";
import { finishRun, startRun } from "../src/lib/agent/run";
import { advanceMission, rebindMission, trackMission } from "../src/lib/agent/slash";
import { intake } from "../src/lib/agent/intake";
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
type Started = { asks?: Asks; contract: { modes: string[]; real_goal: string }; run: string; brief: string; next: string; remind?: { say: string; rule: string }; answered?: { what: string; as: string; next: string }[]; maybe_answered?: { items: { id: string; what: string }[]; next: string } };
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
    expect((await start("done", 2)).answered?.[0].as).toBe("done");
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

describe("an answer beside other words is for the agent to judge", () => {
  const MIXED = [
    ["I approved the launch email. Build a landing page for the shop with a hero, pricing and FAQ", /landing page/],
    ["I approved the launch email\n\nNow build a pricing page with three plans", /pricing page/],
    ["I reviewed and approved the launch email in Resend, now fix login and checkout", /login/],
    ["I approved the launch email.\n```\nTypeError: x is undefined\n```\nFix this error on checkout, then build a pricing page with three plans", /pricing page/],
    ["done\nfix the login page", undefined],
    ["I approved the launch email, scratch that, not yet, fix the login page", undefined],
    ["I approved the launch email. Actually no I didn't. Fix the login page", undefined],
    ["done, no, not yet", undefined],
    ["Tomorrow, we launch. Build a countdown banner for the shop", undefined],
  ] as const;
  for (const [message, recorded] of MIXED) {
    it(message.replace(/\n/g, " / "), async () => {
      const { store, start } = await waiting();
      const reply = await start(message, 3);
      // Nothing is closed on a guess, no word is lost, and it is not a loop.
      expect(reply.answered).toBeUndefined();
      expect(reply.maybe_answered?.items).toEqual([{ id: expect.any(String), what: "Approve the launch email" }]);
      expect(reply.maybe_answered?.next).toMatch(/waiting_on_user/);
      expect((await email(store)).state).toBe("waiting");
      expect(reply.contract.modes).not.toContain("loop");
      if (recorded) expect((await openAsks(store, "u", "shop")).map((ask) => ask.text).join(" | ")).toMatch(recorded);
      // The agent reads it and says so.
      await waitingOnUser(store, "u", { action: "done", id: reply.maybe_answered!.items[0].id, said: message, project: "shop" } as never, { now: at(3.1).now });
      expect((await email(store)).state).toBe("open");
      expect((await start("Fix the broken search box", 24)).remind).toBeUndefined();
    });
  }

  it("a question to the agent closes nothing, with or without its question mark", async () => {
    for (const message of ["did you approve the launch email", "did you approve the email yet", "have you approved the launch email", "did they approve it", "is the launch email approved"]) {
      const { store, start } = await waiting();
      expect((await start(message, 3)).answered, message).toBeUndefined();
      expect((await email(store)).state, message).toBe("waiting");
    }
  });

  it("an answer with nothing but carry on is still heard", async () => {
    for (const message of ["done, continue", "I approved the launch email. Keep going", "ok done thanks"]) {
      const { start } = await waiting();
      expect((await start(message, 3)).answered?.[0].as, message).toBe("done");
    }
  });
});

describe("only plain answers are acted on", () => {
  /** One item waiting, put there by the agent. */
  async function one(items: string[], message: string) {
    const dir = await mkdtemp(path.join(tmpdir(), "tact-followup-"));
    dirs.push(dir);
    const store = new LocalStore(dir);
    await waitingOnUser(store, "u", { action: "add", items: items.map((what) => ({ what })), project: "shop" }, { now: at(0).now });
    return (await startRun(store, "u", "pro", { request: message, project: "shop" }, at(2))) as unknown as Started;
  }
  const EMAIL = "Approve the launch email";
  it.each([
    "can you approve it", "please approve it", "approve it", "is email approved", "is launch email approved", "has email been approved", "were emails approved",
    "claude approved the email", "tact approved it", "tact did it", "done for today", "ok done for today", "done by friday", "done for now", "done later", "done soon", "approved by friday",
    "I approve it tomorrow", "I approve it monday", "stop asking me for approval", "don't ask me for approval", "stop asking for approval", "stop asking me to approve things",
    "well done", "thanks, well done", "I approved the launch email, right?", "done, right?", "the launch email is approved, right?", "done, yes?", "the launch email is finished", "I finished the launch email",
    "I approved some of it", "I approved one of them", "I approved it a year ago", "stop reminding me today", "shut up today", "done. thanks now fix the login page", "I approved the launch email. Thanks now build a landing page for the shop",
    "I got it approved", "i aproved the email", "approved in resend", "mark the email as done", "cancel the launch email", "skip the email, fix the login page", "I'm not doing that", "looks approved to me",
  ])("%j is for the agent to judge", async (message) => {
    const reply = await one([EMAIL], message);
    expect((reply.answered ?? []).filter((entry) => entry.as !== "later")).toEqual([]);
    if (!reply.answered) expect(reply.maybe_answered?.items.map((item) => item.what)).toEqual([EMAIL]);
  });
  it.each([
    ["I approved the launch email", "done"], ["ok I just approved it", "done"], ["I've approved the email this morning", "done"], ["the email is approved", "done"], ["it's done", "done"], ["done, thanks", "done"], ["did it", "done"],
    ["later", "later"], ["not now", "later"], ["tomorrow", "later"], ["remind me about the email in 2 hours", "later"],
    ["stop reminding me", "stopped"], ["shut up", "stopped"], ["shut up about the email", "stopped"], ["don't remind me about the email", "stopped"], ["no more reminders", "stopped"],
  ] as const)("%j is %s", async (message, as) => expect((await one([EMAIL], message)).answered?.map((entry) => entry.as)).toEqual([as]));
  it.each([
    ["Confirm the shipping prices", "please confirm"], ["Confirm the shipping prices", "can you confirm"], ["Send the logo file", "is logo sent"], ["Pay the hosting invoice", "is invoice paid"], ["Pay the hosting invoice", "paid by friday"],
    ["Approve the launch email and the pricing page", "I approved the launch email"], ["Approve the launch email and pay the hosting invoice", "I approved the launch email"], ["Send the logo file and the brand colors", "I sent the logo"],
    ["Send the logo file", "the logo is done"], ["Send the logo file", "they were sent"], ["Pay the hosting invoice", "I paid some of it"], ["Pick the header photos", "I picked one of them"],
    ["Sign in to Railway", "you are signed"], ["Pay the hosting invoice", "I paid you already"], ["Pay the hosting invoice", "I paid the hosting invoice last year"], ["Pay the hosting invoice", "the invoice is handled"],
    ["Get the Stripe API key", "ok got it"], ["Get the Stripe API key", "got it thanks"], ["Get the Stripe API key", "got you"],
  ])("with %j waiting, %j closes nothing", async (item, message) => expect((await one([item], message)).answered).toBeUndefined());
  it("a bare answer with several waiting names them all", async () => {
    for (const message of ["done", "later", "all done", "not now", "done\nfix the login page"]) {
      const reply = await one([EMAIL, "Pay the hosting invoice"], message);
      expect(reply.answered, message).toBeUndefined();
      expect(reply.maybe_answered?.items, message).toHaveLength(2);
    }
  });
  it("ordinary work is not mentioned as a possible answer", async () => {
    for (const message of ["Fix the broken search box", "Build a pricing page with three plans", "What is our refund policy", "The checkout button is broken on mobile", "Write a post about our new roast", "Rename the orders table and update the tests"]) {
      expect((await one([EMAIL, "Pay the hosting invoice", "Add the DNS record for mail"], message)).maybe_answered, message).toBeUndefined();
    }
  });
  it("an answer about another project than the work is still passed on", async () => {
    const { store } = await waiting();
    await startRun(store, "u", "pro", { request: "Set up the blog footer", project: "blog" }, at(1));
    const reply = (await startRun(store, "u", "pro", { request: "I approved the launch email, now fix the blog footer on phones" }, at(2))) as unknown as Started;
    expect(reply.maybe_answered?.items).toHaveLength(1);
  });
  it("an ask that was finished no longer takes the answer meant for another", async () => {
    const { store, start } = await waiting();
    await waitingOnUser(store, "u", { action: "add", items: [{ what: "Pay the hosting invoice" }], project: "shop" }, { now: at(1).now });
    await settleAsks(store, "u", { updates: [{ id: (await email(store)).id, state: "done", proof: "Provider shows 1 sent" }] }, at(2).now);
    expect((await start("done", 3)).answered?.map((entry) => entry.what)).toEqual(["Pay the hosting invoice"]);
  });
});

describe("approved as a go-ahead", () => {
  it("only when it ends the thought", async () => {
    const modes = (request: string) => intake(request, { memories: [], runs: [], now: at(0).now } as never).modes;
    for (const text of ["great, approved", "looks good, approved", "Perfect, approved. Send them", "they are approved", "I approved all the drafts, send them", "I approve", "approved", "approved, go ahead"]) expect(modes(text), text).toContain("loop");
    for (const text of ["Approved badge is broken on mobile, fix it", "Approved orders should show a green badge", "All approved orders should show a green badge", "Approved users can't log in", "Email the customer after I approve the order", "It's approved by legal, so add the terms to the footer", "I approved the launch email. Build a landing page"]) expect(modes(text), text).not.toContain("loop");
  });
});

describe("what was marked waiting between replies", () => {
  it("is heard the first time it is answered", async () => {
    for (const [message, as] of [["I approved the launch email", "done"], ["stop reminding me about the launch email", "stopped"], ["done", "done"], ["later", "later"]] as const) {
      const dir = await mkdtemp(path.join(tmpdir(), "tact-followup-"));
      dirs.push(dir);
      const store = new LocalStore(dir);
      await startRun(store, "u", "pro", { request: "Write the launch email and rebuild the pricing page", project: "shop" }, at(0));
      await remark(store, (await email(store)).id, 1, "Approve the launch email");
      const reply = (await startRun(store, "u", "pro", { request: message, project: "shop" }, at(2))) as unknown as Started;
      expect(reply.answered?.[0].as, message).toBe(as);
      expect(reply.remind, message).toBeUndefined();
    }
  });

  it("a mission that stopped for the user is said until it moves on", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "tact-followup-"));
    dirs.push(dir);
    const store = new LocalStore(dir);
    const start = async (request: string, hours: number) => (await startRun(store, "u", "pro", { request, project: "shop" }, at(hours))) as unknown as Started;
    await trackMission(store, "u", { project: "shop", goal: "Add csv export", kind: "feature", token: "one", run: "r1" }, at(0).now);
    await advanceMission(store, "u", "one", "one", false, at(1).now, "Approve the new database table");
    expect((await start("Fix the broken search box", 2)).remind?.say).toMatch(/approve the new database table/);
    // Picking it back up does not give the approval.
    await rebindMission(store, "u", "one", "r2", at(2.5).now);
    expect((await start("Fix the broken search box", 2.6)).remind?.say).toMatch(/approve the new database table/);
    await advanceMission(store, "u", "one", "two", false, at(3).now);
    expect((await start("Fix the broken search box", 4)).remind).toBeUndefined();
  });

  it("/mission status says what it waits for, until the user did it", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "tact-followup-"));
    dirs.push(dir);
    const store = new LocalStore(dir);
    const start = async (request: string, hours: number) => (await startRun(store, "u", "pro", { request, project: "shop" }, at(hours))) as unknown as Started & { plan: { mission?: string } };
    const token = (await start("/mission add csv export to the orders page", 0)).plan.mission!;
    await advanceMission(store, "u", token, token, false, at(1).now, "Approve the new database table");
    expect(JSON.stringify(await start("/mission status", 2))).toMatch(/It waits on you: Approve the new database table\./);
    expect((await start("I approved the new database table", 3)).answered?.[0].as).toBe("done");
    expect(JSON.stringify(await start("/mission status", 4))).not.toMatch(/It waits on you/);
  });

  it("costs a start few reads when nothing waits", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "tact-followup-"));
    dirs.push(dir);
    const store = new LocalStore(dir);
    const reads: string[] = [];
    const real = store.cacheGet.bind(store);
    store.cacheGet = async (key: string) => (reads.push(key.split(":")[0]), real(key));
    await startRun(store, "u", "pro", { request: "Fix the broken search box", project: "shop" }, at(0));
    expect(reads.filter((key) => key === "owner").length).toBeLessThanOrEqual(2);
  });

  it("a new need under an ask that was put off is said at once", async () => {
    const { store, start } = await waiting();
    await start("later", 2);
    await remark(store, (await email(store)).id, 3, "Pay the hosting invoice, the site goes down tonight");
    expect((await start("Fix the broken search box", 4)).remind?.say).toMatch(/hosting invoice/);
  });

  it("the same need on another ask stays quiet after stop", async () => {
    const { store, start } = await waiting();
    await start("stop reminding me about the launch email", 2);
    await start("Write the launch post and add tests for the cart", 3);
    const post = (await readAsks(store, "u")).find((ask) => /launch post/i.test(ask.text))!;
    await remark(store, post.id, 3.5, "Approve the launch email");
    await start("Fix the broken search box", 4);
    const reply = await start("Add a size filter to the shop page", 5);
    expect(reply.remind).toBeUndefined();
    expect(reply.asks?.waiting_on_user).toBeUndefined();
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
    const seen = async (hours: number, session: string) => {
      const request = `Fix the broken search box ${session}`;
      const run = await start(request, hours);
      await noteStart(store, "u", request, (run as unknown as { run_id: string }).run_id, false, at(hours).now);
      await sessionCheck(store, "u", { event: "start", session, request }, at(hours).now);
      return JSON.stringify(await sessionCheck(store, "u", { event: "stop", session }, at(hours).now));
    };
    await start("Fix the broken search box", 1);
    expect(await seen(1, "session-1")).toMatch(/launch email/i);
    const later = await start("later", 2);
    expect(later.asks?.waiting_on_user).toBeUndefined();
    const next = "Fix the broken search box";
    expect((await start(next, 3)).asks?.waiting_on_user).toBeUndefined();
    expect(await seen(3, "session-2")).not.toMatch(/launch email/i);
    expect((await start("I approved the launch email", 4)).answered?.[0].as).toBe("done");
    expect((await start(next, 48)).remind).toBeUndefined();
  });
});
