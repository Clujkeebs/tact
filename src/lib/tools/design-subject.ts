import type { DesignDirectionId, FontVoice } from "../../data/design-directions";
import { MODIFIERS, type ModifierSeed } from "../../data/design-modifiers";
import {
  ARCHETYPES,
  SUBJECTS,
  type ActionGoal,
  type Archetype,
  type ArchetypeSeed,
  type HeroForm,
  type OwnSection,
  type ScreenShape,
  type SubjectSeed,
} from "../../data/design-subjects";

/**
 * The subject reader.
 *
 * Deterministic: it matches the keyword tables in `src/data/design-subjects.ts`
 * against the industry and the brief, and returns what kind of thing the page is
 * about, the words of its world and the brief's own name and nouns. It never
 * adds a fact about the business.
 *
 * It reads the brief the way a person does. "A newsletter about personal finance
 * for nurses" is a newsletter: the words before the first preposition say what
 * the thing is, and the words after "about" or "for" say what it deals with. The
 * first decides the layout and the button; the second lends its vocabulary and
 * its photograph. When nothing matches by name, the shape of the words still
 * says a lot ("repairer in Hull", "guild", "clinic"), and the reading says it is
 * a guess by returning confidence "low".
 */

export type SubjectConfidence = "high" | "medium" | "low" | "none";

export interface SubjectReading {
  /** Subject id, or null when nothing in the tables matched. */
  id: string | null;
  label: string;
  archetype: Archetype;
  confidence: SubjectConfidence;
  /** The key phrases that matched, strongest field first. */
  matched: string[];
  world: string[];
  focus: string;
  scene: string;
  shot: string | null;
  directions: DesignDirectionId[];
  heroes: HeroForm[];
  families: string[];
  voices: FontVoice[];
  tags: string[];
  seed: ArchetypeSeed;
  /** How people reach it: an online shop has no address to lead with. */
  reach: ArchetypeSeed["reach"];
  /** What the thing deals with, when that is not what it is: "logistics" for an analytics product. */
  topic: { id: string; label: string; archetype: Archetype } | null;
  /** What sets this one apart from others of its kind: "Thai", "family-run". */
  modifiers: string[];
  actions: Record<ActionGoal, string>;
  facts: string[];
  questions: string[];
  voice: string;
  image: string;
  /** Palette moods to keep away from. */
  bar: string[];
  screen: ScreenShape;
  own: OwnSection | null;
  /** A stable number from the brief, for choices nothing in the tables decides. */
  salt: number;
  /** The business or product name, when the brief or `brand` states one. */
  name: string | null;
  /** Noun phrases lifted from the brief, in its own words. */
  nouns: string[];
}

export function cleanText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+#]+/g, " ")
    .trim();
}

const KEYED: { subject: SubjectSeed; keys: { raw: string; words: string[]; weight: number }[] }[] = SUBJECTS.map((subject) => ({
  subject,
  keys: subject.keys.map((raw) => {
    const words = cleanText(raw).split(" ");
    return { raw, words, weight: 1 + 0.5 * (words.length - 1) };
  }),
}));

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

