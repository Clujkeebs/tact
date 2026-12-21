import { expect, it } from "vitest";
import { localFeedbackReview } from "../src/lib/agent/feedback-review";

it("keeps a delegation open across turns, waiting silently until a genuine blocker", () => {
  const review = localFeedbackReview();
  let sequence = 0;
  expect(review.review({ sequence: ++sequence, intent: "assignment" })).toBeUndefined();
  review.enable();
  expect(review.review({ sequence: ++sequence, intent: "idea" })?.status).toBe("idea");
  expect(review.review({ sequence: ++sequence, intent: "assignment" })?.status).toBe("open");
  review.acknowledge();
  expect(review.review({ sequence: ++sequence, intent: "follow-up" })).toMatchObject({ status: "open", notify: false, ask: false });
  expect(review.review({ sequence: ++sequence, intent: "follow-up", blockedBy: "provider" })).toMatchObject({ status: "waiting", ask: false });
  expect(review.review({ sequence: ++sequence, intent: "follow-up", blockedBy: "user" })?.ask).toBe(true);
  review.acknowledge();
  expect(review.review({ sequence: ++sequence, intent: "follow-up" })?.ask).toBe(false);
  const run = { outcome: "done", evidence_reported: true, finished_at: "2026-01-01T00:00:00Z" } as const;
  expect(review.review({ sequence: ++sequence, intent: "follow-up", run })?.status).toBe("open");
  expect(review.review({ sequence: ++sequence, intent: "follow-up", run, observedResult: true })?.status).toBe("done");
});

it("separates private corrections and emits only synthetic regression cases", () => {
  const r = localFeedbackReview();
  let sequence = 0;
  r.enable();
  r.review({ sequence: ++sequence, intent: "assignment", correction: "this-turn" });
  expect(r.review({ sequence: ++sequence, intent: "follow-up", correction: "explicit-preference" })?.handling).toBe("private-review");
  expect(r.candidates()).toEqual([]);
  const run = { outcome: "done", summary: "synthetic-marker" } as const;
  for (let i = 0; i < 2; i++) r.review({ sequence: ++sequence, intent: "follow-up", correction: "workflow", run });
  expect(r.candidates()[0].issue).toBe("unsupported-finish");
  expect(JSON.stringify(r.candidates())).not.toContain("synthetic-marker");
  const before = { executed: true, passed: run.outcome !== "done" };
  const after = { executed: true, passed: r.review({ sequence: ++sequence, intent: "follow-up", run })?.status === "open" };
  expect(r.compare("unsupported-finish", before, after)).toBe("improved");
  expect(r.compare("retry", before, { ...after, executed: false })).toBe("unverified");
  r.delete();
  expect(r.candidates()).toEqual([]);
  r.disable();
  expect(r.review({ sequence: ++sequence, intent: "assignment" })).toBeUndefined();
});

it("never reopens verified work on a retry alone", () => {
  const r = localFeedbackReview();
  let sequence = 0;
  r.enable();
  const run = { outcome: "done", evidence_reported: true, finished_at: "2026-01-01T00:00:00Z" } as const;
  r.review({ sequence: ++sequence, intent: "assignment", run, observedResult: true });
  expect(r.review({ sequence: ++sequence, intent: "follow-up", run: { response_attempts: 2 } })?.status).toBe("done");
  expect(r.review({ sequence: ++sequence, intent: "follow-up", newEvidence: "result withdrawn" })).toMatchObject({ status: "open", reason: "result withdrawn" });
});

it("counts a callback and its fallback once, including late arrivals after reopening", () => {
  const review = localFeedbackReview();
  const signal = { sequence: 1, intent: "assignment", correction: "workflow" } as const;
  expect(review.review(signal)).toBeUndefined();
  expect(review.candidates()).toEqual([]);
  review.enable();
  expect(review.review(signal)?.notify).toBe(true);
  expect(review.review(signal)).toBeUndefined();
  expect(review.candidates()).toEqual([]);
  const finish = { sequence: 2, intent: "follow-up", observedResult: true,
    run: { outcome: "done", evidence_reported: true, finished_at: "2026-01-01T00:00:00Z" } } as const;
  expect(review.review(finish)?.status).toBe("done");
  expect(review.review({ sequence: 3, intent: "follow-up", newEvidence: "acceptance check failed" })?.status).toBe("open");
  expect(review.review(finish)).toBeUndefined();
  expect(review.review({ sequence: 4, intent: "follow-up" })?.status).toBe("open");
  review.disable();
  expect(review.review(signal)).toBeUndefined();
  expect(review.candidates()).toEqual([]);
});
