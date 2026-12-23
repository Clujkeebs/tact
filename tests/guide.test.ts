import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CAPABILITIES, CONTEXT_RULES, GUIDE_TOOLS, PROACTIVE_RULES, capabilitiesFor, capabilityMap, fitsFor, tactGuide } from "../src/lib/agent/guide";
import { LOOKUP } from "../src/lib/agent/guide-lookup";
import { INSTRUCTIONS, INSTRUCTION_LIMITS, LEAN_INSTRUCTIONS, createTactMcpServer } from "../src/lib/mcp/server";
import { LocalStore } from "../src/lib/store/local";
import { WORKSPACE_TOOL_NAMES } from "../src/lib/mcp/workspace-catalogue";
import { TOOL_NAMES } from "../src/lib/tools";

const REGISTERED = new Set<string>([...TOOL_NAMES, ...WORKSPACE_TOOL_NAMES]);

const NOW = new Date("2026-12-22T00:00:00.000Z");
const dirs: string[] = [];
beforeAll(() => {
  process.env.AUTH_SECRET = "evals-test-secret-0123456789";
  process.env.API_KEY_PEPPER = "evals-test-pepper-0123456789";
});
afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

type Reply = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a tool reply is whatever JSON the tool returned

async function connect(lean = false) {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-guide-"));
  dirs.push(dir);
  const store = new LocalStore(dir);
  const userId = (await store.upsertUser({ email: `guide-${dirs.length}@example.com` })).id;
  const server = createTactMcpServer({ store, userId, apiKeyId: null, plan: "builder", appUrl: "https://tact.dev", now: NOW, lean });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "tact-guide-test", version: "1.0.0" });
  await client.connect(clientTransport);
  return {
    client,
    async call(name: string, args: Record<string, unknown> = {}): Promise<Reply> {
      const result = await client.callTool({ name, arguments: args });
      const text = (result.content as { type: string; text?: string }[]).find((block) => block.type === "text")?.text ?? "";
      return text.startsWith("{") ? JSON.parse(text) : {};
    },
  };
}
const ids = (request: string, limit?: number) => capabilitiesFor(request, REGISTERED, limit).map((entry) => entry.id);

describe("site, search and blog tools are offered only for that work", () => {
  const picked = (request: string) => ids(request).filter((id) => ["site", "search", "blog"].includes(id));
  it.each([
    "What article of clothing should I wear to a wedding", "Fix the tutorial level crash in my game", "summarize this article",
    "what does article 5 of the GDPR say", "Write a post office complaint letter", "unsubscribe me from every newsletter",
    "Convert these geo coordinates to an address", "what rank is a colonel", "rank these candidates by experience",
    "use structured data types in my python code", "build a bash script to check if a website is up",
    "build a python scraper for a website", "Make a script that logs in to the website", "write tests for the article model",
    "read the tutorial and fix the import", "fix the website header",
    "make the website faster", "create a website login test in playwright", "write an article summary for class", "delete my blog posts older than 2020", "make a sitemap of the park",
  ])("not for %j", (request) => expect(picked(request)).toEqual([]));
  it.each(["Convert these geo coordinates to an address", "convert this pdf to word", "convert 10 miles to km", "build a python scraper for a website", "Make a script that logs in to the website"])("offers nothing for %j", (request) =>
    expect(fitsFor(request).offer).toEqual([]));
  it.each([
    ["build me a website for my bakery", "site"], ["I need a new website for my dental clinic", "site"], ["what pages does my website need", "site"],
    ["improve the SEO of my home page", "search"], ["make my shop rank higher on Google", "search"], ["add JSON-LD and a sitemap", "search"], ["how do I get cited by ChatGPT", "search"],
    ["write a blog post about sourdough", "blog"], ["draft an article on remote work", "blog"], ["grade my blog post", "blog"], ["write a short weekly newsletter", "blog"],
  ])("for %j", (request, id) => expect(picked(request)).toContain(id));
});

