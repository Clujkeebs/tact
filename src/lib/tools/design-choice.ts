import {
  CLASSIC_SAAS_ID,
  DIRECTION_HEROES,
  HERO_FORMS,
  LANDING_CHECKLIST,
  LAYOUT_VARIANTS,
  SECTION_KINDS,
  VARIANT_BY_ID,
  type LayoutVariant,
  type SectionKind,
  type SectionStructure,
} from "../../data/design-layouts";
import type { Archetype, HeroForm } from "../../data/design-subjects";
import { LAYOUT_PATTERNS } from "../../data/layout-patterns";
import { directionById, heroObject, rankDirections, type RankedDirection } from "./design-direction";
import type { SubjectReading } from "./design-subject";

/**
 * Which direction and which layout a landing page gets.
 *
 * Variation 0 is the best match. Each later variation takes the next direction
 * and a layout with a different hero, so four variations are four designs, not
 * one design in four colours.
 */

export type Goal = "signup" | "purchase" | "waitlist" | "demo" | "read" | "contact" | "visit" | "activation";

export interface Look {
  direction: RankedDirection;
  variant: LayoutVariant | null;
}

/** Screens people work in: only directions that hold up at small sizes and high density. */
const APP_DIRECTIONS = ["product", "ledger", "blueprint", "civic", "terminal", "neutral", "editorial"];

const HERO_FIT = [6, 3.5, 2, 1];

function rankVariant(variant: LayoutVariant, index: number, subject: SubjectReading, direction: RankedDirection, goal: Goal | undefined): number {
  const inSubject = subject.heroes.indexOf(variant.hero);
  const carries = DIRECTION_HEROES[direction.direction.id];
  const inDirection = carries.indexOf(variant.hero);
  return (
    (inSubject >= 0 ? (HERO_FIT[inSubject] ?? 0.5) : 0) +
    (carries.length === 0 ? 0 : inDirection >= 0 ? Math.max(0.5, 3 - inDirection * 0.7) : -2.5) +
    (goal && variant.goals?.includes(goal) ? 2.5 : 0) -
    index * 0.4 -
    // The long software page is one option among four, never the default.
    (variant.classic ? 3 : 0)
  );
}

export function planLooks(options: {
  subject: SubjectReading;
  vibe: string;
  goal?: Goal;
  /** Set for landing pages; null when the page type has a curated layout. */
  archetype: Archetype | null;
  app?: boolean;
  direction?: string;
  variation: number;
}): Look[] {
  const { subject, vibe, goal, archetype, variation } = options;
  let directions = rankDirections(subject, vibe);
  if (options.app) directions = directions.filter((entry) => APP_DIRECTIONS.includes(entry.direction.id));
  const defensible = directions.filter((entry) => entry.rank >= 0 || entry.score > 0);
  if (defensible.length >= 4) directions = defensible;
  const pinned = options.direction ? directionById(options.direction) : undefined;
  if (pinned) {
    const known = rankDirections(subject, vibe).find((entry) => entry.direction.id === pinned.id);
    directions = [known ?? { direction: pinned, score: 0, rank: -1, matched: [], clashed: [] }];
  }

  const variants = archetype ? LAYOUT_VARIANTS[archetype].filter((entry) => !entry.only || entry.only.includes(subject.id ?? "")) : [];
  const used = new Set<string>();
  const looks: Look[] = [];
  const queue = [...directions];
  for (let index = 0; index <= variation; index += 1) {
    if (queue.length === 0) queue.push(...directions);
    if (used.size >= variants.length) used.clear();
    // Direction and layout are chosen as a pair. A direction whose signature
    // cannot be built on any layout still unused waits for a later variation.
    let at = 0;
    let variant: LayoutVariant | null = null;
    if (variants.length > 0) {
      const open = variants.filter((entry) => !used.has(entry.id));
      at = Math.max(0, queue.findIndex((entry) => open.some((option) => carries(entry.direction.id, option))));
      const { direction } = queue[at]!;
      const able = open.filter((option) => carries(direction.id, option));
      variant = (able.length > 0 ? able : open).reduce((best, entry) =>
        rankVariant(entry, variants.indexOf(entry), subject, queue[at]!, goal) > rankVariant(best, variants.indexOf(best), subject, queue[at]!, goal) ? entry : best,
      );
      used.add(variant.id);
    }
    looks.push({ direction: queue.splice(at, 1)[0]!, variant });
  }
  return looks;
}

