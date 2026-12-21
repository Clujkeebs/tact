import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", async () => {
  const react = await import("react");
  return {
    default: ({ href, children, ...rest }: { href: string; children?: React.ReactNode }) =>
      react.createElement("a", { href, ...rest }, children),
  };
});

import { AgentSection } from "../src/components/agent-section";
import {
  AGENT_LIST_CAP,
  alsoKept,
  capped,
  countOf,
  learned,
  learnedLabel,
  runOutcome,
  runRecordLine,
  setupCounts,
  setupRows,
  skillsByUse,
  skillUse,
} from "../src/components/agent-view";
import { SETUP_PROMPT } from "../src/lib/activation";
import type { Inventory, SetupItem } from "../src/lib/agent/inventory";
import { MEMORY_LIMITS, TRAP_SEEN, type Memory } from "../src/lib/agent/memory";
import { RUN_OUTCOMES, runRecord, type RunEntry } from "../src/lib/agent/run";
import type { UserSkill } from "../src/lib/agent/user-skills";
import { PLANS } from "../src/lib/plans";

const day = (n: number) => new Date(Date.UTC(2026, 11, n, 10, 0, 0)).toISOString();

let nextId = 0;
function memory(partial: Partial<Memory> & Pick<Memory, "kind" | "text">): Memory {
  nextId += 1;
  return { id: `m${nextId}`, scope: "global", source: "agent", created_at: day(1), ...partial };
}

function item(name: string, type: SetupItem["type"]): SetupItem {
  return { name, type, caps: [], uses: 0, wins: 0 };
}

function run(partial: Partial<RunEntry> & Pick<RunEntry, "id" | "goal">): RunEntry {
  return { kind: "bugfix", scope: "global", size: "quick", started_at: day(3), skills: [], ...partial };
}

function skill(partial: Partial<UserSkill> & Pick<UserSkill, "id" | "title">): UserSkill {
  return {
    when: "Before a release",
    steps: ["Run the tests"],
    check: "CI is green",
    tools: [],
    scope: "global",
    created_at: day(1),
    updated_at: day(1),
    uses: 0,
    wins: 0,
    ...partial,
  };
}

describe("counting", () => {
  it("picks the singular for one and groups thousands", () => {
    expect(countOf(0, "run")).toBe("0 runs");
    expect(countOf(1, "run")).toBe("1 run");
    expect(countOf(1200, "call")).toBe("1,200 calls");
    expect(countOf(2, "memory", "memories")).toBe("2 memories");
  });

  it("cuts a list and says how many were left out", () => {
    expect(capped([1, 2, 3], 2)).toEqual({ items: [1, 2], more: 1 });
    expect(capped([1, 2], 8)).toEqual({ items: [1, 2], more: 0 });
    expect(capped([], 8)).toEqual({ items: [], more: 0 });
    expect(capped([1, 2], -1)).toEqual({ items: [], more: 2 });
  });
});

describe("setup rows", () => {
  const inventory: Inventory = {
    v: 1,
    clients: {
      "grok-build": { client: "grok-build", synced_at: day(2), items: [item("Linear", "connector")] },
      "claude-code": {
        client: "claude-code",
        model: "a-model",
        synced_at: day(5),
        items: [
          item("Sentry", "mcp_server"),
          item("Supabase", "mcp_server"),
          item("systematic-debugging", "skill"),
          item("superpowers", "plugin"),
        ],
      },
    },
  };

  it("counts each type per client and puts the latest sync first", () => {
    expect(setupRows(inventory)).toEqual([
      { client: "claude-code", model: "a-model", synced_at: day(5), servers: 2, skills: 1, plugins: 1, connectors: 0 },
      { client: "grok-build", synced_at: day(2), servers: 0, skills: 0, plugins: 0, connectors: 1 },
    ]);
  });

  it("is empty for an account that never synced a setup", () => {
    expect(setupRows({ v: 1, clients: {} })).toEqual([]);
  });

  it("writes the counts as a sentence part, zeros included", () => {
    expect(setupCounts({ servers: 9, skills: 12, plugins: 1, connectors: 0 })).toBe(
      "9 servers, 12 skills, 1 plugin, 0 connectors",
    );
  });
});

