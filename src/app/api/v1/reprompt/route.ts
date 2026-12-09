import { errorResponse, json, preflight, readJsonObject } from "@/lib/api/http";
import { ValidationError } from "@/lib/errors";
import { enforcePublicPromptLimit } from "@/lib/prompts/http";
import { buildReprompt, RepromptInput } from "@/lib/prompts/reprompt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Turn an audit_page or verify_fix result (or a Tact error body) into the next
 * instruction for the agent. Free and deterministic; no key needed.
 */
export async function POST(request: Request) {
  try {
    enforcePublicPromptLimit(request);
    // An audit envelope with many findings stays well under this.
    const body = await readJsonObject(request, 1_000_000);
    const parsed = RepromptInput.safeParse(body);
    if (!parsed.success || parsed.data.result === undefined) {
      throw new ValidationError(
        "Send {\"result\": <audit_page or verify_fix JSON>, \"attempt\": 1}.",
        parsed.success ? [{ path: ["result"], message: "Required" }] : parsed.error.issues,
      );
    }
    return json({ ok: true, reprompt: buildReprompt(parsed.data) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function OPTIONS() {
  return preflight();
}