/** Whether a direction's signature can be built on this layout. */
function carries(direction: keyof typeof DIRECTION_HEROES, variant: LayoutVariant): boolean {
  const forms = DIRECTION_HEROES[direction];
  if (forms.length > 0 && !forms.includes(variant.hero)) return false;
  // These two frame the screen that follows a bare headline, so there has to be one.
  return variant.hero !== "headline" || !["product", "kinetic"].includes(direction) || variant.sections.some((entry) => entry.startsWith("showcase"));
}

export interface PlannedSection {
  order: number;
  name: string;
  purpose: string;
  components: string[];
  copy_notes: string;
  conversion_tip: string;
  /** Null for a curated pattern, whose recipes are matched on the section name. */
  structure: SectionStructure | null;
}

export interface PlannedLayout {
  id: string;
  name: string;
  summary: string;
  goal: string;
  hero: HeroForm | null;
  sections: PlannedSection[];
  checklist: string[];
  truncated: boolean;
}

/**
 * Keep the sections that make the page work: the hero, the nav, the first thing
 * the visitor came for and the ask, then the rest in order.
 */
function trimLanding(sections: PlannedSection[], max: number | undefined): PlannedSection[] {
  if (!max || sections.length <= max) return sections;
  const find = (test: (section: PlannedSection) => boolean) => sections.filter(test);
  const isHero = (section: PlannedSection) => /^hero\b/i.test(section.name);
  const isNav = (section: PlannedSection) => /^nav$/i.test(section.name);
  const isFooter = (section: PlannedSection) => section.structure === "footer" || /^footer$/i.test(section.name);
  const asks = find((section) => section.structure === "band" || section.structure === "form" || /final cta/i.test(section.name));
  const ask = asks[asks.length - 1];
  const rest = find((section) => !isHero(section) && !isNav(section) && !isFooter(section) && section !== ask);
  const priority = [...find(isHero), ...find(isNav), ...rest.slice(0, 1), ...(ask ? [ask] : []), ...rest.slice(1, 2), ...find(isFooter), ...rest.slice(2)];
  const keep = new Set(priority.slice(0, max));
  return sections.filter((section) => keep.has(section)).map((section, index) => ({ ...section, order: index + 1 }));
}

/**
 * Give the subject the one section only it would have. It takes the place of a
 * section that does the same job, or follows the first thing after the hero.
 */
function withOwnSection(entries: string[], kind: string | undefined): string[] {
  if (!kind) return entries;
  const same = kind === "code" ? "output" : kind;
  const at = entries.findIndex((entry, index) => index > 1 && entry.split(":")[0] === same && (same !== "assurance" || /materials/i.test(entry)));
  if (at >= 0) return entries.map((entry, index) => (index === at ? "own" : entry));
  return [...entries.slice(0, 3), "own", ...entries.slice(3)];
}

const REACH_CHECK: Record<string, string[]> = {
  phone: ["At 390px the phone number is visible without scrolling, as text and as a tel: link."],
  address: ["The address, the hours and the prices are text on the page, never inside a picture."],
};

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** Nav, questions, area and footer say what this kind of business needs them to say. */
function tailor(section: PlannedSection, all: PlannedSection[], subject: SubjectReading): PlannedSection {
  const { reach } = subject;
  switch (section.structure) {
    case "nav": {
      const links = all.filter(({ structure }) => !["nav", "hero", "footer", "band", "faq", "form"].includes(structure ?? "")).slice(0, reach === "phone" ? 3 : 4).map(({ name }) => name);
      return {
        ...section,
        components: [
          "wordmark",
          `links: ${links.map((name) => name.split(",")[0]).join(", ")}`,
          reach === "phone" ? "the phone number, as a tel: link" : reach === "address" ? "today's opening hours in a few words" : "primary action",
          ...(reach === "links" ? [] : ["primary action"]),
        ],
      };
    }
    case "faq":
      return { ...section, components: [...subject.questions, "two or three more that customers have really asked"] };
    case "visit":
      return reach === "phone" && subject.archetype === "trade"
        ? {
            ...section,
            purpose: "Let someone see in two seconds whether you come to them.",
            components: ["the area, by street, village or postcode", "the phone number, set large, as a link", "the hours it is answered", "how soon you can usually come"],
            copy_notes: "Name real places. Say what you do about addresses just outside the area.",
          }
        : section;
    case "footer":
      return {
        ...section,
        components:
          reach === "phone"
            ? ["the phone number, set large", "hours it is answered", "registration or insurance details, as registered", "legal lines"]
            : reach === "address"
              ? ["the address, set large, with a map link", "opening hours", "phone or email", "legal lines"]
              : ["contact email", `links: ${all.filter(({ structure }) => structure && !["nav", "hero", "footer", "band"].includes(structure)).slice(-3).map(({ name }) => lower(name)).join(", ")}`, "legal lines"],
      };
    default:
      return section;
  }
}

