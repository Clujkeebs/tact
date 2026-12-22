import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { capabilitiesForGoal } from "../src/lib/agent/capabilities";
import { classifyGoal } from "../src/lib/agent/mission";
import { CORE_SKILLS, DEFAULT_PAGE_SKILL, SERVICE_SKILLS } from "../src/lib/agent/run";
import { getSkill } from "../src/lib/agent/skills";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { resetRateLimits } from "../src/lib/ratelimit";
import { LocalStore } from "../src/lib/store/local";

/**
 * One week of one free-plan user, through the real MCP server: setup, five
 * memories, ten requests started and finished with mixed outcomes, then one
 * more start. What these tests pin is what the agent receives: the kind and
 * size of each task, which of its own tools and skills it is sent to, what it
 * is asked, how long the response is, and what the week taught.
 */

const NOW = new Date("2026-12-10T09:00:00.000Z");
/** En dashes and em dashes: never in a string an agent or a user reads. */
const DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`);
const SIZE_BUDGET = { quick: 6000, job: 10_000 };

const SETUP = {
  client: "claude-code",
  mcp_servers: [
    { name: "github", description: "Repos, issues and pull requests", tools: ["create_pull_request", "get_pull_request", "list_issues", "search_code", "get_file_contents"] },
    { name: "postgres-prod", description: "Read-only access to the production Postgres database", tools: ["query", "list_tables", "describe_table"] },
    { name: "playwright", description: "Drive a real browser", tools: ["browser_navigate", "browser_click", "browser_snapshot", "browser_take_screenshot"] },
    { name: "stripe", description: "Stripe API: customers, products, prices, payment links", tools: ["create_customer", "create_product", "create_price", "create_payment_link"] },
    { name: "vercel", description: "Deployments, logs and projects on Vercel", tools: ["list_deployments", "get_deployment", "get_deployment_build_logs", "deploy_to_vercel"] },
    { name: "figma", description: "Read design files and components", tools: ["get_design_context", "get_screenshot", "get_metadata"] },
    { name: "context7", description: "Up-to-date library documentation", tools: ["resolve-library-id", "get-library-docs"] },
    { name: "sentry", description: "Errors and issues from production", tools: ["search_issues", "get_issue_details", "search_events"] },
    { name: "slack", description: "Read and send Slack messages", tools: ["slack_send_message", "slack_read_channel"] },
  ],
  skills: [
    { name: "frontend-design", description: "Guidance for distinctive, intentional visual design when building new UI or reshaping an existing one" },
    { name: "systematic-debugging", description: "Use when encountering any bug, test failure, or unexpected behavior, before proposing fixes" },
    { name: "test-driven-development", description: "Use when implementing any feature or bugfix, before writing implementation code" },
    { name: "code-review", description: "Review a pull request or the current diff for correctness bugs" },
    { name: "writing-plans", description: "Use when you have a spec or requirements for a multi-step task, before touching code" },
    { name: "verification-before-completion", description: "Use when about to claim work is complete, fixed, or passing, before committing or creating PRs" },
    { name: "brainstorming", description: "You MUST use this before any creative work: creating features, building components, adding functionality" },
    { name: "using-git-worktrees", description: "Use when starting feature work that needs isolation from the current workspace" },
    { name: "pdf", description: "Use this skill whenever the user wants to do anything with PDF files" },
    { name: "xlsx", description: "Use this skill any time a spreadsheet file is the primary input or output" },
    { name: "stripe-best-practices", description: "Guides Stripe integration decisions: API selection, Checkout, subscriptions, webhooks" },
    { name: "deploy-checklist", description: "Pre-deployment verification checklist before shipping a release" },
  ],
  plugins: [
    { name: "superpowers", description: "Core skills library: TDD, debugging, collaboration patterns" },
    { name: "commit-commands", description: "Commit, push and open a pull request" },
    { name: "pr-review-toolkit", description: "Comprehensive pull request review using specialised agents" },
  ],
  connectors: [
    { name: "Gmail", description: "Read and send email" },
    { name: "Google Drive", description: "Search and read files in Google Drive" },
    { name: "Notion", description: "Docs, notes and wikis" },
    { name: "Linear", description: "Issues and projects" },
  ],
};

const MEMORIES = [
  { kind: "rule", text: "Never use em dashes in copy or comments" },
  { kind: "rule", text: "Run npm run typecheck and npm test before saying anything is done" },
  { kind: "permission", text: "You may commit to a feature branch without asking. Ask before pushing to main or deploying to production" },
  { kind: "stack", text: "Next.js 16 app router, TypeScript, Postgres through Drizzle, hosted on Vercel, payments with Stripe" },
  { kind: "preference", text: "Prefers small pull requests with one change each" },
];

const COOKIE_CAUSE = "The session cookie is set without the Secure flag behind the Vercel proxy";
const COOKIE_FIX = "Set the cookie with secure true and sameSite lax and read the x-forwarded-proto header";
const CORRECTION = "Keep the pricing cards on one row on desktop, never stacked";

/** The ten requests of the week and how each one ended. The cookie problem is reported twice; run 2 carries a correction. */
const WEEK: { request: string; kind: string; size: "quick" | "job"; finish: Record<string, unknown> }[] = [
  {
    request: "fix the login bug",
    kind: "bugfix",
    size: "quick",
    finish: {
      outcome: "done",
      summary: "Login works again: the session cookie is now set with the Secure flag",
      problems: [{ what: "Login redirects back to the sign-in page after a correct password", cause: COOKIE_CAUSE, fix: COOKIE_FIX }],
      skills_used: ["debug.reproduce"],
      tools_used: ["systematic-debugging", "sentry"],
      evidence: { tests: "passed", proof: "npm test -- auth: 14 passed, 0 failed" },
    },
  },
  {
    request: "make the pricing page look better",
    kind: "improve",
    size: "quick",
    finish: {
      outcome: "done",
      summary: "Pricing page reworked: clearer tiers, one primary button, contrast fixed",
      user_feedback: [CORRECTION],
      tools_used: ["playwright", "frontend-design"],
      evidence: { grade: "B", verdict: "improved" },
    },
  },
  {
    request: "add stripe checkout",
    kind: "feature",
    size: "job",
    finish: {
      outcome: "partial",
      summary: "Checkout session is created, but the return from Stripe loses the session",
      problems: [{ what: "Login redirects back to the sign-in page after a correct password, on return from Stripe checkout", cause: COOKIE_CAUSE, fix: COOKIE_FIX }],
      tools_used: ["stripe", "stripe-best-practices", "context7"],
      evidence: { tests: "failed" },
    },
  },
  {
    request: "why is the build failing",
    kind: "bugfix",
    size: "quick",
    finish: {
      outcome: "done",
      summary: "Build passes: a server-only import had leaked into a client component",
      tools_used: ["vercel", "systematic-debugging"],
      evidence: { tests: "passed", proof: "npm run build: exit code 0" },
    },
  },
  {
    request: "write tests for the cart",
    kind: "test",
    size: "quick",
    finish: {
      outcome: "done",
      summary: "Added 9 cart tests: totals, empty cart, quantity limits and coupon rounding",
      worked: ["Listed the cases before writing any test", "Broke each behaviour once to see its test fail"],
      tools_used: ["test-driven-development"],
      evidence: { tests: "passed", proof: "npm test -- cart: 9 passed, 0 failed" },
    },
  },
  {
    request: "deploy this",
    kind: "ops",
    size: "quick",
    finish: {
      outcome: "failed",
      summary: "Deploy stopped: the production build needs DATABASE_URL, which is not set on Vercel",
      problems: [{ what: "Production deploy fails at build", cause: "DATABASE_URL is missing from the Vercel production environment" }],
      tools_used: ["vercel"],
    },
  },
  {
    request: "clean up this file",
    kind: "refactor",
    size: "quick",
    finish: { outcome: "done", summary: "Split the cart module into three files with no behaviour change", evidence: { tests: "passed", proof: "npm test: 212 passed, 0 failed" } },
  },
  {
    request: "review my PR",
    kind: "review",
    size: "quick",
    finish: { outcome: "done", summary: "Reviewed the PR: 2 blockers and 3 nits", tools_used: ["github", "code-review"], evidence: { proof: "npm test on the PR branch: 210 passed, 2 failed" } },
  },
  {
    request: "update the readme",
    kind: "docs",
    size: "quick",
    finish: { outcome: "done", summary: "README now matches the setup: env vars, the dev command and the test command", evidence: { proof: "Ran every command in the README from a clean clone: all exited 0" } },
  },
  {
    request: "build a landing page for my coffee app",
    kind: "build",
    size: "job",
    finish: { outcome: "abandoned", summary: "The user paused the landing page until the product name is decided" },
  },
];

interface Started {
  ok: boolean;
  run: string;
  status: string;
  understood: { kind: string; size: "quick" | "job"; goal: string };
  brief: string;
  drive?: string;
  guard?: string[];
  gather?: { ask: { need: string; why: string }[] };
  know: Partial<Record<"rules" | "permissions" | "traps" | "lessons" | "preferences" | "stack" | "brand" | "facts" | "design", string[]>> & { total?: number };
  use: {
    skills: { id: string; title: string; source: string; steps: string[]; check: string }[];
    more_skills: { id: string; title: string }[];
    your_skills: { name: string; why: string }[];
    yours: { name: string; type: string; for: string; why: string }[];
    tact: string[];
    missing: { capability: string }[];
  };
  plan: { steps: { n: number; do: string; check: string }[]; mission?: string; first?: { number: number; of: number; id: string; skills: { id: string; steps?: string[] }[] } };
  ask_first: string[];
  done_when: string[];
  watch_out?: string;
  record?: { runs: number; done: number; partial: number; failed: number };
  usage?: { plan: string; used: number; limit: number };
  next: string;
}

interface Finished {
  ok: boolean;
  recorded: boolean;
  outcome: string;
  verified: boolean;
  learned: { type: string; text: string }[];
  repeat_problems: { text: string; seen: number; suggest_rule: string }[];
  tools: { counted: string[] };
  skill_draft?: { title: string; steps: string[] };
  next: string;
}

const dirs: string[] = [];
const starts: { text: string; body: Started }[] = [];
const finishes: Finished[] = [];
let last: { text: string; body: Started };
let afterFailedDeploy: Started;
let toolNames: string[] = [];
let toolText = "";
let instructions = "";
let close = async () => {};

beforeAll(async () => {
  process.env.AUTH_SECRET = "agent-loop-test-secret-0123456789";
  process.env.API_KEY_PEPPER = "agent-loop-test-pepper-0123456789";
  delete process.env.ANTHROPIC_API_KEY;
  resetRateLimits();

  const dir = await mkdtemp(path.join(tmpdir(), "tact-loop-"));
  dirs.push(dir);
  const store = new LocalStore(dir);
  const user = await store.upsertUser({ email: "agent-loop@example.com" });
  const server = createTactMcpServer({ store, userId: user.id, apiKeyId: null, plan: "free", appUrl: "https://tact.dev", now: NOW });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "agent-loop-test", version: "1.0.0" });
  await client.connect(clientTransport);
  close = async () => {
    await client.close();
    await server.close();
  };

  const call = async <T>(name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({ name, arguments: args });
    const text = (result.content as { type: string; text?: string }[]).find((block) => block.type === "text")?.text ?? "";
    if (result.isError === true) throw new Error(`${name} failed: ${text}`);
    return { text, body: JSON.parse(text) as T };
  };

  instructions = client.getInstructions() ?? "";
  const listed = await client.listTools();
  toolNames = listed.tools.map((tool) => tool.name);
  toolText = listed.tools.slice(0, 4).map((tool) => `${tool.title} ${tool.description}`).join("\n");

  await call("setup", SETUP);
  for (const memory of MEMORIES) await call("remember", memory);

  for (const task of WEEK) {
    const started = await call<Started>("start", { request: task.request, client: "claude-code" });
    starts.push(started);
    finishes.push((await call<Finished>("finish", { run: started.body.run, ...task.finish })).body);
  }
  last = await call<Started>("start", { request: "fix the signup bug", client: "claude-code" });
  afterFailedDeploy = (await call<Started>("start", { request: "deploy this", client: "claude-code" })).body;
}, 60_000);

afterAll(async () => {
  await close();
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

const startOf = (request: string) => starts[WEEK.findIndex((task) => task.request === request)].body;
/** The skills picked for a run, in order: the first in full, the rest as titles loaded on demand. */
const ids = (run: Started) => [...run.use.skills, ...run.use.more_skills].slice(0, 3).map((skill) => skill.id);
const names = (list: { name: string }[]) => list.map((item) => item.name);

describe("a week with one agent", () => {
  it("puts the run loop first and says to finish a run that failed", () => {
    expect(toolNames.slice(0, 4)).toEqual(["start", "finish", "setup", "save_skill"]);
    expect(toolText).toContain("Call this first on the first message of a new chat and on every task");
    expect(toolText).toContain("also when it failed");
    expect(instructions).toContain("Never skip it, even when the work failed");
    expect(`${toolText}\n${instructions}`).not.toMatch(DASHES);
  });

  it("tells the kind and the size of every request", () => {
    for (const [index, task] of WEEK.entries()) {
      expect(starts[index].body.understood, task.request).toMatchObject({ kind: task.kind, size: task.size, goal: task.request });
      expect(starts[index].body.status).toBe("ready");
    }
  });

  it("keeps every response inside its size budget and free of dashes", () => {
    for (const { text, body } of [...starts, last]) {
      const instructions = JSON.stringify({ drive: body.drive, guard: body.guard, gather: body.gather, contract: (body as { contract?: unknown }).contract, tokens: (body as { tokens?: unknown }).tokens }).length;
      expect(text.length, body.understood.goal).toBeLessThanOrEqual(SIZE_BUDGET[body.understood.size] + instructions);
      expect(text, body.understood.goal).not.toMatch(DASHES);
    }
  });

  it("gives the user's rules and permissions on every run, whatever the task", () => {
    for (const { body } of [...starts, last]) {
      expect(body.know.rules, body.understood.goal).toHaveLength(2);
      expect(body.know.permissions, body.understood.goal).toHaveLength(1);
      expect(body.brief).toContain("2 rules from the user apply");
      expect(body.brief).toContain("read know.permissions");
    }
  });

  it("gives the same skills for the same kind of work, with the subject's skill in front", () => {
    expect(ids(startOf("fix the login bug"))).toEqual(["debug.reproduce", "debug.cause-first", "test.regression-first"]);
    expect(ids(last.body)).toEqual(["debug.reproduce", "debug.cause-first", "test.regression-first"]);
    expect(ids(startOf("write tests for the cart"))).toEqual(["test.behaviour", "test.boundaries", "test.isolate"]);
    expect(ids(startOf("clean up this file"))).toEqual(["code.refactor-safely", "test.characterize", "review.self"]);
    expect(ids(startOf("review my PR"))).toEqual(["review.read-intent", "review.correctness", "review.findings"]);
    // A skill about the subject leads; the kind's own skills follow it.
    expect(ids(startOf("update the readme"))[0]).toBe("docs.readme");
    expect(ids(startOf("why is the build failing"))).toContain("ops.ci-failure");
    expect(ids(startOf("add stripe checkout"))[0]).toBe(SERVICE_SKILLS.payments);
    expect(ids(startOf("make the pricing page look better"))).toContain("conversion.audit-loop");
    expect(ids(startOf("build a landing page for my coffee app"))[0]).toBe(DEFAULT_PAGE_SKILL);
  });

  it("keeps layout patterns to page building and coding skills to coding", () => {
    for (const { body } of [...starts, last]) {
      const listed = [...body.use.skills, ...body.use.more_skills].map((skill) => skill.id);
      expect(listed.some((id) => id.startsWith("section.")), body.understood.goal).toBe(false);
      if (body.understood.kind !== "build" && body.understood.kind !== "improve") {
        expect(listed.some((id) => id.startsWith("page.")), body.understood.goal).toBe(false);
      }
    }
    const page = startOf("build a landing page for my coffee app");
    expect([...page.use.skills, ...page.use.more_skills].filter((skill) => skill.id.startsWith("page."))).toHaveLength(1);
  });

  it("has every skill it relies on in the library", () => {
    for (const id of [...Object.values(CORE_SKILLS).flat(), ...Object.values(SERVICE_SKILLS), DEFAULT_PAGE_SKILL]) {
      expect(getSkill(id), id).not.toBeNull();
    }
  });

  it("routes each task to the agent's own skills", () => {
    expect(names(startOf("fix the login bug").use.your_skills)).toEqual(["systematic-debugging"]);
    expect(names(startOf("make the pricing page look better").use.your_skills)).toEqual(["frontend-design"]);
    expect(names(startOf("add stripe checkout").use.your_skills)).toEqual(["stripe-best-practices"]);
    expect(names(startOf("write tests for the cart").use.your_skills)).toEqual(["test-driven-development"]);
    expect(names(startOf("deploy this").use.your_skills)).toEqual(["deploy-checklist"]);
    expect(names(startOf("review my PR").use.your_skills)).toEqual(["code-review"]);
    expect(names(startOf("clean up this file").use.your_skills)).toEqual([]);
    // A skill about PDFs or spreadsheets never fits this week's work.
    for (const { body } of starts) {
      expect(names(body.use.your_skills)).not.toContain("pdf");
      expect(names(body.use.your_skills)).not.toContain("xlsx");
    }
  });

  it("routes each task to the agent's own servers, and says why", () => {
    expect(startOf("add stripe checkout").use.yours).toEqual([{ name: "stripe", type: "mcp_server", for: "Payments", why: "the request mentions stripe" }]);
    expect(names(startOf("deploy this").use.yours)).toEqual(["vercel"]);
    expect(names(startOf("review my PR").use.yours)).toEqual(["github"]);
    expect(names(startOf("why is the build failing").use.yours)).toEqual(["vercel"]);
    expect(names(startOf("fix the login bug").use.yours)).toEqual(["sentry"]);
    expect(names(startOf("make the pricing page look better").use.yours)).toEqual(["playwright"]);
    expect(names(startOf("clean up this file").use.yours)).toEqual([]);
    // Nothing this week needs something the agent does not have.
    for (const { body } of starts) expect(body.use.missing, body.understood.goal).toEqual([]);
    for (const { body } of starts) for (const item of body.use.yours) expect(item.why.length, item.name).toBeGreaterThan(10);
  });

  it("asks the user only what it cannot know", () => {
    for (const task of WEEK.slice(0, 9)) expect(startOf(task.request).ask_first, task.request).toEqual([]);
    const page = startOf("build a landing page for my coffee app");
    expect(page.ask_first).toEqual(["What is the product called, and who is it for?"]);
    expect(page.next.startsWith("Ask the user what ask_first lists")).toBe(true);
  });

  it("gives a quick task three steps whose checks are not the definition of done", () => {
    const run = startOf("fix the login bug");
    expect(run.plan.steps).toHaveLength(3);
    expect(run.plan.mission).toBeUndefined();
    expect(run.done_when).not.toContain(run.plan.steps[0].check);
    expect(run.plan.steps[2].do).toContain("finish");
    expect(run.brief).toContain("First: reproduce the bug before changing any code.");
  });

  it("starts a job at its first real step and prints no skill twice", () => {
    const feature = startOf("add stripe checkout");
    expect(feature.plan.mission).toBeTruthy();
    expect(feature.plan.first).toMatchObject({ number: 1, id: "context" });
    expect(feature.plan.steps).toHaveLength(feature.plan.first!.of);

    const page = startOf("build a landing page for my coffee app");
    expect(page.plan.first).toMatchObject({ number: 2, id: "brief" });
    expect(page.plan.steps[0].check).toBe("Done by start: they are listed under use.");

    for (const run of [feature, page]) {
      const inFull = new Set(ids(run));
      for (const skill of run.plan.first!.skills) if (inFull.has(skill.id)) expect(skill.steps, skill.id).toBeUndefined();
      expect(run.brief).toContain("Start with plan.first and call next_step after each step.");
    }
  });

  it("words what to tell the user by how the run ended", () => {
    expect(finishes.every((finish) => finish.recorded)).toBe(true);
    expect(finishes[0].next).toBe("Tell the user what changed and what you verified. If they correct it in this chat, fix it and call finish again with the same run and user_feedback: no new start.");
    expect(finishes[2]).toMatchObject({ outcome: "partial", verified: false });
    expect(finishes[2].next).toContain("Tell the user what is done, what is left and what stopped you.");
    expect(finishes[5].next).toBe("Tell the user what stopped the work and what you tried. Do not call it done.");
    expect(finishes[9].next).toContain("Nothing more to do for this run.");
    expect(finishes[4].skill_draft?.steps).toHaveLength(2);
    expect(finishes[4].next).toContain("call save_skill with skill_draft");
  });

  it("learns the problem that came back, and offers it as a rule", () => {
    expect(finishes[0].learned.map((entry) => entry.type)).toEqual(["lesson"]);
    expect(finishes[2].repeat_problems).toHaveLength(1);
    expect(finishes[2].repeat_problems[0].seen).toBe(2);
    expect(finishes[2].repeat_problems[0].suggest_rule).toContain("always set the cookie with secure true");
    expect(finishes[2].next).toContain("ask the user whether to make it a rule");
  });

  it("begins the next task with what the week taught", () => {
    const run = last.body;
    expect(run.understood).toMatchObject({ kind: "bugfix", size: "quick" });
    // The problem that came back twice is a known trap, with its fix, before the work begins.
    expect(run.know.traps).toHaveLength(1);
    expect(run.know.traps![0]).toContain(COOKIE_FIX);
    expect(run.know.traps![0]).toContain("seen 2 times");
    expect(run.brief).toContain("1 known trap from earlier runs: read know.traps before you start.");
    // What the user corrected is a preference from then on.
    expect(run.know.preferences).toContain(CORRECTION);
    // The skill and the server that held up on this kind of work are named with their record.
    expect(run.use.your_skills[0]).toEqual({ name: "systematic-debugging", why: "fits debugging; used on 2 verified runs of this kind" });
    expect(run.use.yours).toEqual([
      {
        name: "sentry",
        type: "mcp_server",
        for: "Errors, logs and monitoring",
        why: "if the bug shows in production, the error and its stack trace are there; used on 1 verified run of this kind",
      },
    ]);
    expect(run.record).toEqual({ runs: 10, done: 7, partial: 1, failed: 1 });
    expect(run.usage).toMatchObject({ plan: "free", used: 11 });
    expect(run.ask_first).toEqual([]);
  });

  it("tells improving what exists from building something new", () => {
    expect(classifyGoal("make the pricing page look better")).toBe("improve");
    expect(classifyGoal("polish the hero")).toBe("improve");
    // Found by running Tact on itself: a gerund and "make it better" are changes to something that exists.
    // Nothing about a page or screen: it is work on the product's code, not a page audit.
    expect(classifyGoal("Ok now try running tact improving tact with tact")).toBe("feature");
    expect(classifyGoal("make tact better")).toBe("feature");
    expect(classifyGoal("improve the onboarding")).toBe("improve");
    expect(classifyGoal("improve my app")).toBe("improve");
    expect(classifyGoal("make the pricing page faster")).toBe("improve");
    expect(classifyGoal("make a better landing page")).toBe("build");
    expect(classifyGoal("I need marketing done")).toBe("marketing");
    expect(classifyGoal("I need marketing done for the launch")).toBe("marketing");
    expect(classifyGoal("launch it on product hunt")).toBe("launch");
    expect(classifyGoal("promote it on reddit and get users")).toBe("marketing");
    expect(classifyGoal("build a marketing landing page")).toBe("build");
    expect(classifyGoal("trade crypto for me")).toBe("goal");
    expect(classifyGoal("get 100 paying customers for my app")).toBe("goal");
    expect(classifyGoal("make my vibecoded app look like a real product")).toBe("redesign");
    expect(classifyGoal("fix the login bug in my vibecoded app")).toBe("bugfix");
    expect(classifyGoal("Make it so i can use tact in Claude duet and it will work perfectly there 24/7 optimizing everything")).toBe("feature");
    expect(classifyGoal("build a crypto trading dashboard page")).not.toBe("goal");
    // Words that ask for a new thing, a redesign or a logo still win.
    expect(classifyGoal("redesign the pricing page so it looks better")).toBe("redesign");
    expect(classifyGoal("make me a better looking landing page")).toBe("build");
    expect(classifyGoal("make a logo that looks good")).toBe("brand");
    expect(classifyGoal("clean up this file")).toBe("refactor");
  });

  it("names a tool that may help without ever calling it missing", () => {
    const bug = capabilitiesForGoal("fix the login bug", "bugfix");
    expect(bug.find((need) => need.id === "monitoring")).toMatchObject({ optional: true, why: "if the bug shows in production, the error and its stack trace are there" });
    // A failing test is found on the machine, not in production logs.
    expect(capabilitiesForGoal("fix the failing cart test", "bugfix").some((need) => need.id === "monitoring")).toBe(false);
    expect(capabilitiesForGoal("review my PR", "review")[0]).toMatchObject({ id: "code_host" });
    // A need the request states outright is not optional.
    expect(capabilitiesForGoal("add stripe checkout", "feature")[0]).toEqual({ id: "payments", label: "Payments", why: "the request mentions stripe" });
  });

  it("warns when the last run of the same kind did not finish", () => {
    expect(afterFailedDeploy.watch_out).toBe("The last ops run here failed: Deploy stopped: the production build needs DATABASE_URL, which is not set on Vercel");
    expect(afterFailedDeploy.brief).toContain("The last run of this kind here did not finish: read watch_out.");
    expect(last.body.watch_out).toBeUndefined();
  });
});
