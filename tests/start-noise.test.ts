import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { namesIn, newcomerTopic } from "../src/lib/agent/intake";
import { learnLesson, readMemories, remember } from "../src/lib/agent/memory";
import { startRun } from "../src/lib/agent/run";
import { saveSkill } from "../src/lib/agent/user-skills";
import { LocalStore } from "../src/lib/store/local";

/**
 * What start got wrong for a real account on 2026-12-22, project tact-mcp. A start result that carries an
 * unrelated number, lesson or skill teaches people to ignore the whole reply: with nothing that fits, it says nothing.
 */
const NOW = new Date("2026-12-22T12:00:00.000Z");
const PROJECT = "tact-mcp";
const LEAK = "signup forms that can leak the email into the URL";

async function account() {
  const store = new LocalStore(await mkdtemp(join(tmpdir(), "tact-noise-")));
  await remember(store, "u", "builder", { kind: "fact", scope: PROJECT, text: `Key number: ${LEAK} = 0` }, { now: NOW });
  await saveSkill(store, "u", "builder", {
    title: "Ship a local helper script",
    when: "The user needs a local script or helper that runs on their own machine",
    steps: ["Write the script with no dependencies", "Run it on a sample project and read the message it prints", "Send it with a one-line install"],
    check: "The script runs on a clean machine and prints the expected product",
    scope: PROJECT,
  }, { appUrl: "https://www.tactmcp.com", now: NOW });
  await learnLesson(store, "u", "builder", { what: "A local next start served the old build", cause: "an earlier next-server still held the port", fix: "check the port before starting", scope: PROJECT, now: NOW });
  await learnLesson(store, "u", "builder", { what: "The checkout webhook charged twice", cause: "no idempotency key", fix: "store the event id and skip repeats", scope: PROJECT, now: NOW });
  return store;
}

const start = async (request: string) => startRun(await account(), "u", "builder", { request, project: PROJECT }, { appUrl: "https://www.tactmcp.com", now: NOW });

const UNRELATED = [
  "What do you honestly think of this product? Would you pay for it?",
  "Give me your opinion on Tact as a product and what you would keep",
  "Send a message to Sam saying the launch moved to Sunday",
  "Write a message to my friend asking if they want to test the app",
];

