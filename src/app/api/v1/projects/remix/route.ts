import { authenticateApiRequest, errorResponse, json, preflight, readJsonObject } from "@/lib/api/http";
import { appUrl } from "@/lib/env";
import { remixToProject } from "@/lib/projects/remix-handler";
import { projectView } from "@/lib/projects/service";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Agents: remix a URL or HTML into a Studio project the user can open. */
export async function POST(request: Request) {
  try {
    const store = getStore();
    const auth = await authenticateApiRequest(request, store);
    if (!auth.ok) return auth.response;
    const { project, kept, dropped } = await remixToProject(store, auth.user.id, await readJsonObject(request, 1_100_000), "agent", auth.account.admin);
    return json({ ok: true, project: projectView(project, { appUrl: appUrl() }), kept, dropped }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function OPTIONS() {
  return preflight();
}