describe("run outcomes", () => {
  it("has a label for every outcome finish accepts", () => {
    const labels = RUN_OUTCOMES.map((outcome) => runOutcome({ finished_at: day(3), outcome }).label);
    expect(labels).toEqual(["Done", "Partly done", "Failed", "Dropped"]);
    expect(new Set(labels).size).toBe(RUN_OUTCOMES.length);
  });

  it("colours only what needs attention", () => {
    expect(runOutcome({ finished_at: day(3), outcome: "done" }).tone).toBe("good");
    expect(runOutcome({ finished_at: day(3), outcome: "partial" }).tone).toBe("warn");
    expect(runOutcome({ finished_at: day(3), outcome: "failed" }).tone).toBe("bad");
    expect(runOutcome({ finished_at: day(3), outcome: "abandoned" }).tone).toBe("quiet");
  });

  it("does not invent an outcome for a run that never reported back", () => {
    expect(runOutcome({})).toEqual({ label: "No finish yet", tone: "quiet" });
    // An outcome without a finish time is not a finished run.
    expect(runOutcome({ outcome: "done" })).toEqual({ label: "No finish yet", tone: "quiet" });
    expect(runOutcome({ finished_at: day(3) })).toEqual({ label: "No finish yet", tone: "quiet" });
  });

  it("shows an outcome it does not know as finished, not as open", () => {
    const stored = { finished_at: day(3), outcome: "paused" } as unknown as Pick<RunEntry, "finished_at" | "outcome">;
    expect(runOutcome(stored)).toEqual({ label: "Finished", tone: "quiet" });
  });

  it("sums the finished runs in one line and leaves out what did not happen", () => {
    expect(runRecordLine({ runs: 0, done: 0, partial: 0, failed: 0 })).toBe("No finished runs yet");
    expect(runRecordLine({ runs: 1, done: 1, partial: 0, failed: 0 })).toBe("1 finished run: 1 done");
    expect(runRecordLine({ runs: 10, done: 8, partial: 1, failed: 1 })).toBe(
      "10 finished runs: 8 done, 1 partly done, 1 failed",
    );
    // Whatever is not done, partial or failed was dropped.
    expect(runRecordLine({ runs: 4, done: 2, partial: 0, failed: 0 })).toBe("4 finished runs: 2 done, 2 dropped");
  });

  it("reads the record the run log itself computes", () => {
    const runs = [
      run({ id: "a", goal: "one", finished_at: day(3), outcome: "done" }),
      run({ id: "b", goal: "two", finished_at: day(3), outcome: "abandoned" }),
      run({ id: "c", goal: "three" }),
    ];
    expect(runRecordLine(runRecord(runs))).toBe("2 finished runs: 1 done, 1 dropped");
  });
});

