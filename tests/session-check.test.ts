import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asksTool, readAsks, recordAsks } from "../src/lib/agent/asks";
import { finishRun, startRun } from "../src/lib/agent/run";
import { SESSION_LIMITS, clearSessions, noteStart, sessionCheck, type HookAnswer } from "../src/lib/agent/session";
import { activeMissions } from "../src/lib/agent/slash";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { LocalStore } from "../src/lib/store/local";

/**
 * session_check is what a client's hooks call: after start, before a turn ends, after a compaction.
 * The shapes of the calls below (what a hook can send, and what it reads back) were taken from runs
 * of Claude Code 2.1.355 against a logging MCP server: an absent value arrives as an empty string,
 * a subagent sends its id, a flag arrives as the string "true" or "false".
 */

const NOW = new Date("2026-12-22T15:00:00.000Z");
const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const options = (minutes = 0) => ({ appUrl: "https://tact.dev", now: at(minutes) });
const dirs: string[] = [];
async function fresh() {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-session-"));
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

const SESSION = "e0532842-f160-4aef-b1ca-54a6bfffc249";
const OTHER = "a7107e3a-2c42-4a85-8e51-117576674b5e";
const DICTATED =
  "Okay so, um, the checkout page is broken on mobile, like when you tap pay twice it charges twice. And the pricing page looks bad, make the headline bigger and add a comparison table. I want a dark mode toggle in the settings page. Add tests for the cart. Write a short launch post for it. Don't touch the database schema. Keep the brand colours.";
const POST = "Write a launch post for the new plan and put the draft in docs/launch-post.md";

type Block = { decision: "block"; reason: string };
const reason = (answer: HookAnswer) => (answer as Block).reason ?? "";
const note = (answer: HookAnswer) => (answer as { systemMessage?: string }).systemMessage ?? "";
const packet = (answer: HookAnswer) => (answer as { hookSpecificOutput?: { additionalContext: string } }).hookSpecificOutput?.additionalContext ?? "";

/** A started run with its session tied to it, the way the hooks do it. */
async function linked(store: LocalStore, request: string, session = SESSION, project = "shop", minutes = 0) {
  const run = await startRun(store, "u", "builder", { request, project }, options(minutes));
  await noteStart(store, "u", request, run.run_id, false, at(minutes));
  expect(await sessionCheck(store, "u", { event: "start", session, agent: "", request }, at(minutes))).toEqual({});
  return run;
}
const stop = (store: LocalStore, minutes: number, extra: Record<string, unknown> = {}, session = SESSION) =>
  sessionCheck(store, "u", { event: "stop", session, agent: "", already_continuing: "false", background: ",,,", ...extra }, at(minutes));

/** A run with open asks and no mission: a quick fix that the ledger was given two asks for. */
async function plain(store: LocalStore, asks = ["Rename the plans on the pricing page", "Add tests for the cart"]) {
  const run = await linked(store, "fix the typo in the footer");
  expect((await activeMissions(store, "u")).some((mission) => mission.run === run.run_id)).toBe(false);
  await recordAsks(store, "u", { project: "shop", run: run.run_id, asks }, NOW);
  return run;
}

describe("a session is tied to the run its own start opened", () => {
  it("lets every session through that never called start", async () => {
    const store = await fresh();
    await startRun(store, "u", "builder", { request: DICTATED, project: "shop" }, options());
    expect(await stop(store, 1)).toEqual({});
    expect(await sessionCheck(store, "u", { event: "compact", session: SESSION }, at(1))).toEqual({});
  });

  it("holds the session that opened the run, and no other session of the account", async () => {
    const store = await fresh();
    await linked(store, DICTATED);
    expect(reason(await stop(store, 1))).toMatch(/work still open/);
    expect(await stop(store, 1, {}, OTHER)).toEqual({});
  });

  it("matches the request whatever its spacing or case, and never keeps the request itself", async () => {
    const store = await fresh();
    const run = await startRun(store, "u", "builder", { request: POST, project: "shop" }, options());
    await noteStart(store, "u", POST, run.run_id, false, NOW);
    await sessionCheck(store, "u", { event: "start", session: SESSION, request: `  ${POST.toUpperCase().replace(/ /g, "  ")} ` }, at(1));
    expect(reason(await stop(store, 2))).toContain(POST);
    const saved = JSON.stringify((await store.cacheGet("session:v1:u"))?.output);
    expect(saved).not.toMatch(/launch post/i);
    expect(saved).toContain(run.run_id);
  });

  it("gives each of two sessions its own run, in whichever order their hooks arrive", async () => {
    const store = await fresh();
    const first = await startRun(store, "u", "builder", { request: POST, project: "shop" }, options());
    await noteStart(store, "u", POST, first.run_id, false, NOW);
    const second = await startRun(store, "u", "builder", { request: DICTATED, project: "blog" }, options());
    await noteStart(store, "u", DICTATED, second.run_id, false, NOW);
    // The hook of the first session arrives after the second run was opened.
    await sessionCheck(store, "u", { event: "start", session: SESSION, request: POST }, at(0));
    await sessionCheck(store, "u", { event: "start", session: OTHER, request: DICTATED }, at(0));
    expect(reason(await stop(store, 1))).toContain("launch post");
    expect(reason(await stop(store, 1))).not.toContain("dark mode");
    expect(reason(await stop(store, 1, {}, OTHER))).toContain("dark mode");
  });

  it("falls back to the run opened seconds ago when the hook could not send the request, and to nothing after that", async () => {
    const store = await fresh();
    const run = await startRun(store, "u", "builder", { request: POST, project: "shop" }, options());
    await noteStart(store, "u", POST, run.run_id, false, NOW);
    // A placeholder the client could not fill arrives as it was written.
    await sessionCheck(store, "u", { event: "start", session: OTHER, request: "${tool_input.request}" }, new Date(NOW.getTime() + 31_000));
    expect(await stop(store, 1, {}, OTHER)).toEqual({});
    await sessionCheck(store, "u", { event: "start", session: SESSION, request: "" }, new Date(NOW.getTime() + 2_000));
    expect(reason(await stop(store, 1))).toContain("launch post");
  });

  it("does not tie a session to a run opened long before", async () => {
    const store = await fresh();
    const run = await startRun(store, "u", "builder", { request: POST, project: "shop" }, options());
    await noteStart(store, "u", POST, run.run_id, false, NOW);
    await sessionCheck(store, "u", { event: "start", session: SESSION, request: POST }, at(SESSION_LIMITS.linkMinutes + 1));
    expect(await stop(store, SESSION_LIMITS.linkMinutes + 2)).toEqual({});
  });

  it("never ties or holds a subagent, and ignores a session id the hook could not fill in", async () => {
    const store = await fresh();
    const run = await startRun(store, "u", "builder", { request: DICTATED, project: "shop" }, options());
    await noteStart(store, "u", DICTATED, run.run_id, false, NOW);
    await sessionCheck(store, "u", { event: "start", session: SESSION, agent: "ac9d89c0575ef0506", request: DICTATED }, at(0));
    expect(await stop(store, 1)).toEqual({});
    await sessionCheck(store, "u", { event: "start", session: SESSION, agent: "", request: DICTATED }, at(0));
    expect(reason(await stop(store, 1))).toMatch(/work still open/);
    // A subagent of a held session ends its own turn freely.
    expect(await stop(store, 31, { agent: "ac9d89c0575ef0506" })).toEqual({});
    for (const session of ["${session_id}", "", "abc"]) expect(await sessionCheck(store, "u", { event: "stop", session }, at(31))).toEqual({});
  });
});

describe("a turn does not end with work open", () => {
  it("names the open asks in the user's words, with the way to close each and the way out", async () => {
    const store = await fresh();
    await plain(store);
    const held = await stop(store, 1);
    expect(Object.keys(held).sort()).toEqual(["decision", "reason"]);
    expect((held as Block).decision).toBe("block");
    const text = reason(held);
    expect(text).toMatch(/^This turn is ending with work still open\./);
    expect(text).toMatch(/1\) Rename the plans on the pricing page \[a[a-z0-9]+\]\n2\) Add tests for the cart \[a[a-z0-9]+\]/);
    expect(text).toContain("Close each through finish or open_asks with the check you ran and what it returned.");
    expect(text).toContain('one line that starts "Waiting on you:"');
    expect(text).toMatch(/If the user told you to stop, call finish with outcome abandoned\.$/);
    expect(text.length).toBeLessThanOrEqual(SESSION_LIMITS.reason);
    expect(text).not.toMatch(/[\u2013\u2014]/);
  });

  it("pushes once per turn: a second stop with nothing moved goes through", async () => {
    const store = await fresh();
    await plain(store);
    expect(reason(await stop(store, 1))).toMatch(/work still open/);
    expect(await stop(store, 2, { already_continuing: "true" })).toEqual({});
    expect(await stop(store, 2, { already_continuing: true })).toEqual({});
  });

  it("pushes again in the same turn once an ask has closed, with what is left", async () => {
    const store = await fresh();
    const run = await plain(store);
    expect(reason(await stop(store, 1))).toContain("1) Rename the plans");
    const first = (await readAsks(store, "u")).find((ask) => ask.run === run.run_id && ask.n === 1)!;
    await asksTool(store, "u", { updates: [{ id: first.id, state: "done", proof: "Opened /pricing: the plans read Plus and Team" }] }, at(2));
    const next = reason(await stop(store, 3, { already_continuing: "true" }));
    expect(next).toMatch(/^This turn is ending with work still open\./);
    expect(next).not.toContain("Rename the plans");
    expect(next).toContain("2) Add tests for the cart");
  });

  it("says so three turns running, then only now and again, and starts over when something moves", async () => {
    const store = await fresh();
    const run = await plain(store);
    expect(reason(await stop(store, 1))).toMatch(/^This turn is ending with work still open\./);
    expect(reason(await stop(store, 2))).toMatch(/^This turn is ending with the same work open as last time\./);
    expect(reason(await stop(store, 3))).toMatch(/same work open as last time/);
    expect(await stop(store, 4)).toEqual({});
    expect(await stop(store, 3 + SESSION_LIMITS.againMinutes - 1)).toEqual({});
    expect(reason(await stop(store, 3 + SESSION_LIMITS.againMinutes + 1))).toMatch(/same work open as last time/);
    const second = (await readAsks(store, "u")).find((ask) => ask.run === run.run_id && ask.n === 2)!;
    await asksTool(store, "u", { updates: [{ id: second.id, state: "done", proof: "npx vitest run cart: 9 passed, 0 failed" }] }, at(30));
    expect(reason(await stop(store, 31))).toMatch(/^This turn is ending with work still open\./);
  });

  it("stops pushing a run for good once it has been pushed sixty times", async () => {
    const store = await fresh();
    await plain(store);
    let blocks = 0;
    for (let turn = 0; turn < SESSION_LIMITS.budget + 8; turn += 1) {
      if (reason(await stop(store, 1 + turn * (SESSION_LIMITS.againMinutes + 1)))) blocks += 1;
    }
    expect(blocks).toBe(SESSION_LIMITS.budget);
  });

  it("holds a mission at its step, and a run that was only reported partial", async () => {
    const store = await fresh();
    const run = await linked(store, DICTATED);
    expect(run.plan.mission).toBeTruthy();
    const text = reason(await stop(store, 1));
    expect(text).toMatch(/The mission is at step 1 of \d+ \("scope"\)/);
    expect(text).toContain("then call next_step with its evidence");
    expect(text).toContain("report it blocked through next_step");
    // Three asks are named beside a mission step, and the rest are counted.
    expect(text).toMatch(/3\) .*\nand 3 more: open_asks lists them\./);
    expect(text.length).toBeLessThanOrEqual(SESSION_LIMITS.reason);

    await finishRun(store, "u", "builder", { run: run.run, outcome: "partial", summary: "Fixed the double charge; the rest is not started", left: ["Pricing page", "Dark mode", "Cart tests", "Launch post"] }, options(5));
    expect(reason(await stop(store, 30))).toMatch(/^This run was reported partial and work is still open\./);
  });

  it("asks for finish when every ask is accounted for and the run was never closed", async () => {
    const store = await fresh();
    // A mission has steps left even when its one ask waits on the user.
    const run = await linked(store, "Build a launch page for the new plan and deploy it to staging");
    const mine = (await readAsks(store, "u")).filter((ask) => ask.run === run.run_id);
    await asksTool(store, "u", { updates: [{ id: mine[0].id, state: "waiting", proof: "Approve the launch post draft in docs/launch-post.md before it is posted" }] }, at(1));
    const text = reason(await stop(store, 2));
    expect(text).toMatch(/^This run has not been finished\./);
    expect(text).toContain("If the whole job is already done, call finish with the check you ran and what it returned.");
    expect(text).not.toContain("The user asked for");
  });
});