export function hashText(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/* -------------------------------------------------------------------------- */
/* The brief, word by word                                                    */
/* -------------------------------------------------------------------------- */

const NAME_LEAD = /^(a|an|the|our|my|this|we|it|i)$/i;

function readName(brief: string, brand?: string): string | null {
  if (brand && brand.trim()) return brand.trim();
  const head = brief.match(/^\s*([^,:;]{2,40}?)\s*[,:]\s+\S/);
  if (!head) return null;
  const words = head[1].trim().split(/\s+/);
  if (words.length > 4 || NAME_LEAD.test(words[0])) return null;
  const capitalised = /^[A-Z0-9]/.test(words[0]) && words.slice(1).every((word) => /^([A-Z0-9&]|and$|of$|the$)/.test(word));
  const lowerSingle = words.length === 1 && /,\s+(an?|the)\s/i.test(brief);
  return capitalised || lowerSingle ? words.join(" ") : null;
}

function withoutName(brief: string, name: string | null): string {
  const text = brief.trimStart();
  return name && text.toLowerCase().startsWith(name.toLowerCase()) ? text.slice(name.length) : text;
}

/** "A website for a funeral director" is about the funeral director. */
const PAGE_FOR = /^[\s,:]*(?:build|design|make|create)?\s*(?:me\s+)?(?:an?|the|our|my)?\s*(?:new\s+|simple\s+|one-page\s+)*(?:web ?site|web ?page|site|page|landing page|home ?page|marketing site)\s+(?:for|about)\s+/i;

const TOPIC = new Set(["about", "for", "on", "around", "covering"]);
const TURN = new Set(["at", "in", "from", "with", "to", "that", "which", "who", "whose", "where", "by", "near", "since", "selling", "serving", "taking", "offering", "making", "helping", "using", "running", "looking", "run", "so", "of"]);

interface Word {
  text: string;
  /** The words that say what the thing is, before the first preposition. */
  head: boolean;
  /** After "about" or "for": what it deals with or who it is for. */
  topic: boolean;
}

function readWords(text: string): Word[] {
  const out: Word[] = [];
  let zone: "head" | "topic" | "rest" = "head";
  for (const clause of text.split(/[,;:.()!?]+/)) {
    const words = cleanText(clause).split(" ").filter(Boolean);
    if (words.length === 0) continue;
    if (out.length > 0 && zone !== "head") zone = "rest";
    for (const word of words) {
      const started = out.some((entry) => !/^(an?|the|our|my|this|we|i|am|are|is)$/.test(entry.text));
      if (started && TOPIC.has(word)) {
        out.push({ text: word, head: zone === "head", topic: zone === "topic" });
        zone = "topic";
        continue;
      }
      if (started && TURN.has(word) && zone !== "topic") zone = "rest";
      out.push({ text: word, head: zone === "head", topic: zone === "topic" });
    }
    if (zone === "head") zone = "rest";
  }
  return out;
}

const PLURAL = (word: string, key: string) => word === key || word === `${key}s`;

/** Index of the first word of `key` in `words`, or -1. The last word may be plural. */
function find(words: Word[], key: string[]): number {
  outer: for (let index = 0; index + key.length <= words.length; index += 1) {
    for (let step = 0; step < key.length; step += 1) {
      const last = step === key.length - 1;
      if (last ? !PLURAL(words[index + step].text, key[step]) : words[index + step].text !== key[step]) continue outer;
    }
    return index;
  }
  return -1;
}

const BREAK =
  /[,;:.()!?]|\s(?:and|or|with|for|that|which|who|whose|where|when|why|how|what|to|of|in|on|at|from|by|into|as|is|are|was|has|have|its|their|your|our|than|without|so|but|about|since|(?<!\b(?:an?|the)\s)(?:taking|serving|offering|selling|making|looking|using|helping|running|covering))(?=\s)/gi;
const LEAD = /^(?:a|an|the|this|these|those|some|any|every|each|shows|finds|gives|helps|lets|makes|turns|keeps|tells|manages|offers|sells|builds|runs|comes|carves|we|i)\s+/i;
const TAIL = /\s+(?:aged|new|old|based|near|nearby|only|also|\d+)$/i;

/** Single words that say nothing about the subject on their own. */
const VAGUE = /^(?:people|person|slow|slower|fast|faster|easy|easier|better|best|good|great|simple|quick|new|busy|free|modern|online|page|website|site|company|business|independent|you|them|hire|product)$/i;

function readNouns(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(BREAK)) {
    let chunk = (part ?? "").trim();
    for (let pass = 0; pass < 3; pass += 1) chunk = chunk.replace(LEAD, "").replace(TAIL, "").trim();
    let words = chunk.split(/\s+/).filter(Boolean);
    // In English the thing itself comes last: keep it with the words nearest to it.
    if (words.length > 4) words = words.slice(-3);
    if (words.length === 0) continue;
    chunk = words.join(" ");
    if (!words.some((word) => /[a-z]{3,}/i.test(word) || /^[A-Z]{2,}$/.test(word))) continue;
    if (words.length === 1 && (LEAD.test(`${chunk} x`) || VAGUE.test(chunk))) continue;
    const key = chunk.toLowerCase();
    if (out.some((seen) => seen.toLowerCase().includes(key))) continue;
    out.push(chunk);
    if (out.length === 6) break;
  }
  return out;
}

