import { COPY_FORMULAS, fieldsOf, FRAMEWORKS, type CopyField, type CopyFormula } from "../../data/copy-formulas";
import { seededUnit, words } from "../text";
import { readSubject, type SubjectReading } from "./design-subject";
import { generateCopyWithLlm } from "./llm";
import type { z } from "zod";
import type { OptimizeCopyInput, OptimizeCopyOutput } from "./schemas";

type Input = z.infer<typeof OptimizeCopyInput>;
type Output = z.infer<typeof OptimizeCopyOutput>;
type Variant = Output["variants"][number];

/**
 * optimize_copy: Claude when available, curated formulas otherwise.
 *
 * The formula path only rearranges what the caller said. A field that was not
 * given is never replaced with a stand-in: the formulas that need it are skipped
 * and `needs` says what to send for better variants.
 */

type CopyContext = Partial<Record<CopyField, string>>;

const NOUN_START = /^(an?|the|your|our|my|their|one|no|every|more|fewer|less|better|faster|cleaner|safer|quieter|real|clear|fresh|good)\s/i;
const NOUN_THEN = /^\S+(\s\S+)?\s(that|which|who|for|of|in|with|from)\s/i;
const VERB_START =
  /^(get|ship|build|have|make|find|know|see|keep|save|stop|sleep|learn|sell|book|cook|run|write|plan|send|track|turn|cut|grow|spend|pay|feel|move|start|finish|launch|manage|understand|choose|buy|reach|win|hire|teach|create|design|test|fix|catch|avoid|take|give|bring|use|help|read|play|train|look|work|meet|join|earn|protect|show|share|close|stay|eat|enjoy)\s/i;

/** "a page that converts" is a noun phrase; "ship pages that convert" is a verb phrase. */
function isNounPhrase(text: string, assumeNoun: boolean): boolean {
  if (VERB_START.test(`${text} `)) return false;
  if (NOUN_START.test(`${text} `)) return true;
  if (assumeNoun) return true;
  return NOUN_THEN.test(`${text} `);
}

const clean = (text: string | undefined) => text?.trim().replace(/[.!?,;:\s]+$/, "") || undefined;
const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** Lower the first letter mid-sentence, unless the word is a name or an acronym. */
const lowerArticle = (text: string) => text.replace(/^(An?|The|Our|Your)\s/, (match) => match.toLowerCase());

function buildContext(input: Input): CopyContext {
  const product = clean(input.product)!;
  const comma = product.indexOf(", ");
  const head = comma > 0 ? product.slice(0, comma) : product;
  const named = head.split(/\s+/).length <= 4 && !/^(an?|the|our)\s/i.test(head);
  const benefit = clean(input.benefit);
  const outcome = clean(input.outcome);
  const phrases = [
    ...(outcome ? [{ text: outcome, noun: isNounPhrase(outcome, true) }] : []),
    ...(benefit ? [{ text: benefit, noun: isNounPhrase(benefit, false) }] : []),
  ];
  return {
    name: named ? head : undefined,
    what: named ? (comma > 0 ? lowerArticle(product.slice(comma + 2)) : undefined) : lowerArticle(product),
    benefit: phrases.find((phrase) => !phrase.noun)?.text,
    outcome: phrases.find((phrase) => phrase.noun)?.text,
    problem: clean(input.problem),
    audience: clean(input.audience),
    proof: clean(input.proof),
    number: input.number !== undefined ? String(input.number) : undefined,
    action: clean(input.cta_action),
  };
}

/** Fill a template, or return null when a field it names was not supplied. */
export function fillTemplate(template: string, context: CopyContext): string | null {
  let missing = false;
  const text = template.replace(/\{(\w+)\}/g, (_match, key: string) => {
    const field = key.toLowerCase() as CopyField;
    const value = context[field];
    if (!value) {
      missing = true;
      return "";
    }
    // A name keeps the case its owner gave it.
    return key !== field && field !== "name" ? upperFirst(value) : value;
  });
  return missing ? null : text.replace(/\s{2,}/g, " ").trim();
}

const SECOND_PERSON = /\b(you|your|yours|yourself|my|our|we|us)\b/i;
const THIRD_PERSON = /\b(they|their|theirs|them)\b/i;
/** A clause, not a description: "people who have never sung", "founders that ship". */
const CLAUSE = /\b(who|that|which|whose|with|without|when|because)\b/i;
const SENTENCE = /\b(is|are|was|were|am|be|has|have|had|do|does|did|don.?t|can|can.?t|cannot|never|when|because|who|that|which|how|they|you|we|i|it)\b/i;

/** Fear, contrast and launch voices have no place where people are ill, grieving, or simply asked along. */
const LOUD = new Set(["PAS", "Loss aversion", "Before-After-Bridge", "AIDA", "Risk reversal", "Curiosity", "4U", "Social proof"]);
const GENTLE = new Set(["clinic", "group"]);
const isGentle = (subject: SubjectReading) => GENTLE.has(subject.archetype) || subject.image === "remembrance";

