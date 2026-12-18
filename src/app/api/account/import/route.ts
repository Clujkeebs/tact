import { clientIp, errorResponse, isSameOrigin, json, readJsonObject } from "@/lib/api/http";
import { loadCurrentAccount } from "@/lib/account";
import { importContext } from "@/lib/agent/import-context";
import { getSessionUser } from "@/lib/auth/server";
import { appUrl } from "@/lib/env";
import { AuthError, ValidationError } from "@/lib/errors";
import { checkRateLimit } from "@/lib/ratelimit";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Upload a CLAUDE.md, AGENTS.md or memory export from the dashboard: every line becomes a memory. */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) throw new AuthError("Cross-origin request rejected.", 403, "invalid_origin");
    const bucket = checkRateLimit(`account-import:${clientIp(request)}`, 10, 60_000);
    if (!bucket.allowed) {
      return json({ ok: false, error: { code: "rate_limited", message: "Too many uploads. Try again in a minute." } }, 429, {
        "Retry-After": String(bucket.retryAfterSeconds),
      });
    }
    const user = await getSessionUser();
    if (!user) throw new AuthError("Sign in first.", 401, "unauthorized");
    const body = await readJsonObject(request, 70_000);
    if (typeof body.text !== "string" || body.text.trim().length < 4) throw new ValidationError("Paste or upload some text first.", []);
    const account = await loadCurrentAccount(user);
    const result = await importContext(getStore(), user.id, account.plan, { text: body.text }, { appUrl: appUrl() });
    return json({ ok: true, ...result });
  } catch (error) {
    return errorResponse(error);
  }
}
