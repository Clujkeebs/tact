import { z } from "zod";
import { PROMPTS } from "./library";

/**
 * Saved prompts: an account's own briefs, kept in the database and served to
 * that account's agent as MCP prompts named `my_<name>`. Validation lives here
 * so the API route, the store adapters and the dashboard agree on the limits.
 */

export const SAVED_PROMPT_LIMIT = 50;
export const SAVED_PROMPT_BODY_MAX = 8000;
export const SAVED_PROMPT_PREFIX = "my_";

const LIBRARY_NAMES = PROMPTS.map((prompt) => prompt.name) as [string, ...string[]];

export const SavedPromptInput = z.object({
  name: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9_-]{1,47}$/, "Use 2–48 lowercase letters, digits, hyphens or underscores, starting with a letter or digit."),
  title: z.string().trim().min(2).max(80),
  body: z.string().trim().min(20, "Write at least 20 characters.").max(SAVED_PROMPT_BODY_MAX),
  base: z.enum(LIBRARY_NAMES).nullish(),
});
export type SavedPromptInput = z.infer<typeof SavedPromptInput>;

export function mcpNameForSaved(name: string): string {
  return `${SAVED_PROMPT_PREFIX}${name.replace(/-/g, "_")}`;
}
