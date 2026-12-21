import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { clearCheckpoints, contextBudget, loadCheckpoint, saveCheckpoint } from "../src/lib/agent/context";
import { startMission } from "../src/lib/agent/mission";
import { LocalStore } from "../src/lib/store/local";

const store = () => new LocalStore(mkdtempSync(join(tmpdir(), "tact-ctx-")));

describe("checkpoints", () => {
  it("saves a job's state and loads it back as a resume prompt", async () => {
    const s = store();
    const { mission } = startMission({ goal: "build a pricing page" });
    const saved = await saveCheckpoint(s, "user-1", {
      name: "Pricing-Page",
      project: "Invoice-App",
      goal: "Build a pricing page for the invoicing app",
      done: ["Brief written", "design_page called: Newsreader + Inter Tight"],
      decisions: ["Three tiers, annual toggle off for launch"],
      next: ["Build the page", "Run audit_page"],
      mission,
    });
    expect(saved.name).toBe("pricing-page");

    const loaded = await loadCheckpoint(s, "user-1");
    expect(loaded.found).toBe(true);
    expect(loaded.resume_prompt).toContain("Already done (do not redo)");
    expect(loaded.resume_prompt).toContain("Three tiers");
    expect(loaded.resume_prompt).toContain("Project: invoice-app");
    expect(loaded.resume_prompt).toContain(`mission="${mission}"`);
  });

  it("keeps accounts separate, lists names on a miss, and forgets on request", async () => {
    const s = store();
    await saveCheckpoint(s, "user-1", { name: "a", goal: "First job" });
    await saveCheckpoint(s, "user-1", { name: "b", goal: "Second job" });

    expect((await loadCheckpoint(s, "user-2")).found).toBe(false);
    const latest = await loadCheckpoint(s, "user-1");
    expect(latest.checkpoint?.name).toBe("b");
    const miss = await loadCheckpoint(s, "user-1", { name: "nope" });
    expect(miss.found).toBe(false);
    expect(miss.available.map((entry) => entry.name)).toEqual(["b", "a"]);

    await loadCheckpoint(s, "user-1", { name: "b", forget: true });
    expect((await loadCheckpoint(s, "user-1")).checkpoint?.name).toBe("a");
    expect(await clearCheckpoints(s, "user-1")).toBe(1);
    expect((await loadCheckpoint(s, "user-1")).found).toBe(false);
  });

  it("stores clean text: no unpaired surrogates, control or zero-width characters, and notes keep their lines", async () => {
    const s = store();
    await saveCheckpoint(s, "user-1", {
      name: "dirty",
      goal: "Ship the \uD83D importer\u0000 today",
      done: ["Parsed\u200B the file\uDC00", "  spaced   out  "],
      notes: "line one\r\nline\ttwo\u0007\n\n\n\nline three \uD800",
    });
    const loaded = await loadCheckpoint(s, "user-1", { name: "dirty" });
    const stored = JSON.stringify(loaded);
    expect(stored).not.toMatch(/\\ud[89a-f][0-9a-f]{2}/i);
    expect(stored).not.toMatch(/\\u0000|\\u0007|\\u200b/i);
    expect(loaded.resume_prompt).toContain("Ship the importer today");
    expect(loaded.resume_prompt).toContain("- Parsed the file");
    expect(loaded.resume_prompt).toContain("- spaced out");
    expect(loaded.resume_prompt).toContain("line one\nline two\n\nline three");
  });

  it("rejects an unsafe name", async () => {
    await expect(saveCheckpoint(store(), "u", { name: "../etc", goal: "x y z" })).rejects.toThrow();
  });
});

describe("context budget", () => {
  it("says there is room when the window is mostly empty", () => {
    const result = contextBudget({ items: [{ label: "page.tsx", kind: "file", chars: 20_000 }] });
    expect(result.status).toBe("ok");
    expect(result.plan).toEqual([]);
  });

  it("drops what is no longer needed first, then condenses the biggest items", () => {
    const result = contextBudget({
      window_tokens: 200_000,
      items: [
        { label: "system prompt", kind: "instructions", tokens: 10_000 },
        { label: "old test log", kind: "log", tokens: 30_000, still_needed: false },
        { label: "build output", kind: "tool_output", tokens: 60_000 },
        { label: "conversation", kind: "conversation", tokens: 70_000 },
      ],
    });
    expect(result.status).toBe("compact_now");
    expect(result.plan[0]).toMatchObject({ label: "old test log", action: "drop", saves_tokens: 30_000 });
    expect(result.plan.map((entry) => entry.label)).not.toContain("system prompt");
    expect(result.after_plan_tokens).toBeLessThan(result.used_tokens);
    expect(result.next).toContain("save_checkpoint now");
  });
});

it("distinguishes supplied, estimated and missing context sizes without double counting", () => {
  const items = [{ label: "host", tokens: 21, chars: 800 }, { label: "draft", chars: 81 }, { label: "unknown" }];
  expect(contextBudget({ items })).toMatchObject({
    status: "unknown", reported_tokens: 21, estimated_tokens: 21, unknown_items: 1, used_tokens: 42,
  });
  expect(contextBudget({ items: [{ label: "unknown" }] })).toMatchObject({ status: "unknown", reported_tokens: null, estimated_tokens: null });
  expect(contextBudget({ items: [{ label: "empty", tokens: 0 }] }).reported_tokens).toBe(0);
});

it("resumes the published checkout example by name without marking mobile complete", async () => {
  const { getPost } = await import("../src/content/blog");
  const sample = getPost("resume-ai-coding-task-after-compaction")?.blocks.find(b => b.type === "code");
  if (!sample || sample.type !== "code") throw Error("Missing checkpoint example");
  const s = store();
  await saveCheckpoint(s, "reader", JSON.parse(sample.code));
  await saveCheckpoint(s, "reader", { name: "other", goal: "Different task" });
  const input = { name: "guest-checkout-mobile" };
  const loaded = await loadCheckpoint(s, "reader", input);
  expect(loaded.checkpoint?.done).toEqual(["Desktop guest checkout passed in the test environment."]);
  expect(loaded.resume_prompt).toContain("phone width");
  expect(loaded.resume_prompt).toContain("Leave billing unchanged.");
  expect((await loadCheckpoint(s, "another", input)).found).toBe(false);
});

it("stops reference reads before exceeding cumulative limits, on missing counts or unavailable context", () => {
  const proposal = { limit: { max_reads: 2, max_bytes: 100 }, used: { reads: 1, bytes: 80 }, next_bytes: 20 };
  const check = (patch = {}, items = [{ label: "fixture", chars: 40 } as { label: string; chars?: number }]) =>
    contextBudget({ items, reference_read: { ...proposal, ...patch } });
  expect(check().reference_read).toMatchObject({ decision: "within_reported_limit", authorized: false });
  expect(check({ next_bytes: 21 }).reference_read?.decision).toBe("stop_limit");
  expect(check({ used: { reads: 2, bytes: 0 } }).reference_read?.decision).toBe("stop_limit");
  for (const result of [check({ used: undefined }), check({ next_bytes: undefined }), check({}, [{ label: "unknown" }])]) {
    expect(result.reference_read?.decision).toBe("stop_unknown");
    expect(result.next).toContain("Stop before reading");
  }
  expect(check({}, [{ label: "large", chars: 800000 }]).reference_read?.decision).toBe("stop_compact");
  expect(() => check({ next_bytes: -2 })).toThrow();
});
