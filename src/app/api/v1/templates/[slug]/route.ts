import { errorResponse, json, preflight } from "@/lib/api/http";
import { NotFoundError } from "@/lib/errors";
import { appUrl } from "@/lib/env";
import { enforcePublicPromptLimit } from "@/lib/prompts/http";
import { buildTemplate } from "@/lib/templates/catalog";
import { getLibraryEntry } from "@/lib/templates/library";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** One template as an editable page document (the same shape Studio uses). */
export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    enforcePublicPromptLimit(request);
    const slug = (await context.params).slug;
    const entry = getLibraryEntry(slug);
    if (!entry) throw new NotFoundError(`No template "${slug}". Browse GET /api/v1/templates.`);
    const base = appUrl().replace(/\/$/, "");
    return json({ ok: true, slug, title: entry.title, grade: entry.grade, score: entry.score, html: `${base}/templates/${slug}/html`, doc: buildTemplate(entry) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function OPTIONS() {
  return preflight();
}
