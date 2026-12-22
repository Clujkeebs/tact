import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { classifyGoal, missionPlan, MISSION_KINDS, nextStep, startMission } from "../src/lib/agent/mission";
import { findMcpServers, toResult } from "../src/lib/agent/mcp-registry";
import { checkSources, normaliseText } from "../src/lib/agent/sources";
import { getSkill, searchSkills, SKILLS } from "../src/lib/agent/skills";
import { readSkillStats, recordSkillOutcome } from "../src/lib/agent/learning";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { isToolName } from "../src/lib/tools";
import { WORKSPACE_TOOL_NAMES } from "../src/lib/mcp/workspace-catalogue";
import { LocalStore } from "../src/lib/store/local";
import { resetRateLimits } from "../src/lib/ratelimit";

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "tact-mission-"));
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function freshStore() {
  return new LocalStore(await mkdtemp(path.join(dir, "store-")));
}

const realTool = (name: string) => isToolName(name) || (WORKSPACE_TOOL_NAMES as readonly string[]).includes(name);

describe("skills library", () => {
  it("ships over 200 skills with unique ids, steps, checks and real tool names", () => {
    expect(SKILLS.length).toBeGreaterThan(200);
    expect(new Set(SKILLS.map((skill) => skill.id)).size).toBe(SKILLS.length);
    for (const skill of SKILLS) {
      expect(skill.steps.length, skill.id).toBeGreaterThan(0);
      expect(skill.check.length, skill.id).toBeGreaterThan(5);
      for (const tool of skill.tools) expect(realTool(tool), `${skill.id}: ${tool}`).toBe(true);
    }
  });

  it("finds the right playbook for a plain request", () => {
    expect(searchSkills("find an mcp server")[0].skill.id).toBe("research.mcp");
    expect(searchSkills("fix low contrast text")[0].skill.id).toBe("design.contrast-pass");
    expect(searchSkills("hero headline").some((entry) => entry.skill.id === "copy.headline")).toBe(true);
  });

  it("ranks skills that agents reported working above ones that failed", () => {
    const query = "write headline";
    const plain = searchSkills(query, { limit: 25 }).map((entry) => entry.skill.id);
    const loser = plain[0];
    const winner = plain[1];
    const stats = { [loser]: { wins: 0, losses: 20 }, [winner]: { wins: 20, losses: 0 } };
    const learned = searchSkills(query, { limit: 25, stats }).map((entry) => entry.skill.id);
    expect(learned.indexOf(winner)).toBeLessThan(learned.indexOf(loser));
  });

  it("records outcomes for known skills only", async () => {
    const store = await freshStore();
    expect(await recordSkillOutcome(store, ["copy.headline", "not.a.skill"], true)).toEqual(["copy.headline"]);
    await recordSkillOutcome(store, ["copy.headline"], false);
    expect((await readSkillStats(store))["copy.headline"]).toEqual({ wins: 1, losses: 1 });
  });
});

