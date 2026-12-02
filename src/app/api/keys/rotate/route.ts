import { AuthError, errorResponse, isSameOrigin, json, preflight } from "@/lib/api/http";
import { getSessionUser } from "@/lib/auth/server";
import { keyPepper } from "@/lib/env";
import { displayKey, generateApiKey } from "@/lib/keys";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Revoke every active key and issue exactly one new one. */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");
    const user = await getSessionUser();
    if (!user) throw new AuthError("Sign in to rotate your API key.");

    const store = getStore();
    const revoked = await store.revokeApiKeys(user.id);
    const generated = generateApiKey(keyPepper());
    const record = await store.createApiKey({
      userId: user.id,
      name: "default",
      hash: generated.hash,
      prefix: generated.prefix,
      lastFour: generated.lastFour,
    });

    return json({
      ok: true,
      revoked_count: revoked,
      key: { plain: generated.plain, masked: displayKey(record), created_at: record.created_at },
      warning: "The previous key is now invalid. Copy this one now — it is shown once.",
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function OPTIONS() {
  return preflight();
}
