import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { anthropicConfig } from "../env";

/**
 * Claude access for the one genuinely generative tool (`optimize_copy`).
 *
 * Everything else stays deterministic: cheaper, faster, and reproducible. When
 * Claude is not configured, or the call fails, the caller falls back to formula
 * variants — the tool never fails because of the model.
 */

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

export async function generateCopyWithLlm(request: LlmCopyRequest): Promise<LlmCopyResult | null> {
  const config = anthropicConfig();
  if (!config) return null;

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

  try {
    const client = new Anthropic({
      apiKey: config.apiKey,
      baseURL: config.baseUrl,
      timeout: 25_000,
      maxRetries: 1,
    });
    const response = await client.messages.create({
      model: config.model,
      max_tokens: 1800,
      temperature: 0.7,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: `Brief:\n${JSON.stringify(brief, null, 2)}\n\nWrite exactly ${request.count} ${request.kind} variants.`,
        },
      ],
    });

    const text = response.content
      .map((block) => (block.type === "text" ? block.text : ""))
      .join("\n")
      .trim();
    const parsed = extractJson(text);
    if (!parsed) return null;
    const validated = ResponseSchema.safeParse(parsed);
    if (!validated.success) return null;

    return {
      variants: validated.data.variants.slice(0, request.count),
      model: config.model,
      tokensIn: response.usage?.input_tokens ?? 0,
      tokensOut: response.usage?.output_tokens ?? 0,
    };
  } catch (error) {
    console.warn("[taste] Claude copy generation failed, falling back to formulas:", (error as Error).message);
    return null;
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
