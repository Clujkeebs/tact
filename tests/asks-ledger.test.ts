import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ASK_LIMITS, asksTool, clearAsks, openAsks, readAsks, recordAsks, sameAsk, settleAsks, since, startView, unaccounted } from "../src/lib/agent/asks";
import { finishRun, startRun } from "../src/lib/agent/run";
import { activeMissions } from "../src/lib/agent/slash";
import { LocalStore } from "../src/lib/store/local";

const NOW = new Date("2026-12-22T15:00:00.000Z");
const later = (days: number) => new Date(NOW.getTime() + days * 24 * 60 * 60 * 1000);
const options = { appUrl: "https://tact.dev", now: NOW };
const dirs: string[] = [];
async function fresh() {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-asks-"));
  dirs.push(dir);
  return new LocalStore(dir);
}
beforeAll(() => {
  process.env.AUTH_SECRET = "evals-test-secret-0123456789";
  process.env.API_KEY_PEPPER = "evals-test-pepper-0123456789";
});
afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

const THREE = ["Rebuild the pricing page", "Add tests for the cart", "Write a launch post for the new plan"];

describe("the same ask is recognised, a different one is not", () => {
  it("matches a reworded ask and keeps different asks apart", () => {
    expect(sameAsk("Rebuild the pricing page", "rebuild the pricing page please")).toBe(true);
    expect(sameAsk("Add tests for the cart", "Adding tests for the cart")).toBe(true);
    expect(sameAsk("SEO, AEO, GEO features", "Blog writing features")).toBe(false);
    // A short ask inside a long one is not the same ask.
    expect(sameAsk("Add tests", "Add tests, a dark mode toggle, a pricing page and a launch post for the new plan")).toBe(false);
  });
});