describe("a turn that may end, ends", () => {
  it("lets a session through that will be woken by its own background work, and not for a background shell", async () => {
    const store = await fresh();
    await plain(store);
    for (const background of ["workflow,,,", "shell,subagent,,", "monitor", "shell,MCP task,,"]) expect(await stop(store, 1, { background })).toEqual({});
    expect(reason(await stop(store, 1, { background: "shell,,," }))).toMatch(/work still open/);
  });

  it("lets the first stop through when start told the agent to ask the user first", async () => {
    const store = await fresh();
    const run = await startRun(store, "u", "builder", { request: POST, project: "shop" }, options());
    await noteStart(store, "u", POST, run.run_id, true, NOW);
    await sessionCheck(store, "u", { event: "start", session: SESSION, request: POST }, at(0));
    expect(await stop(store, 1)).toEqual({});
    // The user answered and the next turn ended early: that one is held.
    expect(reason(await stop(store, 5))).toMatch(/work still open/);
  });

  it("lets a run through that was reported failed or abandoned", async () => {
    for (const outcome of ["failed", "abandoned"] as const) {
      const store = await fresh();
      const run = await linked(store, DICTATED);
      expect(reason(await stop(store, 1))).toBeTruthy();
      const closed = await finishRun(store, "u", "builder", { run: run.run, outcome, summary: outcome === "failed" ? "The repo would not build" : "The user dropped the job", problems: [{ what: "The build fails on a missing module", cause: "A dependency was removed", fix: "None yet", resolved: false }] }, options(2));
      expect(closed).toMatchObject({ recorded: true });
      expect(await stop(store, 30)).toEqual({});
      expect(await sessionCheck(store, "u", { event: "compact", session: SESSION }, at(30))).toEqual({});
    }
  });

  it("lets work through that has gone cold", async () => {
    const store = await fresh();
    await plain(store);
    expect(await stop(store, SESSION_LIMITS.activeHours * 60 + 5)).toEqual({});
    expect(reason(await stop(store, SESSION_LIMITS.activeHours * 60 - 5))).toMatch(/work still open/);
  });

  it("never holds a quick question", async () => {
    const store = await fresh();
    await linked(store, "what is the capital of France?");
    expect(await stop(store, 1)).toEqual({});
    expect(await sessionCheck(store, "u", { event: "compact", session: SESSION }, at(1))).toEqual({});
  });

  it("answers {} to anything it does not know", async () => {
    const store = await fresh();
    await plain(store);
    expect(await sessionCheck(store, "u", {}, at(1))).toEqual({});
    expect(await sessionCheck(store, "u", { event: "SubagentStop", session: SESSION }, at(1))).toEqual({});
    expect(await sessionCheck(store, "u", { event: "stop" }, at(1))).toEqual({});
    expect(await clearSessions(store, "u")).toBe(1);
    expect(await stop(store, 1)).toEqual({});
  });
});

