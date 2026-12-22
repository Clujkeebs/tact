import { describe, expect, it } from "vitest";
import {
  classifyGoal,
  CODE_KINDS,
  missionPlan,
  MISSION_KINDS,
  nextStep,
  PROOF_MAX_LENGTH,
  PROOF_MIN_LENGTH,
  startMission,
  type MissionKind,
} from "../src/lib/agent/mission";
import { getSkill, searchSkills, SKILLS } from "../src/lib/agent/skills";
import { AGENTWORK_SKILLS } from "../src/lib/agent/skills-agentwork";
import { HANDWRITTEN_SKILLS } from "../src/lib/agent/skills-handwritten";
import { WORKSPACE_TOOL_NAMES } from "../src/lib/mcp/workspace-catalogue";
import { isToolName } from "../src/lib/tools";

const PROOF = "npm test: exit code 0, 0 failed";

/** Walk a mission up to (not past) the step with the given id, reporting each earlier step done. */
function walkTo(kind: MissionKind, stepId: string) {
  const started = startMission({ goal: `a ${kind} job`, kind });
  let token = started.mission;
  let current = started.step.id;
  while (current !== stepId) {
    const reply = nextStep({ mission: token, outcome: "done" });
    expect(reply.status, `${kind}: ${current}`).toBe("in_progress");
    token = reply.mission;
    current = reply.step!.id;
  }
  return token;
}

describe("classifying coding requests", () => {
  const cases: [string, MissionKind][] = [
    // bugfix
    ["fix the login bug", "bugfix"],
    ["the build is failing", "bugfix"],
    ["tests crash on CI", "bugfix"],
    ["Fix the failing unit tests", "bugfix"],
    ["debug the websocket reconnect", "bugfix"],
    ["the signup form on my landing page is not working", "bugfix"],
    ["getting an error from the checkout API", "bugfix"],
    ["TypeError: cannot read properties of undefined", "bugfix"],
    ["can you fix the bug where the cart total is wrong", "bugfix"],
    ["add a fix for the crash on startup", "bugfix"],
    ["my tests are flaky", "bugfix"],
    ["check why staging is slow", "bugfix"],
    ["the deploy fails with exit code 1", "bugfix"],
    // feature
    ["add dark mode to the settings screen", "feature"],
    ["implement CSV export", "feature"],
    ["Please add a webhook for payment events", "feature"],
    ["add retry when the request fails", "feature"],
    ["create an API endpoint for invoices", "feature"],
    ["build a CLI to export reports", "feature"],
    ["we should add rate limiting to the upload route", "feature"],
    ["update the login endpoint to return 401 for expired sessions", "feature"],
    // refactor
    ["refactor the auth module", "refactor"],
    ["clean up this file", "refactor"],
    ["rename getUser to fetchUser across the repo", "refactor"],
    ["optimize the SQL query in reports", "refactor"],
    ["speed up the test suite", "refactor"],
    ["make the parser faster", "refactor"],
    ["remove the dead code in utils", "refactor"],
    // test
    ["write tests for the parser", "test"],
    ["increase coverage", "test"],
    ["add unit tests for the billing module", "test"],
    ["add tests for the crash handler", "test"],
    ["improve test coverage for the auth service", "test"],
    // review
    ["review this PR", "review"],
    ["review my diff", "review"],
    ["can you do a code review of the payments branch", "review"],
    ["audit the codebase for unsafe queries", "review"],
    // docs
    ["update the README", "docs"],
    ["document the API", "docs"],
    ["write a changelog entry for this release", "docs"],
    ["add docs for the new env vars", "docs"],
    // ops
    ["deploy to production", "ops"],
    ["set up the env vars", "ops"],
    ["run the migration", "ops"],
    ["set up CI for this repo", "ops"],
    ["upgrade to the latest framework version", "ops"],
    ["roll back the last deploy", "ops"],
    ["create a migration for the users table", "ops"],
  ];

  it.each(cases)("%s -> %s", (request, kind) => {
    expect(classifyGoal(request)).toBe(kind);
  });

  it("has at least 30 coding cases, covering every coding kind", () => {
    expect(cases.length).toBeGreaterThanOrEqual(30);
    expect(new Set(cases.map(([, kind]) => kind))).toEqual(new Set(CODE_KINDS));
  });
});

