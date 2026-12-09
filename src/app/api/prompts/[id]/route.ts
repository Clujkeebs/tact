import { AuthError, errorResponse, isSameOrigin, json } from "@/lib/api/http";
import { getSessionUser } from "@/lib/auth/server";
import { NotFoundError } from "@/lib/errors";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");
    const user = await getSessionUser();
    if (!user) throw new AuthError("Sign in to manage prompts.");
    const deleted = await getStore().deleteSavedPrompt(user.id, (await context.params).id);
    if (!deleted) throw new NotFoundError("That prompt does not exist or is not yours.");
    return json({ ok: true }, 200, { "Cache-Control": "private, no-store" });
  } catch (error) {
    return errorResponse(error);
  }
}
