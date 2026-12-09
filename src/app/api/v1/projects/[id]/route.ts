import { authenticateApiRequest, errorResponse, json, preflight, readJsonObject } from "@/lib/api/http";
import { appUrl } from "@/lib/env";
import { patchProject, projectView, requireProject } from "@/lib/projects/service";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Agents: read one project, including its page document. */
export async function GET(request: Request, context: Ctx) {
  try {
    const store = getStore();
    const auth = await authenticateApiRequest(request, store);
    if (!auth.ok) return auth.response;
    const project = await requireProject(store, auth.user.id, (await context.params).id);
    return json({ ok: true, project: projectView(project, { appUrl: appUrl() }) });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Agents: apply a patch ({set, restyle, kind, summary}); the person sees it live in Studio. */
export async function PATCH(request: Request, context: Ctx) {
  try {
    const store = getStore();
    const auth = await authenticateApiRequest(request, store);
    if (!auth.ok) return auth.response;
    const { project, warnings } = await patchProject(store, auth.user.id, (await context.params).id, await readJsonObject(request, 64_000), "agent");
    return json({ ok: true, project: projectView(project, { includeDoc: false, appUrl: appUrl() }), warnings });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function OPTIONS() {
  return preflight();
}
