import { AuthError, errorResponse, isSameOrigin, json, readJsonObject } from "@/lib/api/http";
import { getSessionUser } from "@/lib/auth/server";
import { appUrl } from "@/lib/env";
import { ValidationError } from "@/lib/errors";
import { createProject, CreateProjectInput, projectView } from "@/lib/projects/service";
import { getStore } from "@/lib/store";
import { isAdmin } from "@/lib/leads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRIVATE = { "Cache-Control": "private, no-store" };

/** Studio: the signed-in account's projects. */
export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) throw new AuthError("Sign in to see your projects.");
    const projects = await getStore().listProjects(user.id);
    return json({ ok: true, projects: projects.map((p) => projectView(p, { includeDoc: false, appUrl: appUrl() })) }, 200, PRIVATE);
  } catch (error) {
    return errorResponse(error);
  }
}

/** Studio: start a project from a template slug or a blank page kind. */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");
    const user = await getSessionUser();
    if (!user) throw new AuthError("Sign in to use Studio.");
    const parsed = CreateProjectInput.safeParse(await readJsonObject(request, 4_000));
    if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? "Invalid project.", parsed.error.issues);
    const project = await createProject(getStore(), user.id, { ...parsed.data, by: "user", admin: isAdmin(user.email) });
    return json({ ok: true, project: projectView(project, { appUrl: appUrl() }) }, 201, PRIVATE);
  } catch (error) {
    return errorResponse(error);
  }
}
