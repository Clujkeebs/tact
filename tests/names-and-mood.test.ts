import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { frustrationIn, namesIn } from "../src/lib/agent/intake";
import { remember } from "../src/lib/agent/memory";
import { finishRun, startRun } from "../src/lib/agent/run";
import { LocalStore } from "../src/lib/store/local";

const options = { appUrl: "https://tact.dev", now: new Date("2026-12-16T00:00:00Z") };
const REQUEST = "work on adding second brain app type features as well as adding wisper flow fatures to, add freefall.run features, grokbot features and more";

describe("names are checked against memory, never guessed", () => {
  it("finds the product names in a request, not category words or name fragments", () => {
    expect(namesIn(REQUEST, []).map((entry) => entry.name)).toEqual(["freefall.run", "wisper flow", "grokbot"]);
  });

  it("returns the saved fact for a known name and a look-it-up order for an unknown one", () => {
    const memories = [{ id: "1", kind: "fact", text: "Freefall (freefall.run) is a free voice and screen agent for Mac. Source: https://freefall.run", scope: "global", source: "user", created_at: "" }] as never;
    const names = namesIn(REQUEST, memories);
    expect(names.find((entry) => entry.name === "freefall.run")?.known).toMatch(/voice and screen agent/);
    const grok = names.find((entry) => entry.name === "grokbot")!;
    expect(grok.known).toBeUndefined();
    expect(grok.check).toMatch(/look "grokbot" up/);
    expect(grok.check).toMatch(/Ideas are fine when labelled/);
  });

  it("start tells the agent which names to look up, and stops asking once a fact is saved", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "names-")));
    const first = await startRun(store, "u", "pro", { request: REQUEST, project: "tact-mcp" }, options);
    expect(first.brief).toMatch(/Names you have no saved fact for: .*grokbot/);
    await remember(store, "u", "pro", { kind: "fact", text: "Grokbot is X's chat assistant. Source: example", scope: "global" }, { source: "user", now: options.now, appUrl: options.appUrl });
    const second = await startRun(store, "u", "pro", { request: "add grokbot features", project: "tact-mcp" }, options);
    expect(second.brief).not.toMatch(/Names you have no saved fact for/);
    expect(second.contract.names?.[0].known).toMatch(/chat assistant/);
  });
});

describe("a fed-up user gets a stricter run", () => {
  it("detects frustration and leaves ordinary requests alone", () => {
    expect(frustrationIn("i am constiatly yellign at ais for not doing want i want")).toBeTruthy();
    expect(frustrationIn("you keep messing up names")).toBeTruthy();
    expect(frustrationIn("make THE APP SIVERLY UNIQUE NOW")).toBe("writing in capitals");
    expect(frustrationIn("PLEASE USE TACT MCP ON EVERYTHING.\n\nTake your time and make the onboarding experience amazing.")).toBeUndefined();
    expect(frustrationIn("Update the HTML and JSON examples in the documentation")).toBeUndefined();
    expect(frustrationIn("add a login page to the dashboard")).toBeUndefined();
  });

  it("start adds the do-exactly-what-was-asked line", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "mood-")));
    const run = await startRun(store, "u", "pro", { request: "i said fix the login page, not the footer", project: "app" }, options);
    expect(run.contract.frustrated).toBeTruthy();
    expect(run.brief).toMatch(/fed up with earlier answers.*do exactly what it says/);
  });
});

describe("work left over goes to TODO.md", () => {
  it("finish returns the unfinished items as TODO.md lines", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "todo-")));
    const run = await startRun(store, "u", "pro", { request: "add dark mode and a settings page", project: "app" }, options);
    const done = await finishRun(store, "u", "pro", { run: run.run, outcome: "partial", summary: "dark mode shipped", left: ["Settings page"] }, options);
    expect((done as { todo_file?: unknown }).todo_file).toEqual(expect.objectContaining({ path: "TODO.md", add: ["- [ ] Settings page (app)"] }));
    const full = await finishRun(store, "u", "pro", { run: (await startRun(store, "u", "pro", { request: "fix the footer", project: "app" }, options)).run, outcome: "done", summary: "fixed", evidence: { tests: "passed" } }, options);
    expect((full as { todo_file?: unknown }).todo_file).toBeUndefined();
  });
});

