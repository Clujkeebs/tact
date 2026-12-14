import { COPY_FORMULAS, FRAMEWORKS, type CopyField, type CopyFormula } from "../../data/copy-formulas";
import { seededUnit, words } from "../text";
import { generateCopyWithLlm, type LlmVariant } from "./llm";
import type { z } from "zod";
import type { OptimizeCopyInput, OptimizeCopyOutput } from "./schemas";

type Input = z.infer<typeof OptimizeCopyInput>;
type Output = z.infer<typeof OptimizeCopyOutput>;
type Variant = Output["variants"][number];

/**
 * optimize_copy — Claude when available, 68 curated formulas otherwise.
 *
 * The formula path is not a stub: it produces publishable structure with the
 * placeholders already filled from the brief, which is often better than a small
 * model improvising. Claude is layered on top for tone and nuance.
 */

interface CopyContext {
  product: string;
  audience: string;
  benefit: string;
  problem: string;
  outcome: string;
  proof: string;
  number: string;
  action: string;
}

const KIND_FALLBACK: Record<string, string> = {
  headline: "headline",
  cta: "cta",
  value_prop: "value_prop",
  subheadline: "subheadline",
};

function buildContext(input: Input): CopyContext {
  const outcome = input.outcome ?? input.benefit ?? "get to the result faster";
  return {
    product: input.product,
    audience: input.audience ?? "teams",
    benefit: input.benefit ?? outcome,
    problem: input.problem ?? "the busywork",
    outcome,
    proof: input.proof ?? "",
    number: input.number !== undefined ? String(input.number) : "",
    // No default: CTA templates that need a verb are skipped unless the caller
    // supplied one, which keeps "Start get started free" out of the world.
    action: input.cta_action ?? "",
  };
}

/** Substitute placeholders, then tidy the punctuation left behind by missing values. */
export function fillTemplate(template: string, context: CopyContext): string | null {
  let missing = false;
  const text = template.replace(/\{(\w+)\}/g, (_match, key: string) => {
    const value = context[key as keyof CopyContext];
    if (!value) {
      missing = true;
      return "";
    }
    return value;
  });
  if (missing) return null;
  return text
    .replace(/\s+([.,!?])/g, "$1")
    .replace(/\.\s*\./g, ".")
    .replace(/\s{2,}/g, " ")
    .replace(/^[,\s]+|[,\s]+$/g, "")
    .trim();
}

function hasRequiredFields(formula: CopyFormula, context: CopyContext): boolean {
  return formula.requires.every((field: CopyField) => Boolean(context[field as keyof CopyContext]));
}

export function deterministicVariants(input: Input): Variant[] {
  const context = buildContext(input);
  const kind = KIND_FALLBACK[input.kind] ?? "headline";
  const allowedFrameworks = (input.frameworks ?? []).map((f) => f.trim().toLowerCase());
  const count = Math.min(8, Math.max(1, input.count));

  const candidates = COPY_FORMULAS.filter((formula) => {
    if (formula.kind !== kind) return false;
    if (allowedFrameworks.length > 0 && !allowedFrameworks.includes(formula.framework.toLowerCase())) return false;
    return hasRequiredFields(formula, context);
  }).map((formula) => {
    const text = fillTemplate(formula.template, context);
    const length = text ? words(text) : 0;
    return {
      formula,
      text,
      quality:
        formula.requires.length * 2 +
        (text && length <= 14 ? 1 : 0) -
        Math.max(0, length - 16) * 1.5,
      jitter: seededUnit(`${formula.id}:${input.product}:${input.kind}`),
    };
  });

  const ranked = candidates
    .filter((entry): entry is typeof entry & { text: string } => Boolean(entry.text))
    .sort((a, b) => b.quality - a.quality || a.jitter - b.jitter);

  const seen = new Set<string>();
  const variants: Variant[] = [];
  for (const entry of ranked) {
    const normalized = entry.text.toLowerCase().replace(/[^a-z0-9 ]/g, "");
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    variants.push({
      text: entry.text,
      framework: entry.formula.framework,
      rationale: entry.formula.tip,
      best_for: entry.formula.best_for,
      length_words: words(entry.text),
    });
    if (variants.length >= count) break;
  }

  // Absolute fallback: never return an empty list, even with a hostile brief.
  if (variants.length === 0) {
    const fallbackText =
      kind === "cta"
        ? "Start free"
        : kind === "value_prop"
          ? `${context.product} helps ${context.audience} ${context.outcome}.`
          : `${context.benefit} — without ${context.problem}.`;
    variants.push({
      text: fallbackText,
      framework: "Benefit-led",
      rationale: "Direct benefit statement; a safe baseline every test should beat.",
      best_for: ["saas", "b2b"],
      length_words: words(fallbackText),
    });
  }

  return variants;
}

