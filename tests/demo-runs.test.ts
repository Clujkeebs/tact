import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import demo from "@/data/demo-runs.generated.json";
import { RunCompare } from "../src/components/run-compare";
import { RunSheet } from "../src/components/run-sheet";
import { countWord, learnedSince, type StartOutput } from "../src/components/run-sheet-parts";
import { RunVersus, type VersusAccount, type VersusEntry } from "../src/components/run-versus";
import { buildDemoRuns, COMPARE_REQUEST, DEMO_ACCOUNTS, DEMO_REQUESTS, DEMO_RUNS_FILE, VERSUS } from "../scripts/demo-runs";

/**
 * The home page says its run sheets are "real output of the start call for a
 * sample account". These checks make that a contract: the committed file must
 * equal a fresh run of the same accounts through the real start, finish, setup
 * and remember code, it must still show what the page points at, and the sheet
 * that prints it must print what is in it and nothing else.
 */

const fresh = await buildDemoRuns();
/** What a fresh build looks like once written to disk and read back. */
const asWritten = JSON.parse(JSON.stringify(fresh)) as typeof demo;

/** A start response as the sheets read it, plus the status the file also keeps. */
type Run = StartOutput & { status?: string };
interface Versus {
  id: string;
  label: string;
  account: string;
  request: string;
  first: Run;
  later: Run;
}
const versus = demo.versus as unknown as Versus[];
const accounts = demo.accounts as unknown as (VersusAccount & { id: string; history: { request: string; outcome: string }[] })[];

function entry(id: (typeof VERSUS)[number]["id"]): Versus {
  const found = versus.find((item) => item.id === id);
  if (!found) throw new Error(`The file has no "${id}" request.`);
  return found;
}

/** Kinds of work that are writing or running code. */
const CODE = new Set(["bugfix", "feature", "improve", "ops", "test", "review"]);

/** The sheet as markup, the way the server sends it before anything is clicked. */
const sheet = (entries: VersusEntry[], known: VersusAccount[] | undefined = accounts) =>
  renderToStaticMarkup(React.createElement(RunVersus, { entries, accounts: known }));

/** What a visitor reads in a piece of markup: its text, without the tags. */
const read = (html: string) =>
  html
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

const marksIn = (html: string) => html.match(/<mark\b/g)?.length ?? 0;

describe("the committed demo runs are generated", () => {
  it("is exactly what the agent code returns for the sample account", () => {
    expect(demo).toEqual(asWritten);
  });

  it("is written the way the script writes it", () => {
    const file = readFileSync(join(process.cwd(), DEMO_RUNS_FILE), "utf8");
    expect(file).toBe(`${JSON.stringify(fresh, null, 2)}\n`);
  });

  it("is the same on every build", async () => {
    expect(await buildDemoRuns()).toEqual(fresh);
  });

  it("carries nothing random and no dashes the site's copy rules forbid", () => {
    const text = JSON.stringify(demo);
    expect(text).not.toMatch(/"run(?:_id)?":/);
    expect(text).not.toMatch(/[\u2013\u2014]/);
  });
});

