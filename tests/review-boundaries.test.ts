import { expect, it } from "vitest";
import { coverage, ownerFooter, ownerQueue } from "../src/lib/agent/review-boundaries";

it("offers one verified owner action and suppresses its duplicates until eligible", () => {
  const early = { action: "confirm scope", deadline: 3, ownerOnly: true, confirmedOutstanding: true } as const;
  const late = { ...early, action: "approve draft", deadline: 5 } as const;
  expect(ownerFooter([late, early, early], 1, false)).toBe(early.action);
  expect(ownerFooter([early], 1, true)).toBeUndefined();
  for (const disposition of ["ack", "dismiss"] as const) {
    expect(ownerFooter([early, { ...early, disposition }, late], 1, false)).toBe(late.action);
  }
  expect(ownerFooter([{ ...early, confirmedOutstanding: false }, { ...late, ownerOnly: false }], 1, false)).toBeUndefined();
  expect(ownerFooter([{ ...early, snoozeUntil: 2 }], 1, false)).toBeUndefined();
  expect(ownerFooter([{ ...early, snoozeUntil: 2 }], 2, false)).toBe(early.action);
});

it("reviews coverage and schedule bounds without executing anything", () => {
  const plan = { intervalMs: 10, end: 50, maxRuns: 3, budgetCents: 6, costPerRunCents: 2, authorized: true };
  expect(coverage([], plan, 20)).toEqual({ runs: 3, findings: ["missing"] });
  expect(coverage([{ lastRun: 19, observedResult: true }], plan, 20).findings).toEqual([]);
  expect(coverage([{ lastRun: 2, failed: true }, {}], { ...plan, authorized: false, budgetCents: 5 }, 20).findings)
    .toEqual(expect.arrayContaining(["duplicate", "failing", "stale", "no evidence", "owner access required", "over limit"]));
  expect(coverage([], plan, 50).findings).toContain("ended");
  expect(coverage([], { ...plan, intervalMs: 0 }, 20).findings).toContain("invalid limits");
});

it("retains acknowledgements across turns until undo or verified resolution", () => {
  const q = ownerQueue();
  const item = { action: "restore access", deadline: 8, ownerOnly: true, confirmedOutstanding: true } as const;
  q.set(item.action, "ack");
  for (const now of [1, 2]) expect(q.footer([item], now, false)).toBeUndefined();
  q.set(item.action, "undo");
  expect(q.footer([item], 3, false)).toBe(item.action);
  q.set(item.action, 5);
  expect(q.footer([item], 4, false)).toBeUndefined();
  expect(q.footer([item], 5, false)).toBe(item.action);
  q.set(item.action, "dismiss");
  expect(q.footer([{ ...item, confirmedOutstanding: false }], 6, false)).toBeUndefined();
  expect(q.footer([item], 7, false)).toBe(item.action);
});
