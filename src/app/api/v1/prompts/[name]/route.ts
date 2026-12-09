import { authenticateApiRequest, errorResponse, json, preflight, readJsonObject } from "@/lib/api/http";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { describePrompt, findPrompt, PromptArgumentError, PROMPTS, RenderPromptBody, renderPrompt } from "@/lib/prompts";
import { enforcePublicPromptLimit } from "@/lib/prompts/http";
import { mcpNameForSaved, SAVED_PROMPT_PREFIX } from "@/lib/prompts/saved";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function unknownPrompt(name: string): NotFoundError {
  return new NotFoundError(`Unknown prompt "${name}". Available: ${PROMPTS.map((prompt) => prompt.name).join(", ")}.`);
}

/** Describe one library prompt. */
export async function GET(request: Request, context: { params: Promise<{ name: string }> }) {
  try {
    enforcePublicPromptLimit(request);
    const name = (await context.params).name;
    const prompt = findPrompt(name);
    if (!prompt) throw unknownPrompt(name);
    return json({ ok: true, prompt: describePrompt(prompt) });
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * Render a prompt. Library prompts are public; `my_<name>` returns one of the
 * caller's saved prompts and needs their bearer key.
 */
export async function POST(request: Request, context: { params: Promise<{ name: string }> }) {
  try {
    const name = (await context.params).name;

    if (name.startsWith(SAVED_PROMPT_PREFIX)) {
      const store = getStore();
      const auth = await authenticateApiRequest(request, store);
      if (!auth.ok) return auth.response;
      const saved = (await store.listSavedPrompts(auth.user.id)).find((prompt) => mcpNameForSaved(prompt.name) === name);
      if (!saved) throw new NotFoundError(`You have no saved prompt named "${name}".`);
      return json({ ok: true, name, title: saved.title, text: saved.body });
    }

    enforcePublicPromptLimit(request);
    if (!findPrompt(name)) throw unknownPrompt(name);
    const raw = await readJsonObject(request, 300_000);
    const parsed = RenderPromptBody.safeParse(raw);
    if (!parsed.success) {
      throw new ValidationError("`arguments` must be an object of string values.", parsed.error.issues);
    }
    try {
      const rendered = renderPrompt(name, parsed.data.arguments);
      if (!rendered) throw unknownPrompt(name);
      return json({ ok: true, ...rendered });
    } catch (error) {
      if (error instanceof PromptArgumentError) {
        throw new ValidationError(error.message, error.missing.map((field) => ({ path: ["arguments", field], message: "Required" })));
      }
      throw error;
    }
  } catch (error) {
    return errorResponse(error);
  }
}

export async function OPTIONS() {
  return preflight();
}