/** A landing variant written out as sections. */
export function landingLayout(variant: LayoutVariant, subject: SubjectReading, goal: Goal | undefined, max?: number): PlannedLayout {
  if (variant.classic) {
    const seed = LAYOUT_PATTERNS.find((pattern) => pattern.id === CLASSIC_SAAS_ID)!;
    const sections = trimLanding(seed.sections.map((section) => ({ ...section, structure: null })), max);
    return { id: seed.id, name: seed.name, summary: seed.summary, goal: seed.goal, hero: variant.hero, sections, checklist: seed.checklist, truncated: sections.length < seed.sections.length };
  }
  const entries = withOwnSection(variant.sections, subject.own?.kind);
  const all = entries.map((entry, index): PlannedSection => {
    const [kind, name] = entry.split(":") as [SectionKind | "own", string | undefined];
    if (kind === "hero") {
      const form = HERO_FORMS[variant.hero];
      return {
        order: index + 1,
        name: "Hero",
        purpose: `Open on ${heroObject(variant.hero, subject)}. Say what this is in one line and offer one action.`,
        components: form.components,
        copy_notes: form.copy_notes,
        conversion_tip: form.conversion_tip,
        structure: "hero",
      };
    }
    if (kind === "own" && subject.own) {
      const { name: own, purpose, components, copy_notes } = subject.own;
      const base = SECTION_KINDS[subject.own.kind === "code" ? "output" : subject.own.kind];
      return { order: index + 1, name: own, purpose, components, copy_notes, conversion_tip: base.conversion_tip, structure: base.structure };
    }
    const seed = SECTION_KINDS[kind as Exclude<SectionKind, "hero">];
    return {
      order: index + 1,
      name: name ?? seed.name,
      purpose: seed.purpose,
      components: seed.components,
      copy_notes: seed.copy_notes,
      conversion_tip: seed.conversion_tip,
      structure: seed.structure,
    };
  });
  const tailored = all.map((section) => tailor(section, all, subject));
  const sections = trimLanding(tailored, max);
  return {
    id: variant.id,
    name: variant.name,
    summary: variant.reason,
    goal: goal ?? variant.goals?.[0] ?? "signup",
    hero: variant.hero,
    sections,
    checklist: [...LANDING_CHECKLIST, ...(REACH_CHECK[subject.reach] ?? [])],
    truncated: sections.length < all.length,
  };
}

/** A curated page pattern (pricing, docs, checkout and so on). */
export function curatedLayout(id: string, max?: number): PlannedLayout | null {
  const seed = LAYOUT_PATTERNS.find((pattern) => pattern.id === id);
  if (!seed) return null;
  const sections = (max ? seed.sections.slice(0, max) : seed.sections).map((section) => ({ ...section, structure: null }));
  return { id: seed.id, name: seed.name, summary: seed.summary, goal: seed.goal, hero: null, sections, checklist: seed.checklist, truncated: sections.length < seed.sections.length };
}

/** Look up a pinned layout id: a landing variant, or a curated pattern. */
export function layoutById(id: string): { variant: LayoutVariant; archetype: Archetype } | { pattern: string } | null {
  const variant = VARIANT_BY_ID.get(id);
  if (variant) return variant;
  if (id === CLASSIC_SAAS_ID) return { variant: LAYOUT_VARIANTS.saas.find((entry) => entry.classic)!, archetype: "saas" };
  return LAYOUT_PATTERNS.some((pattern) => pattern.id === id) ? { pattern: id } : null;
}