describe("what waits on the user is put in front of the user", () => {
  async function waiting(store: LocalStore) {
    const run = await linked(store, POST);
    const mine = (await readAsks(store, "u")).filter((ask) => ask.run === run.run_id);
    await finishRun(store, "u", "builder", {
      run: run.run, outcome: "done", summary: "The draft is written and waits for approval", evidence: { proof: "Opened docs/launch-post.md: 412 words, the three plan prices match /pricing" },
      asks: [{ id: mine[0].id, state: "waiting", proof: "Approve the launch post draft in docs/launch-post.md before it is posted" }],
    }, options(1));
    return run;
  }

  it("shows the request as the turn ends, without holding the turn", async () => {
    const store = await fresh();
    await waiting(store);
    const shown = await stop(store, 2);
    expect(Object.keys(shown)).toEqual(["systemMessage"]);
    expect(note(shown)).toBe("Tact: waiting on you. 1) Approve the launch post draft in docs/launch-post.md before it is posted Tell your agent when one is done, or to stop asking about it.");
    expect(note(shown).length).toBeLessThanOrEqual(SESSION_LIMITS.note);
  });

  it("keeps showing it three turns running, then now and again, until it is done or dropped", async () => {
    const store = await fresh();
    const run = await waiting(store);
    for (const minute of [2, 3, 4]) expect(note(await stop(store, minute))).toMatch(/^Tact: waiting on you\./);
    expect(await stop(store, 5)).toEqual({});
    expect(note(await stop(store, 4 + SESSION_LIMITS.againMinutes + 1))).toMatch(/Approve the launch post draft/);
    const mine = (await readAsks(store, "u")).filter((ask) => ask.run === run.run_id);
    await asksTool(store, "u", { updates: [{ id: mine[0].id, state: "dropped", proof: "The user said: stop asking, I will post it myself" }] }, at(40));
    expect(await stop(store, 41)).toEqual({});
  });

  it("includes what waits in the same project from an earlier run, and nothing from another project", async () => {
    const store = await fresh();
    await recordAsks(store, "u", { project: "shop", run: "older1", asks: ["Connect the Stripe account"] }, NOW);
    await recordAsks(store, "u", { project: "blog", run: "older2", asks: ["Pick the blog name"] }, NOW);
    const ledger = await readAsks(store, "u");
    await asksTool(store, "u", { updates: [
      { id: ledger.find((ask) => ask.run === "older1")!.id, state: "waiting", proof: "Sign in to Stripe and paste the publishable key" },
      { id: ledger.find((ask) => ask.run === "older2")!.id, state: "waiting", proof: "Choose between the two blog names" },
    ] }, NOW);
    await waiting(store);
    const shown = note(await stop(store, 2));
    expect(shown).toContain("1) Approve the launch post draft");
    expect(shown).toContain("2) Sign in to Stripe and paste the publishable key");
    expect(shown).not.toContain("blog name");
  });
});

