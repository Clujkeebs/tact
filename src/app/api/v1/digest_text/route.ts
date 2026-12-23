import { DIGESTS_PER_HOUR, digestText, type DigestTextInput } from "@/lib/agent/digest";
import { withAccountLock } from "@/lib/agent/lock";
import { authenticateApiRequest, errorResponse, json, maxJsonBodyBytes, preflight, readJsonObject } from "@/lib/api/http";
import { RateLimitError } from "@/lib/errors";
import { checkRateLimit } from "@/lib/ratelimit";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * digest_text over REST, for a script that has the log or document at hand.
 * It has its own route because it is free and account scoped, unlike the
 * metered design tools that share /api/v1/[tool].
 */
export async function POST(request: Request) {
  try {
    const store = getStore();
    const auth = await authenticateApiRequest(request, store);
    if (!auth.ok) return auth.response;
    const userId = auth.user.id;
    // The same counter as the MCP tool, so the two together stay under one limit.
    const rate = checkRateLimit(`digests:${userId}`, DIGESTS_PER_HOUR, 60 * 60_000);
    if (!rate.allowed) throw new RateLimitError(`That's ${DIGESTS_PER_HOUR} digests this hour; try again later.`, rate.retryAfterSeconds);
    const input = (await readJsonObject(request, maxJsonBodyBytes("digest_text"))) as unknown as DigestTextInput;
    // digestText checks the input itself and says which field is wrong.
    const result = await withAccountLock(userId, () => digestText(store, userId, input, { now: new Date() }));
    return json({ ok: true, ...result });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function OPTIONS() {
  return preflight();
}
