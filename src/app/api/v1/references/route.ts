import { appUrl } from "@/lib/env";
import { visualResults } from "@/lib/visual-library";

// Public catalog only. No fetch, session, user content or caller-controlled origin.
export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const q = params.get("q") ?? "";
  const page = Number(params.get("page") ?? 1);
  if (q.length > 80 || !Number.isInteger(page) || page < 1 || page > 100)
    return Response.json({error:"Use up to 80 characters and a page from 1 to 100."},{status:400});
  return Response.json(visualResults(appUrl(), q, page), {headers:{"X-Robots-Tag":"noindex"}});
}
