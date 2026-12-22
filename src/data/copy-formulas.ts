/**
 * Copy formulas for the deterministic path of `optimize_copy`.
 *
 * A formula is only used when the caller supplied every field it names, so a
 * variant never contains an invented benefit, audience, number or proof. Fields
 * are typed by grammar, because "ship pages that convert" (a verb phrase) and "a
 * page that converts" (a noun phrase) do not fit the same sentence:
 *
 * - {name}: the product or business name. {What}: what it is, in the caller's words.
 * - {Benefit} / {benefit}: a verb phrase. {Outcome} / {outcome}: a noun phrase.
 * - {Problem} / {problem}, {audience}, {proof}, {number}, {action}: as given.
 *
 * A capitalised slot starts a sentence. No formula states a time saved, a
 * popularity claim or a guarantee the caller did not make.
 */

import type { Archetype } from "./design-subjects";

export type CopyKind = "headline" | "cta" | "value_prop" | "subheadline";
export type CopyField = "name" | "what" | "benefit" | "outcome" | "problem" | "audience" | "proof" | "number" | "action";

export interface CopyFormula {
  id: string;
  framework: string;
  kind: CopyKind;
  template: string;
  best_for: string[];
  tip: string;
  /** Only for these kinds of page. Omitted: any. */
  only?: Archetype[];
}

/** The fields a template needs, read from the template itself. */
export function fieldsOf(template: string): CopyField[] {
  return [...new Set([...template.matchAll(/\{(\w+)\}/g)].map((match) => match[1]!.toLowerCase() as CopyField))];
}

const f = (
  id: string,
  framework: string,
  kind: CopyKind,
  template: string,
  best_for: string[],
  tip: string,
  only?: Archetype[],
): CopyFormula => ({ id, framework, kind, template, best_for, tip, ...(only ? { only } : {}) });

const PLACES: Archetype[] = ["classes", "venue", "stay", "clinic", "salon", "event", "education"];
const SERVICES: Archetype[] = ["trade", "professional", "clinic", "salon", "portfolio"];
const SOFTWARE: Archetype[] = ["saas", "sales_b2b", "devtool", "consumer_app", "general"];

