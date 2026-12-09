import { appUrl } from "@/lib/env";
import { buildTemplate } from "@/lib/templates/catalog";
import { getLibraryEntry } from "@/lib/templates/library";
import { renderPage } from "@/lib/templates/render";

export const dynamic = "force-static";

/** The raw template page, for previews and download. No script runs in it. */
export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const slug = (await context.params).slug;
  const entry = getLibraryEntry(slug);
  if (!entry) return new Response("Template not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const html = renderPage(buildTemplate(entry), { canonical: `${appUrl().replace(/\/$/, "")}/templates/${slug}` });
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
      "X-Robots-Tag": "noindex",
    },
  });
}