describe("page and research requests keep their kinds", () => {
  const cases: [string, MissionKind][] = [
    ["fix low contrast on my landing page", "improve"],
    ["improve my page's conversion", "improve"],
    ["audit my site", "improve"],
    ["audit and fix my pricing page", "improve"],
    ["fix low contrast text", "improve"],
    ["optimize my landing page", "improve"],
    ["make the homepage load faster", "improve"],
    ["build a landing page", "build"],
    ["build a waitlist page for my coffee app", "build"],
    ["build a landing page for an invoicing app", "build"],
    ["build a pricing page", "build"],
    ["add a pricing section to my landing page", "build"],
    ["design an error page", "build"],
    ["create a store", "build"],
    ["launch my waitlist page", "launch"],
    ["launch my site", "launch"],
    ["deploy my landing page", "launch"],
    ["ship it", "launch"],
    ["find an MCP for Postgres", "research"],
    ["find an MCP integration for Postgres", "research"],
    ["add an MCP server for Postgres", "research"],
    ["compare two test runners", "research"],
    ["redesign example.com", "redesign"],
    ["make me a logo", "brand"],
    ["rewrite my headline", "copy"],
    ["write an A/B test for the headline", "copy"],
    ["plan my week", "general"],
  ];

  it.each(cases)("%s -> %s", (request, kind) => {
    expect(classifyGoal(request)).toBe(kind);
  });
});

describe("coding plans", () => {
  const realTool = (name: string) => isToolName(name) || (WORKSPACE_TOOL_NAMES as readonly string[]).includes(name);

  it("adds seven coding kinds to the mission kinds", () => {
    expect([...CODE_KINDS]).toEqual(["bugfix", "feature", "refactor", "test", "review", "docs", "ops"]);
    for (const kind of CODE_KINDS) expect(MISSION_KINDS).toContain(kind);
    expect(MISSION_KINDS).toHaveLength(17);
  });

  it.each([...MISSION_KINDS])("every skill id a %s step names exists", (kind) => {
    for (const step of missionPlan(kind)) {
      expect(step.skills.length, `${kind}.${step.id}`).toBeGreaterThan(0);
      for (const id of step.skills) expect(getSkill(id), `${kind}.${step.id}: ${id}`).not.toBeNull();
    }
  });

  it.each([...CODE_KINDS])("%s has 4 to 7 complete steps, real tools and one proof gate before the report", (kind) => {
    const plan = missionPlan(kind);
    expect(plan.length).toBeGreaterThanOrEqual(4);
    expect(plan.length).toBeLessThanOrEqual(7);
    expect(new Set(plan.map((step) => step.id)).size).toBe(plan.length);
    for (const step of plan) {
      expect(step.id.length, step.id).toBeLessThanOrEqual(20);
      expect(step.do.length, `${kind}.${step.id} do`).toBeGreaterThan(30);
      expect(step.check.length, `${kind}.${step.id} check`).toBeGreaterThan(20);
      expect(step.fallback.length, `${kind}.${step.id} fallback`).toBeGreaterThan(20);
      for (const tool of step.tools) expect(realTool(tool), `${kind}.${step.id}: ${tool}`).toBe(true);
      for (const text of [step.do, step.check, step.fallback]) expect(text, `${kind}.${step.id}`).not.toMatch(/[–—]/);
    }
    const gated = plan.filter((step) => step.gate);
    expect(gated.map((step) => step.gate)).toEqual(["proof"]);
    expect(plan.indexOf(gated[0])).toBe(plan.length - 2);
    expect(plan[plan.length - 1].id).toBe("report");
  });

  it("the coding plans use the coding skills", () => {
    const used = new Set(CODE_KINDS.flatMap((kind) => missionPlan(kind).flatMap((step) => step.skills)));
    for (const category of ["debug", "code", "test", "review", "git", "ops", "docs", "agent"]) {
      expect([...used].some((id) => getSkill(id)?.category === category), category).toBe(true);
    }
    expect(missionPlan("bugfix").map((step) => step.id)).toEqual(["reproduce", "cause", "failing_test", "fix", "prove", "report"]);
    expect(missionPlan("ops").map((step) => step.id)).toEqual(["state", "rollback", "change", "verify", "report"]);
  });

  it("starts the right plan from a plain request", () => {
    const started = startMission({ goal: "fix the login bug" });
    expect(started.kind).toBe("bugfix");
    expect(started.step.id).toBe("reproduce");
    expect(started.step.skills.map((skill) => skill.id)).toContain("debug.reproduce");
    expect(started.plan).toHaveLength(6);
    expect(startMission({ goal: "review this PR" }).step.id).toBe("intent");
    expect(startMission({ goal: "plan my week", kind: "ops" }).step.id).toBe("state");
  });
});

