import { isToolName, TOOL_NAMES, TOOLS, type ToolName } from "./tools";
import type { Plan } from "./types";

/**
 * Plan gating that depends on the tool registry.
 *
 * `plans.ts` stays pure configuration; this module is the one direction that
 * reads both. Keeping the dependency here prevents the pricing page and other
 * plan consumers from importing every tool implementation.
 */

/** Tools that never consume quota on a given plan, derived from the registry. */
export function unlimitedToolsFor(plan: Plan): ToolName[] {
  return TOOL_NAMES.filter((tool) => TOOLS[tool].planGate.unlimitedFor.includes(plan));
}

export function isUnlimitedTool(plan: Plan, tool: string): boolean {
  return isToolName(tool) && TOOLS[tool].planGate.unlimitedFor.includes(plan);
}
