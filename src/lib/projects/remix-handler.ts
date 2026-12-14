import { RateLimitError, ValidationError, ApiError } from "../errors";
import { UnsafeUrlError } from "../fetch-safe";
import { checkRateLimit } from "../ratelimit";
import type { Store } from "../store/types";
import { remixSite, RemixInput } from "./remix";
import { createProject } from "./service";

/** Remix fetches a page, so each account gets 20 an hour (admins 200). */
const REMIX_LIMIT = 20;
const ADMIN_REMIX_LIMIT = 200;

export async function remixToProject(store: Store, userId: string, raw: unknown, by: "user" | "agent", admin = false) {
  const limit = admin ? ADMIN_REMIX_LIMIT : REMIX_LIMIT;
  const rate = checkRateLimit(`remix:${userId}`, limit, 60 * 60_000);
  if (!rate.allowed) throw new RateLimitError(`That's ${limit} remixes this hour; try again in ${Math.ceil(rate.retryAfterSeconds / 60)} minute${Math.ceil(rate.retryAfterSeconds / 60) === 1 ? "" : "s"}.`, rate.retryAfterSeconds);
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
    name: result.reference ? `${result.doc.brand.name} — in the style of ${new URL(result.reference.url).hostname.replace(/^www\./, "")}` : `${result.doc.brand.name} — remix`,
    by,
    admin,
    summary: `${result.source.url ? `Remixed ${result.source.url}` : parsed.data.business ? "Built from your brief" : "Remixed pasted HTML"}: kept ${result.kept.join(", ") || "the headline"}${
      result.reference ? `; borrowed ${result.reference.borrowed.join(", ")} from ${result.reference.url}` : ""
    }`.slice(0, 480),
  });
  return { project, kept: result.kept, dropped: result.dropped, reference: result.reference ?? null, image_briefs: result.doc.images ?? null };
}
