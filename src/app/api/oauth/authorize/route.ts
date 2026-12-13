import { isSameOrigin, json } from "@/lib/api/http";
import { getSessionUser } from "@/lib/auth/server";
import { sessionSecret } from "@/lib/env";
import { OAuthError, issueCode, parseAuthorize, redirectWith, verifyConsentToken } from "@/lib/oauth";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The consent form posts here. The request is re-validated from scratch, the
 * session must be present, and the consent token ties the approval to this
 * user and this exact request, so another site cannot approve on their behalf.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return json({ error: "forbidden" }, 403);
  const user = await getSessionUser();
  if (!user) return json({ error: "login_required", error_description: "Sign in and try again." }, 401);

  const form = await request.formData();
  const query = new URLSearchParams();
  for (const name of ["client_id", "redirect_uri", "code_challenge", "state", "resource"]) {
    const value = form.get(name);
    if (typeof value === "string" && value !== "") query.set(name, value);
  }
  query.set("response_type", "code");
  query.set("code_challenge_method", "S256");

  try {
    const secret = sessionSecret();
    const { params, client } = parseAuthorize(query, secret);
    if (!verifyConsentToken(form.get("consent"), user.id, params, secret)) {
      return json({ error: "invalid_request", error_description: "This approval page expired. Go back to your app and connect again." }, 400);
    }
    const target =
      form.get("decision") === "allow"
        ? redirectWith(params.redirect_uri, { code: await issueCode(getStore(), user.id, params, client), state: params.state })
        : redirectWith(params.redirect_uri, { error: "access_denied", error_description: "The user declined.", state: params.state });
    return new Response(null, { status: 303, headers: { Location: target, "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof OAuthError) return json({ error: error.code, error_description: error.message }, error.status);
    throw error;
  }
}
