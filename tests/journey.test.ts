import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { clearJourney, fullJourney, isInternal, journeyReport, markJourney, readJourney, summarize } from "../src/lib/agent/journey";
import { learnLesson } from "../src/lib/agent/memory";
import { finishRun, listRuns, startRun } from "../src/lib/agent/run";
import { LocalStore } from "../src/lib/store/local";

const at = (day: number, hour = 12) => new Date(Date.UTC(2026, 11, 1 + day, hour));
const signup = at(0).toISOString();
const fresh = async () => new LocalStore(await mkdtemp(join(tmpdir(), "tact-journey-")));
const on = (...days: number[]) => days.map((day) => at(day).toISOString().slice(0, 10));

describe("how far outside users get", () => {
  it("keeps the first date of each step and one entry a day", async () => {
    const store = await fresh();
    await markJourney(store, "a", ["connected"], at(0));
    expect(await readJourney(store, "a")).toEqual({ connected_at: signup, days: [] });
    await markJourney(store, "a", ["finished"], at(0, 13));
    await markJourney(store, "a", ["finished", "lesson_reused"], at(2));
    await markJourney(store, "a", ["finished"], at(2, 15));
    expect(await readJourney(store, "a")).toEqual({ connected_at: signup, first_finish_at: at(0, 13).toISOString(), lesson_reused_at: at(2).toISOString(), days: on(0, 2) });
    await clearJourney(store, "a");
    expect((await readJourney(store, "a")).days).toEqual([]);
  });

  it("marks a real run, and the lesson that came from the one before it", async () => {
    const store = await fresh();
    const options = (day: number) => ({ appUrl: "https://www.tactmcp.com", now: at(day) });
    await learnLesson(store, "b", "free", { what: "The checkout webhook charged twice", cause: "no idempotency key", fix: "store the event id", scope: "shop", now: at(0) });
    const run = await startRun(store, "b", "free", { request: "Fix the checkout webhook, it charged twice", project: "shop" }, options(1));
    if (run.status !== "ready") throw new Error("expected a run");
    await finishRun(store, "b", "free", { run: run.run, outcome: "done", summary: "Fixed the webhook", evidence: { proof: "npx vitest run webhook: exit code 0, 4 passed" } }, options(1));
    const journey = await readJourney(store, "b");
    expect(journey.first_finish_at).toBe(at(1).toISOString());
    expect(journey.lesson_reused_at).toBe(at(1).toISOString());
  });

  it("fills in an account that worked before this was kept", () => {
    const runs = [{ started_at: at(3).toISOString(), finished_at: at(3, 13).toISOString(), outcome: "done", lessons: ["x"] }, { started_at: at(1).toISOString() }];
    expect(fullJourney({ days: [] }, runs)).toEqual({ connected_at: at(1).toISOString(), first_finish_at: at(3, 13).toISOString(), lesson_reused_at: at(3, 13).toISOString(), days: on(1, 3) });
  });

  it("counts return visits only among accounts old enough", () => {
    const account = (days: number[], paid = false) => ({ created_at: signup, paid, journey: { connected_at: signup, first_finish_at: at(0, 12.5 as never).toISOString(), days: on(...days) } });
    const report = summarize([account([0, 7, 14, 15, 16, 18], true), account([0, 1]), { created_at: at(20).toISOString(), paid: false, journey: { days: [] } }], at(21), 2);
    expect(report).toMatchObject({ signed_up: 3, connected: 2, first_finish: 2, lesson_reused: 0, day_7: { count: 1, of: 2 }, day_14: { count: 1, of: 2 }, daily_after_two_weeks: 1, paid: 1, excluded: 2 });
    expect(summarize([], at(21))).toMatchObject({ signed_up: 0, minutes_to_first_finish: null });
  });

  it("leaves out staff and test accounts, over more than one page", async () => {
    const store = await fresh();
    for (let index = 0; index < 30; index += 1) await store.upsertUser({ email: `person${index}@mail.dev` });
    await store.upsertUser({ email: "probe@example.com" });
    await store.upsertUser({ email: "support@tactmcp.com" });
    const user = await store.getUserByEmail("person3@mail.dev");
    await markJourney(store, user!.id, ["finished"], new Date());
    expect(await journeyReport(store, (from, id) => listRuns(from, id, 200))).toMatchObject({ signed_up: 30, connected: 1, first_finish: 1, excluded: 2, partial: false });
    expect(isInternal("someone@gmail.com")).toBe(false);
  });
});
