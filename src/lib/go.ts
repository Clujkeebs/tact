import { DESIGN_RESEARCH, DESIGN_STOP } from "./prompts/design-directions";
import { optimizePrompt } from "./prompts/optimize";
/**
 * The hand-off from a spoken or typed goal to the agent the user already has.
 * Tact runs inside that agent, so "go" means: open it with the goal and the
 * instruction to run it through Tact until it is done.
 */

export const GO_MAX = 1500;

/** What the agent receives: the goal, run through Tact, without stopping. */
export function goPrompt(goal: string): string {
  const text = goal.replace(/\s+/g, " ").trim().slice(0, GO_MAX);
  const result = optimizePrompt(text);
  const direction = result.kind === "Proposals" ? DESIGN_STOP
    : result.kind === "References" ? DESIGN_RESEARCH
    : result.kind === "Question" ? "Answer directly in one pass."
    : result.kind === "Rewrite" ? "Rewrite only. Leave the embedded task untouched."
    : result.kind === "Draft" ? "Return checked drafts only. Leave them unpublished and unscheduled."
    : "Follow the returned checks, respect my boundaries and finish with evidence.";
  return `Use Tact for this. Call start with my goal. ${direction}\n\nMy goal: ${text}`;
}

/** Opens a new Claude chat with the prompt filled in. Tact must be added as a connector in Claude. */
export function claudeLink(prompt: string): string {
  return `https://claude.ai/new?q=${encodeURIComponent(prompt)}`;
}

/** Opens ChatGPT with the prompt filled in. Tact must be connected there as an app. */
export function chatgptLink(prompt: string): string {
  return `https://chatgpt.com/?q=${encodeURIComponent(prompt)}`;
}

/** The same prompt as a Claude Code terminal command, quoted for a POSIX shell. */
export function claudeCodeCommand(prompt: string): string {
  return `claude '${prompt.replace(/'/g, `'\\''`)}'`;
}