export const COPY_FORMULAS: CopyFormula[] = [
  // Headlines
  f("plain-headline-what", "Plain", "headline", "{What}.", ["local business", "service", "shop"], "Says what this is and nothing else. For a place or a trade it is usually the strongest line on the page."),
  f("plain-headline-for", "Plain", "headline", "{What}, for {audience}.", ["local business", "service", "software"], "What it is and who it is for, in one breath. Cut it if the audience is already obvious."),
  f("benefit-headline", "Benefit-led", "headline", "{Benefit}.", ["software", "service"], "The visitor's own goal as the headline. It has to be specific enough that a rival could not use it."),
  f("benefit-headline-name", "Benefit-led", "headline", "{Benefit} with {name}.", ["software"], "Use when the name matters, for example on a page people reach from an ad or a search."),
  f("outcome-headline", "Benefit-led", "headline", "{Outcome}.", ["software", "service", "shop"], "The result as a plain noun phrase. Works at display size because it is short."),
  f("fab-headline-verb", "FAB", "headline", "{Benefit}, without {problem}.", ["software", "service"], "The gain, then the cost it removes. Keep the second half shorter than the first."),
  f("fab-headline-noun", "FAB", "headline", "{Outcome}, without {problem}.", ["software", "service"], "The gain, then the cost it removes. Keep the second half shorter than the first."),
  f("pas-headline-verb", "PAS", "headline", "{Problem}? {Benefit} instead.", ["software", "service"], "Names the pain in the visitor's words, then answers it. Only if they would recognise the pain at once."),
  f("pas-headline-noun", "PAS", "headline", "{Problem}? {Outcome} instead.", ["software", "service"], "Names the pain in the visitor's words, then answers it. Only if they would recognise the pain at once."),
  f("bab-headline", "Before-After-Bridge", "headline", "From {problem} to {outcome}.", ["software", "agency"], "Before and after in one line. Both halves must be concrete enough to picture."),
  f("loss-headline", "Loss aversion", "headline", "No more {problem}.", ["software", "service"], "Short and blunt. Follow it at once with what replaces the problem."),
  f("jtbd-headline-verb", "JTBD", "headline", "For {audience} who want to {benefit}.", ["software", "education"], "Lets the right visitor recognise themselves. Best when the audience is narrow."),
  f("jtbd-headline-noun", "JTBD", "headline", "{Outcome}, for {audience}.", ["software", "service"], "The result and the person it is for. Best when the audience is narrow."),
  f("spec-headline", "Specificity", "headline", "{Name}: {what}.", ["software", "shop", "event"], "Name and description together, for a brand nobody knows yet."),
  f("curiosity-headline-verb", "Curiosity", "headline", "How {audience} {benefit}.", ["article", "newsletter"], "For an article or a guide, and only if the page answers it. Not for a home page."),
  f("curiosity-headline-noun", "Curiosity", "headline", "What to do about {problem}.", ["article", "service"], "Promises an answer, so the page has to give one near the top."),
  f("proof-headline-verb", "Social proof", "headline", "How {proof} {benefit}.", ["software", "b2b"], "Turns a real customer into the headline. The page must then tell that story."),
  f("proof-headline-noun", "Social proof", "headline", "{Outcome}, as used by {proof}.", ["software", "b2b"], "Only with a customer who has agreed to be named."),
  f("aida-headline", "AIDA", "headline", "Meet {name}: {outcome}.", ["launch"], "For a launch, where the name is the news.", SOFTWARE),
  f("4u-headline", "4U", "headline", "{number} ways to {benefit}.", ["article"], "For a list article with exactly that many items. Not for a home page."),
  f("cause-headline", "Plain", "headline", "Help us {benefit}.", ["cause"], "Asks directly. Say in the next sentence what one gift or one hour does.", ["cause"]),

  // Subheadlines
  f("plain-sub", "Plain", "subheadline", "{Name} is {what}.", ["software", "service"], "Says what the headline left out. If the headline already says it, use this space for price or place."),
  f("what-sub", "Plain", "subheadline", "{What}.", ["local business", "service"], "Under a headline that states the gain, say plainly what the thing is. Add the place and the price."),
  f("benefit-sub", "Benefit-led", "subheadline", "{Name} helps {audience} {benefit}.", ["software", "service"], "One sentence, one job. Do not list features here."),
  f("jtbd-sub", "JTBD", "subheadline", "For {audience} who are done with {problem}.", ["software", "service"], "The visitor should recognise the problem from their own week."),
  f("pas-sub-verb", "PAS", "subheadline", "Less {problem}. {Name} helps you {benefit}.", ["software"], "Problem first, then the change. Works under a short, plain headline."),
  f("pas-sub-noun", "PAS", "subheadline", "Instead of {problem}, {outcome}.", ["software", "service"], "One contrast, said once."),
  f("bab-sub", "Before-After-Bridge", "subheadline", "Before: {problem}. After: {outcome}. {Name} is how you get there.", ["software", "agency"], "Useful where the change is easy to picture. Keep each half to a few words."),
  f("proof-sub", "Social proof", "subheadline", "In use by {proof}.", ["software", "b2b"], "A fact the visitor can check, with permission from whoever is named."),
  f("fab-sub", "FAB", "subheadline", "{What}, so {audience} can {benefit}.", ["software", "service"], "Feature, then what it is for."),
  f("risk-sub", "Risk reversal", "subheadline", "Try {name} first. Decide after you have seen {outcome}.", ["software"], "Only where there is a real trial or preview.", SOFTWARE),
  f("place-sub", "Plain", "subheadline", "{What}. Open to {audience}.", ["local business"], "Then add the street and the hours: they matter more than another adjective.", PLACES),

  // Value propositions
  f("canonical-value", "Benefit-led", "value_prop", "{Name} helps {audience} {benefit}.", ["software", "service"], "Who, and what changes for them. Read it aloud: if it sounds like a slogan, make the verb more specific."),
  f("what-value", "Plain", "value_prop", "{What}: {benefit}.", ["local business", "service"], "What it is, then what the visitor can do. Good for a search description."),
  f("noun-value", "Benefit-led", "value_prop", "{Name} gives {audience} {outcome}.", ["software", "service"], "Who, and what they end up with."),
  f("fab-value-verb", "FAB", "value_prop", "{Name} is {what}. It helps {audience} {benefit}, without {problem}.", ["software", "b2b"], "The full version, for an about page or a directory entry. Too long for a hero."),
  f("fab-value-noun", "FAB", "value_prop", "{Name} is {what}: {outcome}, without {problem}.", ["software", "b2b"], "The full version, for an about page or a directory entry. Too long for a hero."),
  f("pas-value", "PAS", "value_prop", "{Audience} lose time to {problem}. {Name} is built to end that.", ["software", "b2b"], "States the problem as a fact, so be sure it is one."),
  f("jtbd-value-verb", "JTBD", "value_prop", "When {audience} need to {benefit}, they need {what}. That is {name}.", ["software"], "Starts from the moment of need."),
  f("spec-value", "Specificity", "value_prop", "{Name}: {what}, for {audience}.", ["software", "service", "shop"], "The plainest version. Good for a page title or a search description."),
  f("proof-value", "Social proof", "value_prop", "{Name} helps {audience} {benefit}. In use by {proof}.", ["software", "b2b"], "Claim, then the evidence. Both must be true today."),
  f("shop-value", "Plain", "value_prop", "{What}. Made for {audience}.", ["shop", "service"], "Say what it is made of and who it suits in the next line.", ["shop", ...SERVICES]),

  // Calls to action. The page's own standard actions come from the subject, in optimize-copy.ts.
  f("cta-action-name", "Direct", "cta", "{Action} with {name}", ["software", "service"], "Verb first, then the name. Good where the button stands alone, for example in an email."),
  f("cta-action", "Direct", "cta", "{Action}", ["any page"], "The verb on its own. It works when the headline beside it already says what happens."),
  f("cta-action-now", "Direct", "cta", "{Action} now", ["shop", "service"], "Only when it really happens at once, with no form in between.", [...SOFTWARE, "shop"]),
  f("cta-benefit", "Benefit-led", "cta", "{Benefit}", ["software"], "The button finishes the sentence the visitor has in mind. Use it only if it is four words or fewer.", SOFTWARE),
  f("cta-outcome", "Benefit-led", "cta", "Get {outcome}", ["software", "service"], "The label says what they receive. It has to be what the next screen actually gives.", SOFTWARE),
  f("cta-see-name", "Curiosity", "cta", "See how {name} works", ["software", "b2b"], "A lower-commitment second action. Give it less weight than the main button.", SOFTWARE),
  f("cta-try-name", "Risk reversal", "cta", "Try {name}", ["software"], "Only if they can try it from the next screen.", SOFTWARE),
  f("cta-proof", "Social proof", "cta", "Read how {proof} did it", ["b2b"], "A second action that leads to the real case study.", [...SOFTWARE, "professional"]),
];

export const FRAMEWORKS = [...new Set(COPY_FORMULAS.map((formula) => formula.framework))];
