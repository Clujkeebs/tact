import { isSameOrigin, json } from "@/lib/api/http";
import { getSessionUser } from "@/lib/auth/server";
import { revokeGrants } from "@/lib/oauth";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Disconnect one connected app (body: { id }) or all of them (body: {}). Session only. */
export async function DELETE(request: Request) {
  if (!isSameOrigin(request)) return json({ ok: false, error: { code: "forbidden", message: "Cross-site request refused." } }, 403);
  const user = await getSessionUser();
  if (!user) return json({ ok: false, error: { code: "unauthorized", message: "Sign in first." } }, 401);
  let id: string | undefined;
  try {
    const body = (await request.json()) as { id?: unknown };
    if (typeof body.id === "string") id = body.id;
  } catch {
    // An empty body means "disconnect everything".
  }
  return json({ ok: true, revoked: await revokeGrants(getStore(), user.id, id) });
}
