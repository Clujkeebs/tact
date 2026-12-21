import { z } from "zod";
import { separateReviewer } from "../agent/reviewer";

export const stages = ["Research", "Draft", "Independent review"] as const;
export const statement = z.string().trim().min(3).max(180)
  .refine(s => !/[\p{Cc}\p{Cf}\p{Cs}]|@|https?:|bearer\s|password|api[_ -]?key|private key|gh[pousr]_|sk-/iu.test(s));
const step = z.strictObject({ input: statement, evidence: statement });
export const Pipeline = z.tuple([step, step, step]);
export type Plan = z.infer<typeof Pipeline>;

export function template(goal: string, proof: string): Plan {
  return [
    { input: goal, evidence: "Source and one limitation" },
    { input: "Use the findings to write for the approved audience", evidence: "Draft with source references" },
    { input: "Compare the draft with the brief and constraints", evidence: proof },
  ];
}

export const scenarios = {
  missing: "No research source",
  incomplete: "Missing draft",
  same: "Writer reviews own draft",
  rejected: "Reviewer requests changes",
  complete: "All sample references present",
} as const;
export type Scenario = keyof typeof scenarios;

// One pass, at most three sample receipts. Never interpret the owner's text as a command.
export function rehearse(plan: Plan, scenario: Scenario) {
  const refs = [scenario === "missing" ? "" : "sample-source", scenario === "incomplete" ? "" : "sample-draft", "sample-verdict"];
  const owners = ["researcher", "writer", scenario === "same" ? "writer" : "reviewer"];
  const receipts: { stage: string; owner: string; input: string; needs: string; reference: string; from: string }[] = [];
  for (const [index, stage] of stages.entries()) {
    const { input, evidence } = plan[index];
    const owner = owners[index];
    const blocked = !step.safeParse(plan[index]).success ? "Enter a short, non-sensitive input and evidence requirement."
      : index === 2 && !separateReviewer({ author: owners[1], reviewer: owner }) ? "Choose a reviewer other than the writer."
      : !refs[index] ? "Missing evidence — " + evidence
      : index === 2 && scenario === "rejected" ? "Revise the draft before another review."
      : null;
    receipts.push({ stage, owner, input, needs: evidence, reference: blocked ? "" : refs[index], from: refs[index - 1] ?? "Brief" });
    if (blocked) return { receipts, stop: stage + " · " + blocked };
  }
  return { receipts, stop: null };
}