describe("mission mode", () => {
  it("classifies goals into mission kinds", () => {
    expect(classifyGoal("build a waitlist page for my coffee app")).toBe("build");
    expect(classifyGoal("find an MCP integration for Postgres")).toBe("research");
    expect(classifyGoal("audit and fix my pricing page")).toBe("improve");
    expect(classifyGoal("redesign example.com")).toBe("redesign");
    expect(classifyGoal("make me a logo")).toBe("brand");
    expect(classifyGoal("plan my week")).toBe("general");
  });

  it("every plan step names real tools and real skills", () => {
    for (const kind of MISSION_KINDS) {
      for (const step of missionPlan(kind)) {
        for (const tool of step.tools) expect(realTool(tool), `${kind}.${step.id}: ${tool}`).toBe(true);
        for (const id of step.skills) expect(getSkill(id), `${kind}.${step.id}: ${id}`).not.toBeNull();
      }
    }
  });

  it("walks a mission to completion, one instruction at a time", () => {
    const started = startMission({ goal: "build a landing page for an invoicing app" });
    expect(started.kind).toBe("build");
    expect(started.step.number).toBe(1);
    expect(started.next).toContain("next_step");
    let token = started.mission;
    const total = started.step.of;
    for (let n = 1; n < total; n += 1) {
      const reply = nextStep({
        mission: token,
        outcome: "done",
        skills_used: ["agent.mission"],
        evidence: { grade: "A", verdict: "improved" },
      });
      expect(reply.status).toBe("in_progress");
      expect(reply.step?.number).toBe(n + 1);
      token = reply.mission;
    }
    const last = nextStep({ mission: token, outcome: "done" });
    expect(last.status).toBe("complete");
    expect(last.summary?.done).toHaveLength(total);
    expect(last.summary?.best_grade).toBe("A");
  });

  it("holds a quality-gated step until the audit grade reaches B", () => {
    const { mission } = startMission({ goal: "improve my page", kind: "improve" });
    // audit, research, fix -> the gated verify step
    let token = mission;
    for (let n = 0; n < 3; n += 1) token = nextStep({ mission: token, outcome: "done" }).mission;
    const noEvidence = nextStep({ mission: token, outcome: "done" });
    expect(noEvidence.status).toBe("retry");
    expect(noEvidence.step?.id).toBe("verify");
    expect(noEvidence.step?.gate).toContain("Quality gate");
    expect(noEvidence.retry_hint).toContain("evidence.grade");

    const low = nextStep({ mission: noEvidence.mission, outcome: "done", evidence: { grade: "C", score: 74 } });
    expect(low.status).toBe("retry");
    expect(low.retry_hint).toContain("below B");
    const cantSkip = nextStep({ mission: low.mission, outcome: "skipped" });
    expect(cantSkip.status).toBe("retry");
    expect(cantSkip.retry_hint).toContain("cannot be skipped");

    const passed = nextStep({ mission: low.mission, outcome: "done", evidence: { grade: "B", score: 84 } });
    expect(passed.status).toBe("in_progress");
    expect(passed.step?.id).toBe("report");
  });

  it("hands a page stuck below the bar to the user and records the skipped gate", () => {
    const { mission } = startMission({ goal: "improve my page", kind: "improve" });
    let token = mission;
    for (let n = 0; n < 3; n += 1) token = nextStep({ mission: token, outcome: "done" }).mission;
    let reply = nextStep({ mission: token, outcome: "done", evidence: { grade: "D" } });
    reply = nextStep({ mission: reply.mission, outcome: "done", evidence: { grade: "D" } });
    reply = nextStep({ mission: reply.mission, outcome: "done", evidence: { grade: "C" } });
    expect(reply.status).toBe("needs_user");
    const skipped = nextStep({ mission: reply.mission, outcome: "skipped" });
    const done = nextStep({ mission: skipped.mission, outcome: "done" });
    expect(done.status).toBe("complete");
    expect(done.summary?.gates_not_met).toEqual(["verify"]);
    expect(done.summary?.best_grade).toBe("C");
  });

  it("gates a redesign comparison on the verify_fix verdict", () => {
    const { mission } = startMission({ goal: "redesign my site", kind: "redesign" });
    let token = mission;
    const plan = missionPlan("redesign");
    const compareIndex = plan.findIndex((step) => step.id === "compare");
    for (let n = 0; n < compareIndex; n += 1) token = nextStep({ mission: token, outcome: "done", evidence: { grade: "A" } }).mission;
    const regressed = nextStep({ mission: token, outcome: "done", evidence: { verdict: "regressed" } });
    expect(regressed.status).toBe("retry");
    expect(regressed.retry_hint).toContain("regressed");
    const ok = nextStep({ mission: regressed.mission, outcome: "done", evidence: { verdict: "improved" } });
    expect(ok.status).toBe("in_progress");
  });

  it("stops an unchanged retry after the same failure twice", () => {
    const { mission } = startMission({ goal: "improve my page", kind: "improve" });
    const first = nextStep({ mission, outcome: "failed", note: "audit timed out" });
    expect(first.status).toBe("retry");
    expect(first.retry_hint).toContain("change one thing");
    const second = nextStep({ mission: first.mission, outcome: "failed", note: "Audit timed out." });
    expect(second.status).toBe("needs_user");
    expect(second.ask_user).toContain("the same way twice");
    const skipped = nextStep({ mission: second.mission, outcome: "skipped" });
    expect(skipped.status).toBe("in_progress");
    expect(skipped.step?.number).toBe(2);
  });

  it("allows one more attempt when the failure changed, and asks for a reason when none is given", () => {
    const { mission } = startMission({ goal: "improve my page", kind: "improve" });
    const noReason = nextStep({ mission, outcome: "failed" });
    expect(noReason.status).toBe("retry");
    expect(noReason.retry_hint).toContain("Say what failed");
    const first = nextStep({ mission: noReason.mission, outcome: "failed", note: "audit timed out" });
    const second = nextStep({ mission: first.mission, outcome: "failed", note: "page returned 404 after redeploy" });
    expect(second.status).toBe("retry");
    expect(second.retry_hint).toContain("different failure");
    const third = nextStep({ mission: second.mission, outcome: "failed", note: "robots.txt blocks the audit fetch" });
    expect(third.status).toBe("needs_user");
    expect(third.ask_user).toContain("failed 3 times");
  });

  it("asks the user when blocked and rejects a forged token", () => {
    const { mission } = startMission({ goal: "launch my site" });
    const blocked = nextStep({ mission, outcome: "blocked", note: "Need the Stripe keys added in Railway" });
    expect(blocked.status).toBe("needs_user");
    expect(blocked.ask_user).toContain("Stripe");
    expect(() => nextStep({ mission: "m1.bm90LWpzb24", outcome: "done" })).toThrow(/damaged/);
    expect(() => nextStep({ mission: "garbage", outcome: "done" })).toThrow(/not a Tact mission/);
  });
});

