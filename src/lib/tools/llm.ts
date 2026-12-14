import Anthropic, { type APIError } from "@anthropic-ai/sdk";
import { z } from "zod";
import { anthropicConfig } from "../env";

/**
 * Model access for the one genuinely generative tool (`optimize_copy`).
 *
 * Everything else stays deterministic: cheaper, faster, and reproducible. When
 * no model is configured, or the call fails, the caller falls back to formula
 * variants, so the tool never fails because of the model. A failed call is not
 * silent: it is logged with its reason, and the caller is told it happened.
 */

/**
 * Cap on the reply. The JSON itself is well under 2,000 tokens, but current
 * models think before they answer and that thinking counts toward the cap even
 * though it is not returned. A cap sized for the JSON alone cuts the reply off.
 */
const MAX_TOKENS = 16_000;

/**
 * Wall-clock budget for the whole call, the retry and any wait before it
 * included. The demo route is cut off at 30 seconds, so the model has to
 * answer, or give way to the formulas, before then.
 */
const BUDGET_MS = 25_000;

const VariantSchema = z.object({
  text: z.string().min(2),
  framework: z.string().min(2),
  rationale: z.string().min(2),
  best_for: z.array(z.string()).default([]),
});

const ResponseSchema = z.object({ variants: z.array(VariantSchema).min(1) });

export interface LlmVariant {
  text: string;
  framework: string;
  rationale: string;
  best_for: string[];
}

export interface LlmCopyResult {
  variants: LlmVariant[];
  model: string;
  tokensIn: number;
  tokensOut: number;
}

export type LlmFailureReason =
  | "rejected" // 400: the request itself is wrong
  | "unauthorized" // 401 or 403: the key or its permissions
  | "model_not_found" // 404: the model id
  | "rate_limited" // 429
  | "timeout" // no answer inside the budget
  | "connection" // the request never got a response
  | "api_error" // any other status, in practice a 5xx
  | "refusal" // the model declined the brief
  | "truncated" // the reply hit the token cap before the JSON closed
  | "unparseable" // the reply was not the JSON we asked for
  | "unexpected";

export type LlmCopyOutcome =
  | { status: "ok"; result: LlmCopyResult }
  | { status: "not_configured" }
  | { status: "failed"; reason: LlmFailureReason };

interface LlmFailure {
  reason: LlmFailureReason;
  detail: string;
  status?: number;
  request_id?: string | null;
  /** Set when the failure will repeat on every call until someone changes something. */
  fix?: string;
}

export interface LlmCopyRequest {
  kind: string;
  product: string;
  audience?: string;
  benefit?: string;
  problem?: string;
  outcome?: string;
  proof?: string;
  tone?: string;
  current?: string;
  count: number;
  frameworks: string[];
}

const SYSTEM_PROMPT = `You are a senior conversion copywriter who writes for shipping product pages.

Rules:
- Write copy a skeptical operator would respect. No hype.
- Banned words: revolutionary, game-changing, unleash, supercharge, seamlessly, cutting-edge, world-class, empower.
- Never invent statistics, customer names, awards or logos. If the brief gives no proof, write without proof.
- Each variant must use a different framework from the allowed list.
- A headline is at most 12 words. A CTA is at most 6 words and starts with a verb. A value prop is at most 20 words.
- Write American English.
- The rationale explains why the structure works for this audience, in one sentence.

Return only JSON matching:
{"variants":[{"text":"...","framework":"PAS|AIDA|Specificity|Social proof|FAB|Risk reversal|Curiosity|Loss aversion|JTBD|Before-After-Bridge|4U|Benefit-led|Direct","rationale":"...","best_for":["..."]}]}`;

