import { expect, it } from "vitest";
import { inspectSample, sample } from "../src/lib/projects/qa-sample";

it("keeps the two checks fixed and the original intact across a preview repair", () => {
  const first = inspectSample(false);
  const next = inspectSample(true);
  expect(first.checks.map(c => c.passed)).toEqual([false, false]);
  expect(next.checks.map(c => c.passed)).toEqual([true, true]);
  expect(first.checks.map(c => c.expected)).toEqual(next.checks.map(c => c.expected));
  expect(inspectSample(false)).toEqual(first);
  expect(Object.isFrozen(sample)).toBe(true);
});
