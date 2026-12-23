import { sitemapIndexXml, xmlResponse } from "@/lib/sitemap";

export const dynamic = "force-static";

/** The sitemap index. Each kind of page has its own file, listed here. */
export function GET() {
  return xmlResponse(sitemapIndexXml());
}
