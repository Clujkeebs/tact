import { checkRateLimit } from "../ratelimit";
import { clientIp } from "../api/http";
import { RateLimitError } from "../errors";

/**
 * Prompt rendering and reprompts are free and need no key, so they are
 * limited per IP instead: generous for an agent loop, useless for a flood.
 */
export const PUBLIC_PROMPT_LIMIT_PER_MINUTE = 60;

export function enforcePublicPromptLimit(request: Request, now = Date.now()): void {
  const rate = checkRateLimit(`prompts:${clientIp(request)}`, PUBLIC_PROMPT_LIMIT_PER_MINUTE, 60_000, now);
  if (!rate.allowed) {
    throw new RateLimitError(
      `Too many prompt requests from this address; wait ${rate.retryAfterSeconds}s.`,
      rate.retryAfterSeconds,
    );
  }
}
