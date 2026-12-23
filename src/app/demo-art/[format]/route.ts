import { AD_FORMATS, savedKit } from "@/components/design-strip";

// Only the four fixed, public home examples. Never accept a brief or render
// caller-provided SVG here. Custom previews stay in the visitor's tab.
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return AD_FORMATS.map(format => ({ format: format + ".svg" }));
}

export async function GET(_request: Request, context: { params: Promise<{ format: string }> }) {
  const { format } = await context.params;
  const ad = savedKit()?.ads.find(item => item.format + ".svg" === format);
  if (!ad || !("svg" in ad)) return new Response(null, { status: 404 });
  return new Response(ad.svg, { headers: {
    "Content-Type": "image/svg+xml",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "public, max-age=3600",
  } });
}