/** What a brief is about in at most four of its own words, without the name: a search a person would type. */
export function plainSubject(text: string): string {
  const bare = withoutName(text, readName(text)).replace(PAGE_FOR, "").replace(/^.*?\b(?:business|company|firm|service|studio|shop|team)\s+(?:that|who|which|for|doing|offering)\s+(?:(?:does|do|offers?|makes?|sells?|provides?)\s+)?/i, "");
  const nouns = readNouns(bare);
  const out: string[] = [];
  for (const noun of nouns) {
    const next = cleanText(noun).split(" ");
    if (out.length > 0 && out.length + next.length > 4) break;
    out.push(...next.slice(-4));
  }
  return (out.length > 0 ? out : cleanText(bare).split(" ").slice(0, 4)).join(" ");
}

/* -------------------------------------------------------------------------- */
/* From words to a subject                                                    */
/* -------------------------------------------------------------------------- */

/** Work done on a thing is a service, whatever the thing is and wherever it is done. */
const SERVICE = /\b(repairs?|repairing|repairer|grooming|groomer|restoration|restorer|servicing|sharpening|cleaning|fitting|installation|installer|removals?|tuning|tuner|alterations|sweep|sitting|walking|walker)\b/;
const SELLS_OR_TEACHES = new Set<Archetype>(["shop", "education", "consumer_app"]);

const SOFTWARE = /^(app|apps|software|platform|saas|api|sdk|cli|tool|tools|dashboard|crm|plugin|extension|product|analytics|system|library|framework|agent|assistant)$/;
const PRODUCT = new Set<Archetype>(["consumer_app", "saas", "sales_b2b", "devtool"]);

/** A newsletter about a thing, a course on a thing: the form wins over the topic. */
const isFormat = (subject: SubjectSeed) => subject.archetype === "editorial" || subject.archetype === "group" || subject.id === "online-course";

/** What the shape of the words says when no subject is named. Read from the last head word back. */
const SHAPES: [RegExp, Archetype][] = [
  [/^(newsletter|magazine|zine|blog|journal|podcast|column|digest)$/, "editorial"],
  [/^(guild|society|club|group|league|choir|band|circle|troupe|team|association|fellowship)$/, "group"],
  [/^(clinic|practice|surgery|therapy|therapist|carer|nurse)s?$/, "clinic"],
  [/^(salon|barber|barbers|parlour|stylist)$/, "salon"],
  [/^(classes|lessons|class|bootcamp)$/, "classes"],
  [/^(school|academy|college|course|tutor|tutors|tuition|nursery|teacher)$/, "education"],
  [/^(shop|store|boutique|brand|goods|maker|makers|merchant|merchants|seller|dealer|products|wares|emporium|outfitter|outfitters|label)$/, "shop"],
  [/^(kitchen|eatery|diner|canteen|bar|deli|tearoom|rooms)$/, "venue"],
  [/^(museum|gallery|centre|center|park|trail|garden|gardens|range|venue|hall|pool|farm|zoo|studio)$/, "place"],
  [/^(cottage|cottages|cabin|cabins|lodge|campsite|retreat|glamping|hut|huts)$/, "stay"],
  [/^(festival|conference|fair|summit|show|gig|exhibition|race|tournament|workshop)$/, "event"],
  [/^(charity|campaign|foundation|appeal|trust|project|shelter|fund)$/, "cause"],
  [/^(app|game)s?$/, "consumer_app"],
  [/^(api|sdk|cli|library|framework)$/, "devtool"],
  [/^(software|platform|saas|dashboard|crm|system)$/, "saas"],
  [/^(consultant|consultancy|adviser|advisor|advisers|advisors|solicitor|solicitors|lawyer|broker|agent|agents|agency|surveyor|planner|translator|interpreter|bookkeeper)$/, "professional"],
  [/^(artist|illustrator|sculptor|composer|actor|writer|filmmaker|animator|poet|photographer|designer)$/, "portfolio"],
  [/^(repair|repairs|service|services|installer|installers|fitter|fitters|round|firm|hire|maintenance|contractor|contractors|specialist|specialists|cleaners|cleaning|van|workshop|works|mender|operator)$/, "trade"],
  [/(smith|wright|monger|sweep|mason)s?$/, "trade"],
  [/[a-z]{3,}(er|or|ist|ian)s?$/, "trade"],
];

