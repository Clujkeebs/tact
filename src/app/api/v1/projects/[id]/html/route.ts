import { authenticateApiRequest, errorResponse } from "@/lib/api/http";
import { projectHtml, requireProject } from "@/lib/projects/service";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Agents: the project as a finished, self-contained HTML file. */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const store = getStore();
    const auth = await authenticateApiRequest(request, store);
    if (!auth.ok) return auth.response;
    const project = await requireProject(store, auth.user.id, (await context.params).id);
    return new Response(projectHtml(project), {
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
