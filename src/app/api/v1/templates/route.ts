import { json, preflight } from "@/lib/api/http";

export function GET() {
  return json({
    ok: false,
    error: { code: "templates_retired", message: "Generated templates retired. Visit /references for design notes." },
  }, 410, { "X-Robots-Tag": "noindex" });
}

export function OPTIONS() {
  return preflight();
}