const PLACE_NAME = /\b(?:in|near|around|across)\s+(?:the\s+|a\s+)?(?:[A-Z][a-z]+|market town|village|town|city|seaside|suburb)/;

function inferArchetype(words: Word[], text: string): Archetype | null {
  if (/looking for (new )?(players|members|singers|volunteers|dancers)/i.test(text)) return "group";
  const head = words.filter((word) => word.head).map((word) => word.text);
  for (let index = head.length - 1; index >= 0; index -= 1) {
    const hit = SHAPES.find(([shape]) => shape.test(head[index]));
    if (hit) return hit[1];
  }
  return PLACE_NAME.test(text) ? "trade" : null;
}

function findModifiers(words: Word[], archetype: Archetype): ModifierSeed[] {
  return MODIFIERS.filter(
    (entry) =>
      (!entry.archetypes || entry.archetypes.includes(archetype)) &&
      !PRODUCT.has(archetype) &&
      archetype !== "editorial" &&
      entry.keys.some((key) => find(words, cleanText(key).split(" ")) >= 0),
  ).slice(0, 3);
}

/** Words of the world for a business the tables do not know by name. */
const PLAIN_WORLD: Partial<Record<Archetype, string[]>> = {
  trade: ["quote", "call-out", "price from", "area covered", "finished job", "guarantee"],
  shop: ["in stock", "price", "size", "delivery", "returns", "new in"],
  venue: ["menu", "table", "opening hours", "kitchen", "tonight"],
  clinic: ["appointment", "first visit", "fees", "referral", "reception"],
  salon: ["appointment", "price list", "consultation", "walk-in", "aftercare"],
  professional: ["first call", "fee", "what to bring", "next step", "who you deal with"],
  group: ["meeting", "newcomers", "hall", "subs", "members"],
  place: ["opening times", "ticket", "getting here", "access", "group visit"],
  education: ["term", "lesson", "place", "fees", "open day"],
  classes: ["timetable", "beginners", "session", "drop-in", "what to bring"],
  event: ["date", "doors", "ticket", "programme", "venue"],
  cause: ["give", "volunteer", "need", "accounts", "report"],
  stay: ["check-in", "nightly rate", "bedrooms", "nearby", "availability"],
};

const rotate = <T,>(items: T[], by: number): T[] => [...items.slice(by), ...items.slice(0, by)];

type Derived = Omit<SubjectReading, "id" | "label" | "archetype" | "confidence" | "matched" | "name" | "nouns">;

