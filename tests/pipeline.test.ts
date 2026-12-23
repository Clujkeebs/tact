import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { LocalStore } from "../src/lib/store/local";
import { changeBrief, readBrief, savePipeline, splitProject } from "../src/lib/projects/brief";
import { Pipeline, rehearse, template } from "../src/lib/projects/pipeline";
import { createProject, patchProject, projectHtml, projectView } from "../src/lib/projects/service";

const plan = template("Compare class schedules", "Independent check of the draft");
plan[0].evidence = "Private schedule reference";

it("checks one bounded pass and never counts simulated receipts as actual evidence", () => {
  expect(rehearse(plan, "missing")).toMatchObject({ stop: "Research · Missing evidence — Private schedule reference" });
  expect(rehearse(plan, "missing").receipts).toHaveLength(1);
  expect(rehearse(plan, "incomplete").receipts).toHaveLength(2);
  expect(rehearse(plan, "same").stop).toContain("other than the writer");
  expect(rehearse(plan, "rejected").stop).toContain("Revise");
  const run = rehearse(plan, "complete");
  expect(run.stop).toBeNull();
  expect(run.receipts.map(r => r.from)).toEqual(["Brief", "sample-source", "sample-draft"]);
  expect(run.receipts.map(r => r.owner)).toEqual(["researcher", "writer", "reviewer"]);
  expect(rehearse([{ ...plan[0], input: "" }, plan[1], plan[2]], "complete").stop).toContain("Enter");
  expect(Pipeline.safeParse([...plan, plan[0]]).success).toBe(false);
});

it("saves only an approved project's private template, rejects races and clears obsolete drafts", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pipeline-"));
  try {
    const store = new LocalStore(dir);
    const owner = (await store.upsertUser({ email: "owner@example.test" })).id;
    const other = (await store.upsertUser({ email: "other@example.test" })).id;
    const { id } = await createProject(store, owner, { kind: "waitlist", by: "user" });
    const current = async () => (await store.getProject(owner, id))!;
    const approve = async (version: number) => {
      await changeBrief(store, await current(), { version, source: "planner", idea: "Try a workshop",
        audience: "Beginners", goal: "Fill a workshop", constraint: "Keep it free", proof: "Review the schedule" });
      await changeBrief(store, await current(), { action: "approve", version: version + 1 });
    };
    expect(await savePipeline(store, owner, id, 1, plan)).toBe("conflict");
    await approve(1);
    expect(await savePipeline(store, other, id, 3, plan)).toBe("conflict");
    expect(await savePipeline(store, owner, id, 3, [{ ...plan[0], execute: true }, plan[1], plan[2]])).toBe("invalid");
    const race = await Promise.all([1, 2].map(() => savePipeline(store, owner, id, 3, plan)));
    expect(race.sort()).toEqual(["conflict", "saved"]);
    await patchProject(store, owner, id, { set: { "content.headline": "New title" } }, "agent");
    const row = await current();
    expect(splitProject(row).brief.pipeline).toEqual({ version: 4, steps: plan });
    expect(JSON.stringify([projectView(row), projectHtml(row), readBrief(row)])).not.toContain(plan[0].evidence);
    expect(JSON.stringify(row)).not.toContain("sample-draft");
    expect(await savePipeline(store, owner, id, 4, plan)).toBe("conflict");
    await approve(5);
    expect(splitProject(await current()).brief.pipeline).toBeUndefined();
    expect(await savePipeline(store, owner, id, 7, plan)).toBe("saved");
    await changeBrief(store, await current(), { action: "revoke", version: 8 });
    expect(JSON.stringify(await current())).not.toContain(plan[0].evidence);
    expect(await savePipeline(store, owner, id, 8, plan)).toBe("conflict");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