describe("the run sheet's four requests", () => {
  it("has one ready run per request, in the order the switcher shows them", () => {
    expect(demo.runs.map((run) => run.request)).toEqual([...DEMO_REQUESTS]);
    for (const run of demo.runs) expect(run.status).toBe("ready");
  });

  it("reads each request as a different kind of work", () => {
    expect(demo.runs.map((run) => run.understood.kind)).toEqual(["bugfix", "improve", "feature", "ops"]);
  });

  it("returns the account's rules, its permission and the trap on every one", () => {
    for (const run of demo.runs) {
      expect(run.know.rules).toHaveLength(3);
      expect(run.know.permissions).toHaveLength(1);
      expect(run.know.traps).toHaveLength(1);
      expect(run.know.traps[0]).toMatch(/\(seen 2 times\)$/);
    }
  });

  it("routes each one to something the account has installed, and says what is missing", () => {
    const [bug, page, checkout, deploy] = demo.runs;
    expect(bug.use.your_skills[0].name).toBe("systematic-debugging");
    expect(bug.use.yours.map((tool) => tool.name)).toEqual(["Sentry", "Supabase"]);
    expect(page.use.your_skills[0].name).toBe("frontend-design");
    expect(page.use.tact).toEqual(["audit_page", "verify_fix"]);
    expect(checkout.use.your_skills[0].name).toBe("stripe-best-practices");
    expect(checkout.use.missing.map((gap) => gap.label)).toEqual(["Payments"]);
    expect(deploy.use.yours.map((tool) => tool.name)).toEqual(["Vercel"]);
    expect(deploy.watch_out).toMatch(/left partial/);
  });

  it("gives every plan step a check, and every run a finish line", () => {
    for (const run of demo.runs) {
      expect(run.plan.steps.length).toBeGreaterThanOrEqual(3);
      for (const step of run.plan.steps) {
        expect(step.do.length).toBeGreaterThan(10);
        expect(step.check.length).toBeGreaterThan(10);
      }
      expect(run.done_when.length).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("the first run and the eleventh", () => {
  it("starts the same request twice", () => {
    expect(demo.first.request).toBe(COMPARE_REQUEST);
    expect(demo.later.request).toBe(COMPARE_REQUEST);
    expect(demo.later.plan).toEqual(demo.first.plan);
    expect(demo.later.know.rules).toEqual(demo.first.know.rules);
  });

  it("knows no trap, no stated preference and no record on the first run", () => {
    expect(demo.first.know).not.toHaveProperty("traps");
    expect(demo.first.know).not.toHaveProperty("preferences");
    expect(demo.first).not.toHaveProperty("record");
    expect(demo.first.use.yours.map((tool) => tool.name)).toEqual(["Sentry"]);
  });

  it("has learned all three by the eleventh", () => {
    expect(demo.later.record).toEqual({ runs: 10, done: 8, partial: 1, failed: 1 });
    expect(demo.later.know.traps).toHaveLength(1);
    expect(demo.later.know.preferences).toEqual(["Show me the failing test before you change the code."]);
    expect(demo.later.use.your_skills[0].why).toMatch(/used on 4 verified runs of this kind/);
    expect(demo.later.use.yours.map((tool) => tool.name)).toEqual(["Sentry", "Supabase"]);
    expect(demo.later.use.yours[1].why).toMatch(/used on 2 verified runs of this kind/);
  });
});

describe("the same request without Tact and with it", () => {
  it("has the four requests of the chips, each asked by a sample account", () => {
    expect(versus.map(({ id, label, account, request }) => ({ id, label, account, request }))).toEqual(VERSUS.map((item) => ({ ...item })));
    expect(accounts.map(({ id, who }) => ({ id, who }))).toEqual(DEMO_ACCOUNTS.map(({ id, who }) => ({ id, who })));
    for (const item of versus) {
      expect(accounts.map((account) => account.id)).toContain(item.account);
      expect(item.first.request).toBe(item.request);
      expect(item.later.request).toBe(item.request);
      expect(item.first.status).toBe("ready");
      expect(item.later.status).toBe("ready");
    }
  });

  it("has at least two requests that are not code, asked by an account that does not write code", () => {
    expect(versus.map((item) => item.later.understood?.kind)).toEqual(["bugfix", "ops", "marketing", "research"]);
    const other = versus.filter((item) => !CODE.has(item.later.understood?.kind ?? ""));
    expect(other.length).toBeGreaterThanOrEqual(2);
    expect(other.map((item) => item.id)).toEqual(["post", "prices"]);
    for (const item of other) expect(item.account).toBe("shop");
    for (const item of versus) expect(item.first.understood).toEqual(item.later.understood);
  });

  it("opens on the two starts the home page already compares", () => {
    expect(versus[0].request).toBe(COMPARE_REQUEST);
    expect(versus[0].first).toEqual(demo.first);
    expect(versus[0].later).toEqual(demo.later);
  });

  it("knows only what the account said on day one", () => {
    for (const item of versus) {
      const account = DEMO_ACCOUNTS.find((one) => one.id === item.account);
      const said = (kind: string) => (account?.memories ?? []).filter((memory) => memory.kind === kind).map((memory) => memory.text).sort();
      expect([...(item.first.know?.rules ?? [])].sort()).toEqual(said("rule"));
      expect([...(item.first.know?.permissions ?? [])].sort()).toEqual(said("permission"));
      expect(item.first.know).not.toHaveProperty("traps");
      expect(item.first.know).not.toHaveProperty("preferences");
      expect(item.first).not.toHaveProperty("record");
      expect(item.first).not.toHaveProperty("watch_out");
      // The switch calls this start "Day 1": the setup was listed that day.
      expect(item.first.setup?.age_days).toBe(0);
    }
  });

  it("has ten finished runs behind every later start, so the switch reads Run 11", () => {
    for (const account of accounts) {
      const mine = DEMO_ACCOUNTS.find((one) => one.id === account.id);
      expect(account.history).toEqual(mine?.history.map((past) => ({ request: past.request, outcome: past.report.outcome })));
      expect(account.history).toHaveLength(10);
    }
    for (const item of versus) {
      const history = accounts.find((account) => account.id === item.account)?.history ?? [];
      const ended = (outcome: string) => history.filter((past) => past.outcome === outcome).length;
      expect(item.later.record).toEqual({ runs: history.length, done: ended("done"), partial: ended("partial"), failed: ended("failed") });
      expect(item.later.record?.runs).toBe(10);
      expect(item.later.setup?.age_days).toBeGreaterThan(0);
    }
  });

  it("returns the same rules, plan and finish line both times, and what was learned only the second", () => {
    for (const item of versus) {
      expect(item.later.know?.rules).toEqual(item.first.know?.rules);
      expect(item.later.know?.permissions).toEqual(item.first.know?.permissions);
      expect(item.later.plan).toEqual(item.first.plan);
      expect(item.later.done_when).toEqual(item.first.done_when);
      expect(item.later.know?.traps).toHaveLength(1);
      expect(item.later.know?.traps?.[0]).toMatch(/^When .+: .+\. Fix: .+ \(seen 2 times\)$/);
      expect(item.later.know?.preferences).toHaveLength(1);
      expect(learnedSince(item.later, item.first)).toBeGreaterThanOrEqual(3);
    }
  });

  it("gives every plan step a check, and every request a finish line", () => {
    for (const item of versus) {
      const steps = item.later.plan?.steps ?? [];
      expect(steps.length).toBeGreaterThanOrEqual(3);
      for (const step of steps) {
        expect(step.do.length).toBeGreaterThan(10);
        expect((step.check ?? "").length).toBeGreaterThan(10);
      }
      expect((item.later.done_when ?? []).length).toBeGreaterThanOrEqual(2);
    }
  });

  it("keeps the launch post a draft that is not published", () => {
    const post = entry("post");
    expect(post.request).toMatch(/do not publish it without my approval/);
    expect(post.later.know?.permissions).toEqual(["Never publish, send or order anything without my yes. Drafts only."]);
    expect(post.later.plan?.steps?.at(-1)?.check).toMatch(/nothing was posted or scheduled/);
    expect(post.later.done_when).toContain("Nothing posted or scheduled.");
    expect(post.first.use?.your_skills).toEqual([{ name: "social-content", why: "fits marketing" }]);
    expect(post.later.use?.your_skills?.[0].why).toBe("fits marketing; used on 2 verified runs of this kind");
    expect(post.later.know?.traps?.[0]).toMatch(/^When prices from suppliers or in a launch post turn out to be out of date/);
    expect(post.later.know?.preferences).toEqual(["Mark anything you had to guess."]);
  });

  it("sends the price comparison to the connectors earlier comparisons used", () => {
    const prices = entry("prices");
    expect(prices.first.use?.yours).toEqual([]);
    expect(prices.later.use?.yours?.map((tool) => [tool.name, tool.type])).toEqual([
      ["Google Sheets", "connector"],
      ["Gmail", "connector"],
    ]);
    for (const tool of prices.later.use?.yours ?? []) expect(tool.why).toMatch(/^used on \d verified runs of this kind$/);
    expect(prices.later.use?.your_skills?.[0].name).toBe("vendor-review");
    expect(prices.later.use?.your_skills?.[0].why).toMatch(/used on 2 verified runs of this kind$/);
  });

  it("warns about the last deploy only once it has happened", () => {
    const deploy = entry("deploy");
    expect(deploy.later.watch_out).toMatch(/^The last ops run here was left partial/);
    for (const item of versus.filter((one) => one.id !== "deploy")) expect(item.later).not.toHaveProperty("watch_out");
  });
});

describe("the versus sheet prints the file", () => {
  it("opens on the first request's later run, with the requests as the first control", () => {
    const html = sheet(versus);
    expect(html).toMatch(/<div role="tablist" aria-label="Sample requests"/);
    const tabs = [...html.matchAll(/<button[^>]*role="tab"[^>]*>([^<]*)<\/button>/g)];
    expect(tabs.map((tab) => read(tab[1]))).toEqual(VERSUS.map((item) => item.label));
    expect(tabs.map((tab) => /aria-selected="true"/.test(tab[0]))).toEqual([true, false, false, false]);
    expect(tabs.map((tab) => /tabindex="0"/.test(tab[0]))).toEqual([true, false, false, false]);
    // The home page's keyboard test tabs from the section straight to the first request.
    expect(/<(?:a|button|input|select|summary|textarea)\b[^>]*>/.exec(html)?.[0]).toBe(tabs[0][0].slice(0, tabs[0][0].indexOf(">") + 1));

    const { first, later, request } = versus[0];
    const text = read(html);
    expect(text).toContain(request);
    expect(text).toContain(`${request.split(" ").length} words`);
    for (const line of [...(later.know?.rules ?? []), ...(later.know?.permissions ?? []), ...(later.know?.preferences ?? [])]) expect(text).toContain(line);
    expect(text).toContain((later.know?.traps?.[0] ?? "").replace(/ \(seen 2 times\)$/, ""));
    expect(text).toContain("seen 2 times");
    for (const skill of later.use?.your_skills ?? []) expect(text).toContain(skill.name);
    for (const tool of later.use?.yours ?? []) expect(text).toContain(tool.name);
    for (const step of later.plan?.steps ?? []) {
      expect(text).toContain(step.do);
      expect(text).toContain(step.check);
    }
    for (const line of later.done_when ?? []) expect(text).toContain(line);

    // Both sides of the switch are named from the file, and the later one is on.
    const sides = [...html.matchAll(/<input type="radio"[^>]*>\s*<span[^>]*>([^<]*)<\/span>/g)];
    expect(sides.map((side) => side[1])).toEqual([`Day ${(first.setup?.age_days ?? NaN) + 1}`, `Run ${(later.record?.runs ?? NaN) + 1}`]);
    expect(sides.map((side) => side[1])).toEqual(["Day 1", "Run 11"]);
    expect(sides.map((side) => /\schecked=""/.test(side[0]))).toEqual([false, true]);
  });

  it("marks exactly the lines it says are new, for every request", () => {
    for (const item of versus) {
      const html = sheet([item]);
      const marks = marksIn(html);
      expect(marks).toBe(learnedSince(item.later, item.first));
      expect(read(html)).toContain(`Run 11: ten runs finished. The ${countWord(marks)} marked lines are new since day 1.`);
    }
  });

  it("lists the ten finished runs under what was learned from them", () => {
    for (const item of versus) {
      const html = sheet([item]);
      const text = read(html);
      const history = accounts.find((account) => account.id === item.account)?.history ?? [];
      expect(text).toContain("Show the ten finished runs");
      for (const past of history) expect(text).toContain(past.request);
      // Without the list, or with one that does not match the record, the sheet does not offer it.
      expect(html).toContain("<details");
      expect(sheet([item], [])).not.toContain("<details");
      expect(sheet([item], [{ id: item.account, history: history.slice(1) }])).not.toContain("<details");
    }
  });

  it("marks nothing on day one", () => {
    for (const item of versus) {
      const html = sheet([{ ...item, later: undefined }]);
      const text = read(html);
      expect(marksIn(html)).toBe(0);
      expect(text).toContain("Day 1: no run has finished yet, so nothing is marked.");
      expect(text).toContain("Nothing yet. No run has finished on this account.");
      expect(text).not.toContain("Marked lines");
      expect(html).not.toContain("<details");
      for (const line of item.first.know?.rules ?? []) expect(text).toContain(line);
    }
  });

  it("still renders when the regenerated file has lost fields", () => {
    expect(sheet([])).toBe("");
    expect(sheet([{}])).toBe("");
    expect(sheet(undefined as unknown as VersusEntry[])).toBe("");

    const bare = sheet([{ later: { request: "tidy the shed" } }], undefined);
    expect(read(bare)).toContain("tidy the shed");
    expect(read(bare)).toContain("3 words");
    expect(read(bare)).not.toContain("No run has finished");
    expect(bare).not.toContain('type="radio"');
    expect(bare).not.toMatch(/undefined|NaN|\bnull\b/);

    const numbered = read(sheet([{ request: "tidy the shed", first: { request: "tidy the shed" }, later: { request: "tidy the shed", record: { runs: 4 } } }], undefined));
    expect(numbered).toContain("Run 5: four runs finished.");
    expect(numbered).toContain("First run");
    expect(numbered).not.toContain("marked");

    // A tool list that arrives in another shape: the names that are still names print, the rest is skipped.
    const reshaped = { tact: ["optimize_copy", { tool: "tact_guide" }, ""], skills: [{}], yours: [{ name: "Vercel" }] } as unknown as StartOutput["use"];
    const routed = sheet([{ request: "tidy the shed", later: { request: "tidy the shed", use: reshaped } }], undefined);
    expect(read(routed)).toContain("Vercel, yours");
    expect(read(routed)).toContain("From Tact: optimize_copy");
    expect(routed).not.toMatch(/\[object Object\]|undefined|NaN|\bnull\b/);
    // With no name left to print, the band is left out instead of standing empty.
    const unnamed = sheet([{ request: "tidy the shed", later: { request: "tidy the shed", use: { tact: [{ tool: "tact_guide" }], skills: [{}] } as unknown as StartOutput["use"] } }], undefined);
    expect(read(unnamed)).not.toContain("Tools");
    expect(read(unnamed)).not.toContain("From Tact");

    // A later run that kept only its request, beside a full first one: nothing is called new.
    for (const item of versus) {
      const thin = sheet([{ ...item, later: { request: item.request } }]);
      expect(read(thin)).toContain(item.request);
      expect(read(thin)).toContain("Nothing new for this request.");
      expect(marksIn(thin)).toBe(0);
      expect(thin).not.toMatch(/undefined|NaN|\bnull\b/);
    }
  });

  it("keeps the earlier sheets standing on the same thin file", () => {
    expect(renderToStaticMarkup(React.createElement(RunSheet, { runs: [] }))).toBe("");
    expect(read(renderToStaticMarkup(React.createElement(RunSheet, { runs: [{ request: "tidy the shed" }] })))).toContain("tidy the shed");
    const compared = renderToStaticMarkup(React.createElement(RunCompare, { first: { request: "tidy the shed" }, later: { request: "tidy the shed" } }));
    expect(compared).not.toMatch(/undefined|NaN/);
    // And they still print the full file as before.
    const full = read(renderToStaticMarkup(React.createElement(RunSheet, { runs: demo.runs })));
    for (const run of demo.runs) expect(full).toContain(run.request);
  });
});
