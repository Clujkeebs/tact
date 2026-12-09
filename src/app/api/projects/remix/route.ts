import { AuthError, errorResponse, isSameOrigin, json, readJsonObject } from "@/lib/api/http";
import { getSessionUser } from "@/lib/auth/server";
import { appUrl } from "@/lib/env";
import { remixToProject } from "@/lib/projects/remix-handler";
import { projectView } from "@/lib/projects/service";
import { getStore } from "@/lib/store";
import { isAdmin } from "@/lib/leads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Studio: remix a URL (or pasted HTML) into a new project. */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");
    const user = await getSessionUser();
    if (!user) throw new AuthError("Sign in to remix a site.");
    const { project, kept, dropped } = await remixToProject(getStore(), user.id, await readJsonObject(request, 1_100_000), "user", isAdmin(user.email));
    return json({ ok: true, project: projectView(project, { includeDoc: false, appUrl: appUrl() }), kept, dropped }, 201, { "Cache-Control": "private, no-store" });
  } catch (error) {
    return errorResponse(error);
  }
}