describe("the proof gate", () => {
  it("holds the proving step until evidence.proof names a command and its result", () => {
    const token = walkTo("bugfix", "prove");

    const noProof = nextStep({ mission: token, outcome: "done", note: "all green" });
    expect(noProof.status).toBe("retry");
    expect(noProof.step?.id).toBe("prove");
    expect(noProof.step?.gate).toContain("Proof gate");
    expect(noProof.retry_hint).toContain("evidence.proof");
    expect(noProof.retry_hint).toContain(`${PROOF_MIN_LENGTH} to ${PROOF_MAX_LENGTH} characters`);

    // A grade is evidence for a different gate, and "ok" names no command.
    expect(nextStep({ mission: noProof.mission, outcome: "done", evidence: { grade: "A", verdict: "improved" } }).status).toBe("retry");
    const tooShort = nextStep({ mission: noProof.mission, outcome: "done", evidence: { proof: "  ok  " } });
    expect(tooShort.status).toBe("retry");
    expect(tooShort.retry_hint).toContain("too short");

    const passed = nextStep({ mission: tooShort.mission, outcome: "done", evidence: { proof: PROOF } });
    expect(passed.status).toBe("in_progress");
    expect(passed.step?.id).toBe("report");
    const done = nextStep({ mission: passed.mission, outcome: "done" });
    expect(done.status).toBe("complete");
    expect(done.summary?.done).toContain("prove");
    expect(done.summary?.gates_not_met).toBeUndefined();
  });

  it.each(["npm test: exit code 1, 2 failed", "pnpm test: 12 passed, 2 failed", "pytest: 1 failed, 8 passed", "npm run test:unit: exit code 1"])(
    "does not advance an ordinary mission when current proof reports failure: %s",
    (proof) => {
      const token = walkTo("feature", "prove");
      const result = nextStep({ mission: token, outcome: "done", evidence: { proof } });
      expect(result.status).toBe("retry");
      expect(result.step?.id).toBe("prove");
      expect(result.retry_hint).toContain('outcome "failed"');
      expect(nextStep({ mission: result.mission, outcome: "done", evidence: { proof: PROOF } }).step?.id).toBe("report");
    },
  );

  it.each([
    "npm test: exit code 0, 0 failed",
    "npm test: exit code 0 (previous run exit code 1)",
    "npm run test:unit: exit code 0 (previous run exit code 1)",
    "npm test: no failed tests",
    "previous run exit code 1; npm test: exit code 0",
  ])("does not mistake prior or negated failures for a current failure: %s", (proof) => {
    expect(nextStep({ mission: walkTo("feature", "prove"), outcome: "done", evidence: { proof } }).step?.id).toBe("report");
  });

  it("does not count a missing proof as an attempt, and stops a run that keeps saying done without one", () => {
    let token = walkTo("feature", "prove");
    const statuses: string[] = [];
    for (let n = 0; n < 6; n += 1) {
      const reply = nextStep({ mission: token, outcome: "done" });
      statuses.push(reply.status);
      expect(reply.step?.id).toBe("prove");
      if (reply.status === "needs_user") {
        expect(reply.ask_user).toMatch(/reported done \d times without the evidence/);
        expect(reply.ask_user).toContain("evidence.proof");
      }
      token = reply.mission;
    }
    // Two retries, then the user hears about it, and it stays that way: no loop to burn a session on.
    expect(statuses).toEqual(["retry", "retry", "needs_user", "needs_user", "needs_user", "needs_user"]);
    // Not an attempt at the work, so the gate still cannot be skipped.
    expect(nextStep({ mission: token, outcome: "skipped" }).status).toBe("retry");
    // The step completes the moment real evidence arrives, and the count does not follow the mission on.
    const passed = nextStep({ mission: token, outcome: "done", evidence: { proof: PROOF } });
    expect(passed.status).toBe("in_progress");
    expect(JSON.parse(Buffer.from(passed.mission.slice(3), "base64url").toString("utf8")).u).toBeUndefined();
  });

  it.each([
    ["it works fine now", "claim"],
    ["probably works", "expect"],
    ["should be fixed, looks good to me", "expect"],
    ["tested and verified, all good", "claim"],
    ["Updated the pricing page copy and the FAQ", "what you changed"],
    ["npm test: command not found", "did not run"],
  ])("does not take %j as proof", (proof, reason) => {
    const reply = nextStep({ mission: walkTo("bugfix", "prove"), outcome: "done", evidence: { proof } });
    expect(reply.status).toBe("retry");
    expect(reply.step?.id).toBe("prove");
    expect(reply.retry_hint).toContain(reason);
    expect(reply.retry_hint).toContain("evidence.proof");
  });

  it("takes proof from work that has no test suite", () => {
    for (const proof of ["Six drafts are in the shared folder and nothing was scheduled", "The user approved the final draft in chat", "opened /pricing: the heading reads 'Plans'"]) {
      expect(nextStep({ mission: walkTo("bugfix", "prove"), outcome: "done", evidence: { proof } }).step?.id).toBe("report");
    }
  });

  it("accepts a proof given over several lines as one line, and rejects one over the limit", () => {
    const token = walkTo("refactor", "prove");
    expect(nextStep({ mission: token, outcome: "done", evidence: { proof: "npm test\n  0 failed" } }).status).toBe("in_progress");
    expect(() => nextStep({ mission: token, outcome: "done", evidence: { proof: "x".repeat(PROOF_MAX_LENGTH + 1) } })).toThrow();
    expect(nextStep({ mission: token, outcome: "done", evidence: { proof: "x".repeat(PROOF_MAX_LENGTH) } }).status).toBe("in_progress");
  });

  it("refuses a skip until the step has failed twice, then records the gate as not met", () => {
    const token = walkTo("ops", "verify");
    const cantSkip = nextStep({ mission: token, outcome: "skipped" });
    expect(cantSkip.status).toBe("retry");
    expect(cantSkip.retry_hint).toContain("cannot be skipped");
    expect(cantSkip.retry_hint).toContain("evidence.proof");

    const first = nextStep({ mission: cantSkip.mission, outcome: "failed", note: "health check returned 503" });
    expect(first.status).toBe("retry");
    expect(nextStep({ mission: first.mission, outcome: "skipped" }).status).toBe("retry");
    const second = nextStep({ mission: first.mission, outcome: "failed", note: "no access to production logs" });
    expect(second.status).toBe("retry");

    const skipped = nextStep({ mission: second.mission, outcome: "skipped" });
    expect(skipped.status).toBe("in_progress");
    expect(skipped.step?.id).toBe("report");
    const done = nextStep({ mission: skipped.mission, outcome: "done" });
    expect(done.status).toBe("complete");
    expect(done.summary?.gates_not_met).toEqual(["verify"]);
    expect(done.summary?.note).toContain("not proven");
  });

  it.each([...CODE_KINDS])("walks a %s mission to completion when the proof is given", (kind) => {
    const started = startMission({ goal: `a ${kind} job`, kind });
    let token = started.mission;
    let status = started.status;
    let steps = 0;
    while (status !== "complete") {
      const reply = nextStep({ mission: token, outcome: "done", evidence: { proof: PROOF } });
      expect(["in_progress", "complete"]).toContain(reply.status);
      token = reply.mission;
      status = reply.status;
      steps += 1;
      expect(token.length).toBeLessThan(2000);
    }
    expect(steps).toBe(missionPlan(kind).length);
  });

  it("leaves the page gates as they were: a proof does not stand in for an audit grade", () => {
    const { mission } = startMission({ goal: "improve my page", kind: "improve" });
    let token = mission;
    for (let n = 0; n < 3; n += 1) token = nextStep({ mission: token, outcome: "done" }).mission;
    const reply = nextStep({ mission: token, outcome: "done", evidence: { proof: PROOF } });
    expect(reply.status).toBe("retry");
    expect(reply.retry_hint).toContain("evidence.grade");
  });
});

