import { z } from "zod";
import { AuthError, errorResponse, isSameOrigin, json, readJsonObject } from "@/lib/api/http";
import { getSessionUser } from "@/lib/auth/server";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { isAdmin } from "@/lib/leads";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ status: z.enum(["new", "done"]) });

/** Mark a lead handled or new. Admins only (the owner plus ADMIN_EMAILS). */
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");
    const user = await getSessionUser();
    if (!user) throw new AuthError("Sign in first.");
    if (!isAdmin(user.email)) throw new NotFoundError("Not found.");
    const parsed = Body.safeParse(await readJsonObject(request, 1_000));
    if (!parsed.success) throw new ValidationError("status must be new or done.", parsed.error.issues);
    const updated = await getStore().setLeadStatus((await context.params).id, parsed.data.status);
    if (!updated) throw new NotFoundError("No such lead.");
    return json({ ok: true }, 200, { "Cache-Control": "private, no-store" });
  } catch (error) {
    return errorResponse(error);
  }
}