describe("pictures and refusals", () => {
  it("routes image asks to an image tool and leaves logo work alone", async () => {
    const { intake } = await import("../src/lib/agent/intake");
    const ctx = { memories: [], runs: [], now: new Date() } as never;
    expect(intake("make a hero image and two product photos for the landing page", ctx).constraints[0]).toMatch(/image-generation or stock tool, never hand-drawn/);
    expect(intake("design a logo for northwind", ctx).constraints.join(" ")).not.toMatch(/image-generation/);
  });

  it("every run is told not to say no before trying", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "drive-")));
    const run = await startRun(store, "u", "pro", { request: "add a settings page", project: "app" }, options);
    expect(run.drive).toMatch(/Never tell the user something cannot be done until you have tried it/);
  });
});

describe("dictation and second-brain capture", () => {
  it("keeps the corrected version of a dictated request", async () => {
    const { intake, applyCorrections } = await import("../src/lib/agent/intake");
    expect(applyCorrections("make the button blue, no wait, red")).toBe("make the button red");
    const ctx = { memories: [], runs: [], now: new Date() } as never;
    expect(intake("make the header green, scratch that, make it navy", ctx).real_goal.toLowerCase()).not.toMatch(/green/);
  });

  it("saves an idea said in a request to memory", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "notes-")));
    const run = await startRun(store, "u", "pro", { request: "fix the footer. idea: a weekly digest of what the agent learned", project: "app" }, options);
    expect(run.saved?.some((entry: { kind: string; text: string }) => entry.kind === "fact" && /weekly digest/.test(entry.text))).toBe(true);
  });
});

describe("skill level", () => {
  it("spots a newcomer question and leaves expert requests alone", async () => {
    const { newcomerTopic } = await import("../src/lib/agent/intake");
    expect(newcomerTopic("how do i push code to github")).toBe("push code to github");
    expect(newcomerTopic("i'm new to docker, set up the compose file")).toMatch(/^docker/);
    expect(newcomerTopic("refactor the store to use a transaction")).toBeUndefined();
  });

  it("answers one way, step by step, and remembers the level for next time", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "level-")));
    const first = await startRun(store, "u", "pro", { request: "how do i push code to github", project: "app" }, options);
    expect(first.brief).toMatch(/new to push code to github: give exactly one way/);
    const later = await startRun(store, "u", "pro", { request: "push my changes to github", project: "app" }, options);
    expect(later.brief).toMatch(/give exactly one way/);
  });
});

describe("everything stays current", () => {
  it("start gives today's date and says to check versions, dates and where things are", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "today-")));
    const run = await startRun(store, "u", "pro", { request: "where is the deploy button in railway", project: "app" }, options);
    expect(run.today).toEqual({ date: "2026-12-16", rule: expect.stringMatching(/where a button or setting is/) });
  });
});

describe("permission modes", () => {
  it("reads plan-only, ask-first and full-auto from the request and says what each allows", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "modes-")));
    const plan = await startRun(store, "u", "pro", { request: "plan only: how would we add teams, don't change anything", project: "app" }, options);
    expect(plan.contract.modes).toContain("plan_only");
    expect(plan.brief).toMatch(/Plan only: .*change no file/);
    const ask = await startRun(store, "u", "pro", { request: "fix the footer but ask me before you push", project: "app" }, options);
    expect(ask.contract.modes).toContain("ask_first");
    const auto = await startRun(store, "u", "pro", { request: "full auto, rebuild the pricing page", project: "app" }, options);
    expect(auto.contract.modes).toContain("full_auto");
    const plain = await startRun(store, "u", "pro", { request: "rebuild the pricing page", project: "app" }, options);
    expect(plain.contract.modes).not.toEqual(expect.arrayContaining(["plan_only", "ask_first", "full_auto"]));
  });
});

describe("context across apps", () => {
  it("a run in Claude Code picks up work Codex left partial on the same project", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "handoff-")));
    const codex = await startRun(store, "u", "pro", { request: "add a team plan with shared rules", project: "app", client: "codex" }, options);
    await finishRun(store, "u", "pro", { run: codex.run, outcome: "partial", summary: "schema and API done; dashboard screen not started" }, options);
    const claude = await startRun(store, "u", "pro", { request: "continue the team plan", project: "app", client: "claude-code" }, options);
    expect(claude.handoff).toMatchObject({ from: "codex", state: "left partial", where_it_stopped: expect.stringMatching(/dashboard screen not started/) });
    expect(claude.brief).toMatch(/Picks up from codex/);
    const same = await startRun(store, "u", "pro", { request: "fix the footer", project: "app", client: "codex" }, options);
    expect(same.handoff?.from).not.toBe("codex");
    const other = await startRun(store, "u", "pro", { request: "fix the footer", project: "other", client: "claude-code" }, options);
    expect(other.handoff).toBeUndefined();
  });
});