describe("MCP research", () => {
  const now = new Date("2026-12-01T00:00:00Z");
  const entry = (name: string, extra: Record<string, unknown> = {}, meta: Record<string, unknown> = {}) => ({
    server: { name, description: `${name} server`, version: "1.0.0", ...extra },
    _meta: { "io.modelcontextprotocol.registry/official": { status: "active", updatedAt: "2026-10-01T00:00:00Z", ...meta } },
  });

  it("checks each registry entry and assigns trust", () => {
    const high = toResult(entry("io.example/pg", { repository: { url: "https://github.com/example/pg" }, remotes: [{ type: "streamable-http", url: "https://mcp.example.com" }] }), now)!;
    expect(high.trust).toBe("high");
    expect(high.checks).toMatchObject({ has_source_repository: true, has_remote_endpoint: true, updated_within_a_year: true });
    const low = toResult(entry("io.example/old", { remotes: [{ type: "sse", url: "http://insecure.example" }] }), now)!;
    expect(low.trust).toBe("low");
    expect(low.remotes).toEqual([]);
    expect(toResult(entry("io.example/gone", { packages: [{ registryType: "npm", identifier: "x" }] }, { status: "deleted" }), now)!.trust).toBe("low");
  });

  it("queries the official registry, ranks by trust and caches the answer", async () => {
    const store = await freshStore();
    const calls: string[] = [];
    const fetchImpl = async (url: string) => {
      calls.push(url);
      return new Response(
        JSON.stringify({
          servers: [
            entry("io.example/pg-local", { packages: [{ registryType: "npm", identifier: "pg-mcp" }] }),
            entry("io.example/postgres", { repository: { url: "https://github.com/example/postgres" }, remotes: [{ type: "streamable-http", url: "https://pg.example.com/mcp" }] }),
          ],
          metadata: { count: 2 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };
    const first = await findMcpServers({ query: "postgres" }, { store, fetchImpl, now });
    expect(calls[0]).toContain("registry.modelcontextprotocol.io/v0/servers?search=postgres");
    expect(first.servers[0].name).toBe("io.example/postgres");
    expect(first.servers[0].source).toContain("registry.modelcontextprotocol.io");
    const remote = await findMcpServers({ query: "postgres", remote_only: true }, { store, fetchImpl, now });
    expect(remote.cached).toBe(true);
    expect(remote.servers.map((server) => server.name)).toEqual(["io.example/postgres"]);
    expect(calls).toHaveLength(1);
  });

  it("reports an unreachable registry as retryable", async () => {
    const failing = async () => new Response("nope", { status: 503 });
    await expect(findMcpServers({ query: "email" }, { fetchImpl: failing })).rejects.toMatchObject({ code: "upstream_unavailable", retryable: true });
  });
});

describe("source checks", () => {
  const page = (html: string, status = 200) => async (url: string) => ({ status, finalUrl: url, contentType: "text/html", html, bytes: html.length, ttfbMs: 5 });

  it("confirms a quote despite markup, case and curly quotes", async () => {
    const result = await checkSources(
      { sources: [{ url: "https://example.com/a", quote: "Tact's API is free to start" }] },
      { fetcher: page("<title>Example</title><p>Tact’s <b>API</b>\n is FREE to start.</p>") },
    );
    expect(result.sources[0]).toMatchObject({ verdict: "confirmed", quote_found: true, title: "example" });
    expect(result.confirmed).toBe(1);
  });

  it("flags missing quotes, error pages and refused hosts", async () => {
    const missing = await checkSources({ sources: [{ url: "https://example.com/b", quote: "ten million users" }] }, { fetcher: page("<p>hello</p>") });
    expect(missing.sources[0].verdict).toBe("quote_not_found");
    const notFound = await checkSources({ sources: [{ url: "https://example.com/c" }] }, { fetcher: page("gone", 404) });
    expect(notFound.sources[0].verdict).toBe("unreachable");
    const blocked = await checkSources({ sources: [{ url: "http://127.0.0.1/admin", quote: "x y z" }] });
    expect(blocked.sources[0].verdict).toBe("blocked");
  });

  it("normalises text for matching", () => {
    expect(normaliseText("  A “quoted”\n– dash ")).toBe('a "quoted" - dash');
  });
});

describe("/mission over MCP", () => {
  it("opens a mission, follows next_step, and resumes at the same step from a second connection", async () => {
    resetRateLimits();
    const store = await freshStore();
    const user = await store.upsertUser({ email: "slash@example.com" });
    const connect = async () => {
      const server = createTactMcpServer({ store, userId: user.id, apiKeyId: null, plan: "free", appUrl: "http://localhost:3000" });
      const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
      const client = new Client({ name: "test", version: "1.0.0" });
      await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
      return { client, server };
    };
    const parse = (result: unknown) => JSON.parse((result as { content: { text: string }[] }).content[0].text);
    const first = await connect();
    let token = "";
    let reached = 0;
    try {
      expect((await first.client.listPrompts()).prompts.map((prompt) => prompt.name)).toContain("mission");
      const opened = parse(await first.client.callTool({ name: "start", arguments: { request: "/mission add export to csv", project: "shop" } }));
      expect(opened.mission_status).toMatchObject({ state: "started", project: "shop" });
      const moved = parse(await first.client.callTool({ name: "next_step", arguments: { mission: opened.plan.mission, outcome: "done", note: "read the export code and its tests" } }));
      token = moved.mission;
      reached = moved.step.number;
      expect(token).not.toBe(opened.plan.mission);
    } finally {
      await first.client.close();
      await first.server.close();
    }
    // A new session knows nothing but the command.
    const second = await connect();
    try {
      const status = parse(await second.client.callTool({ name: "start", arguments: { request: "/mission status" } }));
      expect(status.mission_status).toMatchObject({ state: "status", goal: "add export to csv" });
      const resumed = parse(await second.client.callTool({ name: "start", arguments: { request: "/mission" } }));
      expect(resumed.mission_status.state).toBe("resumed");
      expect(resumed.plan.mission).toBe(token);
      expect(resumed.plan.first.number).toBe(reached);
    } finally {
      await second.client.close();
      await second.server.close();
    }
  });
});

describe("mission tools over MCP", () => {
  it("lists the tools and the mission prompt, and runs a mission end to end", async () => {
    resetRateLimits();
    const store = await freshStore();
    const user = await store.upsertUser({ email: "mission@example.com" });
    const server = createTactMcpServer({ store, userId: user.id, apiKeyId: null, plan: "free", appUrl: "http://localhost:3000" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "1.0.0" });
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
    try {
      const names = (await client.listTools()).tools.map((tool) => tool.name);
      for (const name of ["start_mission", "next_step", "find_skills", "get_skill", "find_mcp_servers", "check_sources"]) expect(names).toContain(name);
      expect((await client.listPrompts()).prompts.map((prompt) => prompt.name)).toContain("mission_mode");

      const parse = (result: Awaited<ReturnType<typeof client.callTool>>) => JSON.parse((result.content as { text: string }[])[0].text);
      const started = parse(await client.callTool({ name: "start_mission", arguments: { goal: "build a waitlist page" } }));
      expect(started.ok).toBe(true);
      const next = parse(
        await client.callTool({ name: "next_step", arguments: { mission: started.mission, outcome: "done", skills_used: ["research.mcp"] } }),
      );
      expect(next.step.number).toBe(2);
      expect(next.learning.recorded).toEqual(["research.mcp"]);
      const skill = parse(await client.callTool({ name: "get_skill", arguments: { id: "research.mcp" } }));
      expect(skill.outcomes).toEqual({ wins: 1, losses: 0 });
      const found = parse(await client.callTool({ name: "find_skills", arguments: { query: "pricing page" } }));
      expect(found.total_skills).toBeGreaterThan(200);
      const missing = await client.callTool({ name: "get_skill", arguments: { id: "nope" } });
      expect(missing.isError).toBe(true);
    } finally {
      await client.close();
      await server.close();
    }
  });
});

describe("research limits by plan", () => {
  it("caps free accounts lower and points them at pricing", async () => {
    resetRateLimits();
    const store = await freshStore();
    const user = await store.upsertUser({ email: "limits@example.com" });
    const server = createTactMcpServer({ store, userId: user.id, apiKeyId: null, plan: "free", appUrl: "https://tact.example" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "1.0.0" });
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
    try {
      let last: Awaited<ReturnType<typeof client.callTool>> | undefined;
      // Loopback URLs are refused before any network call, so these are cheap.
      for (let i = 0; i < 11; i += 1) {
        last = await client.callTool({ name: "check_sources", arguments: { sources: [{ url: "http://127.0.0.1/" }] } });
      }
      const body = JSON.parse((last!.content as { text: string }[])[0].text);
      expect(body.error.code).toBe("rate_limited");
      expect(body.error.message).toContain("https://tact.example/pricing");
    } finally {
      await client.close();
      await server.close();
    }
  });
});