describe("after a compaction the session gets back what it must not lose", () => {
  it("hands back the run value, the open asks and the mission token, and finish takes that run value", async () => {
    const store = await fresh();
    const run = await linked(store, DICTATED);
    const reload = await sessionCheck(store, "u", { event: "compact", session: SESSION, agent: "" }, at(3));
    expect(Object.keys(reload)).toEqual(["hookSpecificOutput"]);
    expect((reload as { hookSpecificOutput: { hookEventName: string } }).hookSpecificOutput.hookEventName).toBe("SessionStart");
    const text = packet(reload);
    expect(text).toMatch(/^Tact reload after a compaction/);
    expect(text).toContain("Project: shop.");
    expect(text).toContain("Open asks, in the user's words (6):");
    for (const ask of (await readAsks(store, "u")).filter((entry) => entry.run === run.run_id)) expect(text).toContain(`${ask.n}. ${ask.text} [${ask.id}]`);
    const mission = (await activeMissions(store, "u")).find((entry) => entry.run === run.run_id)!;
    expect(text).toContain(`Mission token for next_step: ${mission.token}`);
    expect(text).toMatch(/Mission: step 1 of \d+ \("scope"\) is up\./);
    expect(text.length).toBeLessThanOrEqual(SESSION_LIMITS.packet);
    expect(text).not.toMatch(/[\u2013\u2014]/);

    const value = text.match(/Run value for finish: (r1\.[\w-]+)/)![1];
    const closed = await finishRun(store, "u", "builder", { run: value, outcome: "partial", summary: "Fixed the double charge; the rest is open", left: ["Five asks"] }, options(4));
    expect(closed).toMatchObject({ recorded: true, run_id: run.run_id });
    // A partial run can still be finished: its value comes back with the asks that are open.
    const later = packet(await sessionCheck(store, "u", { event: "compact", session: SESSION }, at(5)));
    const again = later.match(/Run value for finish: (r1\.[\w-]+)/)![1];
    expect(await finishRun(store, "u", "builder", { run: again, outcome: "abandoned", summary: "The user dropped the rest" }, options(6))).toMatchObject({ recorded: true, run_id: run.run_id });
    expect(later).toContain("Open asks, in the user's words");
  });

  it("rebuilds the very value start returned when the goal is short enough to be logged whole", async () => {
    const store = await fresh();
    const run = await linked(store, POST);
    expect(packet(await sessionCheck(store, "u", { event: "compact", session: SESSION }, at(1)))).toContain(`Run value for finish: ${run.run}\n`);
  });

  it("lists what waits on the user, and says nothing once nothing is owed", async () => {
    const store = await fresh();
    const run = await linked(store, POST);
    const mine = (await readAsks(store, "u")).filter((ask) => ask.run === run.run_id);
    await asksTool(store, "u", { updates: [{ id: mine[0].id, state: "waiting", proof: "Approve the launch post draft in docs/launch-post.md before it is posted" }] }, at(1));
    expect(packet(await sessionCheck(store, "u", { event: "compact", session: SESSION }, at(2)))).toMatch(/Waiting on the user \(1\)\.[^\n]*\n- Write a launch post[^\n]*: Approve the launch post draft/);
    await asksTool(store, "u", { updates: [{ id: mine[0].id, state: "done", proof: "The user approved the draft: posted at 16:02, the post is live at /blog/new-plan" }] }, at(3));
    await finishRun(store, "u", "builder", { run: run.run, outcome: "done", summary: "The launch post is live", evidence: { proof: "Opened /blog/new-plan: the post renders with the three prices" } }, options(4));
    expect(await sessionCheck(store, "u", { event: "compact", session: SESSION }, at(5))).toEqual({});
    expect(await stop(store, 5)).toEqual({});
  });
});