describe("what it has learned", () => {
  it("puts traps first, then lessons and preferences together, newest first", () => {
    const memories = [
      memory({ id: "lesson-old", kind: "lesson", text: "old lesson", created_at: day(2) }),
      memory({ id: "pref", kind: "preference", text: "show the failing test first", created_at: day(6) }),
      memory({ id: "trap-old", kind: "lesson", text: "cookie on localhost", seen: 3, created_at: day(1), last_seen: day(4) }),
      memory({ id: "lesson-new", kind: "lesson", text: "new lesson", created_at: day(8) }),
      memory({ id: "trap-new", kind: "lesson", text: "stale lockfile", seen: TRAP_SEEN, created_at: day(1), last_seen: day(9) }),
    ];

    const { items, more } = learned(memories);
    expect(items.map((entry) => entry.id)).toEqual(["trap-new", "trap-old", "lesson-new", "pref", "lesson-old"]);
    expect(items.map((entry) => entry.kind)).toEqual(["trap", "trap", "lesson", "preference", "lesson"]);
    expect(more).toBe(0);
  });

  it("calls a lesson a trap only from the second time it comes up", () => {
    const once = memory({ kind: "lesson", text: "seen once", seen: TRAP_SEEN - 1 });
    const twice = memory({ kind: "lesson", text: "seen twice", seen: TRAP_SEEN });
    const { items } = learned([once, twice]);
    expect(items.map((entry) => [entry.text, entry.kind, entry.seen])).toEqual([
      ["seen twice", "trap", TRAP_SEEN],
      ["seen once", "lesson", 1],
    ]);
  });

  it("orders a trap by when it last came up, not by when it was first written", () => {
    const first = memory({ id: "written-late", kind: "lesson", text: "a", seen: 2, created_at: day(9), last_seen: day(9) });
    const second = memory({ id: "came-back", kind: "lesson", text: "b", seen: 2, created_at: day(1), last_seen: day(12) });
    expect(learned([first, second]).items.map((entry) => entry.id)).toEqual(["came-back", "written-late"]);
    expect(learned([first, second]).items[0]?.at).toBe(day(12));
  });

  it("leaves out what the user stated: rules, permissions, stack, brand, facts and design", () => {
    const memories = (["rule", "permission", "stack", "brand", "fact", "design"] as const).map((kind) =>
      memory({ kind, text: `a ${kind}` }),
    );
    expect(learned(memories)).toEqual({ items: [], more: 0 });
  });

  it("caps the list at eight and counts the rest", () => {
    const memories = Array.from({ length: 13 }, (_, index) =>
      memory({ id: `l${index}`, kind: "lesson", text: `lesson ${index}`, created_at: day(index + 1) }),
    );
    const { items, more } = learned(memories);
    expect(AGENT_LIST_CAP).toBe(8);
    expect(items).toHaveLength(8);
    expect(more).toBe(5);
    // The newest are the ones kept on screen.
    expect(items[0]?.id).toBe("l12");
    expect(items[7]?.id).toBe("l5");
  });

  it("keeps every trap ahead of the cut when there are more lessons than room", () => {
    const lessons = Array.from({ length: 10 }, (_, index) =>
      memory({ id: `l${index}`, kind: "lesson", text: `lesson ${index}`, created_at: day(20) }),
    );
    const trap = memory({ id: "trap", kind: "lesson", text: "old trap", seen: 2, created_at: day(1), last_seen: day(1) });
    expect(learned([...lessons, trap]).items[0]?.id).toBe("trap");
  });

  it("does not change the list it was given", () => {
    const memories = [
      memory({ id: "a", kind: "lesson", text: "a", created_at: day(1) }),
      memory({ id: "b", kind: "lesson", text: "b", created_at: day(2) }),
    ];
    learned(memories);
    expect(memories.map((entry) => entry.id)).toEqual(["a", "b"]);
  });

  it("names each kind it shows", () => {
    expect([learnedLabel("trap"), learnedLabel("lesson"), learnedLabel("preference")]).toEqual([
      "Trap",
      "Lesson",
      "Preference",
    ]);
  });

  it("counts the memories it leaves out, by kind", () => {
    const memories = [
      memory({ kind: "rule", text: "r1" }),
      memory({ kind: "rule", text: "r2" }),
      memory({ kind: "stack", text: "s" }),
      memory({ kind: "permission", text: "p" }),
      memory({ kind: "design", text: "d" }),
      memory({ kind: "lesson", text: "shown above, not counted here" }),
      memory({ kind: "preference", text: "shown above, not counted here" }),
    ];
    expect(alsoKept(memories)).toBe("2 rules, 1 permission, 1 stack note, 1 design system");
    expect(alsoKept([])).toBe("");
  });
});

describe("saved skills", () => {
  it("says how often a skill was used and how often it worked", () => {
    expect(skillUse({ uses: 0, wins: 0 })).toBe("Not used yet");
    expect(skillUse({ uses: 1, wins: 1 })).toBe("Used 1 time, worked 1");
    expect(skillUse({ uses: 3, wins: 2 })).toBe("Used 3 times, worked 2");
    expect(skillUse({ uses: 5, wins: 0 })).toBe("Used 5 times, worked 0");
  });

  it("never reports more wins than uses", () => {
    expect(skillUse({ uses: 2, wins: 9 })).toBe("Used 2 times, worked 2");
    expect(skillUse({ uses: -4, wins: 1 })).toBe("Not used yet");
  });

  it("lists the most used first, then the most recently changed, without reordering the input", () => {
    const skills = [
      skill({ id: "my.old", title: "Old", uses: 0, updated_at: day(1) }),
      skill({ id: "my.used", title: "Used", uses: 4, updated_at: day(1) }),
      skill({ id: "my.new", title: "New", uses: 0, updated_at: day(9) }),
    ];
    expect(skillsByUse(skills).map((entry) => entry.id)).toEqual(["my.used", "my.new", "my.old"]);
    expect(skills.map((entry) => entry.id)).toEqual(["my.old", "my.used", "my.new"]);
  });
});