describe("every message goes through start", () => {
  it("a question comes back as answer mode: one pass, no plan, no asks", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "answer-")));
    for (const request of ["what does git rebase do?", "is postgres or sqlite better for a small app?"]) {
      const run = await startRun(store, "u", "pro", { request, project: "app" }, options);
      expect(run.contract.modes).toContain("answer");
      expect(run.brief).toMatch(/answer it in this reply/);
      expect(run.plan.steps).toHaveLength(1);
      expect(JSON.stringify(run)).not.toMatch(/gather\.ask/);
    }
    const work = await startRun(store, "u", "pro", { request: "add dark mode to the settings page", project: "app" }, options);
    expect(work.contract.modes).not.toContain("answer");
  });

  it("an ask for ideas gets many concrete, ranked ideas with bold ones, saved when not built", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "ideas-")));
    const run = await startRun(store, "u", "pro", { request: "give me ideas to make the app stand out", project: "app" }, options);
    expect(run.contract.modes).toContain("ideas");
    expect(run.brief).toMatch(/8 to 12 concrete ideas.*bold/);
  });
});

describe("eyes and ears", () => {
  it("images are looked at, videos watched with transcript and frames, captchas handed to the user", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "see-")));
    const see = await startRun(store, "u", "pro", { request: "look at this screenshot and tell me what's off: ~/Desktop/home.png", project: "app" }, options);
    expect(see.contract.modes).toContain("see");
    expect(see.brief).toMatch(/Look at it yourself/);
    const watch = await startRun(store, "u", "pro", { request: "watch https://youtu.be/abc and copy the onboarding flow idea", project: "app" }, options);
    expect(watch.contract.modes).toContain("watch");
    expect(watch.brief).toMatch(/transcript.*ffmpeg/);
    const captcha = await startRun(store, "u", "pro", { request: "sign me up on the directory, it has a captcha", project: "app" }, options);
    expect(captcha.brief).toMatch(/never solve, bypass/);
    const plain = await startRun(store, "u", "pro", { request: "fix the footer links", project: "app" }, options);
    expect(plain.brief).not.toMatch(/Look at it yourself|ffmpeg|Captchas/);
  });
});

describe("answer mode reads like an answer", () => {
  it("no job steps, no test-count metric", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "answer2-")));
    const run = await startRun(store, "u", "pro", { request: "what does git rebase do?", project: "app" }, options);
    expect(run.brief).not.toMatch(/split the request/);
    expect(run.contract.success_metric).toBe("the first sentence answers it");
    expect(run.done_when[0]).toMatch(/first sentence answers/);
  });
});

describe("approval", () => {
  it("'i approve, continue' sends the waiting drafts and keeps going, not an infra change", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "approve-")));
    const run = await startRun(store, "u", "pro", { request: "done i aprove and pelae coutniue i will do the dns thing", project: "app" }, options);
    expect(run.contract.modes).toContain("loop");
    expect(run.contract.assumptions.join(" ")).toMatch(/approval: send or submit the drafted items/);
  });
});

describe("rage coding (xQc-style beginners)", () => {
  it("a swarm ask is capped, checked and priced; spend talk stops runaway branches; builds get save points", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "swarm-")));
    const swarm = await startRun(store, "u", "pro", { request: "open a swarm of sub agents and build my roblox game", project: "game" }, options);
    expect(swarm.contract.modes).toContain("swarm");
    expect(swarm.brief).toMatch(/at most 6 agents/);
    expect(swarm.brief).toMatch(/stop any branch that has not moved the result after 2 tries/);
    expect(swarm.brief).toMatch(/Save points: before each big change/);
    const spend = await startRun(store, "u", "pro", { request: "i am overspending on useless prompts, fix the jump in the level", project: "game" }, options);
    expect(spend.contract.modes).toContain("budget");
    const plain = await startRun(store, "u", "pro", { request: "rename the footer link", project: "site" }, options);
    expect(plain.brief).not.toMatch(/Swarm:|Spend:/);
  });

  it("casual swearing about a topic is not frustration; swearing at the work is", async () => {
    const { frustrationIn } = await import("../src/lib/agent/intake");
    expect(frustrationIn("xqc is doing all this ai shit, look it up")).toBeUndefined();
    expect(frustrationIn("the logo coach is just buns")).toBeDefined();
    expect(frustrationIn("this is mid, redo it")).toBeDefined();
  });
});

