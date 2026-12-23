import { z } from "zod";
import { cleanText } from "./memory";

const label = z.string().max(100).overwrite(cleanText).min(2);
const count = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
export const ReadLimit = z.strictObject({
  max_reads: count.max(50),
  max_bytes: count.max(8_000_000),
});
export const ReadCount = z.strictObject({ reads: count, bytes: count });
export const ReadProposal = z.strictObject({
  limit: ReadLimit, used: ReadCount.optional(), next_bytes: count.optional(),
});

export function preflight(input: z.output<typeof ReadProposal>) {
  const { used, limit, next_bytes } = input;
  if (!used || next_bytes === undefined) return "stop_unknown";
  if (used.reads >= limit.max_reads || next_bytes > limit.max_bytes - used.bytes) return "stop_limit";
  return "within_reported_limit";
}

export const Step = z.strictObject({
  change: label.min(3), excluded: label, check: label, size: label, reads: ReadLimit,
  metric: z.strictObject({ name: label.max(80), before: z.number(), target: z.number(),
    direction: z.enum(["at_most", "at_least"]) }).optional(),
});
export const StepResult = z.strictObject({
  check: label, unchanged: z.boolean(), used: ReadCount.optional(),
  observed: z.string().max(180).overwrite(cleanText).min(8), passed: z.boolean(),
});
type Metric = { name: string; before: number; after: number };

export function reviewStep(step: z.output<typeof Step>, receipt: z.output<typeof StepResult> | undefined, metrics: Metric[]) {
  const gaps: string[] = [];
  if (!receipt?.unchanged || receipt.check !== step.check) gaps.push("original check requires review");
  if (!receipt?.passed) gaps.push("step result");
  if (!receipt?.used || receipt.used.reads > step.reads.max_reads || receipt.used.bytes > step.reads.max_bytes) gaps.push("read budget");
  if (step.metric) {
    const { name, before, target, direction } = step.metric;
    const matches = metrics.filter(m => m.name === name);
    if (matches.length !== 1 || matches[0].before !== before ||
      (direction === "at_most" ? matches[0].after > target : matches[0].after < target)) gaps.push("original metric target");
  }
  return gaps;
}
