import { authenticateApiRequest, errorResponse, json, preflight, readJsonObject } from "@/lib/api/http";
import { appUrl } from "@/lib/env";
import { ValidationError } from "@/lib/errors";
import { createProject, CreateProjectInput, projectView } from "@/lib/projects/service";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Agents: list the key owner's Studio projects. */
export async function GET(request: Request) {
  try {
    const store = getStore();
    const auth = await authenticateApiRequest(request, store);
    if (!auth.ok) return auth.response;
    const projects = await store.listProjects(auth.user.id);
    return json({ ok: true, projects: projects.map((p) => projectView(p, { includeDoc: false, appUrl: appUrl() })) });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Agents: create a project from a template slug or a page kind. */
export async function POST(request: Request) {
  try {
    const store = getStore();
    const auth = await authenticateApiRequest(request, store);
    if (!auth.ok) return auth.response;
    const parsed = CreateProjectInput.safeParse(await readJsonObject(request, 4_000));
    if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? "Invalid project.", parsed.error.issues);
    const project = await createProject(store, auth.user.id, { ...parsed.data, by: "agent", admin: auth.account.admin });
    return json({ ok: true, project: projectView(project, { appUrl: appUrl() }) }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function OPTIONS() {
  return preflight();
}