export async function generateCopyWithLlm(request: LlmCopyRequest): Promise<LlmCopyOutcome> {
  const config = anthropicConfig();
  if (!config) return { status: "not_configured" };

  const brief = {
    kind: request.kind,
    product: request.product,
    audience: request.audience ?? null,
    benefit: request.benefit ?? null,
    problem: request.problem ?? null,
    outcome: request.outcome ?? null,
    proof: request.proof ?? null,
    tone: request.tone ?? null,
    existing_copy_to_beat: request.current ?? null,
    variant_count: request.count,
    allowed_frameworks: request.frameworks,
  };

  let response: Anthropic.Message;
  try {
    const client = new Anthropic({
      apiKey: config.apiKey,
      baseURL: config.baseUrl,
      timeout: BUDGET_MS,
      maxRetries: 1,
    });
    response = await withinBudget(BUDGET_MS, (signal) =>
      client.messages.create(
        {
          // Only fields every current model accepts. In particular no temperature,
          // top_p or top_k: current models answer a non-default value with a 400.
          model: config.model,
          max_tokens: MAX_TOKENS,
          system: SYSTEM_PROMPT,
          messages: [
            {
              role: "user",
              content: `Brief:\n${JSON.stringify(brief, null, 2)}\n\nWrite exactly ${request.count} ${request.kind} variants.`,
            },
          ],
        },
        { signal },
      ),
    );
  } catch (error) {
    return failed(config.model, describeError(error));
  }

  // A refusal is an ordinary 200 whose content is empty or partial, so the stop
  // reason is read before the content. The SDK's types predate the value.
  const stopReason: string | null = response.stop_reason;
  if (stopReason === "refusal") {
    return failed(config.model, { reason: "refusal", detail: "The model declined this brief." });
  }

  // Read blocks by type: a reply can open with thinking blocks that carry no text.
  const text = response.content
    .map((block) => (block.type === "text" ? block.text : ""))
    .join("\n")
    .trim();
  const validated = ResponseSchema.safeParse(extractJson(text));
  if (!validated.success) {
    return failed(
      config.model,
      stopReason === "max_tokens"
        ? { reason: "truncated", detail: `The reply hit the ${MAX_TOKENS} token cap before the JSON was complete.` }
        : {
            reason: "unparseable",
            detail: `The reply was not the JSON asked for: ${validated.error.issues
              .slice(0, 3)
              .map((issue) => `${issue.path.map(String).join(".") || "(root)"}: ${issue.message}`)
              .join("; ")}`,
          },
    );
  }

  return {
    status: "ok",
    result: {
      variants: validated.data.variants.slice(0, request.count),
      model: config.model,
      tokensIn: response.usage?.input_tokens ?? 0,
      tokensOut: response.usage?.output_tokens ?? 0,
    },
  };
}

/** One log line per failed call, then the outcome the caller turns into formula variants. */
function failed(model: string, failure: LlmFailure): LlmCopyOutcome {
  console.error("[tact] optimize_copy model call failed; serving formula variants", { model, ...failure });
  return { status: "failed", reason: failure.reason };
}

/** Most specific class first: each status says something different about what to do next. */
function describeError(error: unknown): LlmFailure {
  if (error instanceof BudgetExceededError) {
    return { reason: "timeout", detail: `No answer within ${BUDGET_MS} ms, retry included.` };
  }
  if (error instanceof Anthropic.BadRequestError) {
    return {
      reason: "rejected",
      ...apiFields(error),
      fix: "The API rejected the request itself, so every call fails the same way until the request or ANTHROPIC_MODEL changes.",
    };
  }
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return {
      reason: "unauthorized",
      ...apiFields(error),
      fix: "Check ANTHROPIC_API_KEY and what it is allowed to use. Every call fails until then.",
    };
  }
  if (error instanceof Anthropic.NotFoundError) {
    return {
      reason: "model_not_found",
      ...apiFields(error),
      fix: "Check ANTHROPIC_MODEL: the id is mistyped, retired or not available to this key. Every call fails until then.",
    };
  }
  if (error instanceof Anthropic.RateLimitError) return { reason: "rate_limited", ...apiFields(error) };
  if (error instanceof Anthropic.APIConnectionTimeoutError) return { reason: "timeout", ...apiFields(error) };
  if (error instanceof Anthropic.APIConnectionError) return { reason: "connection", ...apiFields(error) };
  if (error instanceof Anthropic.APIError) return { reason: "api_error", ...apiFields(error) };
  return { reason: "unexpected", detail: error instanceof Error ? error.message : String(error) };
}

function apiFields(error: APIError): Pick<LlmFailure, "detail" | "status" | "request_id"> {
  return { detail: error.message, status: error.status, request_id: error.request_id };
}

class BudgetExceededError extends Error {}

/**
 * Hold a call to a total wall-clock budget. The client's own timeout is per
 * attempt: it retries an attempt that timed out and waits out a `retry-after`
 * header, and either can outlast the route that is serving the request. This
 * gives up at the budget whatever the client is doing, and aborts the request.
 */
async function withinBudget<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new BudgetExceededError());
      controller.abort();
    }, ms);
  });
  try {
    const call = run(controller.signal);
    // Once the budget has won, the abandoned call still settles later. That is expected.
    call.catch(() => undefined);
    return await Promise.race([call, expired]);
  } finally {
    clearTimeout(timer);
  }
}

function extractJson(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}
