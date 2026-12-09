import { z } from "zod";
import {
  describePrompt,
  findPrompt,
  missingArguments,
  PromptArgumentError,
  PROMPTS,
  type PromptArgs,
} from "./library";
import { buildReprompt, DEFAULT_MAX_ATTEMPTS, type Reprompt } from "./reprompt";

export { describePrompt, findPrompt, PromptArgumentError, PROMPTS };
export type { PromptArgs, Reprompt };

export interface RenderedPrompt {
  name: string;
  title: string;
  text: string;
  /** Present for `reprompt`: the structured decision behind the text. */
  reprompt?: Reprompt;
}

/**
 * Render a library prompt with string arguments, as MCP clients send them.
 * Throws PromptArgumentError for a missing required argument; returns null for
 * an unknown name so each caller can answer 404 in its own format.
 */
export function renderPrompt(name: string, args: PromptArgs): RenderedPrompt | null {
  const prompt = findPrompt(name);
  if (!prompt) return null;
  const missing = missingArguments(prompt, args);
  if (missing.length > 0) {
    throw new PromptArgumentError(`Missing required argument${missing.length === 1 ? "" : "s"}: ${missing.join(", ")}.`, missing);
  }
  if (prompt.name === "reprompt") {
    const attempt = Number.parseInt(args.attempt ?? "", 10);
    const reprompt = buildReprompt({
      result: args.result,
      attempt: Number.isInteger(attempt) && attempt >= 1 && attempt <= 20 ? attempt : undefined,
      max_attempts: DEFAULT_MAX_ATTEMPTS,
      goal: args.goal?.trim() ? args.goal.trim().slice(0, 200) : undefined,
    });
    return { name: prompt.name, title: prompt.title, text: reprompt.prompt, reprompt };
  }
  return { name: prompt.name, title: prompt.title, text: prompt.render(args) };
}

/** Body for POST /api/v1/prompts/{name}: string arguments only, like MCP. */
export const RenderPromptBody = z.object({
  arguments: z.record(z.string(), z.string().max(250_000)).default({}),
});

export function promptCatalogue() {
  return PROMPTS.map(describePrompt);
}