describe("coding skills", () => {
  const lines = AGENTWORK_SKILLS.split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const rows = lines.map((line) => line.split(" | ").map((part) => part.trim()));
  const ids = rows.map((row) => row[0]);

  it("ships 60 skills in the one-line format, in the agreed categories", () => {
    expect(rows).toHaveLength(60);
    for (const row of rows) expect(row, row[0]).toHaveLength(7);
    const counts: Record<string, number> = {};
    for (const row of rows) counts[row[1]] = (counts[row[1]] ?? 0) + 1;
    expect(counts).toEqual({ debug: 8, code: 10, test: 8, review: 6, git: 6, ops: 8, docs: 4, agent: 10 });
  });

  it("has ids that are unique across the whole library", () => {
    expect(new Set(ids).size).toBe(ids.length);
    const handwritten = new Set(
      HANDWRITTEN_SKILLS.split("\n")
        .map((line) => line.trim().split(" | ")[0])
        .filter(Boolean),
    );
    for (const id of ids) expect(handwritten.has(id), id).toBe(false);
    // Nothing was dropped as a duplicate when the library was assembled.
    for (const row of rows) expect(getSkill(row[0])?.title, row[0]).toBe(row[2]);
    expect(new Set(SKILLS.map((skill) => skill.id)).size).toBe(SKILLS.length);
  });

  it("puts hand-written skills first, then the coding skills, then the packs, then the pattern skills", () => {
    const order = SKILLS.map((skill) => skill.id);
    expect(order.indexOf("growth.seo-pages")).toBeLessThan(order.indexOf(ids[0]));
    const firstPattern = SKILLS.findIndex((skill) => skill.source !== "playbook");
    const lastCoding = order.indexOf(ids[ids.length - 1]);
    expect(lastCoding).toBeLessThan(firstPattern);
    // Everything between the coding skills and the patterns comes from the skill packs.
    expect(SKILLS.slice(lastCoding + 1, firstPattern).every((skill) => skill.source === "playbook")).toBe(true);
    expect(SKILLS.slice(firstPattern).every((skill) => skill.source !== "playbook")).toBe(true);
  });

  it("gives every skill at least three steps, a check and only Tact tool names", () => {
    const allowed = new Set(["start", "finish", "setup", "save_skill", "remember", "review_plan", "save_checkpoint", "check_sources", "find_mcp_servers"]);
    for (const id of ids) {
      const skill = getSkill(id)!;
      expect(skill.steps.length, id).toBeGreaterThanOrEqual(3);
      for (const step of skill.steps) expect(step.length, `${id}: ${step}`).toBeGreaterThan(10);
      expect(skill.check.length, id).toBeGreaterThan(20);
      expect(skill.when.length, id).toBeGreaterThan(10);
      expect(skill.title[0], id).toBe(skill.title[0].toUpperCase());
      for (const tool of skill.tools) expect(allowed.has(tool), `${id}: ${tool}`).toBe(true);
    }
  });

  it("uses no em dashes or en dashes", () => {
    expect(AGENTWORK_SKILLS).not.toMatch(/[–—]/);
  });

  it("covers the ways of working as an agent", () => {
    const titles = rows.filter((row) => row[1] === "agent").map((row) => row[2]);
    expect(titles).toEqual([
      "Start every task with Tact start",
      "Use the installed skill that start names",
      "Pick the installed tool that start routes to",
      "Close every run with finish and an honest outcome",
      "Turn a correction into a saved rule or skill",
      "Keep context lean: switch off servers a project never uses",
      "Finish the whole job, and only the job",
      "Read the installed version's docs before calling a library",
      "Stop after two failed attempts at the same fix",
      "Write a handoff note before context runs out",
    ]);
    expect(getSkill("agent.start")?.tools).toEqual(["start"]);
    expect(getSkill("agent.finish")?.tools).toEqual(["finish"]);
    expect(getSkill("agent.lean-context")?.tools).toEqual(["setup"]);
    expect(getSkill("agent.correction-to-rule")?.tools).toEqual(["remember", "save_skill"]);
  });

  it("finds coding skills for coding requests", () => {
    const top = (query: string, limit = 5) => searchSkills(query, { limit }).map((entry) => entry.skill.id);
    expect(top("fix the login bug")[0]).toBe("debug.cause-first");
    expect(top("fix the login bug", 6)).toContain("test.regression-first");
    expect(top("the test is flaky")[0]).toBe("debug.flaky");
    expect(top("review this pull request")[0]).toBe("review.read-intent");
    expect(top("the build is failing")[0]).toBe("ops.ci-failure");
    expect(top("the build is failing")).toContain("debug.reproduce");
    expect(top("implement CSV export")[0]).toBe("data.csv-export");
    expect(top("clean up this file")[0]).toBe("code.refactor-safely");
    expect(top("write tests for the parser")).toContain("test.behaviour");
    expect(top("deploy to production")[0]).toBe("ops.deploy-verify");
    expect(top("document the API")).toContain("docs.reference");
    expect(top("run a database migration")[0]).toBe("ops.migrations");
    expect(top("write a commit message")[0]).toBe("git.message");
    expect(top("refactor the auth module")[0]).toBe("code.refactor-safely");
    expect(top("update the README")[0]).toBe("docs.readme");
    expect(top("increase test coverage")[0]).toBe("test.coverage-gaps");
  });

  it("keeps the page playbooks on top for page requests", () => {
    expect(searchSkills("find an mcp server")[0].skill.id).toBe("research.mcp");
    expect(searchSkills("fix low contrast text")[0].skill.id).toBe("design.contrast-pass");
    expect(searchSkills("hero headline")[0].skill.id).toBe("copy.headline");
  });
});