describe("start returns only what fits the request", () => {
  it.each(UNRELATED)("sends no unrelated number, skill or lesson: %s", async (request) => {
    const run = await start(request);
    if (run.status !== "ready") throw new Error("expected a ready run");
    expect(JSON.stringify(run)).not.toContain(LEAK);
    expect(run.use.skills.map((skill) => skill.title)).not.toContain("Ship a local helper script");
    expect([...(run.know.lessons ?? []), ...(run.know.traps ?? [])]).toEqual([]);
  });

  it("does not take a number from another experiment that shares two everyday words", async () => {
    const store = await account();
    const TOOLS = "Listed tools on existing alternate profile";
    await remember(store, "u", "builder", { kind: "fact", scope: PROJECT, text: `Key number: ${TOOLS} = 6` }, { now: NOW });
    const ask = async (request: string) => {
      const run = await startRun(store, "u", "builder", { request, project: PROJECT }, { appUrl: "https://www.tactmcp.com", now: NOW });
      return run.status === "ready" ? run.contract.success_metric : "";
    };
    expect(await ask("Read an existing page into Studio without mixing its parts up, and check all 56 tools on the live server.")).not.toContain(TOOLS);
    expect(await ask("Cut the tools listed on the alternate profile")).toContain(TOOLS);
  });

  it("still brings each one when the request is about it", async () => {
    const forms = await start("Audit the signup forms so none can leak the email into the URL");
    expect(forms.status === "ready" && forms.contract.success_metric).toContain(LEAK);
    const script = await start("Write a local helper script that renames my photos");
    expect(script.status === "ready" && script.use.skills.map((skill) => skill.title)).toContain("Ship a local helper script");
    const webhook = await start("Fix the checkout webhook, it charged a customer twice again");
    const lessons = webhook.status === "ready" ? webhook.know.lessons ?? [] : [];
    expect(lessons.join(" ")).toContain("webhook charged twice");
    expect(lessons.join(" ")).not.toContain("next-server");
  });

  it("knows a lesson by its subject, and how the project is worked on by the kind of job", async () => {
    const store = await account();
    await learnLesson(store, "u", "builder", { what: "Login redirects back to the sign-in page", cause: "the cookie has no Secure flag", fix: "set it", scope: PROJECT, now: NOW });
    await learnLesson(store, "u", "builder", { what: "Left the changelog out", cause: "it is not in the readme", fix: "add a line under Unreleased", scope: PROJECT, now: NOW });
    const lessons = async (request: string) => {
      const run = await startRun(store, "u", "builder", { request, project: PROJECT }, { appUrl: "https://www.tactmcp.com", now: NOW });
      return [...(run.know.lessons ?? []), ...(run.know.traps ?? [])].join(" ");
    };
    expect(await lessons("Fix the signup bug")).toContain("Secure flag");
    const rename = await lessons("Add a function that lets customers change the name on their account");
    expect(rename).toContain("changelog");
    expect(rename).not.toContain("webhook");
    for (const request of UNRELATED) expect(await lessons(request), request).toBe("");
  });

  it("does not take an ordinary word for a name to look up", () => {
    for (const request of [
      "Which would you keep features wise?",
      "Do not remove features. Change what people see first",
      "keep features simple",
      "Tell me what to keep. What is keep?",
      "cut features nobody uses",
      "We need to hide features people ignore",
    ]) expect(namesIn(request, []), request).toEqual([]);
    expect(namesIn("add grokbot features", []).map((entry) => entry.name)).toEqual(["grokbot"]);
    expect(namesIn("what is glama?", []).map((entry) => entry.name)).toEqual(["glama"]);
  });

  it("does not call the user new to a scrap of an earlier sentence", () => {
    const memory = { id: "m", kind: "fact", scope: "global", text: "Skill level: new to discover something with you realistically", source: "run", created_at: NOW.toISOString() } as never;
    expect(newcomerTopic("Turn Tact into something strangers pay for", [memory])).toBeUndefined();
  });
});

describe("what the live account still got wrong after the first fix", () => {
  async function owner() {
    const store = await account();
    await remember(store, "u", "builder", { kind: "fact", scope: PROJECT, text: "Key number: failing tests = 0" }, { now: NOW });
    await remember(store, "u", "builder", { kind: "fact", scope: PROJECT, text: "Drafted posts are ready in the drafts folder" }, { now: NOW });
    for (const text of ["yes yes yes, cook and yes push", "my agents dont get what this is", "make more features where the ai can look at images", "you see how i think of all these ideas", "Keep replies short and direct"])
      await remember(store, "u", "builder", { kind: "preference", scope: "global", text }, { now: NOW });
    return store;
  }
  const from = async (request: string) => {
    const run = await startRun(await owner(), "u", "builder", { request, project: PROJECT }, { appUrl: "https://www.tactmcp.com", now: NOW });
    if (run.status !== "ready") throw new Error("expected a ready run");
    return run;
  };

  it("does not hear a complaint in an ordinary question", async () => {
    expect((await from("What do you honestly think of this product, and what would you keep?")).contract).not.toHaveProperty("frustrated");
    expect((await from("Fix the export, you keep breaking it")).contract.frustrated).toBeTruthy();
  });

  it("holds a message to no code number, no working habit and no loose fact", async () => {
    const run = await from("Write a message to a friend asking if they want to try the app");
    expect(run.contract.success_metric ?? "").not.toContain("failing tests");
    expect([...run.use.skills, ...run.use.more_skills].map((skill) => skill.id)).toEqual([]);
    expect(run.know.facts).toBeUndefined();
    expect((await from("Fix the failing tests in the parser")).contract.success_metric).toBeTruthy();
  });

  it("gives back what the user wants, not scraps of chat", async () => {
    expect((await from("Fix the export")).know.preferences).toEqual(["Keep replies short and direct"]);
  });
});