describe("the guide is the whole of Tact and nothing else", () => {
  it("covers every registered tool, so a new tool cannot ship without a need it answers", () => {
    const covered = new Set(CAPABILITIES.flatMap((entry) => entry.tools));
    expect([...REGISTERED].filter((tool) => !covered.has(tool))).toEqual([]);
  });

  it("names no tool that is not registered", () => {
    expect(CAPABILITIES.flatMap((entry) => entry.tools).filter((tool) => !REGISTERED.has(tool))).toEqual([]);
    expect(new Set(CAPABILITIES.map((entry) => entry.id)).size).toBe(CAPABILITIES.length);
  });

  it("is written plainly: no dashes, no hype, every line a sentence", () => {
    const text = [...CAPABILITIES.flatMap((entry) => [entry.need, entry.how, entry.offer]), ...CONTEXT_RULES, ...PROACTIVE_RULES].join("\n");
    expect(text).not.toMatch(/[\u2013\u2014]/);
    expect(text).not.toMatch(/\b(?:seamless|revolutionary|next-gen|cutting-edge|game-changing|world-class|best-in-class|supercharge|effortless)\b/i);
    for (const entry of CAPABILITIES) {
      expect(entry.how.length, entry.id).toBeGreaterThan(60);
      expect(entry.how.length, entry.id).toBeLessThan(420);
      expect(entry.offer, entry.id).toMatch(/^I can .+\.$/);
    }
  });
});

describe("a request is matched to the needs it names", () => {
  it("finds the need from the words the user used", () => {
    expect(ids("what did I ask you for that is still not done?")[0]).toBe("asks");
    expect(ids("you forgot the thing I told you yesterday")[0]).toBe("asks");
    expect(ids("my context window is almost full, save where we are so a new session can carry on")[0]).toBe("context");
    expect(ids("build a landing page for my bakery")[0]).toBe("page");
    expect(ids("who calls the billing module in this repo")[0]).toBe("code");
    expect(ids("make a logo for my cafe")[0]).toBe("brand");
    expect(ids("audit my landing page, it is not converting")).toEqual(expect.arrayContaining(["grade", "page"]));
    expect(ids("from now on never use blue buttons, remember that")[0]).toBe("memory");
    expect(ids("Tact, check in")[0]).toBe("check-in");
    expect(ids("/mission ship the importer and do not stop until it is done")[0]).toBe("mission");
  });

  it("returns nothing when no need is named, and never more than the limit", () => {
    expect(ids("hello there")).toEqual([]);
    expect(ids("fix the typo in the footer")).toEqual([]);
    expect(ids("redesign my website: new fonts, a logo, audit the landing page and map the repo", 2)).toHaveLength(2);
  });

  it("stays fast on a very long message and reads only its start", () => {
    const long = `${"word ".repeat(80_000)} make a logo`;
    const began = performance.now();
    expect(ids(long)).toEqual([]);
    expect(performance.now() - began).toBeLessThan(200);
  });

  it("leaves out a need whose tools are not on this server", () => {
    const without = new Set([...REGISTERED].filter((tool) => tool !== "design_logo" && tool !== "make_creatives"));
    expect(capabilitiesFor("make a logo for my cafe", without).map((entry) => entry.id)).not.toContain("brand");
    const some = new Set([...REGISTERED].filter((tool) => tool !== "make_creatives"));
    expect(capabilitiesFor("make a logo for my cafe", some)[0].tools).toEqual(["design_logo"]);
  });
});

describe("tact_guide", () => {
  it("returns the whole map, the loop and the two sets of rules", () => {
    const guide = tactGuide({}, REGISTERED);
    expect(guide.tact).toMatch(/Tact/);
    expect(guide.loop).toHaveLength(3);
    expect(Object.keys(guide.map)).toHaveLength(CAPABILITIES.length);
    expect(guide.for_this).toBeUndefined();
    expect(guide.do_without_being_asked.join(" ")).toMatch(/Never go quiet/);
    expect(guide.keep_context_small.join(" ")).toMatch(/load_checkpoint, then open_asks/);
    expect(guide.next).toMatch(/Call start/);
    expect(JSON.stringify(guide).length).toBeLessThan(6000);
  });

  it("answers a need with the tools and the order to call them in", () => {
    const guide = tactGuide({ about: "I need a logo for my cafe" }, REGISTERED);
    expect(guide.for_this?.[0]).toMatchObject({ tools: ["design_logo", "make_creatives"] });
    expect(guide.next).toMatch(/call design_logo first/);
    expect(tactGuide({ about: "fix the typo in the footer" }, REGISTERED).next).toMatch(/No tool matched those words/);
  });
});