/** How long a formula-built result is served from cache. Model-written results keep the tool's own lifetime. */
export const FORMULA_CACHE_SECONDS = 600;

export async function optimizeCopy(
  input: Input,
  options: { allowLlm?: boolean } = {},
): Promise<{
  output: Output;
  tokensIn: number;
  tokensOut: number;
  model: string | null;
  cacheTtlSeconds?: number;
}> {
  const deterministic = deterministicVariants(input);
  const outcome = options.allowLlm === false ? null : await generateCopyWithLlm({
    kind: input.kind,
    product: input.product,
    audience: input.audience,
    benefit: input.benefit,
    problem: input.problem,
    outcome: input.outcome,
    proof: input.proof,
    tone: input.tone,
    current: input.current,
    count: input.count,
    frameworks: input.frameworks?.length ? input.frameworks : FRAMEWORKS,
  });
  const llm = outcome?.status === "ok" ? outcome.result : null;

  const variants: Variant[] = [];
  const seen = new Set<string>();
  const push = (text: string, framework: string, rationale: string, bestFor: string[]) => {
    const normalized = text.toLowerCase().replace(/[^a-z0-9 ]/g, "");
    if (seen.has(normalized) || variants.length >= input.count) return;
    seen.add(normalized);
    variants.push({ text, framework, rationale, best_for: bestFor, length_words: words(text) });
  };

  for (const variant of llm?.variants ?? ([] as LlmVariant[])) {
    push(variant.text, variant.framework, variant.rationale, variant.best_for);
  }
  for (const variant of deterministic) {
    push(variant.text, variant.framework, variant.rationale, variant.best_for);
  }

  const notes: string[] = [];
  if (!llm) {
    notes.push(
      // A configured model that failed is a different fact from no model at all,
      // and telling the caller to set a key that is already set sends them the wrong way.
      outcome?.status === "failed"
        ? "The copy model did not return usable variants for this call, so these are formula-built variants."
        : "Claude is not configured on this deployment, so these are formula-built variants. Set ANTHROPIC_API_KEY for bespoke copy.",
    );
  }
  notes.push("Every claim must be true: replace any proof or number with a real, defensible one before publishing.");
  if (input.current) {
    const currentWords = words(input.current);
    const delta = variants[0] ? variants[0].length_words - currentWords : 0;
    notes.push(
      `Current copy is ${currentWords} words; the top variant is ${variants[0]?.length_words ?? 0} (${
        delta === 0 ? "same length" : delta > 0 ? `+${delta}` : `${delta}`
      }).`,
    );
  }
  if (input.kind === "cta") {
    notes.push("Put a risk reducer directly under the button (free, no card, cancel anytime) — it lifts click-through.");
  }
  if (input.kind === "headline") {
    notes.push("Test the top two variants as the H1; keep the loser as the subheadline rather than discarding it.");
  }

  const recommendation = variants[0] ?? deterministic[0];
  const recommendationWhy = llm
    ? `"${recommendation.text}" leads with the ${recommendation.framework.toLowerCase()} structure and matches the requested ${input.kind} length.`
    : `"${recommendation.text}" uses ${recommendation.framework}, the strongest fit for a ${input.kind} with the details provided.`;

  return {
    output: {
      query: {
        kind: input.kind,
        product: input.product,
        audience: input.audience ?? null,
        tone: input.tone ?? null,
      },
      variants,
      recommendation: { index: 0, why: recommendationWhy },
      notes,
      model: llm?.model ?? null,
    },
    tokensIn: llm?.tokensIn ?? 0,
    tokensOut: llm?.tokensOut ?? 0,
    model: llm?.model ?? null,
    // Formula variants are kept for ten minutes, long enough that a repeated
    // call is free and short enough that a model key set today, or a model call
    // that failed once, is not answered with formulas for the next week.
    ...(llm ? {} : { cacheTtlSeconds: FORMULA_CACHE_SECONDS }),
  };
}