describe("moving to a smaller plan", () => {
  it("keeps what the account learned: one lesson goes for each new one, never the rest", async () => {
    const store = new LocalStore(await mkdtemp(join(tmpdir(), "tact-smaller-")));
    for (let index = 0; index < 60; index += 1) await learnLesson(store, "u", "pro", { what: `alpha${index} beta${index} gamma${index}`, fix: `delta${index} epsilon${index}`, now: NOW });
    expect(await readMemories(store, "u")).toHaveLength(60);
    await learnLesson(store, "u", "free", { what: "The map tiles load twice", fix: "cache them", now: NOW });
    const left = await readMemories(store, "u");
    expect(left).toHaveLength(60);
    expect(left[0].text).toContain("map tiles");
  });
});

/** 23 December: a long dictated list came back with "Employment contract templates", matched on Tact's own words. */
describe("skills are matched on the user's words, never on Tact's", () => {
  // Five asks whose labels are too long to list in one goal line, so the goal ends in "+1 more under contract.jobs".
  const LONG =
    "Build a strong referral program and more growth features for the people who already use it every day. Make it easy to get the first 10 to 20 customers, then a path to ten thousand of them after that. Make a very strong offer that people cannot ignore when they land on the page. Get legitimate backlinks from directories and lists that developers already read each week. Research the best way to get the site indexed well and to earn thousands of natural impressions.";
  it("does not read its own note about contract.jobs as an employment contract", async () => {
    const run = await start(LONG);
    if (run.status !== "ready") throw new Error("expected a ready run");
    expect(run.contract.real_goal).toContain("more under contract.jobs");
    const offered = [...run.use.skills, ...(run.use.more_skills ?? [])];
    expect(offered.filter((skill) => /contract|employment/i.test(`${skill.id} ${skill.title}`))).toEqual([]);
  });
});

