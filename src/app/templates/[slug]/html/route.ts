import { parseTemplateSlug } from "@/lib/templates/catalog";

export async function GET(_request: Request, {params}: {params: Promise<{slug:string}>}) {
  const known = Boolean(parseTemplateSlug((await params).slug));
  return new Response(known ? "Generated templates retired. Visit /references for design notes." : "Not found", {
    status: known ? 410 : 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex" },
  });
}
