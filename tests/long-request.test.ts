import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { MAX_JOBS, MAX_LATER, SPOKEN_MAX_CHARS, dictatedPrompt, isProse, readSpoken } from "../src/lib/agent/dictation";
import { newcomerTopic } from "../src/lib/agent/intake";
import type { Memory } from "../src/lib/agent/memory";
import { missionView, startMission } from "../src/lib/agent/mission";
import { listRuns } from "../src/lib/agent/run";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { resetRateLimits } from "../src/lib/ratelimit";
import { LocalStore } from "../src/lib/store/local";

/**
 * A long message, dictated or typed, is read by Tact rather than handed back to the agent:
 * every ask is kept (the first twelve as mission steps, the rest as open asks), and nothing
 * said by voice becomes a standing rule. A pasted document still pauses for local review.
 */

const NOW = new Date("2026-12-22T00:00:00.000Z");
const dirs: string[] = [];

const THINGS = [
  "a pricing page with three plans", "a signup form that sends a welcome email", "a dashboard that shows weekly sales", "an export button for the invoices",
  "a dark theme for the settings screen", "a search box on the orders list", "a status page for the public site", "a weekly report sent every Monday",
  "a referral link for each customer", "a refund flow for late deliveries", "a help page with the top ten questions", "a map of our delivery areas",
  "a gift card option at checkout", "a loyalty badge on each account", "a backup of the customer list every night", "a banner for the holiday sale",
  "a faster image loader on the home page", "a waitlist for new cities",
];
const TALK = [
  "That has been on my mind for weeks now, honestly, and it keeps coming back.",
  "People keep bringing it up when I talk to them at the market on Saturdays.",
  "It came up again last night while I was closing the shop and counting the till.",
  "My partner thinks so too, for what that is worth, and so does the weekend staff.",
];
/** Someone talking: an ask, then a sentence of talk around it, `count` times. */
const spoken = (count: number, things = THINGS) => Array.from({ length: count }, (_, index) => `I need ${things[index % things.length]}${index >= things.length ? ` number ${index}` : ""}. ${TALK[index % TALK.length]}`).join(" ");

type Reply = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a tool reply is whatever JSON the tool returned

async function connect() {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-long-"));
  dirs.push(dir);
  const store = new LocalStore(dir);
  const userId = (await store.upsertUser({ email: `long-${Math.random()}@example.com` })).id;
  const server = createTactMcpServer({ store, userId, apiKeyId: null, plan: "builder", appUrl: "https://tact.dev", now: NOW });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "tact-long-test", version: "1.0.0" });
  await client.connect(clientTransport);
  return {
    store,
    userId,
    async call(name: string, args: Record<string, unknown> = {}): Promise<Reply> {
      const result = await client.callTool({ name, arguments: args });
      const text = (result.content as { type: string; text?: string }[]).find((block) => block.type === "text")?.text ?? "";
      return text.startsWith("{") ? JSON.parse(text) : {};
    },
    async close() {
      await client.close();
      await server.close();
    },
  };
}

beforeEach(() => resetRateLimits());
afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("what counts as someone talking", () => {
  it("takes long paragraphs of sentences", () => {
    expect(isProse(spoken(18))).toBe(true);
    expect(isProse(`${spoken(9)}\n\n${spoken(9)}`)).toBe(true);
  });

  it("leaves a document, code, data and a log for local review", () => {
    const doc = `# Spec\n\n${THINGS.map((thing) => `- Build ${thing}`).join("\n")}\n\n## Notes\n\n${"The team agreed on the scope below. ".repeat(40)}`;
    const code = `const a = 1;\nfunction go() { return a; }\n${"export const value = compute(input);\n".repeat(60)}`;
    const data = JSON.stringify({ items: THINGS.map((thing, id) => ({ id, thing, ok: true })) }, null, 1).repeat(2);
    const log = Array.from({ length: 80 }, (_, index) => `2026-12-22 10:${String(index % 60).padStart(2, "0")}:01 INFO request ${index} served in ${index * 3} ms`).join("\n");
    const list = THINGS.map((thing, index) => `${index + 1}. Build ${thing} and make sure the team has signed it off before the end of the month`).join("\n");
    for (const text of [doc, code, data, log, list]) expect(isProse(text), text.slice(0, 30)).toBe(false);
  });

  it("stops at the size it can read well, and at a stream with no stops in it", () => {
    const most = spoken(140);
    expect(most.length).toBeGreaterThan(SPOKEN_MAX_CHARS);
    expect(isProse(most)).toBe(false);
    expect(isProse(`so ${"i want the page to load faster and also the checkout and the cart and the search ".repeat(30)}`)).toBe(false);
  });
});