/**
 * Whether the caller's words fit the sentence, not only whether they were given.
 * A formula that would splice two clauses, or make a third person speak as "you",
 * is dropped: a short list of sound lines beats a full list with broken ones.
 */
function readsWell(template: string, context: CopyContext): boolean {
  const { benefit = "", problem = "", audience = "", outcome = "" } = context;
  const slot = (name: string) => template.toLowerCase().includes(`{${name}}`);
  if (slot("benefit")) {
    // "How nurses read your payslip": somebody else's action on something of yours.
    if (SECOND_PERSON.test(benefit) && (slot("audience") || slot("proof"))) return false;
    // "Read the payslip they were sent.": a pronoun with nobody in the sentence.
    if (THIRD_PERSON.test(benefit) && !slot("audience") && !slot("proof")) return false;
  }
  // "For people who have never sung who want to": the sentence cannot go on after a clause.
  if (/\{audience\}\s\w/i.test(template) && (CLAUSE.test(audience) || audience.split(/\s+/).length > 4)) return false;
  if (slot("problem")) {
    const bare = !SENTENCE.test(problem) && !VERB_START.test(`${problem} `) && !/^(not|no|being|having|too|without)\b/i.test(problem) && problem.split(/\s+/).length <= 5;
    if (!bare) return false;
    // "No more an audition": an article needs a different sentence.
    if (/(No more|Less|done with|lose time to) \{problem\}|^\{Problem\}/.test(template) && /^(an?|the|your|my)\s/i.test(problem)) return false;
  }
  // "Meet Harrow: a funeral that sounds like them" introduces the wrong thing.
  return !(template.startsWith("Meet") && THIRD_PERSON.test(outcome));
}