function fromSeeds(
  subject: SubjectSeed | null,
  archetype: Archetype,
  topic: SubjectSeed | null,
  modifiers: ModifierSeed[],
  salt: number,
): Derived {
  const seed = ARCHETYPES[archetype];
  const [signup, purchase, waitlist, demo, read] = seed.actions;
  const actions: Record<ActionGoal, string> = {
    signup,
    purchase,
    waitlist,
    demo,
    read,
    contact: seed.contact,
    visit: seed.visit,
    ...subject?.actions,
    ...Object.assign({}, ...modifiers.map((entry) => entry.actions ?? {}).reverse()),
  };

  // A topic lends its world and its picture. An industry's own software lends its screen too.
  const sameKind = topic ? PRODUCT.has(topic.archetype) : false;
  const topicLeads = Boolean(topic) && PRODUCT.has(archetype);
  let world = subject?.world ?? PLAIN_WORLD[archetype] ?? [];
  if (topic) world = topicLeads ? unique([...topic.world.slice(0, 5), ...world.slice(0, 3)]) : unique([...world.slice(0, 4), ...topic.world.slice(0, 4)]);
  if (modifiers.length > 0) world = unique([...modifiers.flatMap((entry) => entry.world.slice(0, 3)).slice(0, 5), ...world]).slice(0, 9);

  let directions = unique([...(subject?.directions ?? []), ...(subject ? seed.directions : rotate(seed.directions, salt % Math.min(4, seed.directions.length)))]);
  for (const entry of [...modifiers].reverse()) {
    if (!entry.directions) continue;
    directions = entry.id === "family" ? unique([directions[0], ...entry.directions, ...directions]) : unique([...entry.directions, ...directions]);
  }

  const pictured = modifiers.find((entry) => entry.scene);
  const focus = subject?.focus ?? "what is offered, in one plain sentence";
  return {
    world,
    focus: topicLeads && topic ? (sameKind ? topic.focus : `${focus}, filled in for ${topic.label}`) : focus,
    scene: pictured?.scene ?? topic?.scene ?? subject?.scene ?? seed.scene,
    shot: modifiers.find((entry) => entry.shot)?.shot ?? topic?.shot ?? subject?.shot ?? null,
    directions,
    heroes: subject?.heroes ?? [],
    families: unique([...modifiers.flatMap((entry) => entry.families ?? []), ...(topic?.families?.slice(0, 2) ?? []), ...(subject?.families ?? []), ...seed.families]),
    voices: unique([...modifiers.flatMap((entry) => entry.voices ?? []), ...(subject?.voices ?? []), ...seed.voices]),
    tags: unique([...(subject?.tags ?? []), ...(topic?.tags ?? []), ...seed.tags]),
    seed,
    reach: seed.reach,
    topic: topic ? { id: topic.id, label: topic.label, archetype: topic.archetype } : null,
    modifiers: modifiers.map((entry) => entry.label),
    actions,
    facts: subject?.facts ?? seed.facts,
    questions: subject?.questions ?? seed.questions,
    voice: subject?.voice ?? seed.voice,
    image: topic ? (topic.image ?? ARCHETYPES[topic.archetype].image) : (subject?.image ?? seed.image),
    bar: subject?.bar ?? [],
    screen: subject?.screen ?? seed.screen,
    own: (sameKind && topicLeads ? topic?.own : undefined) ?? subject?.own ?? null,
    salt,
  };
}

const ONLINE = /\b(online|e-?commerce|webshop|web shop|dtc|d2c|direct to consumer|by post|mail order|ships?|shipped)\b/i;

/** A shop with no door: its page has no address or opening hours to lead with. */
const online = (archetype: Archetype, text: string) => archetype === "shop" && ONLINE.test(text);