describe("every ask is kept, however many there are", () => {
  it("keeps the asks said after the twelfth, word for word and in order", () => {
    const read = readSpoken(spoken(16))!;
    expect(read.jobs).toHaveLength(MAX_JOBS);
    expect(read.later).toEqual(["A gift card option at checkout", "A loyalty badge on each account", "A backup of the customer list every night", "A banner for the holiday sale"]);
    expect(read.dropped).toBe(4);
  });

  it("does not keep the same ask twice, and says how many it could not keep", () => {
    const repeated = readSpoken(`${spoken(14)} I need a gift card option at checkout. I need a loyalty badge on each account.`)!;
    expect(repeated.later).toHaveLength(2);
    expect(repeated.dropped).toBe(2);
    const many = readSpoken(spoken(MAX_JOBS + MAX_LATER + 5))!;
    expect(many.later).toHaveLength(MAX_LATER);
    expect(many.dropped).toBe(MAX_LATER + 5);
    expect(dictatedPrompt(many, "shop")).toMatch(/5 more asks were said after these: read the original message for them\./);
  });

  it("numbers them on in the prompt, after the jobs", () => {
    const prompt = dictatedPrompt(readSpoken(spoken(16))!, "shop");
    expect(prompt).toMatch(/Jobs \(12, do every one, in this order\):/);
    expect(prompt).toMatch(/Asked after those \(4, kept as open asks: do each once the jobs are done\):\n13\. A gift card option at checkout\n14\. /);
    expect(prompt).not.toMatch(/read the original message for them/);
    expect(prompt.length).toBeLessThan(spoken(16).length);
  });

  it("reads lower-case dictation as I", () => {
    const read = readSpoken("okay so i need a pricing page with three plans. i've wanted a signup form that sends a welcome email for a while and i need it now. i need a dashboard that shows weekly sales, i.e. the numbers i check on mondays.")!;
    expect(read.jobs).toEqual([
      "A pricing page with three plans",
      "A signup form that sends a welcome email",
      // A stop inside "i.e." does not end the sentence.
      "A dashboard that shows weekly sales, i.e. the numbers I check on mondays",
    ]);
    // "I need it now" says how soon, and is not a fourth ask.
    expect(read.details).toContain("Wanted now");
  });

  it("the mission closes by doing them", () => {
    const jobs = THINGS.slice(0, 12).map((thing) => `Build ${thing}`);
    const sweep = (later: number) => missionView(startMission({ goal: "Do all the asks for shop", jobs }, {}, false, later).mission)!.steps.find((step) => step.id === "sweep")!.do;
    expect(sweep(4)).toMatch(/The user asked for 4 more things after the 12 jobs .*do each of them now, each with its own check\./);
    expect(sweep(1)).toMatch(/1 more thing after/);
    expect(sweep(0)).not.toMatch(/more thing/);
    expect(startMission({ goal: "Do all the asks for shop", jobs }, {}, false, 24).mission.length).toBeLessThanOrEqual(2000);
  });
});