describe("agent management", () => {
  it("a question after a remark is still answered; a to-do edit is a quick TODO.md change", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "mgmt-")));
    const q = await startRun(store, "u", "pro", { request: "i am going todo the posts what is awesome claude code", project: "app" }, options);
    expect(q.contract.modes).toContain("answer");
    const todo = await startRun(store, "u", "pro", { request: "add that to the todo list", project: "app" }, options);
    expect(todo.understood.kind).toBe("general");
    expect(todo.contract.assumptions.join(" ")).toMatch(/TODO\.md/);
  });

  it("a stated budget is saved once and applied to later swarms", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "budget-")));
    const first = await startRun(store, "u", "pro", { request: "my budget is $50 a day, build the inventory screen", project: "game" }, options);
    expect(first.contract.budget).toBe("$50 a day");
    expect(first.saved?.some((entry) => entry.text === "Budget: $50 a day")).toBe(true);
    const later = await startRun(store, "u", "pro", { request: "open a swarm of sub agents and finish the levels", project: "game" }, options);
    expect(later.brief).toMatch(/Budget: \$50 a day\. Keep this job inside it/);
    expect(later.saved?.some((entry) => entry.text.startsWith("Budget:")) ?? false).toBe(false);
  });
});

describe("what is X", () => {
  it("an unknown thing asked about is looked up before it is described", async () => {
    const { namesIn } = await import("../src/lib/agent/intake");
    expect(namesIn("i will do the dns, what is glama", []).map((entry) => entry.name)).toEqual(["glama"]);
    expect(namesIn("what is going on", [])).toEqual([]);
    expect(namesIn("what is the best way to deploy", [])).toEqual([]);
  });
});