describe("saved tastes come back only for work they are about", () => {
  const SPORTS = "Prefers baseball first, football second and basketball third; skip hockey";
  const LOOKS = "Rejects generic AI-looking design and oversized marketing type";
  const SHORT = "Keep replies short and direct";
  const ALLERGY = "Allergic to peanuts, so no recipes with nuts";
  const preferences = async (request: string) => {
    const store = new LocalStore(await mkdtemp(join(tmpdir(), "tact-taste-")));
    for (const text of [SPORTS, LOOKS, SHORT, ALLERGY]) await remember(store, "u", "builder", { kind: "preference", scope: "global", text }, { now: NOW });
    const run = await startRun(store, "u", "builder", { request, project: "shop-admin" }, { appUrl: "https://www.tactmcp.com", now: NOW });
    if (run.status !== "ready") throw new Error("expected a ready run");
    return run;
  };

  it.each(["Add a CSV export button to the invoices table in the React admin app", "Fix the flaky login test", "Write a landing page for my accounting product"])("leaves sports out of: %s", async (request) => {
    const kept = (await preferences(request)).know.preferences ?? [];
    expect(kept).not.toContain(SPORTS);
    expect(kept).toEqual(expect.arrayContaining([SHORT, ALLERGY]));
  });

  it.each(["What should I watch tonight?", "Build a page that shows live baseball scores", "Who plays this weekend?", "Plan my Sunday"])("keeps sports for: %s", async (request) => {
    expect((await preferences(request)).know.preferences).toContain(SPORTS);
  });

  it("keeps taste in looks for screens and leaves it out of work nobody sees", async () => {
    expect((await preferences("Redesign the pricing page")).know.preferences).toContain(LOOKS);
    expect((await preferences("Add a button to the settings screen")).know.preferences).toContain(LOOKS);
    expect((await preferences("Fix the slow SQL query in the orders API")).know.preferences).not.toContain(LOOKS);
  });

  it("does not read a table of invoices as taking payments", async () => {
    const run = await preferences("Add a CSV export button to the invoices table in the React admin app");
    expect([...run.use.skills, ...run.use.more_skills].map((skill) => skill.id)).not.toContain("launch.payments");
    expect(run.use.missing.map((gap) => gap.capability)).not.toEqual(expect.arrayContaining(["spreadsheets"]));
    const charge = await preferences("Add a payments page so customers can pay their invoices with Stripe");
    expect([...charge.use.skills, ...charge.use.more_skills].map((skill) => skill.id)).toContain("launch.payments");
  });

  describe("with more saved than fit", () => {
    const OTHER = [
      "website and name is dropped at 4 to",
      "Coach knows what to send after in-person discussion.",
      "One meaningful new thing per day may be a devlog, approved sale or new verified release; does not require a daily full game.",
      "Netlify retired months ago; all apps should target Railway.",
      "Rejected typography-first spec sheets; use actual product imagery",
      "Logos go to the client as SVG",
    ];
    const many = async (request: string) => {
      const store = new LocalStore(await mkdtemp(join(tmpdir(), "tact-taste-")));
      for (const text of [SPORTS, "Do it without asking questions", SHORT, ...OTHER]) await remember(store, "u", "builder", { kind: "preference", scope: "global", text }, { now: NOW });
      await remember(store, "u", "builder", { kind: "preference", scope: "shop-admin", text: "Amounts are shown in euros" }, { now: NOW });
      const run = await startRun(store, "u", "builder", { request, project: "shop-admin" }, { appUrl: "https://www.tactmcp.com", now: NOW });
      if (run.status !== "ready") throw new Error("expected a ready run");
      return run.know.preferences ?? [];
    };

    it("sends ways of working and this project's own lines, not whatever is newest", async () => {
      expect((await many("Add a CSV export button to the invoices table in the React admin app")).sort()).toEqual(
        // A button is on a screen, so the line about looks belongs here too.
        ["Amounts are shown in euros", "Do it without asking questions", SHORT, "Rejected typography-first spec sheets; use actual product imagery"].sort(),
      );
      expect((await many("Fix the slow SQL query in the orders API")).sort()).toEqual(["Amounts are shown in euros", "Do it without asking questions", SHORT].sort());
    });

    it("still finds a line the request does name", async () => {
      expect(await many("Deploy the apps to Railway")).toContain("Netlify retired months ago; all apps should target Railway.");
    });

    it("puts the taste a question is about first", async () => {
      expect((await many("What game should I watch tonight?"))[0]).toBe(SPORTS);
    });
  });
});

describe("the rule to use Tact, saved more than once", () => {
  const FULL = "Use Tact on every message in every Claude chat: call start before working and finish after, and include this rule in any prompt written for another chat.";
  const PURE = ["ALWAYS USE TACT MCP for eveyrhting", "Always use Tact MCP for all work in every chat: call start before every task and finish after it."];
  const OTHER = "Use Tact on deploys only after the tests pass";
  const rules = async (...saved: string[]) => {
    const store = new LocalStore(await mkdtemp(join(tmpdir(), "tact-habit-")));
    for (const text of saved) await remember(store, "u", "builder", { kind: "rule", scope: "global", text }, { now: NOW });
    const run = await startRun(store, "u", "builder", { request: "Fix the flaky login test", project: "shop-admin" }, { appUrl: "https://www.tactmcp.com", now: NOW });
    if (run.status !== "ready") throw new Error("expected a ready run");
    return run.know.rules ?? [];
  };

  it("is shown once, in the fullest wording", async () => {
    expect(await rules(...PURE, FULL)).toEqual([FULL]);
    expect(await rules(FULL, ...PURE)).toEqual([FULL]);
    expect(await rules(...PURE)).toEqual([PURE[1]]);
    expect(await rules(PURE[0])).toEqual([PURE[0]]);
  });

  it("never swallows a rule that says more", async () => {
    expect((await rules(...PURE, FULL, OTHER, "Never push to main")).sort()).toEqual([FULL, OTHER, "Never push to main"].sort());
  });
});
