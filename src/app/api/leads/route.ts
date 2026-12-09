import { errorResponse, isSameOrigin, json, readJsonObject, AuthError, clientIp } from "@/lib/api/http";
import { RateLimitError, ValidationError } from "@/lib/errors";
import { LeadInput } from "@/lib/leads";
import { checkRateLimit } from "@/lib/ratelimit";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Five submissions per address per ten minutes: plenty for a person, not for a script. */
const LIMIT = 5;
const WINDOW_MS = 10 * 60_000;

/** Waitlist sign-ups and contact messages from the site's own forms. */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");
    const rate = checkRateLimit(`leads:${clientIp(request)}`, LIMIT, WINDOW_MS);
    if (!rate.allowed) throw new RateLimitError(`Too many submissions; try again in ${rate.retryAfterSeconds}s.`, rate.retryAfterSeconds);

    const parsed = LeadInput.safeParse(await readJsonObject(request, 16_000));
    if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? "Check the form.", parsed.error.issues);
    const input = parsed.data;
    // A filled honeypot is a bot. Answer like a success so it learns nothing.
    if (input.website) return json({ ok: true, duplicate: false }, 200, { "Cache-Control": "no-store" });

    const { duplicate } = await getStore().createLead({
      kind: input.kind,
      email: input.email,
      name: input.kind === "contact" ? input.name : null,
      topic: input.kind === "contact" ? input.topic : null,
      plan: input.kind === "waitlist" ? (input.plan ?? null) : null,
      message: input.kind === "contact" ? input.message : null,
      source: input.source ?? null,
    });
    return json({ ok: true, duplicate }, 200, { "Cache-Control": "no-store" });
  } catch (error) {
    return errorResponse(error);
  }
}
