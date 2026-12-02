import { AuthError, errorResponse, isSameOrigin, json, preflight, readJson } from "@/lib/api/http";
import { getSessionUser } from "@/lib/auth/server";
import { keyPepper } from "@/lib/env";
import { generateApiKey, displayKey } from "@/lib/keys";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Create the account's first API key. Rotate once one exists. */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");
    const user = await getSessionUser();
    if (!user) throw new AuthError("Sign in to create an API key.");

    const store = getStore();
    const active = (await store.listApiKeys(user.id)).filter((key) => !key.revoked_at);
    if (active.length > 0) {
      return json(
        {
          ok: false,
          error: {
            code: "key_exists",
            message: "You already have an active key. Rotate it to get a new one — the old key stops working immediately.",
            masked: displayKey(active[0]),
          },
        },
        409,
      );
    }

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
      key: { plain: generated.plain, masked: displayKey(record), created_at: record.created_at },
      warning: "Copy this key now. It is shown once and cannot be recovered.",
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function OPTIONS() {
  return preflight();
}
