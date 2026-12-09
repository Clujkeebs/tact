import { authenticateApiRequest, errorResponse, json, preflight } from "@/lib/api/http";
import { appUrl } from "@/lib/env";
import { promptCatalogue } from "@/lib/prompts";
import { enforcePublicPromptLimit } from "@/lib/prompts/http";
import { mcpNameForSaved } from "@/lib/prompts/saved";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The workflow prompt catalogue. Public; with a bearer key the response also
 * lists the account's saved prompts under the names MCP serves them as.
 */
export async function GET(request: Request) {
  try {
    const base = appUrl();
    let saved: unknown[] | undefined;
    if (request.headers.get("authorization")) {
      const store = getStore();
      const auth = await authenticateApiRequest(request, store);
      if (!auth.ok) return auth.response;
      saved = (await store.listSavedPrompts(auth.user.id)).map((prompt) => ({
        name: mcpNameForSaved(prompt.name),
        title: prompt.title,
        base: prompt.base,
        updated_at: prompt.updated_at,
        body: prompt.body,
      }));
    } else {
      enforcePublicPromptLimit(request);
    }
    return json({
      ok: true,
      render: `POST ${base}/api/v1/prompts/{name} with {"arguments": {...}} (string values)`,
      reprompt: `POST ${base}/api/v1/reprompt with {"result": <audit_page or verify_fix JSON>, "attempt": 1}`,
      mcp: "Every prompt is also an MCP prompt on /api/mcp (slash commands in Claude Code).",
      prompts: promptCatalogue(),
      ...(saved ? { saved } : {}),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function OPTIONS() {
  return preflight();
}
