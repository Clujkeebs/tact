import { errorResponse, json, preflight } from "@/lib/api/http";
import { appUrl } from "@/lib/env";
import { enforcePublicPromptLimit } from "@/lib/prompts/http";
import { FILTERS, LIBRARY_SIZE, searchLibrary } from "@/lib/templates/library";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Browse the template library: ?kind=&industry=&style=&q=&page= . Public. */
export async function GET(request: Request) {
  try {
    enforcePublicPromptLimit(request);
    const url = new URL(request.url);
    const base = appUrl().replace(/\/$/, "");
    const result = searchLibrary({
      kind: url.searchParams.get("kind") ?? undefined,
      industry: url.searchParams.get("industry") ?? undefined,
      style: url.searchParams.get("style") ?? undefined,
      q: url.searchParams.get("q") ?? undefined,
      page: Number(url.searchParams.get("page")) || 1,
    });
    return json({
      ok: true,
      library_size: LIBRARY_SIZE,
      filters: FILTERS,
      total: result.total,
      page: result.page,
      pages: result.pages,
      templates: result.entries.map((entry) => ({
        slug: entry.slug,
        title: entry.title,
        kind: entry.kind,
        industry: entry.pack,
        style: entry.style,
        grade: entry.grade,
        score: entry.score,
        preview: `${base}/templates/${entry.slug}`,
        html: `${base}/templates/${entry.slug}/html`,
      })),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function OPTIONS() {
  return preflight();
}