describe("asks are kept until they are closed with a reason", () => {
  it("does not park the agent's own unfinished work on the user", async () => {
    const store = await fresh();
    await recordAsks(store, "u", { project: "shop", run: "r1", asks: THREE }, NOW);
    for (const proof of ["No screenshots taken", "Copy check not re-done", "No change made", "Not changed this run"]) {
      const { refused } = await settleAsks(store, "u", { run: "r1", updates: [{ n: 1, state: "waiting", proof }] }, NOW);
      expect(refused[0]?.why, proof).toMatch(/nothing for the user to do/);
    }
    for (const proof of ["No key yet: send the Stripe test key", "Not tested until the owner signs in to Resend", "Pick one of the three logos", "No access to the DNS records"]) {
      const { settled } = await settleAsks(store, "u", { run: "r1", updates: [{ n: 2, state: "waiting", proof }] }, NOW);
      expect(settled, proof).toHaveLength(1);
    }
    // One parked that way before this check existed comes back as the agent's.
    const list = (await readAsks(store, "u")).map((ask) => (ask.n === 1 ? { ...ask, state: "waiting", note: "No screenshots taken" } : ask));
    await store.cacheSet({ key: "asks:v1:u", tool: "asks", output: list, ttlSeconds: 1000 });
    expect((await readAsks(store, "u")).find((ask) => ask.n === 1)?.state).toBe("open");
  });

  it("records the asks of a message in order and does not record one twice", async () => {
    const store = await fresh();
    const first = await recordAsks(store, "u", { project: "shop", run: "r1", asks: [...THREE, "rebuild the pricing page"] }, NOW);
    expect(first.mine.map((ask) => ask.text)).toEqual(THREE);
    expect(first.mine.map((ask) => ask.n)).toEqual([1, 2, 3]);
    expect(first.earlier).toEqual([]);
    expect(new Set(first.mine.map((ask) => ask.id)).size).toBe(3);
    expect(await readAsks(store, "u")).toHaveLength(3);
  });

  it("shows a later message what earlier messages asked for and have not got", async () => {
    const store = await fresh();
    await recordAsks(store, "u", { project: "shop", run: "r1", asks: THREE }, NOW);
    const second = await recordAsks(store, "u", { project: "shop", run: "r2", asks: ["Fix the checkout double charge"] }, later(2));
    expect(second.mine).toHaveLength(1);
    expect(second.earlier.map((ask) => ask.text).sort()).toEqual([...THREE].sort());
    const view = startView(second, later(2));
    expect(view?.still_open).toHaveLength(3);
    expect(view?.still_open?.[0].since).toBe("2 days ago");
    expect(view?.rule).toMatch(/earlier messages/);
    // Another project sees none of it.
    const other = await recordAsks(store, "u", { project: "blog", run: "r3", asks: ["Write the about page"] }, later(2));
    expect(other.earlier).toEqual([]);
    expect(startView(other, later(2))).toBeNull();
  });

  it("counts an ask said again and puts it first", async () => {
    const store = await fresh();
    await recordAsks(store, "u", { project: "shop", run: "r1", asks: THREE }, NOW);
    const again = await recordAsks(store, "u", { project: "shop", run: "r2", asks: ["Add the tests for the cart", "Translate the site to Spanish"] }, later(1));
    expect(again.repeated.map((ask) => ask.text)).toEqual(["Add tests for the cart"]);
    expect(again.mine[0]).toMatchObject({ times: 2, run: "r2", n: 1 });
    expect(startView(again, later(1))?.this_message).toMatchObject({ said_before: [1] });
    expect(startView(again, later(1))?.rule).toMatch(/said before and never finished/);
    const third = await recordAsks(store, "u", { project: "shop", run: "r3", asks: ["Rename the plans"] }, later(2));
    // The ask said twice leads the ones said once.
    expect(third.earlier[0].text).toBe("Add tests for the cart");
    expect(startView(third, later(2))?.still_open?.[0]).toMatchObject({ ask: "Add tests for the cart", asked: 2 });
  });

  it("does not count a retry of the same run as the user asking again", async () => {
    const store = await fresh();
    await recordAsks(store, "u", { project: "shop", run: "r1", asks: THREE }, NOW);
    const retry = await recordAsks(store, "u", { project: "shop", run: "r1", asks: THREE }, NOW);
    expect(retry.repeated).toEqual([]);
    expect(retry.mine.every((ask) => ask.times === 1)).toBe(true);
    expect(await readAsks(store, "u")).toHaveLength(3);
  });

  it("closes nothing without a reason", async () => {
    const store = await fresh();
    const { mine } = await recordAsks(store, "u", { project: "shop", run: "r1", asks: THREE }, NOW);
    const result = await settleAsks(store, "u", {
      run: "r1",
      updates: [
        { n: 1, state: "done" },
        { n: 2, state: "done", proof: "works" },
        { n: 3, state: "waiting" },
        { id: "nope", state: "done", proof: "npx vitest run cart: 4 passed, 0 failed" },
      ],
    }, NOW);
    expect(result.settled).toEqual([]);
    expect(result.refused.map((entry) => entry.why)).toEqual([
      expect.stringMatching(/done needs proof/),
      expect.stringMatching(/names no check/),
      expect.stringMatching(/waiting needs a note/),
      expect.stringMatching(/no ask with that id/),
    ]);
    expect((await openAsks(store, "u", "shop")).map((ask) => ask.id).sort()).toEqual(mine.map((ask) => ask.id).sort());
  });

  it("closes an ask as done, waiting or dropped when the reason is given", async () => {
    const store = await fresh();
    const { mine } = await recordAsks(store, "u", { project: "shop", run: "r1", asks: THREE }, NOW);
    const result = await settleAsks(store, "u", {
      run: "r1",
      updates: [
        { n: 1, state: "done", proof: "npx playwright test pricing: 6 passed, 0 failed" },
        { n: 2, state: "waiting", proof: "Send the Stripe test key for the cart checkout" },
        { id: mine[2].id, state: "dropped", proof: "User said: skip the launch post for now" },
      ],
    }, NOW);
    expect(result.settled.map((ask) => ask.state)).toEqual(["done", "waiting", "dropped"]);
    const open = await openAsks(store, "u", "shop");
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({ state: "waiting", note: "Send the Stripe test key for the cart checkout" });
  });

  it("reopens an ask the user asks for again after it was reported done", async () => {
    const store = await fresh();
    await recordAsks(store, "u", { project: "shop", run: "r1", asks: ["Rebuild the pricing page"] }, NOW);
    await settleAsks(store, "u", { run: "r1", updates: [{ n: 1, state: "done", proof: "Deployed and the page returns 200 with the new table" }] }, NOW);
    expect(await openAsks(store, "u", "shop")).toEqual([]);
    const again = await recordAsks(store, "u", { project: "shop", run: "r2", asks: ["rebuild the pricing page"] }, later(3));
    expect(again.reopened).toHaveLength(1);
    expect(again.mine[0]).toMatchObject({ state: "open", reopened: 1, times: 2 });
    expect(again.mine[0].note).toMatch(/Reported done, then asked for again/);
    const view = startView(again, later(3));
    expect(view?.this_message).toMatchObject({ reopened: [1] });
    expect(view?.rule).toMatch(/reported done before and asked for again/);
  });

  it("checks a waiting ask again when the user asks for it again", async () => {
    const store = await fresh();
    await recordAsks(store, "u", { project: "shop", run: "r1", asks: ["Connect the store to Stripe"] }, NOW);
    await settleAsks(store, "u", { run: "r1", updates: [{ n: 1, state: "waiting", proof: "The user must create the Stripe account" }] }, NOW);
    const again = await recordAsks(store, "u", { project: "shop", run: "r2", asks: ["connect the store to Stripe"] }, later(1));
    expect(again.mine[0].state).toBe("open");
    expect(again.mine[0].note).toMatch(/Was waiting on the user: The user must create the Stripe account/);
  });

  it("never drops an open ask without saying so, and forgets closed ones after a month", async () => {
    const store = await fresh();
    // Seventy-two asks with no words in common, twelve a message.
    for (let batch = 0; batch < 6; batch += 1) {
      const asks = Array.from({ length: ASK_LIMITS.perMessage }, (_, index) => `xa${batch}q${index} xb${batch}q${index} xc${batch}q${index}`);
      await recordAsks(store, "u", { project: "shop", run: `r${batch}`, asks }, later(batch));
    }
    const all = await readAsks(store, "u");
    const open = all.filter((ask) => ask.state === "open");
    expect(open.length).toBe(ASK_LIMITS.perProject);
    const capped = all.filter((ask) => ask.state === "dropped");
    expect(capped.length).toBe(6 * ASK_LIMITS.perMessage - ASK_LIMITS.perProject);
    expect(capped.every((ask) => /Closed by the cap/.test(ask.note ?? ""))).toBe(true);
    // A month on, the closed ones are gone and the open ones are all still there.
    await recordAsks(store, "u", { project: "shop", run: "late", asks: [] }, later(40));
    const after = await readAsks(store, "u");
    expect(after.filter((ask) => ask.state === "dropped")).toEqual([]);
    expect(after.filter((ask) => ask.state === "open").length).toBe(ASK_LIMITS.perProject);
  });

  it("says how long ago in plain words", () => {
    expect(since(NOW.toISOString(), NOW)).toBe("today");
    expect(since(NOW.toISOString(), later(1))).toBe("yesterday");
    expect(since(NOW.toISOString(), later(5))).toBe("5 days ago");
    expect(since(NOW.toISOString(), later(21))).toBe("3 weeks ago");
  });

  it("names the asks an honest done has not accounted for", async () => {
    const store = await fresh();
    const { mine } = await recordAsks(store, "u", { project: "shop", run: "r1", asks: THREE }, NOW);
    expect(unaccounted(mine, [])).toHaveLength(3);
    expect(unaccounted(mine, [{ n: 1, state: "done", proof: "npx vitest run pricing: 3 passed" }, { n: 2, state: "done", proof: "ok" }]).map((ask) => ask.n)).toEqual([2, 3]);
    expect(unaccounted(mine, [
      { n: 1, state: "done", proof: "npx vitest run pricing: 3 passed" },
      { n: 2, state: "waiting", proof: "The user must pick the plan names" },
      { n: 3, state: "dropped", proof: "User: forget the launch post" },
    ])).toEqual([]);
  });

  it("the open_asks tool lists every project and closes with a reason", async () => {
    const store = await fresh();
    const shop = await recordAsks(store, "u", { project: "shop", run: "r1", asks: THREE }, NOW);
    await recordAsks(store, "u", { project: "blog", run: "r2", asks: ["Write the about page"] }, NOW);
    const listed = await asksTool(store, "u", {}, later(1));
    expect(listed.counts).toEqual({ open: 4, waiting: 0 });
    expect(listed.still_open.every((entry) => entry.project)).toBe(true);
    expect(listed.next).toMatch(/4 open and 0 waiting/);
    const closed = await asksTool(store, "u", { project: "shop", updates: [{ id: shop.mine[0].id, state: "done", proof: "Deployed, /pricing returns 200 with three plans" }, { id: shop.mine[1].id, state: "done" }] }, later(1));
    expect(closed.settled).toEqual([{ id: shop.mine[0].id, ask: "Rebuild the pricing page", state: "done" }]);
    expect(closed.refused?.[0].why).toMatch(/done needs proof/);
    expect(closed.counts).toEqual({ open: 2, waiting: 0 });
    expect(await clearAsks(store, "u")).toBe(4);
    expect((await asksTool(store, "u", {}, later(1))).next).toMatch(/Nothing is open/);
  });
});

