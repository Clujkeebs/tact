import type { HeroForm } from "../../data/design-subjects";
import type { PlannedLayout } from "./design-choice";
import { heroConcept, heroObject, signatureMove, type DesignDirection } from "./design-direction";
import type { SubjectReading } from "./design-subject";

/**
 * The words around a design: what the first screen shows, where the signature
 * move goes, and how the copy should start. Facts are named as things to ask
 * for, never supplied.
 */

export interface Opening {
  form: string;
  concept: string;
  signature: string;
  /** What the first screen puts in front of the visitor. */
  object: string;
}

/** First screens of the curated page types: form, object, concept. */
const CURATED: Record<string, { form: HeroForm; object: string; concept: string }> = {
  ai_landing: {
    form: "demo",
    object: "the live input and its result",
    concept: "A working input under a short headline: the visitor runs one real request and sees the real result in place, before any sign-up.",
  },
  pricing: {
    form: "headline",
    object: "the usual plan",
    concept: "Type only: one line that says how the pricing works, then the plans at once. The price of each plan is set at display size and is the largest thing in its column.",
  },
  ecommerce_pdp: {
    form: "product",
    object: "the product photograph",
    concept: "The product large on one side; its name, price, options and one button on the other. Nothing sells above it.",
  },
  waitlist: {
    form: "headline",
    object: "the statement",
    concept: "One statement of what is coming and one email field. No navigation and nothing else to click.",
  },
  docs: {
    form: "index",
    object: "the page title and the first working example",
    concept: "The answer starts on the first screen: the page title, one sentence, then an example that runs. Navigation stays quiet at the sides.",
  },
  blog_post: {
    form: "headline",
    object: "the title",
    concept: "The title, one standfirst, the author and the date, then the piece. A picture only if the piece is about something you can see.",
  },
  portfolio: {
    form: "index",
    object: "the selected work",
    concept: "One line saying what this person does, then the work itself, large, with client, role and year.",
  },
  dashboard: {
    form: "product",
    object: "the primary chart",
    concept: "The app opens on the one question this view answers: a few figures with their comparison period, then one chart and the rows behind it.",
  },
  about: {
    form: "letter",
    object: "the opening statement",
    concept: "A short statement in the first person: what is done here and why, in words someone could disagree with. Then the evidence.",
  },
  features: {
    form: "product",
    object: "the first real product screen",
    concept: "One line that names the job, then the first capability at once: a real screen beside two sentences.",
  },
  integrations: {
    form: "index",
    object: "the searchable list",
    concept: "Search first: one field, then the full list, each entry saying what it connects and what that lets you do.",
  },
  changelog: {
    form: "index",
    object: "the latest entry",
    concept: "The latest entry is on the first screen: its date, what changed for the user, and how to use it.",
  },
  careers: {
    form: "headline",
    object: "the role title and the pay band",
    concept: "The role, where it is, the contract and the pay band together, before a word about the company.",
  },
  checkout: {
    form: "form",
    object: "the order total",
    concept: "The first field and the order total are both on the first screen. No navigation, no offers.",
  },
  thank_you: {
    form: "headline",
    object: "the confirmation",
    concept: "Confirm what just happened in one line, with the reference, then the one thing to do next.",
  },
};

export function openingFor(pageType: string, layout: PlannedLayout, subject: SubjectReading, direction: DesignDirection): Opening {
  if (layout.hero) {
    return {
      form: layout.hero,
      concept: heroConcept(layout.hero, subject),
      signature: signatureMove(direction, layout.hero),
      object: heroObject(layout.hero, subject),
    };
  }
  const { form, object, concept } = CURATED[pageType] ?? CURATED.features!;
  return { form, concept, signature: signatureMove(direction, form, object), object };
}

/** What the first screen lets a visitor do, by hero form. */
const FIRST_ACT: Record<HeroForm, string> = {
  headline: "read what it is and act",
  photo: "see the real thing and act",
  product: "see the real screen",
  demo: "try one real task",
  proof: "read what someone else says, with its source",
  schedule: "find a time that suits them",
  menu: "see what it costs",
  code: "copy a command that runs",
  catalogue: "see real products with prices",
  form: "send the request",
  letter: "hear from the person behind it",
  index: "open the latest piece",
};

export function copyBrief(input: { goal: string; audience?: string }, subject: SubjectReading, form: string) {
  const { name, nouns } = subject;
  const what = nouns[0] ?? subject.label.replace(/^an? /, "");
  const act = FIRST_ACT[form as HeroForm] ?? "do the one thing this page is for";
  const detail = nouns.slice(1, 3);
  return {
    angle: [
      name ? `Say that ${name} is ${article(what)} in the first line` : `Say "${what}" in the first line, in the owner's words`,
      detail.length > 0 ? `, then what sets it apart: ${detail.join(" and ")}.` : ".",
      ` On this screen ${input.audience ?? "a visitor"} can ${act}. The first fact to show: ${subject.facts[0]}.`,
    ].join(""),
    voice: subject.voice,
    primary_action: actionFor(subject, input.goal),
    from_brief: [...(name ? [name] : []), ...nouns],
    vocabulary: subject.world,
    facts_needed: subject.facts,
  };
}

function article(noun: string): string {
  if (/^(an?|the)\s/i.test(noun) || (/s$/.test(noun) && !/ss$/.test(noun))) return noun;
  return `${/^[aeiou]/i.test(noun) ? "an" : "a"} ${noun}`;
}

/** What the main button says for this subject and goal. */
export function actionFor(subject: SubjectReading, goal: string): string {
  return subject.actions[(goal in subject.actions ? goal : "signup") as keyof SubjectReading["actions"]];
}