export function readSubject(input: {
  brief?: string;
  industry?: string;
  audience?: string;
  brand?: string;
  /** Use this archetype when nothing matches (a "shop" page type, for example). */
  fallback?: Archetype;
}): SubjectReading {
  const brief = input.brief ?? "";
  const name = readName(brief, input.brand);
  const text = withoutName(brief, name).replace(PAGE_FOR, "");
  const words = readWords(text);
  const industry = readWords((input.industry ?? "").replace(PAGE_FOR, ""));
  const audience = readWords(input.audience ?? "").map((word) => ({ ...word, head: false, topic: true }));
  const nouns = readNouns(text);
  const salt = hashText(cleanText(`${text} ${input.industry ?? ""}`));

  const headOf = (entries: Word[]) => entries.filter((word) => word.head);
  const lastHead = headOf(words).at(-1)?.text ?? headOf(industry).at(-1)?.text ?? "";
  const software = SOFTWARE.test(lastHead) || SOFTWARE.test(headOf(industry).at(-1)?.text ?? "");
  const service = SERVICE.test(headOf(words).map((word) => word.text).join(" ")) || SERVICE.test(headOf(industry).map((word) => word.text).join(" "));

  const fields: [Word[], number][] = [[industry, 4], [words, 4], [audience, 0.5]];
  const scored = KEYED.map(({ subject, keys }) => {
    let score = 0;
    let named = false;
    const matched: string[] = [];
    const stems = new Set<string>();
    for (const [entries, base] of fields) {
      const headEnd = entries.findLastIndex((word) => word.head);
      for (const key of keys) {
        const at = find(entries, key.words);
        if (at < 0) continue;
        const closes = entries[at].head && at + key.words.length - 1 === headEnd;
        const weight = entries === audience ? base : entries[at].head ? base * (closes ? 1.5 : 1) : entries[at].topic ? 1 : 2;
        if (closes) named = true;
        score += weight * key.weight;
        const stem = key.words.join(" ").replace(/s$/, "");
        if (!stems.has(stem)) {
          stems.add(stem);
          matched.push(key.raw);
        }
      }
    }
    if (service && SELLS_OR_TEACHES.has(subject.archetype)) score *= 0.3;
    if (software && !PRODUCT.has(subject.archetype)) score *= 0.3;
    if (isFormat(subject) && named) score += 40;
    return { subject, score: subject.general ? score * 0.6 : score, matched };
  });
  type Entry = (typeof scored)[number];
  const top = (entries: Entry[]) => entries.reduce<Entry | null>((best, entry) => (entry.score > 0 && (!best || entry.score > best.score) ? entry : best), null);

  let best = top(scored);
  if (best?.subject.general && best.score < 40) {
    best = top(scored.filter((entry) => !entry.subject.general && entry.subject.archetype === best!.subject.archetype && entry.score >= 1.5)) ?? best;
  }

  if (!best || best.score < 1.5) {
    const shape = inferArchetype(words.length > 0 ? words : industry, text) ?? inferArchetype(industry, "");
    const archetype = shape ?? input.fallback ?? "general";
    const modifiers = findModifiers([...words, ...industry], archetype);
    return {
      id: null,
      label: ARCHETYPES[archetype].label,
      archetype,
      confidence: shape ? "low" : "none",
      matched: [],
      ...fromSeeds(null, archetype, null, modifiers, salt),
      ...(online(archetype, text) ? { reach: "links" as const } : {}),
      name,
      nouns,
    };
  }

  const { subject } = best;
  // What it deals with: another subject the brief names, of a different kind.
  const carries = PRODUCT.has(subject.archetype) || subject.archetype === "editorial" || subject.id === "online-course";
  const topic = carries
    ? top(
        scored.filter(
          (entry) =>
            entry.subject.id !== subject.id &&
            !entry.subject.general &&
            !entry.subject.topicless &&
            entry.subject.archetype !== "editorial" &&
            entry.subject.archetype !== subject.archetype,
        ),
      )
    : null;
  const modifiers = findModifiers([...words, ...industry], subject.archetype);

  return {
    id: subject.id,
    label: subject.label,
    archetype: subject.archetype,
    confidence: best.score >= 4 ? "high" : "medium",
    matched: best.matched.slice(0, 4),
    ...fromSeeds(subject, subject.archetype, topic && topic.score >= 0.5 ? topic.subject : null, modifiers, salt),
    ...(online(subject.archetype, text) ? { reach: "links" as const } : {}),
    name,
    nouns,
  };
}

/** How many subjects the reader knows. */
export const SUBJECT_COUNT = SUBJECTS.length;