const DICTATED =
  "Okay so, um, the checkout page is broken on mobile, like when you tap pay twice it charges twice. And the pricing page looks bad, make the headline bigger and add a comparison table. I want a dark mode toggle in the settings page. Add tests for the cart. Write a short launch post for it. Don't touch the database schema. Keep going until all of it is done.";

describe("start and finish keep the ledger", () => {
  it("lists the asks of a long message by id and will not take done until each is accounted for", async () => {
    const store = await fresh();
    const run = await startRun(store, "u", "builder", { request: DICTATED, project: "shop" }, options);
    const jobs = run.contract.jobs ?? [];
    expect(jobs.length).toBe(5);
    expect(run.asks?.this_message?.ids).toHaveLength(5);
    expect(run.asks?.still_open).toBeUndefined();

    const refused = await finishRun(store, "u", "builder", { run: run.run, outcome: "done", summary: "Fixed the checkout and shipped the rest", evidence: { proof: "npm test: 41 passed, 0 failed" } }, options);
    expect(refused).toMatchObject({ recorded: false, needs: "asks" });
    expect((refused as { asks: { unaccounted: unknown[] } }).asks.unaccounted).toHaveLength(5);
    expect((refused as { next: string }).next).toMatch(/5 asks and 5 are not accounted for/);

    // Three with proof, one that names no check: still not accepted, and only the two missing are listed.
    const partial = await finishRun(store, "u", "builder", {
      run: run.run, outcome: "done", summary: "Fixed the checkout and shipped the rest", evidence: { proof: "npm test: 41 passed, 0 failed" },
      asks: [
        { n: 1, state: "done", proof: "npx vitest run checkout.double-tap: 2 passed, 0 failed" },
        { n: 2, state: "done", proof: "Screenshot of /pricing at 390 px shows the table and the larger headline" },
        { n: 3, state: "done", proof: "npx playwright test settings.dark-mode: 3 passed" },
        { n: 4, state: "done", proof: "done" },
      ],
    }, options);
    expect(partial).toMatchObject({ recorded: false, needs: "asks" });
    expect((partial as { asks: { unaccounted: { n: number }[] } }).asks.unaccounted.map((ask) => ask.n)).toEqual([4, 5]);

    const done = await finishRun(store, "u", "builder", {
      run: run.run, outcome: "done", summary: "Fixed the checkout and shipped the rest", evidence: { proof: "npm test: 41 passed, 0 failed" },
      asks: [
        { n: 4, state: "done", proof: "npx vitest run cart: 9 passed, 0 failed" },
        { n: 5, state: "waiting", proof: "Approve the launch post draft in docs/launch-post.md before it is posted" },
      ],
    }, options);
    expect(done).toMatchObject({ recorded: true, outcome: "done" });
    const reply = done as { asks?: { waiting_on_user?: { ask: string; needs?: string }[]; still_open?: unknown[] }; next: string };
    expect(reply.asks?.still_open).toBeUndefined();
    expect(reply.asks?.waiting_on_user).toHaveLength(1);
    expect(reply.asks?.waiting_on_user?.[0].needs).toMatch(/Approve the launch post draft/);
    expect(reply.next).toMatch(/End your reply with this line, as it is: "Still needed from you: approve the launch post draft/);

    // The next message in the project is told what still waits on the user.
    const next = await startRun(store, "u", "builder", { request: "/mission add a referral page to the shop", project: "shop" }, { ...options, now: later(1) });
    expect(next.asks?.waiting_on_user?.[0]).toMatchObject({ since: "yesterday" });
    expect(next.asks?.waiting_on_user?.[0].needs).toMatch(/Approve the launch post draft/);
  });

  it("keeps a single ask open across sessions until the run that carries it finishes done", async () => {
    const store = await fresh();
    const first = await startRun(store, "u", "builder", { request: "/mission add a waitlist page with an email field and a thank-you state", project: "shop" }, options);
    expect(first.asks).toBeUndefined();
    await finishRun(store, "u", "builder", { run: first.run, outcome: "partial", summary: "The form is built; the thank-you state is not", left: ["Build the thank-you state"] }, options);

    const second = await startRun(store, "u", "builder", { request: "/mission translate the shop to Spanish", project: "shop" }, { ...options, now: later(2) });
    expect(second.asks?.still_open).toHaveLength(1);
    expect(second.asks?.still_open?.[0]).toMatchObject({ since: "2 days ago" });
    expect(second.asks?.still_open?.[0].ask).toMatch(/waitlist page/);
    expect(second.brief).toMatch(/1 earlier ask from this user is still open here/);

    const closed = await finishRun(store, "u", "builder", { run: second.run, outcome: "done", summary: "Translated every page and the checkout", evidence: { proof: "npx playwright test i18n: 14 passed, 0 failed" } }, { ...options, now: later(2) });
    const reply = closed as { asks?: { still_open?: { ask: string }[] }; next: string };
    // Its own ask is closed with the run; the earlier one is still owed.
    expect(reply.asks?.still_open).toHaveLength(1);
    expect(reply.asks?.still_open?.[0].ask).toMatch(/waitlist page/);
    expect(reply.next).toMatch(/1 earlier ask from this user is still open here/);
  });

  it("continue carries the open job on without counting it as asked again", async () => {
    const store = await fresh();
    const first = await startRun(store, "u", "builder", { request: "/mission add a waitlist page with an email field and a thank-you state", project: "shop" }, options);
    await finishRun(store, "u", "builder", { run: first.run, outcome: "partial", summary: "The form is built; the thank-you state is not", left: ["Build the thank-you state"] }, options);
    const next = await startRun(store, "u", "builder", { request: "continue", project: "shop" }, { ...options, now: later(1) });
    // The job it carries on is its own ask, so nothing is listed as left over from an earlier message.
    expect(next.asks).toBeUndefined();
    const [ask] = await readAsks(store, "u");
    expect(ask).toMatchObject({ state: "open", times: 1, n: 1 });
    await finishRun(store, "u", "builder", { run: next.run, outcome: "done", summary: "Built the thank-you state", evidence: { proof: "npx playwright test waitlist: 5 passed, 0 failed" } }, { ...options, now: later(1) });
    expect(await openAsks(store, "u", "shop")).toEqual([]);
  });

  it("a resumed mission keeps its asks, and each job step that passes closes one", async () => {
    const store = await fresh();
    const first = await startRun(store, "u", "builder", { request: DICTATED, project: "shop" }, options);
    expect(first.plan.mission).toMatch(/^m1\./);
    const before = await readAsks(store, "u");
    expect(before).toHaveLength(5);
    const resumed = await startRun(store, "u", "builder", { request: "/mission", project: "shop" }, { ...options, now: later(1) });
    expect(resumed.mission_status).toMatchObject({ state: "resumed" });
    // Same five asks, same numbers, now carried by the run that is live.
    expect(resumed.asks?.this_message?.ids).toEqual(first.asks?.this_message?.ids);
    const after = await readAsks(store, "u");
    expect(after.map((ask) => ask.n)).toEqual([1, 2, 3, 4, 5]);
    expect(after.every((ask) => ask.times === 1 && ask.state === "open")).toBe(true);
    expect((await activeMissions(store, "u"))[0].run).toBe(after[0].run);
    expect(after[0].run).not.toBe(before[0].run);
  });

  it("a question leaves no ask behind", async () => {
    const store = await fresh();
    const run = await startRun(store, "u", "builder", { request: "Should I use SQLite or Postgres for a small local app?", project: "shop" }, options);
    expect(run.asks).toBeUndefined();
    expect(await readAsks(store, "u")).toEqual([]);
  });
});

describe("reopening what another agent closed", () => {
  it("says when it was closed and the reason given", async () => {
    const shared = await fresh();
    const at = new Date("2027-01-01T05:30:00.000Z");
    const { mine } = await recordAsks(shared, "u", { project: "shop", run: "aaaa1111", asks: ["Ship it and measure it again"] }, at);
    await asksTool(shared, "u", { project: "shop", updates: [{ id: mine[0].id, state: "done", proof: "npm test: 40 passed" }] }, at);
    const back = await asksTool(shared, "u", { project: "shop", updates: [{ id: mine[0].id, state: "open" }] }, at);
    expect(back.settled?.[0]).toMatchObject({ state: "open", was: "done on 2027-01-01 05:30 UTC: npm test: 40 passed" });
    // It was open already, so there is nothing to say about a close.
    const twice = await asksTool(shared, "u", { project: "shop", updates: [{ id: mine[0].id, state: "open" }] }, at);
    expect(twice.settled?.[0]).not.toHaveProperty("was");
  });
});
