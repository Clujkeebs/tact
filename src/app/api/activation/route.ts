import type { ActivationResponse } from "@/lib/activation";
import { errorResponse, json } from "@/lib/api/http";
import { getSessionUser } from "@/lib/auth/server";
import { loadActivation } from "@/lib/dashboard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Live activation check for the dashboard. Session-authenticated, read-only and
 * deliberately tiny: the client polls it until the account has one *completed*
 * call. It never returns a key, a hash or an email.
 */
export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return json(
        { ok: false, error: { code: "unauthenticated", message: "Sign in to check activation." } },
        401,
      );
    }

    const body: ActivationResponse = { ok: true, ...(await loadActivation(user.id)) };
    return json(body);
  } catch (error) {
    return errorResponse(error);
  }
}