describe("the server instructions fit where clients cut them", () => {
  it("keeps both variants under the cut, so nothing an agent must know is lost", () => {
    // Claude Code keeps about 4,096 characters of a server's instructions and drops the rest without saying so.
    expect(INSTRUCTIONS.length).toBeLessThanOrEqual(INSTRUCTION_LIMITS.cut);
    expect(LEAN_INSTRUCTIONS.length).toBeLessThanOrEqual(INSTRUCTION_LIMITS.cut);
    expect(`${INSTRUCTIONS}\n${LEAN_INSTRUCTIONS}`).not.toMatch(/[\u2013\u2014]/);
  });

  it("puts the loop and every never rule before the older, shorter cut", () => {
    const rules = [...INSTRUCTIONS.matchAll(/^- Never .+$/gm)];
    expect(rules.length).toBeGreaterThanOrEqual(5);
    for (const rule of rules) expect((rule.index ?? 0) + rule[0].length, rule[0]).toBeLessThan(INSTRUCTION_LIMITS.oldCut);
    for (const needed of ["1. start:", "3. finish:", "Never skip it, even when the work failed", "Never invent testimonials, numbers, logos or proof", "without the user's exact yes"]) {
      expect(INSTRUCTIONS.indexOf(needed), needed).toBeGreaterThan(-1);
      expect(INSTRUCTIONS.indexOf(needed), needed).toBeLessThan(INSTRUCTION_LIMITS.oldCut);
    }
  });

  it("tells an agent what to do without being asked, and that voice goes in as said", () => {
    for (const duty of ["work the ones still open from before", "end each reply with it until they do it or say stop", "call start before you answer", 'read "use tagged" as "use Tact"', "load_checkpoint, then open_asks", "origin voice for speech", "tact_guide"]) {
      expect(INSTRUCTIONS, duty).toContain(duty);
    }
    // The old gate told agents to keep dictation away from Tact. It is gone.
    expect(INSTRUCTIONS).not.toMatch(/never send raw dictation/i);
    expect(INSTRUCTIONS).toContain('status "limited"');
  });

  it("names only tools that exist, and each tool of the map once", () => {
    const lines = capabilityMap(REGISTERED);
    const named = lines.flatMap((line) => line.replace(/^- [^:]+: /, "").split(", "));
    expect(named.filter((tool) => !REGISTERED.has(tool))).toEqual([]);
    expect(new Set(named).size).toBe(named.length);
    // Every labelled need is on the map until its tools are named elsewhere.
    expect(capabilityMap(REGISTERED, ["tact_guide"]).join("\n")).not.toContain("tact_guide");
    // The words the instructions use as tool names are all registered tools.
    const words = new Set(INSTRUCTIONS.match(/\b[a-z]+(?:_[a-z]+)+\b/g) ?? []);
    const notTools = new Set(["response_checks", "done_when", "check_in", "mcp_route", "usage_limit_exceeded"]);
    expect([...words].filter((word) => !REGISTERED.has(word) && !notTools.has(word))).toEqual([]);
  });
});

describe("start names the Tact tools a request calls for", () => {
  it("matches on the user's words and offers nothing on a guess", () => {
    expect(GUIDE_TOOLS).toEqual(REGISTERED);
    expect(fitsFor("who calls the billing module in this repo")).toEqual({ tools: ["map_code"], offer: [expect.stringMatching(/^I can map the codebase/)] });
    expect(fitsFor("fix the double charge on the checkout page")).toEqual({ tools: [], offer: [] });
    expect(fitsFor("what is 2 + 2")).toEqual({ tools: [], offer: [] });
    // A need the reply already acts on is not offered again, and the loop tools are never listed.
    expect(fitsFor("lock in and do not stop until it is done", ["mission"]).offer).toEqual([]);
    const two = fitsFor("make a logo for my cafe, audit my landing page and migrate the users table in production");
    expect(two.offer).toHaveLength(2);
    expect(two.tools).not.toContain("start");
  });

  it("puts them in the start reply for a job and leaves a quick answer as it was", async () => {
    const { call } = await connect();
    const job = await call("start", { request: "Find out who calls the billing module in this repo and write the list into docs/billing-callers.md" });
    expect(job.status).toBe("ready");
    expect(job.use.tact).toContain("map_code");
    expect(job.use.offer).toEqual([expect.stringMatching(/^I can map the codebase/)]);

    const quick = await call("start", { request: "what is the capital of France?" });
    expect(quick.use.tact).toEqual([]);
    expect(quick.use.offer).toBeUndefined();

    const mission = await call("start", { request: "/mission migrate the users table in production to the new schema" });
    expect(mission.plan.mission).toBeTruthy();
    expect((mission.use.offer ?? []).join(" ")).not.toMatch(/as a mission/);
    expect(mission.use.tact).toContain("review_plan");
  });
});