describe("the section itself", () => {
  const empty = { plan: "free" as const, inventory: { v: 1 as const, clients: {} }, runs: [], memories: [], skills: [] };

  it("explains each part of an empty account and gives the setup prompt", () => {
    const html = renderToStaticMarkup(React.createElement(AgentSection, empty));
    expect(html).toContain(">Your agent</h2>");
    for (const heading of ["Setup", "Recent runs", "What it has learned", "Saved skills"]) {
      expect(html).toContain(`>${heading}</h3>`);
    }
    expect(html).toContain("No setup synced yet.");
    expect(html).toContain(SETUP_PROMPT);
    expect(html).toContain("Whether your client called Tact is unknown");
    expect(html).toContain("A run is one task your agent takes through Tact");
    expect(html).toContain("Nothing learned yet.");
    expect(html).toContain("No saved skills yet.");
    // The limits come from the plan, not from the page.
    expect(html).toContain(`0 of ${MEMORY_LIMITS.free} memories used.`);
    expect(html).toContain(`0 of ${PLANS.free.agent.savedSkills} saved skills used.`);
  });

  it("renders what the account holds, and the user's own text only as text", () => {
    const hostile = '<img src=x onerror="alert(1)"> fix the login bug';
    const html = renderToStaticMarkup(
      React.createElement(AgentSection, {
        plan: "pro",
        inventory: {
          v: 1,
          clients: {
            "claude-code": {
              client: "claude-code",
              synced_at: day(5),
              items: [item("Sentry", "mcp_server"), item("<b>bold</b>", "skill")],
            },
          },
        },
        runs: [
          run({ id: "r1", goal: hostile, finished_at: day(3), outcome: "failed" }),
          run({ id: "r2", goal: "add stripe checkout", kind: "build" }),
        ],
        memories: [
          memory({ kind: "lesson", text: "<script>alert(2)</script> cookie is Secure on http", seen: 3 }),
          memory({ kind: "preference", text: "Show me the failing test first", scope: "ledger" }),
          memory({ kind: "rule", text: "Never commit straight to main" }),
        ],
        skills: [skill({ id: "my.release", title: "Release <i>checklist</i>", uses: 3, wins: 2 })],
      }),
    );

    expect(html).not.toContain("<img");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<i>checklist");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt; fix the login bug");
    expect(html).toContain("&lt;script&gt;alert(2)&lt;/script&gt; cookie is Secure on http");
    expect(html).toContain("Release &lt;i&gt;checklist&lt;/i&gt;");

    expect(html).toContain("1 server, 1 skill, 0 plugins, 0 connectors");
    expect(html).toContain("Synced Dec 5, 2026");
    expect(html).toContain("1 finished run: 1 failed. Your plan keeps the last 200 runs.");
    expect(html).toContain("Failed");
    expect(html).toContain("No finish yet");
    expect(html).toContain("Seen 3 times");
    expect(html).toContain(">ledger<");
    expect(html).toContain("Also kept, as you stated them: 1 rule.");
    expect(html).toContain("Used 3 times, worked 2");
    expect(html).toContain(`3 of ${MEMORY_LIMITS.pro} memories used.`);
    // Nothing is cut, so no list says how many more there are.
    expect(html).not.toMatch(/and [\d,]+ more/);
  });

  it("shows eight runs and counts the rest", () => {
    const runs = Array.from({ length: 11 }, (_, index) => run({ id: `r${index}`, goal: `task number ${index}` }));
    const html = renderToStaticMarkup(React.createElement(AgentSection, { ...empty, runs }));
    expect(html).toContain("task number 7");
    expect(html).not.toContain("task number 8");
    expect(html).toContain("and 3 more.");
  });
});