describe("loop picks worthwhile moves", () => {
  it("drops retries a later run finished and playbook moves done recently", async () => {
    const { opportunitiesFor } = await import("../src/lib/agent/intake");
    const now = new Date("2026-12-17T04:00:00Z");
    const runs = [
      { goal: "set up tracking for signups by channel and referral marketing", kind: "feature", scope: "app", started_at: "2026-12-16T10:00:00Z", finished_at: "2026-12-16T11:00:00Z", outcome: "done", summary: "Signups by channel on the admin page" },
      { goal: "add second brain features and voice dictation features", kind: "feature", scope: "app", started_at: "2026-12-16T09:00:00Z", finished_at: "2026-12-16T12:00:00Z", outcome: "done", summary: "second brain notes and voice dictation shipped" },
      { goal: "add second brain features and voice dictation features plus more", kind: "feature", scope: "app", started_at: "2026-12-15T09:00:00Z", finished_at: "2026-12-15T10:00:00Z", outcome: "partial" },
      { goal: "check the site end to end before the launch marketing push", kind: "ops", scope: "app", started_at: "2026-12-17T01:00:00Z", finished_at: "2026-12-17T02:00:00Z", outcome: "done", summary: "e2e on production passed" },
      { goal: "redesign the pricing page for launch", kind: "design", scope: "app", started_at: "2026-12-16T08:00:00Z", finished_at: "2026-12-16T09:00:00Z", outcome: "partial" },
      { goal: "how we can make money", kind: "goal", scope: "app", started_at: "2026-12-12T08:00:00Z", finished_at: "2026-12-12T09:00:00Z", outcome: "partial" },
      { goal: "keep improving the onboarding emails", kind: "feature", scope: "app", started_at: "2026-12-17T03:30:00Z" },
    ];
    const moves = opportunitiesFor("app", runs, [], now).map((entry) => entry.move);
    expect(moves.some((move) => /second brain/.test(move))).toBe(false);
    expect(moves).not.toContain("Set up tracking for signups by channel");
    expect(moves.some((move) => /^Check the site/.test(move))).toBe(false);
    expect(moves).toContain("Retry: redesign the pricing page for launch");
    expect(moves.some((move) => /make money|onboarding emails/.test(move))).toBe(false);
  });

  it("drops a stopped request once five runs have finished since, even the same day", async () => {
    const { opportunitiesFor } = await import("../src/lib/agent/intake");
    const now = new Date("2026-12-17T22:00:00Z");
    const later = (h: number) => ({ goal: `ship change number ${h}`, kind: "feature", scope: "app", started_at: `2026-12-17T${String(h).padStart(2, "0")}:00:00Z`, finished_at: `2026-12-17T${String(h).padStart(2, "0")}:30:00Z`, outcome: "done", summary: `change ${h}` });
    const stopped = { goal: "work on adding second brain features and grokbot features and more", kind: "feature", scope: "app", started_at: "2026-12-17T08:00:00Z", finished_at: "2026-12-17T09:00:00Z", outcome: "partial" };
    const four = opportunitiesFor("app", [stopped, ...[10, 12, 14, 16].map(later)], [], now).map((e) => e.move);
    expect(four.some((m) => /grokbot/.test(m))).toBe(true);
    const five = opportunitiesFor("app", [stopped, ...[10, 12, 14, 16, 18].map(later)], [], now).map((e) => e.move);
    expect(five.some((m) => /grokbot/.test(m))).toBe(false);
  });

  it("a typo in the stopped request still matches the run that did it, and approved drafts are not asked for again", async () => {
    const { opportunitiesFor } = await import("../src/lib/agent/intake");
    const now = new Date("2026-12-18T01:00:00Z");
    const runs = [
      { goal: "make sur etact is always running and cooking", kind: "ops", scope: "app", started_at: "2026-12-17T20:00:00Z", finished_at: "2026-12-17T21:00:00Z", outcome: "partial" },
      { goal: "yes push", kind: "ops", scope: "app", started_at: "2026-12-18T00:15:00Z", finished_at: "2026-12-18T00:30:00Z", outcome: "done", summary: "Cloud task 'Tact: keep cooking (every 3h)' created; first run pushed a Go starter" },
      { goal: "launch marketing push", kind: "ops", scope: "app", started_at: "2026-12-18T00:35:00Z", finished_at: "2026-12-18T00:40:00Z", outcome: "done", summary: "TODO updated: drafts marked approved but must be pasted by the user" },
    ];
    const moves = opportunitiesFor("app", runs, [], now).map((entry) => entry.move);
    expect(moves.some((move) => /etact/.test(move))).toBe(false);
    expect(moves).not.toContain("Approve the drafts before they go out");
    const before = opportunitiesFor("app", runs.slice(0, 1).concat({ ...runs[2], summary: "posts drafted" }), [], now).map((entry) => entry.move);
    expect(before).toContain("Approve the drafts before they go out");
  });
});

describe("one-word replies", () => {
  it("'yes' and 'push' are read from the last job, never asked about", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "short-")));
    const options = { now: new Date("2026-12-18T01:00:00Z"), appUrl: "https://tact.test" } as never;
    const job = await startRun(store, "u", "pro", { request: "add a code map tool like graphify", project: "tact-mcp" }, options);
    await finishRun(store, "u", "pro", { run: job.run, outcome: "done", summary: "map_code shipped", evidence: { tests: "passed" } }, options);
    const yes = await startRun(store, "u", "pro", { request: "yes", project: "tact-mcp" }, options);
    expect(yes.ask_first).toEqual([]);
    expect(yes.contract.real_goal).toBe("Go ahead: add a code map tool like graphify");
    expect(yes.contract.assumptions.join(" ")).toMatch(/Never ask what it meant/);
    const push = await startRun(store, "u", "pro", { request: "push", project: "tact-mcp" }, options);
    expect(push.ask_first).toEqual([]);
    expect(push.contract.assumptions.join(" ")).toMatch(/git push the current branch of tact-mcp/);
    for (const typo of ["puhs", "psuh", "pussh", "yse"]) {
      const read = await startRun(store, "u", "pro", { request: typo, project: "tact-mcp" }, options);
      expect(read.ask_first, typo).toEqual([]);
    }
    const word = await startRun(store, "u", "pro", { request: "plus", project: "tact-mcp" }, options);
    expect(word.contract.assumptions.join(" ")).not.toMatch(/git push/);
    const vague = await startRun(store, "u", "pro", { request: "the thing", project: "tact-mcp" }, options);
    expect(vague.ask_first.length).toBe(1);
  });
});
