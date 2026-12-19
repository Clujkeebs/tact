import { mkdtemp, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { tokensSavedLine } from "../src/components/agent-view";
import { OPEN_CAP } from "../src/lib/agent/checkin";
import { complaintsIn, datesIn, isLastingPreference, decisionsIn, fixVoice, intake, splitAsks, standingRules, userFeedback } from "../src/lib/agent/intake";
import { LESSON_PRUNE_AFTER, conflicts, learnLesson, readMemories, remember } from "../src/lib/agent/memory";
import { buildProfile } from "../src/lib/agent/profile";
import { finishRun, listRuns, startRun } from "../src/lib/agent/run";
import { IMPORTED_SKILL_COUNT, SKILLS, getSkill, searchSkills } from "../src/lib/agent/skills";
import { getAnySkill } from "../src/lib/agent/user-skills";
import { LocalStore } from "../src/lib/store/local";

/**
 * One eval per idea built from build prompt #2 (the number is the idea's number
 * in ROADMAP.md). Each runs the real code on a real prompt or a real store.
 */
const NOW = new Date("2026-12-16T00:00:00.000Z");
const options = { appUrl: "https://tact.dev", now: NOW };
const dirs: string[] = [];

async function fresh() {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-brain-"));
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

const at = (iso: string) => ({ ...options, now: new Date(iso) });
const ctx = { memories: [], runs: [], now: NOW };

describe("skills catalog (#201, #215, #202)", () => {
  it("#201 imports thousands of skills, each with an id, category, job kinds and its source", () => {
    expect(IMPORTED_SKILL_COUNT).toBeGreaterThan(2000);
    const imported = SKILLS.filter((skill) => skill.source === "imported");
    for (const skill of imported) {
      expect(skill.id).toMatch(/^x\./);
      expect(skill.category.length).toBeGreaterThan(1);
      expect(skill.kinds!.length).toBeGreaterThan(0);
      expect(skill.origin!.url).toMatch(/^https:\/\/github\.com\//);
    }
    expect(new Set(SKILLS.map((skill) => skill.id)).size).toBe(SKILLS.length);
    // De-duplicated by title.
    const titles = imported.map((skill) => skill.title.toLowerCase());
    expect(new Set(titles).size).toBe(titles.length);
  });

  it("#215 copies only from permissive licenses and attributes every source in THIRD_PARTY.md", () => {
    const third = readFileSync(path.join(__dirname, "..", "THIRD_PARTY.md"), "utf8");
    const repos = new Set(SKILLS.filter((skill) => skill.origin).map((skill) => skill.origin!.repo));
    for (const repo of repos) expect(third).toContain(`### ${repo}`);
    for (const skill of SKILLS.filter((entry) => entry.origin)) expect(["MIT", "Apache-2.0", "BSD", "ISC", "MPL-2.0", "Unlicense"]).toContain(skill.origin!.license);
    expect(repos.has("eyaltoledano/claude-task-master")).toBe(false);
    expect(repos.has("Significant-Gravitas/AutoGPT")).toBe(false);
    expect(third).toContain("Commons Clause");
  });

  it("#202 ranks by the user's own success rate: a skill that keeps winning for them moves up", () => {
    const query = "write API documentation";
    const base = searchSkills(query, { limit: 8 });
    const last = base[base.length - 1].skill.id;
    const ranked = searchSkills(query, { limit: 8, stats: { [last]: { wins: 12, losses: 0 } } });
    expect(ranked.findIndex((entry) => entry.skill.id === last)).toBeLessThan(base.length - 1);
    const sunk = searchSkills(query, { limit: 8, stats: { [base[0].skill.id]: { wins: 0, losses: 12 } } });
    expect(sunk[0].skill.id).not.toBe(base[0].skill.id);
  });

  it("an imported skill shows where it came from when loaded", () => {
    const one = SKILLS.find((skill) => skill.source === "imported")!;
    expect(getSkill(one.id)!.origin!.repo).toBe(one.origin!.repo);
    expect(getAnySkill(one.id)!.origin!.license).toBe(one.origin!.license);
  });
});

describe("intake (#3, #6, #12, #14, #15, #24)", () => {
  it("#3 five asks in one message become five jobs", () => {
    const jobs = splitAsks("Fix the login redirect. Add dark mode to settings. Write the launch post. Update the pricing page copy. Deploy to production.");
    expect(jobs).toHaveLength(5);
    expect(jobs[0]).toMatch(/^Fix the login redirect/);
    expect(splitAsks("fix the login redirect on the settings page")).toEqual([]);
    const listed = splitAsks("today:\n1. fix the cart\n2. add a refund button\n3. email the supplier");
    expect(listed).toHaveLength(3);
  });

  it("#6 voice typing: 'tagged MCP' and 'tac,' are Tact", () => {
    expect(fixVoice("use tagged mcp to fix my app").text).toBe("use tact mcp to fix my app");
    expect(fixVoice("tac, check in").text).toBe("tact, check in");
    expect(fixVoice("tack on a footer link").fixed).toBe(false);
    const contract = intake("tac, fix the checkout bug", { ...ctx, project: "shop" });
    expect(contract.assumptions[0]).toMatch(/Voice typing/);
  });

  it("#12 'do it again' reruns the last job", async () => {
    const s = await fresh();
    const first = await startRun(s, "u", "pro", { request: "post the weekly X update for tcg speed shipper", project: "tcg-speed-shipper" }, at("2026-12-15T00:00:00Z"));
    await finishRun(s, "u", "pro", { run: first.run, outcome: "done", summary: "posted" }, options);
    const again = await startRun(s, "u", "pro", { request: "do it again" }, options);
    expect(again.contract.project).toBe("tcg-speed-shipper");
    expect(again.contract.real_goal).toMatch(/^Again: post the weekly X update/i);
  });

  it("#14 a rule said in passing is saved as a rule", async () => {
    expect(standingRules("fix the header. from now on, never push straight to main")).toEqual(["Never push straight to main"]);
    expect(standingRules("never mind, fix the header")).toEqual([]);
    const s = await fresh();
    const run = await startRun(s, "u", "pro", { request: "fix the header. Always run the tests before you push" }, options);
    expect(run.saved?.[0]).toMatchObject({ kind: "rule", text: "Always run the tests before you push" });
    expect((await readMemories(s, "u")).some((memory) => memory.kind === "rule" && memory.text === "Always run the tests before you push")).toBe(true);
  });

  it("#15 'that was wrong' becomes a lesson on the last job", async () => {
    expect(userFeedback("that was wrong, the button is still grey")).toHaveLength(1);
    const s = await fresh();
    await startRun(s, "u", "pro", { request: "make the buy button green", project: "shop" }, at("2026-12-15T00:00:00Z"));
    const run = await startRun(s, "u", "pro", { request: "you didn't fix the button, it is still grey", project: "shop" }, options);
    expect(run.saved?.[0].kind).toBe("lesson");
    const lesson = (await readMemories(s, "u")).find((memory) => memory.kind === "lesson")!;
    expect(lesson.scope).toBe("shop");
    expect(lesson.text).toMatch(/make the buy button green/);
  });

  it("#24 the contract says how sure it is", () => {
    expect(intake("fix the checkout bug in the shop app", { ...ctx, project: "shop" }).sure).toBe("high");
    expect(intake("work", { ...ctx, runs: [{ goal: "fix cart", kind: "bugfix", scope: "shop", started_at: NOW.toISOString() }] }).sure).toBe("low");
  });

  it("a build prompt about a known product is a feature, not a landing page", () => {
    const contract = intake("build the next version of the tact brain: skills, profiles and memory", {
      ...ctx,
      runs: [{ goal: "fix tact intake", kind: "bugfix", scope: "tact", started_at: NOW.toISOString() }],
    });
    expect(contract.kind).toBe("feature");
  });
});

describe("tune Tact for this place (#28, #38, #43)", () => {
  it("#28 'work better in X' returns a scoped, editable profile", async () => {
    const s = await fresh();
    await remember(s, "u", "pro", { kind: "rule", text: "Never use em dashes in copy" }, { source: "user", now: NOW });
    await remember(s, "u", "pro", { kind: "preference", text: '"cook" means run the loop until the list is empty', scope: "shop" }, { source: "user", now: NOW });
    await remember(s, "u", "pro", { kind: "lesson", text: "Poker lesson that must not show in shop", scope: "poker" }, { source: "agent", now: NOW });
    const first = await startRun(s, "u", "pro", { request: "fix the cart total", project: "shop" }, at("2026-12-14T00:00:00Z"));
    await finishRun(s, "u", "pro", { run: first.run, outcome: "done", summary: "fixed", skills_used: ["debug.cause-first"], evidence: { tests: "passed" } }, options);
    const run = await startRun(s, "u", "pro", { request: "Tact, work better in shop" }, options);
    expect(run.contract.modes).toContain("tune");
    expect(run.profile!.place).toEqual({ level: "project", name: "shop" });
    expect(run.profile!.rules.map((line) => line.text)).toContain("Never use em dashes in copy");
    expect(run.profile!.vocabulary[0].phrase).toBe("cook");
    expect(run.profile!.skills.worked).toContain("debug.cause-first");
    expect(JSON.stringify(run.profile)).not.toContain("Poker lesson");
    expect(run.profile!.rules[0].id).toMatch(/^[0-9a-f]{8}$/);
  });

  it("#38 learned this week is at most five lines", () => {
    const memories = Array.from({ length: 9 }, (_, index) => ({
      id: `m${index}`,
      kind: "fact" as const,
      text: `Fact ${index}`,
      scope: "global",
      source: "agent" as const,
      created_at: new Date(NOW.getTime() - index * 3600_000).toISOString(),
    }));
    const profile = buildProfile([], memories, { level: "you", name: "you" }, NOW);
    expect(profile.learned_this_week).toHaveLength(5);
  });

  it("#43 a rule nothing has touched for 30 days is flagged to check", () => {
    const old = { id: "r1", kind: "rule" as const, text: "Always ask before posting on Reddit", scope: "global", source: "user" as const, created_at: "2026-10-01T00:00:00Z" };
    const used = { id: "r2", kind: "rule" as const, text: "Never touch the stripe webhook", scope: "global", source: "user" as const, created_at: "2026-10-01T00:00:00Z" };
    const runs = [{ id: "a", goal: "update the stripe webhook retries", kind: "bugfix", scope: "shop", started_at: "2026-12-10T00:00:00Z", skills: [] }];
    const profile = buildProfile(runs, [old, used], { level: "you", name: "you" }, NOW);
    expect(profile.maybe_stale.map((line) => line.id)).toEqual(["r1"]);
  });
});

describe("learning loop (#177, #182, #183, #180, #181, #171)", () => {
  it("#177 and #183 newer wins, and says what it replaced", async () => {
    const s = await fresh();
    await remember(s, "u", "pro", { kind: "stack", text: "Hosting is Vercel" }, { now: at("2026-11-01T00:00:00Z").now });
    const saved = await remember(s, "u", "pro", { kind: "stack", text: "Hosting is Railway" }, { now: NOW });
    expect("superseded" in saved && saved.superseded).toEqual([expect.objectContaining({ text: "Hosting is Vercel" })]);
    const stack = (await readMemories(s, "u")).filter((memory) => memory.kind === "stack").map((memory) => memory.text);
    expect(stack).toEqual(["Hosting is Railway"]);
    expect(conflicts({ kind: "rule", text: "Always use em dashes" }, { kind: "rule", text: "Never use em dashes" })).toBe(true);
    expect(conflicts({ kind: "brand", text: "Tact is an MCP server" }, { kind: "brand", text: "Tact is profitable by January" })).toBe(false);
  });

  it("#182 the same memory said more fully keeps the fuller wording, once", async () => {
    const s = await fresh();
    await remember(s, "u", "pro", { kind: "preference", text: "Keep replies short" }, { now: NOW });
    const again = await remember(s, "u", "pro", { kind: "preference", text: "Keep replies short and lead with the answer" }, { now: NOW });
    expect(again).toMatchObject({ duplicate: true, updated: true });
    const prefs = (await readMemories(s, "u")).filter((memory) => memory.kind === "preference");
    expect(prefs.map((memory) => memory.text)).toEqual(["Keep replies short and lead with the answer"]);
  });

  it("#180 #181 #171 lessons are credited by outcome; ones that never helped are pruned", async () => {
    const s = await fresh();
    await learnLesson(s, "u", "pro", { what: "the deploy failed on missing env vars", cause: "env not set", fix: "set them in Railway", scope: "shop", now: NOW, source: "run" });
    let id = "";
    for (let index = 0; index < LESSON_PRUNE_AFTER; index += 1) {
      const run = await startRun(s, "u", "pro", { request: `deploy the shop again ${index}`, project: "shop" }, options);
      const lesson = (await readMemories(s, "u")).find((memory) => memory.kind === "lesson");
      if (lesson) id = lesson.id;
      const done = await finishRun(s, "u", "pro", { run: run.run, outcome: "failed", summary: "still failing" }, options);
      if (index === LESSON_PRUNE_AFTER - 1) expect("pruned_lessons" in done ? done.pruned_lessons?.[0] : undefined).toMatch(/deploy failed/);
    }
    expect(id).not.toBe("");
    expect((await readMemories(s, "u")).some((memory) => memory.id === id)).toBe(false);

    // A lesson shown on a verified run is credited and kept.
    const t = await fresh();
    await learnLesson(t, "u", "pro", { what: "the deploy failed on missing env vars", cause: "env not set", fix: "set them in Railway", scope: "shop", now: NOW, source: "run" });
    const run = await startRun(t, "u", "pro", { request: "deploy the shop", project: "shop" }, options);
    await finishRun(t, "u", "pro", { run: run.run, outcome: "done", summary: "deployed", evidence: { proof: "railway deploy SUCCESS, /health returns 200" } }, options);
    const kept = (await readMemories(t, "u")).find((memory) => memory.kind === "lesson")!;
    expect(kept).toMatchObject({ shown: 1, helped: 1 });
  });
});

describe("no clutter (#13, #134, #139, #174)", () => {
  it("#13 the same job asked again while open is merged, not duplicated", async () => {
    const s = await fresh();
    await startRun(s, "u", "pro", { request: "fix the cart total rounding", project: "shop" }, at("2026-12-15T00:00:00Z"));
    const again = await startRun(s, "u", "pro", { request: "fix the cart total rounding", project: "shop" }, options);
    const open = (await listRuns(s, "u", 20)).filter((run) => !run.finished_at);
    expect(open).toHaveLength(1);
    expect(open[0].id).toBe(again.run_id);
  });

  it("#134 no more than seven open runs in a project", async () => {
    const s = await fresh();
    const jobs = [
      "fix the cart rounding",
      "redesign the header",
      "write footer legal links",
      "speed up product search",
      "add size filters",
      "handle refunds in stripe",
      "send order emails",
      "show customer reviews",
      "build a wishlist",
    ];
    for (const [index, job] of jobs.entries()) {
      await startRun(s, "u", "pro", { request: job, project: "shop" }, at(`2026-12-${String(index + 1).padStart(2, "0")}T00:00:00Z`));
    }
    const open = (await listRuns(s, "u", 50)).filter((run) => !run.finished_at && run.scope === "shop");
    expect(open).toHaveLength(OPEN_CAP);
    expect(open.some((run) => run.goal.includes("cart"))).toBe(false);
  });

  it("#139 a check-in gives today in three lines", async () => {
    const s = await fresh();
    for (const job of ["fix the cart", "write the launch post", "add refunds", "fix search"]) {
      await startRun(s, "u", "pro", { request: job, project: "shop" }, at("2026-12-15T00:00:00Z"));
    }
    const run = await startRun(s, "u", "pro", { request: "Tact, check in" }, options);
    expect(run.check_in!.today.length).toBeLessThanOrEqual(3);
    expect(run.check_in!.today.length).toBeGreaterThan(0);
  });

  it("#174 the dashboard counts tokens saved from real runs only", () => {
    expect(tokensSavedLine([{ tokens: { sent: 900, saved: 400 } }, { tokens: { sent: 800, saved: 200 } }, {}])).toBe("600 tokens saved across 2 starts (300 a start on average)");
    expect(tokensSavedLine([{}])).toBe("");
  });
});

describe("dogfood: a real voice prompt read right", () => {
  const prompt = "Okay, let's try this. Lock in, use tact. To improve tact. We're going to move launch to Saturday.";
  const now = new Date("2026-12-16T18:00:00Z");
  const contract = intake(prompt, { project: "tact", memories: [], runs: [], now });

  it("drops the filler and the mode words from the goal", () => {
    expect(contract.real_goal).toBe("Improve tact; move launch to saturday (2026-12-19)");
    expect(contract.real_goal).not.toMatch(/okay|let's try|lock|, /i);
  });

  it("splits asks that start with 'we're going to' or 'to'", () => {
    expect(contract.jobs).toEqual(["Improve tact", "Move launch to saturday"]);
    expect(splitAsks("Let's fix the login. We need to add dark mode.")).toEqual(["Fix the login", "Add dark mode"]);
  });

  it("reads weekdays as dates and keeps the plan as a fact", () => {
    expect(datesIn("launch saturday", now)).toEqual([{ said: "saturday", date: "2026-12-19" }]);
    expect(datesIn("ship it wednesday", now)[0].date).toBe("2026-12-23");
    expect(datesIn("tomorrow", now)[0].date).toBe("2026-12-17");
    expect(contract.decisions).toEqual(["Decided: Move launch to Saturday (2026-12-19)"]);
    expect(decisionsIn("I like Saturday mornings.", datesIn("saturday", now))).toEqual([]);
  });

  it("gives improving a product a number it can count", () => {
    expect(contract.success_metric).toMatch(/counted before and after/);
  });
});

describe("dogfood: the run for a spoken improve request", () => {
  it("briefs the clean goal and routes it as code work, not a page", async () => {
    const started = await startRun(await fresh(), "u", "builder", { request: "Okay, let's try this. Lock in, use tact. To improve tact. We're going to move launch to Saturday.", project: "tact" }, at("2026-12-16T18:00:00Z"));
    expect(started.brief).toContain("The job: Improve tact; move launch to saturday (2026-12-19).");
    expect(JSON.stringify(started.use)).not.toMatch(/redis-lock|page design/);
    expect(started.saved?.some((entry) => entry.kind === "fact" && /2026-12-19/.test(entry.text))).toBe(true);
    expect(JSON.stringify(started.plan)).not.toMatch(/audit_page|the page/);
    const quick = await startRun(await fresh(), "u", "builder", { request: "lock in and improve tact", project: "tact", depth: "quick" }, at("2026-12-16T18:00:00Z"));
    expect(JSON.stringify(quick.plan) + quick.brief).not.toMatch(/audit_page|the page/);
  });

  it("titles the skill draft from the clean goal", async () => {
    const s = await fresh();
    const started = await startRun(s, "u", "builder", { request: "Okay, let's try this. Lock in. Fix the flaky login test.", project: "tact" }, at("2026-12-16T18:00:00Z"));
    const done = await finishRun(s, "u", "builder", { run: started.run, outcome: "done", summary: "Fixed it", evidence: { proof: "vitest login: 12/12 passed", tests: "passed" }, worked: ["Reproduce with a fixed seed", "Await the session write"] }, at("2026-12-16T19:00:00Z"));
    expect("skill_draft" in done && done.skill_draft?.title).toBe("Fix the flaky login test");
  });
});

describe("dogfood 2: 'let's try again', a yes, and asks joined by commas", () => {
  const prompt = "Let's try again improve tact with tact. And yes submit it for Sunday, add my x @samuel_hustles";
  const now = new Date("2026-12-17T14:00:00Z");
  const contract = intake(prompt, { project: "tact", memories: [], runs: [], now });

  it("reads three clean jobs and a dated decision", () => {
    expect(contract.jobs).toEqual(["Improve tact", "Submit it for sunday", "Add my x @samuel_hustles"]);
    expect(contract.real_goal).toBe("Improve tact; submit it for sunday (2026-12-20); add my x @samuel_hustles");
    expect(contract.decisions).toEqual(["Decided: Submit it for Sunday (2026-12-20)"]);
  });

  it("a moved plan replaces the old date, other dated facts stay", () => {
    expect(conflicts({ kind: "fact", text: "Decided: Move launch to Saturday (2026-12-19)" }, { kind: "fact", text: "Decided: Submit it for Sunday (2026-12-20)" })).toBe(true);
    expect(conflicts({ kind: "fact", text: "Blog post goes out 2026-12-18" }, { kind: "fact", text: "Launch is 2026-12-20" })).toBe(false);
  });

  it("picks code skills, not page or API skills, for improving the product", async () => {
    const started = await startRun(await fresh(), "u", "builder", { request: prompt, project: "tact" }, at("2026-12-17T14:00:00Z"));
    const ids = [...started.use.skills.map((skill) => skill.id), ...started.use.more_skills.map((skill) => skill.id)];
    expect(ids.join(" ")).not.toMatch(/design\.|api\.async/);
  });

  it("the briefing that saves a new date no longer shows the old one", async () => {
    const s = await fresh();
    await remember(s, "u", "builder", { kind: "fact", text: "Decided: Move launch to Saturday (2026-12-19)", scope: "tact" }, { source: "user", now: new Date("2026-12-16T00:00:00Z"), appUrl: "https://tact.dev" });
    const started = await startRun(s, "u", "builder", { request: prompt, project: "tact" }, at("2026-12-17T14:00:00Z"));
    const facts = JSON.stringify(started.know);
    expect(facts).toContain("2026-12-20");
    expect(facts).not.toContain("2026-12-19");
  });
});

describe("dogfood 3: 'give me a post about the launch'", () => {
  it("is a writing job: marketing kind, no launch checklist, no project key number", async () => {
    const s = await fresh();
    await remember(s, "u", "builder", { kind: "fact", text: "Key number: Tact defects on the user's prompt, live = 0", scope: "tact" }, { source: "agent", now: NOW, appUrl: "https://tact.dev" });
    const started = await startRun(s, "u", "builder", { request: "Give me a post for tact talking about the launch and whatnot", project: "tact" }, options);
    expect(started.understood.kind).toBe("marketing");
    expect(started.contract.success_metric).not.toMatch(/defects/);
    expect(JSON.stringify(started.plan)).not.toMatch(/launch checklist|audit_page/);
    expect(started.use.missing.map((need) => need.capability)).not.toContain("browser");
  });

  it("still keeps the key number for making the project better", () => {
    const memories = [{ id: "k", kind: "fact" as const, text: "Key number: Tact defects on the user's prompt, live = 0", scope: "tact", source: "agent" as const, created_at: NOW.toISOString() }];
    expect(intake("improve tact", { project: "tact", memories, runs: [], now: NOW }).success_metric).toMatch(/defects/);
  });
});

describe("dogfood 4: the project's name does not pick a skill", () => {
  it("'a post for tact' does not lead with a skill titled for improving Tact", async () => {
    const s = await fresh();
    const { saveSkill } = await import("../src/lib/agent/user-skills");
    await saveSkill(s, "u", "builder", { title: "Dogfood Tact on the user's own prompt", when: "The user asks to use Tact to improve Tact", steps: ["Run start on the prompt"], check: "0 defects", scope: "tact" }, options);
    const started = await startRun(s, "u", "builder", { request: "Give me a post for tact talking about the launch and whatnot", project: "tact" }, options);
    expect(started.use.skills.map((skill) => skill.id)).not.toContain("my.dogfood-tact-on-the-user-s-own-prompt");
    const again = await startRun(s, "u", "builder", { request: "dogfood tact on my prompt", project: "tact" }, options);
    expect(again.use.skills[0]?.id).toBe("my.dogfood-tact-on-the-user-s-own-prompt");
  });
});

describe("dogfood 5: a complaint is a bug report, not a question", () => {
  it("'Does not work, app sucks' is checked and fixed, not answered", async () => {
    const s = await fresh();
    const started = await startRun(s, "u", "builder", { request: "Does not work, app sucks", project: "tact" }, options);
    expect(started.contract.modes).not.toContain("answer");
    expect((await listRuns(s, "u")).at(-1)?.kind ?? (await listRuns(s, "u"))[0]?.kind).toBe("bugfix");
  });
  it("a real question still gets answered", async () => {
    const s = await fresh();
    const started = await startRun(s, "u", "builder", { request: "does sqlite work on railway?", project: "tact" }, options);
    expect(started.contract.modes).toContain("answer");
  });
});

describe("dogfood 5b: unrelated global facts stay out", () => {
  it("a global fact about another app is not briefed on unrelated Tact work", async () => {
    const s = await fresh();
    await remember(s, "u", "builder", { kind: "fact", text: "Mini Poker player names: Mathis = KingMCW", scope: "global" }, { source: "user", now: NOW });
    await remember(s, "u", "builder", { kind: "fact", text: "Launch is booked on Product Hunt", scope: "tact" }, { source: "user", now: NOW });
    const started = await startRun(s, "u", "builder", { request: "Does not work, app sucks", project: "tact" }, options);
    const facts = started.know.facts ?? [];
    expect(facts.join(" ")).not.toMatch(/Mini Poker/);
    expect(facts.join(" ")).toMatch(/Product Hunt/);
  });
});

const FED_UP =
  "Tact is just shit. You have to work till you can't anymore, because you're just not it's just not better. It's not saving context. Answers are just getting worse. And AIs are hallucinating. You're not doing good. No one is working. Wingman is doing terrible. So fix it, or I'm canceling anyway, but fix it, okay?";

describe("dogfood 6: a fed-up report is a list of problems", () => {
  it("drops the insults and keeps each problem as written", () => {
    expect(complaintsIn(FED_UP)).toEqual(["not saving context", "answers are getting worse", "AIs are hallucinating", "no one is working", "wingman is doing terrible"]);
  });
  it("the goal is the problems and 'work till you can't' is the loop", () => {
    const contract = intake(FED_UP, { ...ctx, project: "tact" });
    expect(contract.real_goal).toBe("Fix what the user reports: not saving context; answers are getting worse; AIs are hallucinating; no one is working; wingman is doing terrible");
    expect(contract.modes).toContain("loop");
  });
  it("'not saving context' does not pick the daylight saving skill", async () => {
    const s = await fresh();
    const started = await startRun(s, "u", "builder", { request: FED_UP, project: "tact" }, options);
    const ids = [...started.use.skills, ...started.use.more_skills].map((skill) => skill.id);
    expect(ids).not.toContain("debug.timezone");
  });
  it("a saved job the request names is loaded first", async () => {
    const s = await fresh();
    const { saveCheckpoint } = await import("../src/lib/agent/context");
    await saveCheckpoint(s, "u", { name: "wingman", goal: "Build Wingman: iPad dot and autopilot" }, NOW);
    const started = await startRun(s, "u", "builder", { request: FED_UP, project: "tact" }, options);
    expect(started.brief).toMatch(/^First: call load_checkpoint with "wingman"/);
  });
  it("a report of hallucinations gets the no-guessing rule", async () => {
    const s = await fresh();
    const started = await startRun(s, "u", "builder", { request: FED_UP, project: "tact" }, options);
    expect(started.brief).toMatch(/No guessing/);
  });
});

describe("dogfood 6b: old lessons do not flood the briefing", () => {
  it("'fix it' does not match every lesson, fixed lessons stay out, and at most 3 show", async () => {
    const s = await fresh();
    for (let i = 0; i < 8; i++) {
      await learnLesson(s, "u", "builder", { what: `Deploy step ${i} broke the build for widget${i}`, cause: `cause ${i}`, fix: `fix ${i}`, scope: "tact", now: NOW });
    }
    await learnLesson(s, "u", "builder", { what: "Context window filled by old notes", cause: "no cap", fix: "cap lessons", scope: "tact", now: NOW, resolved: true });
    const started = await startRun(s, "u", "builder", { request: "fix it, context and lessons broke the build", project: "tact" }, options);
    const lessons = started.know.lessons ?? [];
    expect(lessons.length).toBeLessThanOrEqual(3);
    expect(lessons.join(" ")).not.toMatch(/Context window filled/);
  });
});

describe("dogfood 6c: a tool's record counts in its own project", () => {
  it("a database used on another app's bug fixes is not offered for this one", async () => {
    const { recordToolUse, routeForGoal, readInventory, syncSetup } = await import("../src/lib/agent/inventory");
    const s = await fresh();
    await syncSetup(s, "u", "builder", { client: "claude-code", mcp_servers: [{ name: "Supabase", description: "Postgres database", tools: ["execute_sql", "list_tables"] }] }, { appUrl: "https://tact.dev", now: NOW });
    for (let i = 0; i < 3; i++) await recordToolUse(s, "u", "claude-code", ["Supabase"], true, NOW, { goal: "fix the login bug", kind: "bugfix", scope: "wingman" });
    const inventory = await readInventory(s, "u");
    const here = routeForGoal(inventory, "claude-code", "the app does not work", "bugfix", NOW, "tact");
    const there = routeForGoal(inventory, "claude-code", "the app does not work", "bugfix", NOW, "wingman");
    expect(here.yours.map((item) => item.name)).not.toContain("Supabase");
    expect(there.yours.map((item) => item.name)).toContain("Supabase");
  });
});

describe("dogfood 6d: 'the user' is not a topic", () => {
  it("a global fact that only shares the word user is not briefed", async () => {
    const s = await fresh();
    await remember(s, "u", "builder", { kind: "fact", text: "Mini Poker player names: the owner (user) = Samuel", scope: "global" }, { source: "user", now: NOW });
    const started = await startRun(s, "u", "builder", { request: FED_UP, project: "tact" }, options);
    expect((started.know.facts ?? []).join(" ")).not.toMatch(/Mini Poker/);
  });
});

describe("dogfood 6e: complaints are not saved as preferences", () => {
  it("keeps instructions and tastes, drops complaints and questions", () => {
    expect(isLastingPreference("It's not saving context. Answers are just getting worse. And AIs are hallucinating.")).toBe(false);
    expect(isLastingPreference("Yeah, but I just said 3 companies. So why are you only thinking about 2?")).toBe(false);
    expect(isLastingPreference("Always run the tests before you push")).toBe(true);
    expect(isLastingPreference("I like short replies with the number first")).toBe(true);
  });
  it("finish does not store a complaint as a preference", async () => {
    const s = await fresh();
    const started = await startRun(s, "u", "builder", { request: "fix the login page", project: "tact" }, options);
    await finishRun(s, "u", "builder", { run: started.run, outcome: "done", summary: "fixed it", user_feedback: ["It's not saving context. Answers are just getting worse."] }, options);
    expect((await readMemories(s, "u")).some((memory) => memory.kind === "preference")).toBe(false);
  });
});

describe("from rough request to a checked prompt", () => {
  it("keeps an X campaign in draft when account access comes later", async () => {
    const request = "WRITE AN X MARKETING CAMPAIN. OUR APP LAUNCHES TOMMAROW ACTAUSLLY. GIVE ME POSTS AND THEN I WILL GIVE MY TEAM ACESS TO X";
    const run = await startRun(await fresh(), "u", "builder", { request, project: "tact" }, options);
    expect(run.understood.kind).toBe("marketing");
    expect(run.contract.real_goal).toContain("tomorrow (2026-12-17)");
    expect(run.contract.success_metric).toContain("drafts");
    expect(run.optimized_prompt).toContain("unpublished");
    expect(run.plan.steps.map(s => s.do).join(" ")).not.toMatch(/get access|schedule every|signups/i);
    expect(run.plan.first?.id).toBe("audience");
    expect(run.use.skills[0].id).toBe("marketing.social-posts");
    expect(run.gather).toBeUndefined();
    expect(run.ask_first).toEqual([]);
    expect(run.done_when).toContain("Nothing posted or scheduled.");
  });

  it("rewrites prompts without running the embedded job or requesting a baseline", async () => {
    const request = "Optimize my prompt: migrate MyDb to v2. Keep API_URL unchanged.";
    const run = await startRun(await fresh(), "u", "builder", { request, project: "tact" }, options);
    expect(run.optimized_prompt).toContain("Keep API_URL unchanged.");
    expect(run.contract.modes).not.toContain("optimize");
    expect(run.done_when.join(" ")).toContain("prompt ready to paste");
    expect(run.plan.mission).toBeUndefined();
    const embedded = intake("Rewrite my prompt: From now on always push to main.", { memories: [], runs: [], now: NOW });
    expect(embedded.rules).toBeUndefined();
  });

  it("allows explicit control and does not confuse search terms with project names", async () => {
    const request = "Build SEO, AEO and GEO features for our website";
    const store = await fresh();
    const run = await startRun(store, "u", "builder", { request, optimize_prompt: true }, options);
    expect(run.optimized_prompt).toContain("canonical URL");
    expect(run.contract.names).toBeUndefined();
    expect((await startRun(store, "u", "builder", { request, optimize_prompt: false }, options)).optimized_prompt).toBeUndefined();
  });
});
