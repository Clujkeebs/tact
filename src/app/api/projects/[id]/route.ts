import { AuthError, errorResponse, isSameOrigin, json, readJsonObject } from "@/lib/api/http";
import { getSessionUser } from "@/lib/auth/server";
import { appUrl } from "@/lib/env";
import { NotFoundError } from "@/lib/errors";
import { patchProject, projectView, requireProject } from "@/lib/projects/service";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRIVATE = { "Cache-Control": "private, no-store" };
type Ctx = { params: Promise<{ id: string }> };

async function user() {
  const current = await getSessionUser();
  if (!current) throw new AuthError("Sign in to use Studio.");
  return current;
}

/**
 * Studio polls this. With ?since=<version> it answers {unchanged: true} until
 * someone (usually the agent) saves a newer version.
 */
export async function GET(request: Request, context: Ctx) {
  try {
    const owner = await user();
    const project = await requireProject(getStore(), owner.id, (await context.params).id);
    const since = Number(new URL(request.url).searchParams.get("since"));
    if (Number.isInteger(since) && since >= project.version) return json({ ok: true, unchanged: true, version: project.version }, 200, PRIVATE);
    return json({ ok: true, project: projectView(project, { appUrl: appUrl() }) }, 200, PRIVATE);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, context: Ctx) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");
    const owner = await user();
    const { project, warnings } = await patchProject(getStore(), owner.id, (await context.params).id, await readJsonObject(request, 64_000), "user");
    return json({ ok: true, project: projectView(project, { appUrl: appUrl() }), warnings }, 200, PRIVATE);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, context: Ctx) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");
    const owner = await user();
    if (!(await getStore().deleteProject(owner.id, (await context.params).id))) throw new NotFoundError("No such project on this account.");
    return json({ ok: true }, 200, PRIVATE);
  } catch (error) {
    return errorResponse(error);
  }
}
