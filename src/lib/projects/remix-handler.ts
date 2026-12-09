import { RateLimitError, ValidationError, ApiError } from "../errors";
import { UnsafeUrlError } from "../fetch-safe";
import { checkRateLimit } from "../ratelimit";
import type { Store } from "../store/types";
import { remixSite, RemixInput } from "./remix";
import { createProject } from "./service";

/** Remix fetches a page, so each account gets 20 an hour. */
const REMIX_LIMIT = 20;

export async function remixToProject(store: Store, userId: string, raw: unknown, by: "user" | "agent") {
  const rate = checkRateLimit(`remix:${userId}`, REMIX_LIMIT, 60 * 60_000);
  if (!rate.allowed) throw new RateLimitError(`That's ${REMIX_LIMIT} remixes this hour; try again in ${Math.ceil(rate.retryAfterSeconds / 60)} minutes.`, rate.retryAfterSeconds);
  const parsed = RemixInput.safeParse(raw);
  if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? "Invalid remix.", parsed.error.issues);
  let result;
  try {
    result = await remixSite(parsed.data);
  } catch (error) {
    if (error instanceof UnsafeUrlError) throw new ApiError(422, "remix_fetch_failed", error.message);
    throw error;
  }
  const project = await createProject(store, userId, {
    doc: result.doc,
    sourceUrl: result.source.url ?? undefined,
    name: `${result.doc.brand.name} — remix`,
    by,
    summary: `Remixed ${result.source.url ?? "pasted HTML"}: kept ${result.kept.join(", ") || "the headline"}`,
  });
  return { project, kept: result.kept, dropped: result.dropped };
}
