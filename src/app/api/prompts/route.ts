import { AuthError, errorResponse, isSameOrigin, json, readJsonObject } from "@/lib/api/http";
import { getSessionUser } from "@/lib/auth/server";
import { ApiError, ValidationError } from "@/lib/errors";
import { mcpNameForSaved, SAVED_PROMPT_LIMIT, SavedPromptInput } from "@/lib/prompts/saved";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRIVATE = { "Cache-Control": "private, no-store" };

function view(prompt: { id: string; name: string; title: string; body: string; base: string | null; updated_at: string }) {
  return { ...prompt, mcp_name: mcpNameForSaved(prompt.name) };
}

/** The signed-in account's saved prompts (dashboard). */
export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) throw new AuthError("Sign in to see your prompts.");
    const prompts = await getStore().listSavedPrompts(user.id);
    return json({ ok: true, limit: SAVED_PROMPT_LIMIT, prompts: prompts.map(view) }, 200, PRIVATE);
  } catch (error) {
    return errorResponse(error);
  }
}

/** Create or update (by name) a saved prompt. */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");
    const user = await getSessionUser();
    if (!user) throw new AuthError("Sign in to save prompts.");
    const parsed = SavedPromptInput.safeParse(await readJsonObject(request, 32_000));
    if (!parsed.success) throw new ValidationError("Check the highlighted fields.", parsed.error.issues);

    const saved = await getStore().upsertSavedPrompt(
      { userId: user.id, ...parsed.data, base: parsed.data.base ?? null },
      SAVED_PROMPT_LIMIT,
    );
    if (!saved) {
      throw new ApiError(409, "prompt_limit_reached", `You can keep ${SAVED_PROMPT_LIMIT} prompts. Delete one to save another.`);
    }
    return json({ ok: true, prompt: view(saved) }, 200, PRIVATE);
  } catch (error) {
    return errorResponse(error);
  }
}