describe("tact_guide over MCP", () => {
  it("is listed, read only, and returns the map with the tools that fit", async () => {
    const { client, call } = await connect();
    const listed = (await client.listTools()).tools.find((tool) => tool.name === "tact_guide");
    expect(listed?.annotations?.readOnlyHint).toBe(true);
    expect(listed?.description).toMatch(/Free\.$/);

    const whole = await call("tact_guide");
    expect(Object.values(whole.map as Record<string, string>).join(", ").split(", ").filter((tool) => !REGISTERED.has(tool))).toEqual([]);
    expect(whole.do_without_being_asked.length).toBeGreaterThanOrEqual(5);
    expect(whole.keep_context_small.length).toBeGreaterThanOrEqual(5);
    expect(whole.for_this).toBeUndefined();

    const fitted = await call("tact_guide", { about: "my context window is almost full and a new session has to carry on" });
    expect(fitted.for_this[0].tools).toContain("load_checkpoint");
    expect(fitted.next).toMatch(/context_budget/);
    // The whole reply stays small: it is a map, not a manual.
    expect(JSON.stringify(whole).length).toBeLessThan(9000);
  });

  it("is reached through use on the lean endpoint, under its own need", async () => {
    const { client, call } = await connect(true);
    expect((await client.listTools()).tools.map((tool) => tool.name)).not.toContain("tact_guide");
    const reply = await call("use", { tool: "tact_guide", input: { about: "make a logo for my cafe" } });
    expect(JSON.stringify(reply)).toContain("design_logo");
  });
});

describe("a mission that stops for the user", () => {
  it("says so in that reply and in the next start, until the step moves on", async () => {
    const { client, call } = await connect();
    const opened = await call("start", { request: "/mission add csv export to the orders page", project: "shop" });
    const token = opened.plan?.mission ?? opened.mission;
    expect(token).toBeTruthy();
    const blocked = await call("next_step", { mission: token, outcome: "blocked", note: "The user must approve the new database table before I can go on" });
    expect(blocked.status).toBe("needs_user");
    expect(blocked.remind.say).toMatch(/approve the new database table/);
    expect((await call("start", { request: "Fix the broken search box", project: "shop" })).remind.say).toMatch(/approve the new database table/);
    await call("next_step", { mission: blocked.mission, outcome: "done", note: "The user approved it", evidence: { proof: "npm test: 12 passed" } });
    expect((await call("start", { request: "Add a size filter to the shop page", project: "shop" })).remind).toBeUndefined();
    await client.close();
  });
});

describe("the guide finds the tool from a plain description", () => {
  const first = (about: string) => tactGuide({ about }, REGISTERED).for_this?.[0]?.tools ?? [];
  it.each([
    ["keep my context small on a long job", "context_budget"],
    ["This chat is getting really long, should we begin a fresh one", "context_budget"],
    ["Here's a 90 page PDF, tell me what matters", "digest_text"],
    ["Did you get to everything I mentioned yesterday", "open_asks"],
    ["I can't deploy because the user hasn't given me the API key yet", "waiting_on_user"],
    ["You keep making the same mistake every new conversation", "remember"],
    ["Work on this all night and don't quit in the middle", "start_mission"],
    ["The user says my drafts sound too much like a chatbot", "match_writing_style"],
    ["Which of these mattresses is worth the money", "compare_products"],
    ["What breaks if I change this function", "map_code"],
    ["I'm about to say it's fixed but I haven't really shown that", "double_check"],
    ["Where did you get that number, show me the link", "check_sources"],
    ["How do I get my first hundred customers this quarter", "marketing_plan"],
    ["Is there a known good recipe for doing database migrations", "find_skills"],
  ])("%s", (about, tool) => expect(first(about)).toContain(tool));

  it.each(["chicken curry recipe for 4", "what time is the football game on tonight", "which page of my passport has the number on it", "how many cups in a litre"])("nothing for %j", (about) => expect(first(about)).toEqual([]));

  it("says so when the match is a guess, and points at the map", () => {
    expect(tactGuide({ about: "This chat is getting really long, should we begin a fresh one" }, REGISTERED).next).toMatch(/closest match.*pick the need from map/);
    expect(tactGuide({ about: "summarize this transcript" }, REGISTERED).next).toMatch(/^Use for_this: call digest_text/);
  });

  it("leaves what start offers alone: a plain description still offers nothing on a guess", () => {
    expect(fitsFor("What breaks if I change this function")).toEqual({ tools: [], offer: [] });
  });

  it("has words for every need an agent can look up", () => {
    const without = CAPABILITIES.filter((entry) => !LOOKUP[entry.id]).map((entry) => entry.id);
    expect(without).toEqual(["loop", "guide", "hooks"]);
  });

  it("answers fast on the longest text it accepts", () => {
    for (const part of ["what breaks ", "make the ", "is my page ", "before i ", "a b c "]) {
      const began = performance.now();
      tactGuide({ about: part.repeat(60).slice(0, 600) }, REGISTERED);
      expect(performance.now() - began).toBeLessThan(250);
    }
  });
});
