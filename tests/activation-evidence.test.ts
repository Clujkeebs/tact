import { describe, expect, it } from "vitest";
import { latestRunReceipt, evidenceBackedRunCount, hasRecordedEvidence, type RunEntry } from "../src/lib/agent/run";

const start: RunEntry = {
  id: "first-run",
  goal: "test",
  kind: "general",
  scope: "tact",
  size: "quick",
  started_at: "2026-12-20T10:00:00Z",
  skills: [],
};
const done: RunEntry = { ...start, finished_at: "2026-12-20T10:10:00Z", outcome: "done" };
const evidenced: RunEntry = { ...done, evidence_reported: true };

describe("evidence in retained run history", () => {
  it("does not infer evidence from open, auto-abandoned, partial, unchecked, or legacy rows", () => {
    expect(evidenceBackedRunCount([
      start, done, { ...done, outcome: "abandoned" }, { ...done, outcome: "partial" },
      { ...evidenced, outcome: "failed" }, { ...evidenced, finished_at: "invalid" },
    ])).toBe(0);
  });

  it("shows qualifying persisted evidence on the actual finished run", () => {
    expect(hasRecordedEvidence(evidenced)).toBe(true);
    expect(hasRecordedEvidence({ ...evidenced, finished_at: undefined })).toBe(false);
  });

  it("counts a retried run once and a later distinct qualifying run separately", () => {
    expect(evidenceBackedRunCount([evidenced, { ...evidenced }])).toBe(1);
    expect(evidenceBackedRunCount([evidenced, { ...evidenced }, { ...evidenced, id: "second-run" }])).toBe(2);
  });
});

it("does not promote an earlier finish into the receipt for a new task", () => {
  const older = { ...evidenced, id: "prior" };
  expect(latestRunReceipt([])).toBe("unknown");
  expect(latestRunReceipt([start, older])).toBe("waiting");
  expect(latestRunReceipt([done, older])).toBe("unchecked");
  expect(latestRunReceipt([{ ...done, outcome: "partial" }, older])).toBe("incomplete");
  expect(latestRunReceipt([{ ...done, outcome: "abandoned" }, older])).toBe("abandoned");
  expect(latestRunReceipt([evidenced])).toBe("reported");
});