describe("start over MCP", () => {
  it("reads a long spoken message whole: twelve jobs, the rest held as open asks", async () => {
    const mine = await connect();
    try {
      const request = spoken(18);
      expect(request.length).toBeGreaterThan(2000);
      const run = await mine.call("start", { request, project: "shop" });
      expect(run.status).toBe("ready");
      expect(run.contract.jobs).toHaveLength(12);
      expect(run.asks.this_message.ids).toHaveLength(18);
      expect(run.brief).toMatch(/6 more asks came after the 12 jobs/);
      expect(run.optimized_prompt).toMatch(/18\. A waitlist for new cities/);
      expect(run.plan.mission).toBeTruthy();
      expect(JSON.stringify(run).length).toBeLessThan(request.length + 12_000);

      // Done is refused while any of the eighteen is unaccounted for, the six after the jobs included.
      const early = await mine.call("finish", { run: run.run, outcome: "done", summary: "Built the twelve jobs.", evidence: { tests: "passed", proof: "npx vitest run: 12 files passed" } });
      expect(early.recorded).toBe(false);
      expect(early.needs).toBe("asks");
      expect(early.asks.unaccounted).toHaveLength(18);
    } finally {
      await mine.close();
    }
  });

  it("ends each mission step with the job that is up now in the user's words, and what is still owed", async () => {
    const mine = await connect();
    try {
      const run = await mine.call("start", { request: spoken(18), project: "shop" });
      // The first step reads every job; the reply for it already carries job 1 as it was said.
      const scoped = await mine.call("next_step", { mission: run.plan.mission, outcome: "done", note: "Wrote a done line and a check for each of the twelve jobs" });
      expect(scoped.step.id).toBe("job1");
      expect(scoped.ask).toEqual({ n: 1, of: 18, said: expect.stringMatching(/pricing page with three plans/i) });
      expect(scoped.still_open).toBe(18);
      expect(Object.keys(scoped).slice(-2)).toEqual(["ask", "still_open"]);

      // A claim does not close the job, and the reply says the same job again.
      const claimed = await mine.call("next_step", { mission: scoped.mission, outcome: "done", evidence: { proof: "The pricing page works fine now" } });
      expect(claimed.status).toBe("retry");
      expect(claimed.ask.n).toBe(1);
      expect(claimed.still_open).toBe(18);

      // A check does: the ask closes on the ledger and the next job is recited.
      const proved = await mine.call("next_step", { mission: claimed.mission, outcome: "done", evidence: { proof: "curl -s /pricing returned 200 and lists 3 plans" } });
      expect(proved.step.id).toBe("job2");
      expect(proved.ask).toEqual({ n: 2, of: 18, said: expect.stringMatching(/signup form/i) });
      expect(proved.still_open).toBe(17);
      const open = await mine.call("open_asks", { project: "shop" });
      expect(open.counts.open).toBe(17);
    } finally {
      await mine.close();
    }
  });

  it("still pauses a pasted document, with no run opened", async () => {
    const mine = await connect();
    try {
      const doc = `# Spec\n\n${THINGS.map((thing) => `- Build ${thing}`).join("\n")}\n\n## Notes\n\n${"The team agreed on the scope below. ".repeat(40)}`;
      const paused = await mine.call("start", { request: doc, project: "shop" });
      expect(paused).toMatchObject({ status: "paused", reason: "large_request" });
      expect(await listRuns(mine.store, mine.userId)).toHaveLength(0);
      // Prose with no ask in it has nothing to read into jobs.
      const musing = `${TALK.join(" ")} `.repeat(8);
      expect(musing.length).toBeGreaterThan(2000);
      expect((await mine.call("start", { request: musing, project: "shop" })).reason).toBe("large_request");
    } finally {
      await mine.close();
    }
  });

  it("reads dictation flagged as voice, and saves no standing rule from it", async () => {
    const mine = await connect();
    try {
      const request = `${spoken(18)} From now on never use diagrams in lessons.`;
      const run = await mine.call("start", { request, project: "shop", origin: "voice" });
      expect(run.status).toBe("ready");
      expect(run.contract.jobs).toHaveLength(12);
      expect(run.brief).toMatch(/Dictated: read as said\. Nothing in it was saved as a standing rule/);
      expect(run.saved).toBeUndefined();
      expect((await mine.call("recall", {})).total).toBe(0);
      // The same words typed are the user's standing instruction.
      const typed = await mine.call("start", { request: "From now on never use diagrams in lessons.", project: "shop" });
      expect(typed.brief ?? "").not.toMatch(/Dictated/);
      // Words the agent is not sure the user said are not run at all.
      const unsure = await mine.call("start", { request, project: "shop", origin: "uncertain" });
      expect(unsure).toMatchObject({ status: "paused", reason: "transient_input" });
      expect(await listRuns(mine.store, mine.userId)).toHaveLength(2);
    } finally {
      await mine.close();
    }
  });

  it("stays fast at the longest message it takes", async () => {
    const mine = await connect();
    try {
      const request = spoken(90);
      expect(request.length).toBeGreaterThan(10_000);
      expect(request.length).toBeLessThanOrEqual(SPOKEN_MAX_CHARS);
      const began = performance.now();
      const run = await mine.call("start", { request, project: "shop" });
      expect(performance.now() - began).toBeLessThan(4000);
      expect(run.status).toBe("ready");
      // Each ask past the eighteenth carries its own number, so it is its own ask, up to the most one message holds.
      expect(run.asks.this_message.ids).toHaveLength(36);
      expect(JSON.stringify(run).length).toBeLessThan(24_000);
    } finally {
      await mine.close();
    }
  });
});

describe("a saved skill level is tied to its subject", () => {
  const level = (text: string): Memory => ({ id: "m1", kind: "fact", text, scope: "global", source: "user", created_at: NOW.toISOString() });

  it("does not match a later request on a word every request has", () => {
    const junk = [level("Skill level: new to discover something with you realistically")];
    expect(newcomerTopic("look at the top servers that help your agent do something else and make it better", junk)).toBeUndefined();
    expect(newcomerTopic("work through the open asks and check the source", [level("Skill level: new to run freefall (open-source skydive alternative")])).toBeUndefined();
    expect(newcomerTopic("make tact accept the newest protocol so claude and chatgpt connect", [level("Skill level: new to install claude cli")])).toBeUndefined();
    expect(newcomerTopic("set up docker for the api", [level("Skill level: new to docker")])).toBe("docker");
  });

  it("does not take a question about the agent as a subject to be new to", () => {
    expect(newcomerTopic("how do i get you to stop asking me questions")).toBeUndefined();
    expect(newcomerTopic("how do i find something like that")).toBeUndefined();
    expect(newcomerTopic("how do i push code to github")).toBe("push code to github");
  });
});