describe("session_check over MCP", () => {
  async function connect() {
    const store = await fresh();
    const userId = (await store.upsertUser({ email: `session-${dirs.length}@example.com` })).id;
    const server = createTactMcpServer({ store, userId, apiKeyId: null, plan: "builder", appUrl: "https://tact.dev", now: NOW });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    const client = new Client({ name: "tact-session-test", version: "1.0.0" });
    await client.connect(clientTransport);
    const raw = async (name: string, args: Record<string, unknown>) => {
      const result = await client.callTool({ name, arguments: args });
      return { isError: result.isError === true, text: (result.content as { type: string; text?: string }[]).find((block) => block.type === "text")?.text ?? "" };
    };
    return { client, raw };
  }

  it("is listed for hooks to call and says it is not for the agent", async () => {
    const { client } = await connect();
    const listed = (await client.listTools()).tools.find((tool) => tool.name === "session_check");
    expect(listed?.description).toMatch(/^Called by a client's hooks, not by you\./);
    expect(listed?.description).toContain("never the conversation");
    expect(Object.keys((listed?.inputSchema as { properties: object }).properties).sort()).toEqual(["agent", "already_continuing", "background", "event", "request", "session"]);
  });

  it("answers with the bare JSON a hook reads: start notes the run, the hook ties the session, the stop is held", async () => {
    const { raw } = await connect();
    const started = JSON.parse((await raw("start", { request: DICTATED, project: "shop" })).text);
    expect(started.status).toBe("ready");
    expect(await raw("session_check", { event: "stop", session: SESSION, agent: "", already_continuing: "false", background: ",,," })).toEqual({ isError: false, text: "{}" });
    expect(await raw("session_check", { event: "start", session: SESSION, agent: "", request: DICTATED })).toEqual({ isError: false, text: "{}" });
    const held = await raw("session_check", { event: "stop", session: SESSION, agent: "", already_continuing: "false", background: ",,," });
    expect(held.isError).toBe(false);
    const answer = JSON.parse(held.text);
    expect(Object.keys(answer).sort()).toEqual(["decision", "reason"]);
    expect(answer.reason).toContain("A dark mode toggle in the settings page");
    const reload = JSON.parse((await raw("session_check", { event: "compact", session: SESSION, agent: "" })).text);
    const value = reload.hookSpecificOutput.additionalContext.match(/Run value for finish: (r1\.[\w-]+)/)[1];
    const closed = JSON.parse((await raw("finish", { run: value, outcome: "partial", summary: "Fixed the double charge; the rest is open", left: ["Five asks"] })).text);
    expect(closed).toMatchObject({ recorded: true, run_id: started.run_id });
  });

  it("fails open on input it cannot read", async () => {
    const { raw } = await connect();
    expect(await raw("session_check", {})).toEqual({ isError: false, text: "{}" });
    expect(await raw("session_check", { event: "stop", session: "x".repeat(5000), already_continuing: "maybe", background: "?" })).toEqual({ isError: false, text: "{}" });
  });
});
