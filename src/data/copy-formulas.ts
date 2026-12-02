/**
 * Conversion copy formulas.
 *
 * 54 fill-in-the-blank formulas grouped by framework. The deterministic
 * `optimize_copy` path uses these directly (fast, free, cacheable); Claude is
 * only called to make them feel bespoke. Templates use `{placeholders}` that map
 * to the tool's input fields.
 */

export type CopyKind = "headline" | "cta" | "value_prop" | "subheadline";

export type CopyField =
  | "product"
  | "benefit"
  | "problem"
  | "outcome"
  | "audience"
  | "proof"
  | "number"
  | "action";

export interface CopyFormula {
  id: string;
  framework: string;
  kind: CopyKind;
  template: string;
  example: string;
  best_for: string[];
  requires: CopyField[];
  tip: string;
}

const f = (
  id: string,
  framework: string,
  kind: CopyKind,
  template: string,
  example: string,
  best_for: string[],
  requires: CopyField[],
  tip: string,
): CopyFormula => ({ id, framework, kind, template, example, best_for, requires, tip });

export const COPY_FORMULAS: CopyFormula[] = [
  // ---------------------------------------------------------------- PASS
  f("pas-headline-1", "PAS", "headline", "{problem}? {outcome}, without the usual mess.", "Drowning in design reviews? Ship a page you're proud of, without the usual mess.", ["saas", "agency", "b2b"], ["problem", "outcome"], "Name the pain in the first three words; the promise must be concrete."),
  f("pas-headline-2", "PAS", "headline", "Still {problem}? {product} fixes it in minutes.", "Still hand-picking fonts? Acme fixes it in minutes.", ["saas", "developer tools"], ["problem", "product"], "The question format works because the reader answers 'yes' before the promise."),
  f("pas-value-1", "PAS", "value_prop", "{problem} costs {audience} hours every week. {product} gives them back.", "Manual QA costs teams hours every week. Acme gives them back.", ["b2b", "developer tools", "fintech"], ["problem", "audience", "product"], "Quantify the cost if you can; 'hours' is a safe placeholder for time."),
  f("pas-subhead-1", "PAS", "subheadline", "The problem isn't effort — it's {problem}. {product} removes it.", "The problem isn't effort — it's guesswork. Acme removes it.", ["b2b", "saas"], ["problem", "product"], "A reframe earns the second sentence. Never reframe without a fix."),
  f("pas-headline-3", "PAS", "headline", "{product} turns {problem} into {outcome}.", "Acme turns messy handoffs into shipped pages.", ["saas", "agency"], ["product", "problem", "outcome"], "Transformation headlines are the most testable format you have."),

  // ---------------------------------------------------------------- AIDA
  f("aida-headline-1", "AIDA", "headline", "Meet {product}: {benefit}.", "Meet Acme: design decisions your agent can defend.", ["saas", "ai", "developer tools"], ["product", "benefit"], "The colon does the work — keep it to two beats."),
  f("aida-value-1", "AIDA", "value_prop", "{benefit} — now for {audience}.", "Design intelligence — now for AI agents.", ["ai", "developer tools", "saas"], ["benefit", "audience"], "'Now for X' signals a new audience without claiming a new product."),
  f("aida-headline-2", "AIDA", "headline", "{outcome} starts with one {action}.", "A better landing page starts with one API call.", ["developer tools", "saas"], ["outcome", "action"], "Make the first step feel small and specific."),
  f("aida-subhead-1", "AIDA", "subheadline", "Attention: {problem}. Interest: {outcome}. Action: {action}.", "Attention: generic pages. Interest: conversion. Action: run one call.", ["saas"], ["problem", "outcome", "action"], "Only use the explicit AIDA structure in internal drafts, not public copy."),
  f("aida-cta-1", "AIDA", "cta", "See {outcome} in 2 minutes", "See your palette in 2 minutes", ["saas", "developer tools"], ["outcome"], "Time-boxed CTAs lower the perceived cost of clicking."),

  // ---------------------------------------------------------------- Specificity
  f("spec-headline-1", "Specificity", "headline", "{number}% less {problem}, in 30 days.", "40% less rework, in 30 days.", ["b2b", "saas"], ["number", "problem"], "Use a real, defensible number. Never invent one."),
  f("spec-headline-2", "Specificity", "headline", "{product} in {number} minutes. Not a migration project.", "Acme in 10 minutes. Not a migration project.", ["developer tools", "b2b"], ["product", "number"], "The 'not a…' clause kills the biggest objection in the same breath."),
  f("spec-headline-3", "Specificity", "headline", "From {problem} to {outcome} in {number} steps.", "From blank page to shipped landing page in 3 steps.", ["saas", "developer tools"], ["problem", "outcome", "number"], "Three steps is the maximum a reader will believe."),
  f("spec-value-1", "Specificity", "value_prop", "{product}, sized for {audience}.", "Design intelligence, sized for one agent.", ["saas", "ai"], ["product", "audience"], "Sizing the product to the audience beats 'for everyone'."),
  f("spec-cta-1", "Specificity", "cta", "Get the {number}-minute setup", "Get the 2-minute setup", ["developer tools", "saas"], ["number"], "A concrete duration outperforms 'Get started'."),
  f("spec-headline-4", "Specificity", "headline", "One {product}. {number} decisions made.", "One API call. Six design decisions made.", ["ai", "developer tools"], ["product", "number"], "Counting the work you remove is stronger than describing features."),

  // ---------------------------------------------------------------- Social proof
  f("proof-headline-1", "Social proof", "headline", "{proof} use {product} to {benefit}.", "1,400 teams use Acme to ship faster.", ["saas", "b2b", "fintech"], ["proof", "product", "benefit"], "A named segment beats a big anonymous number."),
  f("proof-headline-2", "Social proof", "headline", "Join {proof} who {outcome}.", "Join 12,000 developers who ship with confidence.", ["developer tools", "consumer"], ["proof", "outcome"], "Use a real count with a date; update it or remove it."),
  f("proof-value-1", "Social proof", "value_prop", "The choice of {audience}. Built for {outcome}.", "The choice of product teams. Built for shipping.", ["saas", "b2b"], ["audience", "outcome"], "Aspirational but checkable — never claim a category you don't lead."),
  f("proof-headline-3", "Social proof", "headline", "{proof} can't be wrong about {product}.", "Four hundred design leads can't be wrong about Acme.", ["saas", "agency"], ["proof", "product"], "Works best with a specific, credible group."),
  f("proof-subhead-1", "Social proof", "subheadline", "{proof} already use {product} to {benefit}. Here's how in {number} minutes.", "1,400 teams already use Acme to ship faster. Here's how in 2 minutes.", ["saas", "developer tools"], ["proof", "product", "benefit", "number"], "Proof plus a time-boxed next step is the highest-converting subhead pattern."),
  f("proof-cta-1", "Social proof", "cta", "Join {proof} — start free", "Join 12,000 developers — start free", ["developer tools", "saas"], ["proof"], "The proof belongs in the button when it's short."),

  // ---------------------------------------------------------------- FAB
  f("fab-headline-1", "FAB", "headline", "{product}: {benefit} without {problem}.", "Acme: better pages without the guesswork.", ["saas", "agency", "design tools"], ["product", "benefit", "problem"], "Feature → advantage → benefit in one line, with the cost removed at the end."),
  f("fab-headline-2", "FAB", "headline", "Everything {audience} needs to {outcome}. Nothing else.", "Everything a founding engineer needs to ship. Nothing else.", ["developer tools", "b2b"], ["audience", "outcome"], "The second sentence is the differentiator; don't drop it."),
  f("fab-value-1", "FAB", "value_prop", "{benefit}, because {product} handles {problem} for you.", "Consistent design, because Acme handles the decisions for you.", ["ai", "saas"], ["benefit", "product", "problem"], "'Because' makes the claim causal, which reads as more credible."),
  f("fab-headline-3", "FAB", "headline", "Built for {outcome}, not for {problem}.", "Built for shipping, not for busywork.", ["saas", "agency"], ["outcome", "problem"], "Contrast pairs are memorable; keep both halves short."),
  f("fab-cta-1", "FAB", "cta", "Put {product} to work", "Put Acme to work", ["saas", "b2b"], ["product"], "Verb-first CTAs beat 'Learn more' in almost every test."),

  // ---------------------------------------------------------------- Risk reversal
  f("risk-headline-1", "Risk reversal", "headline", "{benefit}. No card, no setup, no lock-in.", "Better pages. No card, no setup, no lock-in.", ["saas", "consumer"], ["benefit"], "Three 'no's is the maximum; four starts to read defensive."),
  f("risk-subhead-1", "Risk reversal", "subheadline", "Try {product} free until {outcome} is obvious.", "Try Acme free until the difference is obvious.", ["saas", "design tools"], ["product", "outcome"], "'Until the value is obvious' reframes the trial as evidence, not a favour."),
  f("risk-headline-2", "Risk reversal", "headline", "Cancel in one click. Keep the results.", ["Cancel in one click. Keep the results.", "Cancel in one click. Keep the results."][0], ["saas", "consumer"], [], "Only make this promise if the flow truly is one click."),
  f("risk-cta-1", "Risk reversal", "cta", "Start free — no card", "Start free — no card", ["saas", "consumer", "developer tools"], [], "The single highest-performing generic CTA in B2B SaaS."),
  f("risk-value-1", "Risk reversal", "value_prop", "{product} is free to try, and honest about the limit.", "Acme is free to try, and honest about the limit.", ["developer tools", "saas"], ["product"], "Naming your own limit is a trust signal that survives scrutiny."),
  f("risk-subhead-2", "Risk reversal", "subheadline", "If {product} doesn't {outcome}, don't pay.", "If Acme doesn't improve your page, don't pay.", ["agency", "b2b"], ["product", "outcome"], "A conditional guarantee is stronger than a satisfaction promise."),

  // ---------------------------------------------------------------- Curiosity
  f("curiosity-headline-1", "Curiosity", "headline", "What {audience} get wrong about {problem}.", "What most teams get wrong about design reviews.", ["media", "agency", "saas"], ["audience", "problem"], "Only works if the article or page actually delivers the answer."),
  f("curiosity-headline-2", "Curiosity", "headline", "There's a faster way to {outcome}.", "There's a faster way to ship a page.", ["saas", "design tools"], ["outcome"], "Pairs well with a demo directly underneath."),
  f("curiosity-headline-3", "Curiosity", "headline", "The {product} trick {audience} won't shut up about.", "The Acme trick designers won't shut up about.", ["consumer", "creator tools"], ["product", "audience"], "Use sparingly; hype framing erodes trust with technical buyers."),
  f("curiosity-subhead-1", "Curiosity", "subheadline", "Most {audience} stop at {problem}. {product} doesn't.", "Most teams stop at the first draft. Acme doesn't.", ["saas", "agency"], ["audience", "problem", "product"], "The contrast should describe a real behaviour, not a straw man."),

  // ---------------------------------------------------------------- Loss aversion
  f("loss-headline-1", "Loss aversion", "headline", "Every day without {product} is {problem} you don't get back.", "Every day without Acme is rework you don't get back.", ["b2b", "saas"], ["product", "problem"], "Strong for retargeting, too aggressive for a first-touch hero."),
  f("loss-headline-2", "Loss aversion", "headline", "Don't ship another {problem}.", "Don't ship another inconsistent page.", ["design tools", "agency"], ["problem"], "Short, imperative, and specific to the next action."),
  f("loss-cta-1", "Loss aversion", "cta", "Stop {problem}", "Stop guessing", ["saas", "agency"], ["problem"], "Works when the problem is a behaviour the reader recognises."),
  f("loss-value-1", "Loss aversion", "value_prop", "{product} pays for itself the first time it prevents {problem}.", "Acme pays for itself the first time it prevents a bad launch.", ["b2b", "saas"], ["product", "problem"], "A payback argument needs a plausible unit of value."),

  // ---------------------------------------------------------------- JTBD
  f("jtbd-headline-1", "JTBD", "headline", "When {problem} hits, {product} gets you to {outcome}.", "When the brief lands, Acme gets you to a shipped page.", ["saas", "agency", "design tools"], ["problem", "product", "outcome"], "Job stories convert because they mirror the moment of need."),
  f("jtbd-headline-2", "JTBD", "headline", "Built for the moment {audience} needs {outcome} — not next quarter.", "Built for the moment a founder needs a page — not next quarter.", ["saas", "startup"], ["audience", "outcome"], "Immediacy is the benefit here; the clause is doing the work."),
  f("jtbd-subhead-1", "JTBD", "subheadline", "For {audience} who need {outcome} without {problem}.", "For founders who need a good page without a design hire.", ["saas", "startup"], ["audience", "outcome", "problem"], "'Without' names the constraint your buyer actually has."),
  f("jtbd-value-1", "JTBD", "value_prop", "Hire {product} for the job of {outcome}.", "Hire Acme for the job of shipping the page.", ["saas", "agency"], ["product", "outcome"], "The hiring metaphor lands with operators and founders."),

  // ---------------------------------------------------------------- Before / After / Bridge
  f("bab-headline-1", "Before-After-Bridge", "headline", "Before: {problem}. After: {outcome}. Bridge: {product}.", "Before: guesswork. After: shipped. Bridge: Acme.", ["saas", "agency"], ["problem", "outcome", "product"], "The most reliable structure for a 5-second hero."),
  f("bab-subhead-1", "Before-After-Bridge", "subheadline", "You're at {problem}. You want {outcome}. {product} is the shortest path between them.", "You're at a blank page. You want it live. Acme is the shortest path between them.", ["design tools", "saas"], ["problem", "outcome", "product"], "Second person keeps the reader inside the story."),
  f("bab-cta-1", "Before-After-Bridge", "cta", "Cross the bridge — start free", "Cross the bridge — start free", ["saas"], [], "Only use if the page built the metaphor; otherwise it reads odd."),

  // ---------------------------------------------------------------- 4U / benefit-led
  f("4u-headline-1", "4U", "headline", "{number} ways {product} removes {problem} this week.", "3 ways Acme removes design bottlenecks this week.", ["saas", "developer tools"], ["number", "product", "problem"], "Listicle headlines work for content pages, not for a homepage hero."),
  f("benefit-headline-1", "Benefit-led", "headline", "{benefit}, measured in days not quarters.", "Better conversion, measured in days not quarters.", ["b2b", "saas"], ["benefit"], "Time-to-value beats feature count in every demo we've audited."),
  f("benefit-value-1", "Benefit-led", "value_prop", "{product} is the fastest way for {audience} to {outcome}.", "Acme is the fastest way for teams to ship a landing page.", ["saas", "ai"], ["product", "outcome", "audience"], "The canonical one-line value prop. Hard to beat, easy to get wrong."),
  f("benefit-headline-2", "Benefit-led", "headline", "Everything you need to {benefit}, in one {product}.", "Everything you need to ship a better page, in one API.", ["ai", "developer tools"], ["product", "benefit"], "Good for platform positioning; too abstract for a single-feature page."),
  f("benefit-cta-1", "Benefit-led", "cta", "Get my {outcome}", "Get my landing page", ["consumer", "saas"], ["outcome"], "First-person CTAs ('my') consistently edge out 'your'."),

  // ---------------------------------------------------------------- CTA library
  f("cta-generic-1", "Direct", "cta", "Start {action} free", "Start building free", ["saas", "developer tools"], ["action"], "Verb + object + free. The baseline every variant should beat."),
  f("cta-generic-2", "Direct", "cta", "Try {product} — free", "Try Acme — free", ["saas", "consumer"], ["product"], "Naming the product in the button boosts recall on retargeting."),
  f("cta-generic-3", "Direct", "cta", "Run my first {action}", "Run my first audit", ["developer tools", "ai"], ["action"], "Commitment framing works when the first action is genuinely easy."),
  f("cta-generic-4", "Direct", "cta", "Show me {outcome}", "Show me the audit", ["saas", "agency"], ["outcome"], "Demo-intent CTA; pair with a real interactive demo."),
  f("cta-generic-5", "Direct", "cta", "Book a 15-minute walkthrough", "Book a 15-minute walkthrough", ["b2b", "enterprise"], [], "Time-boxed sales CTAs have the highest show-up rate."),
  f("cta-generic-6", "Direct", "cta", "Upgrade and keep shipping", "Upgrade and keep shipping", ["saas", "developer tools"], [], "Use inside a limit-reached state, never on a landing page."),
  f("cta-generic-7", "Direct", "cta", "Unlock {number} more calls", "Unlock 950 more calls", ["saas", "api"], ["number"], "Quantify the unlock; the number must match the plan difference."),
  f("cta-generic-8", "Direct", "cta", "Get early access", "Get early access", ["startup", "consumer"], [], "Only when access is actually limited."),
  f("cta-generic-9", "Direct", "cta", "Join the waitlist", "Join the waitlist", ["startup", "consumer"], [], "Pair with the current count for social proof."),
  f("cta-generic-10", "Direct", "cta", "Download the checklist", "Download the checklist", ["content", "education"], [], "Lead magnets convert best when the artefact is genuinely useful."),
  f("cta-generic-11", "Direct", "cta", "See pricing", "See pricing", ["saas", "b2b"], [], "Low-commitment CTA for secondary placement only."),
  f("cta-generic-12", "Direct", "cta", "Add to cart", "Add to cart", ["ecommerce"], [], "Say the amount if you can: 'Add to cart — $48'."),
  f("cta-generic-13", "Direct", "cta", "Buy now, ship today", "Buy now, ship today", ["ecommerce", "hardware"], [], "Promise only what fulfilment can keep."),
  f("cta-generic-14", "Direct", "cta", "Get instant access", "Get instant access", ["digital", "education"], [], "'Instant' sets an expectation; make sure the email arrives in seconds."),
  f("cta-generic-15", "Direct", "cta", "Talk to a human", "Talk to a human", ["b2b", "enterprise"], [], "For high-ACV products where buyers don't trust a form."),
];

export const FRAMEWORKS = [...new Set(COPY_FORMULAS.map((formula) => formula.framework))];

export const copyFormulaCount = COPY_FORMULAS.length;