/** "For nurses, for nurses": two slots that say the same thing make a line nobody would write. */
function repeatsItself(text: string, name = ""): boolean {
  const own = new Set(name.toLowerCase().split(/[^a-z0-9]+/));
  const seen = new Set<string>();
  for (const word of text.toLowerCase().split(/[^a-z0-9']+/)) {
    const stem = word.replace(/(ing|s)$/, "");
    if ((stem.length < 4 && word !== "without") || own.has(word)) continue;
    if (["that", "this", "with", "they", "their", "your", "when", "need"].includes(word)) continue;
    if (seen.has(stem)) return true;
    seen.add(stem);
  }
  return false;
}

const SELLS_SOFTWARE = new Set(["saas", "sales_b2b", "devtool", "consumer_app"]);

/** The plain gain, or the plain description, comes before any device built around it. */
function qualityOf({ template, kind, framework }: CopyFormula, place: boolean): number {
  const slots = fieldsOf(template).length;
  if (kind !== "headline") return 3 + (framework === "Plain" ? 1 : 0) + slots * 0.4;
  if (/^\{(Benefit|Outcome)\}\.$/.test(template)) return 6;
  if (framework === "Plain") return place ? 5 : 3.5;
  return 2 + slots * 0.5;
}

/** The longest a line of each kind can be before it stops doing its job. */
const COMFORTABLE = { headline: 10, cta: 4, subheadline: 20, value_prop: 24 } as const;

export function deterministicVariants(input: Input): Variant[] {
  const context = buildContext(input);
  const subject = readSubject({ brief: input.product, audience: input.audience });
  const { archetype, seed, actions } = subject;
  const gentle = isGentle(subject);
  const software = SELLS_SOFTWARE.has(archetype);
  const allowed = (input.frameworks ?? []).map((framework) => framework.trim().toLowerCase());
  const count = Math.min(8, Math.max(1, input.count));
  const comfortable = COMFORTABLE[input.kind];

  const build = (frameworks: string[]) =>
    COPY_FORMULAS.filter(
      (formula) =>
        formula.kind === input.kind &&
        (frameworks.length === 0 || frameworks.includes(formula.framework.toLowerCase())) &&
        (!formula.only || formula.only.includes(archetype)) &&
        !(gentle && LOUD.has(formula.framework)) &&
        readsWell(formula.template, context),
    ).flatMap((formula) => {
      const text = fillTemplate(formula.template, context);
      if (!text || repeatsItself(text, context.name)) return [];
      const length = words(text);
      const limit = comfortable + (input.kind === "cta" ? 2 : 6);
      if (input.kind === "cta" && length > limit) return [];
      return [
        {
          text,
          framework: formula.framework,
          rationale: formula.tip,
          best_for: formula.best_for,
          quality: qualityOf(formula, !software) - Math.max(0, length - comfortable) * 0.6,
          jitter: seededUnit(`${formula.id}:${input.product}:${input.kind}`),
        },
      ];
    });

  let candidates = build(allowed);
  if (candidates.length === 0) candidates = build([]);
  candidates.sort((a, b) => b.quality - a.quality || a.jitter - b.jitter);

  if (input.kind === "cta" && (allowed.length === 0 || allowed.includes("direct"))) {
    // What people actually press on this kind of page, after anything built from the caller's own verb.
    const fitting = [actions.signup, ...(software ? [actions.demo, actions.purchase, actions.waitlist] : gentle ? [actions.contact, actions.visit] : [actions.contact, actions.visit, actions.purchase]), actions.read];
    const standard = [...new Set(fitting)].map((text) => ({
      text,
      framework: "Direct",
      rationale: subject.id
        ? `The usual action on a page for ${seed.label.replace(/^somewhere/, "a place where")}. Use it if it matches what the next screen does.`
        : "A plain, true label. Replace it with the verb for what the next screen actually does.",
      best_for: [seed.label],
      quality: 0,
      jitter: 0,
    }));
    const own = candidates.filter((entry) => context.action && entry.text.toLowerCase().startsWith(context.action.toLowerCase()));
    candidates = [...own, ...standard, ...candidates.filter((entry) => !own.includes(entry))];
  }

  const variants: Variant[] = [];
  const seen = new Set<string>();
  const frameworks = new Map<string, number>();
  const push = ({ text, framework, rationale, best_for }: (typeof candidates)[number]) => {
    const key = text.toLowerCase().replace(/[^a-z0-9 ]/g, "");
    if (seen.has(key) || variants.length >= count) return;
    seen.add(key);
    frameworks.set(framework, (frameworks.get(framework) ?? 0) + 1);
    variants.push({ text, framework, rationale, best_for, length_words: words(text) });
  };
  // Different angles first; a second variant from the same framework only fills a gap.
  for (const entry of candidates) if (input.kind === "cta" || !frameworks.has(entry.framework)) push(entry);
  for (const entry of candidates) push(entry);
  // The line under a headline has to say something the headline has not.
  const headline = input.kind === "subheadline" ? clean(input.benefit ?? input.outcome)?.toLowerCase() : undefined;
  if (headline) {
    const fresh = variants.filter(({ text }) => !text.toLowerCase().includes(headline));
    if (fresh.length > 0) return fresh;
  }

  if (variants.length === 0) {
    const text = upperFirst(clean(input.product)!);
    variants.push({
      text,
      framework: "Plain",
      rationale: "Only the product was given, so this is a plain statement of it. Send the fields in `needs` for real variants.",
      best_for: ["any page"],
      length_words: words(text),
    });
  }
  return variants;
}

/** The inputs that would open up more variants, said as a request to the caller. */
function neededFor(input: Input): string[] {
  if (input.kind === "cta") {
    return input.cta_action ? [] : ["cta_action: the verb for what the next screen does, for example \"book a class\""];
  }
  const needs: string[] = [];
  if (!input.benefit && !input.outcome) needs.push("benefit: what the visitor can do afterwards, as a verb phrase");
  if (!input.audience) needs.push("audience: who it is for, as they would describe themselves");
  if (!input.problem) needs.push("problem: what it replaces or removes, in the visitor's words");
  if (!input.proof && input.kind === "value_prop") needs.push("proof: a real customer, result or source, with permission to name it");
  return needs;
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

  // Formulas never pad a model's answer: fewer good variants beat a mixed list.
  for (const variant of llm?.variants.length ? llm.variants : deterministic) {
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
  if (!llm && variants.length < input.count) {
    notes.push(`${variants.length} of the ${input.count} asked for: the other formulas would have made a broken or ill-fitting sentence out of these words.`);
  }
  if (input.current) {
    const currentWords = words(input.current);
    const delta = variants[0] ? variants[0].length_words - currentWords : 0;
    notes.push(
      `Current copy is ${currentWords} words; the top variant is ${variants[0]?.length_words ?? 0} (${
        delta === 0 ? "same length" : delta > 0 ? `+${delta}` : `${delta}`
      }).`,
    );
  }
  if (input.number !== undefined && !llm) {
    notes.push("`number` has no unit, so it is only used for list titles: put a figure with its unit and source in `proof`.");
  }
  if (input.kind === "cta") {
    notes.push("Use one label for the main action everywhere on the page. Under the button, state one practical fact if it is true: price, terms or what happens next.");
  }
  if (input.kind === "headline") {
    notes.push("The headline says what this is; put what it leaves out in the sentence below it.");
  }

  const recommendation = variants[0] ?? deterministic[0];
  const recommendationWhy = llm
    ? `"${recommendation.text}" leads with the ${recommendation.framework.toLowerCase()} structure and matches the requested ${input.kind} length.`
    : `"${recommendation.text}" uses ${recommendation.framework} and the most of what you supplied at a comfortable length. It has not been tested on visitors.`;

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
      needs: neededFor(input),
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
