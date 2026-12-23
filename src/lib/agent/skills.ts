import { LAYOUT_PATTERNS } from "@/data/layout-patterns";
import { AGENTWORK_SKILLS } from "./skills-agentwork";
import { HANDWRITTEN_SKILLS } from "./skills-handwritten";
import { PACK_AGENT_OPS_SKILLS } from "./skills-pack-agent-ops";
import { PACK_BACKEND_DATA_SKILLS } from "./skills-pack-backend-data";
import { PACK_DESIGN_FOUNDATIONS_SKILLS } from "./skills-pack-design-foundations";
import { PACK_DESIGN_SCREENS_SKILLS } from "./skills-pack-design-screens";
import { PACK_DEVOPS_SKILLS } from "./skills-pack-devops";
import { PACK_FRONTEND_SKILLS } from "./skills-pack-frontend";
import { PACK_GOAL_SKILLS } from "./skills-pack-goals";
import { PACK_MARKETING_SKILLS } from "./skills-pack-marketing";
import { PACK_QUALITY_SKILLS } from "./skills-pack-quality";
import { PACK_SECURITY_PAYMENTS_SKILLS } from "./skills-pack-security-payments";
import { PACK_AEO_GEO_SKILLS } from "./skills-pack-aeo-geo";
import { PACK_BLOG_SKILLS } from "./skills-pack-blog";
import { PACK_BUSINESS_TYPES_SKILLS } from "./skills-pack-business-types";
import { PACK_BUSINESS_SKILLS } from "./skills-pack-business";
import { PACK_CRYPTO_SKILLS } from "./skills-pack-crypto";
import { PACK_LOCAL_AI_SKILLS } from "./skills-pack-local-ai";
import { PACK_RULES_SKILLS } from "./skills-pack-rules";
import { PACK_SEO_SKILLS } from "./skills-pack-seo";
import { PACK_SHOPPING_SKILLS } from "./skills-pack-shopping";
import { PACK_MONEY_SKILLS } from "./skills-pack-money";
import { PACK_SITE_DESIGN_SKILLS } from "./skills-pack-site-design";
import { PACK_SITE_PLATFORMS_SKILLS } from "./skills-pack-site-platforms";
import { PACK_SITE_SETUP_SKILLS } from "./skills-pack-site-setup";
import { PACK_IMAGES_SKILLS } from "./skills-pack-images";
import { PACK_GAMES_SKILLS } from "./skills-pack-games";
import { PACK_CODE_EDITING_SKILLS } from "./skills-pack-code-editing";
import { PACK_WRITING_SKILLS } from "./skills-pack-writing";
import { PACK_MEDIA_SKILLS } from "./skills-pack-media";
import { PACK_LIFE_SKILLS } from "./skills-pack-life";
import { DESIGN_KIT, toolUrl } from "./design-kit";
import { CRAFT_ORIGINS, PACK_CRAFT_SKILLS } from "./skills-pack-craft";
import { PACK_WORK_SKILLS } from "./skills-pack-work";
import IMPORTED from "@/data/imported-skills.json";

/**
 * The skills library an agent gets when it connects Tact.
 *
 * Seven sources, all real content:
 * - hand-written playbooks for pages and products (skills-handwritten.ts);
 * - hand-written playbooks for coding work and for working as an agent (skills-agentwork.ts);
 * - eight deeper packs (skills-pack-*.ts): design foundations, screens and
 *   components, frontend, backend and data, testing and quality, devops,
 *   security and payments, and agent work and product;
 * - twenty subject packs, from images and games to shopping and everyday life: start offers one only when
 *   the request is about its subject (skill-domains.ts);
 * - design craft (skills-pack-craft.ts), written after reading other people's design skills and credited to them;
 * - one page skill per proven layout pattern, with its section order and checklist;
 * - one section skill per section of every pattern, with its purpose, components,
 *   copy notes and conversion tip.
 *
 * Search is deterministic keyword scoring, optionally reweighted by what agents
 * reported actually worked (see learning.ts).
 */

export interface Skill {
  id: string;
  category: string;
  title: string;
  when: string;
  steps: string[];
  check: string;
  tools: string[];
  source: "playbook" | "layout_pattern" | "section" | "imported";
  /** Job kinds the skill fits, for imported skills. */
  kinds?: string[];
  /** Where an imported or adapted skill came from: repo, file, license and a link. See THIRD_PARTY.md. */
  origin?: SkillOrigin;
}

export interface SkillOrigin {
  repo: string;
  path: string;
  license: string;
  url: string;
}

interface ImportedSkill {
  id: string;
  category: string;
  title: string;
  when: string;
  steps: string[];
  check: string;
  kinds: string[];
  origin: SkillOrigin;
}

/** Skills copied, with attribution, from permissively licensed repositories (scripts/import-skills.mjs). */
function importedSkills(): Skill[] {
  return (IMPORTED as ImportedSkill[]).map((skill) => ({ ...skill, tools: [], source: "imported" as const }));
}

function parseHandwritten(text: string): Skill[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split(" | ").map((part) => part.trim());
      if (parts.length !== 7) throw new Error(`Malformed skill line: ${line.slice(0, 60)}`);
      const [id, category, title, when, steps, check, tools] = parts;
      return {
        id,
        category,
        title,
        when,
        steps: steps.split("; ").map((step) => step.trim()),
        check,
        tools: tools === "-" ? [] : tools.split(",").map((tool) => tool.trim()),
        source: "playbook" as const,
      };
    });
}

/** Tact's own skills on design craft, each with a link to the project it learned from. */
function craftSkills(): Skill[] {
  return parseHandwritten(PACK_CRAFT_SKILLS).map((skill) => {
    const [repo, path] = CRAFT_ORIGINS[skill.id] ?? [];
    const tool = DESIGN_KIT.find((entry) => entry.repo === repo);
    if (!tool || !path) throw new Error(`No source for ${skill.id}`);
    return { ...skill, origin: { repo: tool.repo, path, license: tool.license.split(/[ ,]/)[0], url: `${toolUrl(tool)}/blob/${tool.revision}/${path}` } };
  });
}

const PAGE_LABEL = (pageType: string) => pageType.replace(/_/g, " ");

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function patternSkills(): Skill[] {
  const skills: Skill[] = [];
  for (const pattern of LAYOUT_PATTERNS) {
    skills.push({
      id: `page.${pattern.id}`,
      category: "pages",
      title: `Build a ${PAGE_LABEL(pattern.page_type)}: ${pattern.name}`,
      when: pattern.summary,
      steps: [
        `Call design_page for a ${PAGE_LABEL(pattern.page_type)} with the user's brief`,
        `Lay out sections in this order: ${pattern.sections.map((section) => section.name).join(" → ")}`,
        "Write copy with optimize_copy for the hero and the main call to action",
        "Run audit_page on the built page and fix the top findings",
      ],
      check: pattern.checklist.join(" · "),
      tools: ["design_page", "get_layout_patterns", "optimize_copy", "audit_page"],
      source: "layout_pattern",
    });
    for (const section of pattern.sections) {
      skills.push({
        id: `section.${pattern.id}.${slug(section.name)}`,
        category: "sections",
        title: `${section.name} section for a ${PAGE_LABEL(pattern.page_type)}`,
        when: section.purpose,
        steps: [
          `Build it from: ${section.components.join(", ")}`,
          `Copy: ${section.copy_notes}`,
          `Conversion: ${section.conversion_tip}`,
        ],
        check: `The section does its job: ${section.purpose}`,
        tools: ["design_page", "optimize_copy"],
        source: "section",
      });
    }
  }
  return skills;
}

function dedupe(skills: Skill[]): Skill[] {
  const seen = new Set<string>();
  return skills.filter((skill) => {
    if (seen.has(skill.id)) return false;
    seen.add(skill.id);
    return true;
  });
}

export const SKILLS: readonly Skill[] = dedupe([
  ...parseHandwritten(HANDWRITTEN_SKILLS),
  ...parseHandwritten(AGENTWORK_SKILLS),
  ...parseHandwritten(PACK_AGENT_OPS_SKILLS),
  ...parseHandwritten(PACK_MARKETING_SKILLS),
  ...parseHandwritten(PACK_GOAL_SKILLS),
  ...parseHandwritten(PACK_BACKEND_DATA_SKILLS),
  ...parseHandwritten(PACK_DESIGN_FOUNDATIONS_SKILLS),
  ...parseHandwritten(PACK_DESIGN_SCREENS_SKILLS),
  ...parseHandwritten(PACK_DEVOPS_SKILLS),
  ...parseHandwritten(PACK_FRONTEND_SKILLS),
  ...parseHandwritten(PACK_QUALITY_SKILLS),
  ...parseHandwritten(PACK_SECURITY_PAYMENTS_SKILLS),
  ...parseHandwritten(PACK_AEO_GEO_SKILLS),
  ...parseHandwritten(PACK_BLOG_SKILLS),
  ...parseHandwritten(PACK_BUSINESS_TYPES_SKILLS),
  ...parseHandwritten(PACK_BUSINESS_SKILLS),
  ...parseHandwritten(PACK_CRYPTO_SKILLS),
  ...parseHandwritten(PACK_LOCAL_AI_SKILLS),
  ...parseHandwritten(PACK_RULES_SKILLS),
  ...parseHandwritten(PACK_SEO_SKILLS),
  ...parseHandwritten(PACK_SHOPPING_SKILLS),
  ...parseHandwritten(PACK_MONEY_SKILLS),
  ...parseHandwritten(PACK_SITE_DESIGN_SKILLS),
  ...parseHandwritten(PACK_SITE_PLATFORMS_SKILLS),
  ...parseHandwritten(PACK_SITE_SETUP_SKILLS),
  ...parseHandwritten(PACK_IMAGES_SKILLS),
  ...parseHandwritten(PACK_GAMES_SKILLS),
  ...parseHandwritten(PACK_CODE_EDITING_SKILLS),
  ...parseHandwritten(PACK_WRITING_SKILLS),
  ...parseHandwritten(PACK_MEDIA_SKILLS),
  ...parseHandwritten(PACK_LIFE_SKILLS),
  ...parseHandwritten(PACK_WORK_SKILLS),
  ...craftSkills(),
  ...patternSkills(),
  ...importedSkills(),
]);

export const IMPORTED_SKILL_COUNT = SKILLS.filter((skill) => skill.source === "imported").length;

const BY_ID = new Map(SKILLS.map((skill) => [skill.id, skill]));

export function getSkill(id: string): Skill | null {
  return BY_ID.get(id) ?? null;
}

export function skillCategories(): { category: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const skill of SKILLS) counts.set(skill.category, (counts.get(skill.category) ?? 0) + 1);
  return [...counts.entries()].map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count);
}

/** Words that join a sentence together. A skill whose trigger says "when there is no" has not met a request that says it too. */
const STOP = new Set([
  "a", "an", "the", "and", "or", "for", "to", "of", "in", "on", "with", "my", "is", "it", "that", "this", "how", "do", "i", "me", "make", "page",
  "you", "your", "are", "be", "was", "were", "we", "our", "us", "so", "at", "by", "as", "but", "if", "can", "should", "will", "just", "about",
  "am", "been", "being", "has", "have", "had", "does", "did", "would", "could", "may", "might", "must", "cannot", "not", "no",
  "what", "when", "where", "which", "who", "why", "while", "because", "then", "than", "there", "here", "these", "those",
  "they", "them", "their", "its", "he", "she", "his", "her", "from", "into", "onto", "up", "out", "off", "some", "any", "each", "every", "also", "too", "very", "really",
]);

/** Other spellings and past tenses of a word the search knows. */
const SPELLING: Record<string, string> = {
  colour: "color", colours: "color", grey: "gray", optimise: "optimize", behaviour: "behavior", k8s: "kubernetes", postgresql: "postgres", golang: "go",
  fixes: "fix", fixed: "fix", added: "add", made: "make", built: "build", updated: "update", changed: "change", created: "create", improved: "improve",
  used: "use", wrote: "write", written: "write", wanted: "want", needed: "need", helped: "help",
};

/**
 * Words that end in "s" and are not plurals: product names, acronyms and a
 * few plain words. Cut like a plural, "redis" became "redi" and met
 * "redirect", "rails" became "rail" and met "railway", and neither was seen
 * as a vendor.
 */
const NOT_PLURAL = new Set([
  "redis", "postgres", "rails", "kubernetes", "jenkins", "sass", "css", "js", "ios", "macos", "aws", "saas", "cors",
  "devops", "gitops", "mlops", "canvas", "atlas", "pandas", "windows", "sans", "news", "always",
]);

/** "fonts" and "font" are the same word to a reader; so are "colour" and "color". */
function normalize(token: string): string {
  // Looked up as an own key: "constructor" is a word people type, and every object has one.
  const word = Object.hasOwn(SPELLING, token) ? SPELLING[token] : token;
  // "using", "adding", "creating": still the filler verb, not a word the request is about.
  if (word.endsWith("ing")) {
    const verb = word.slice(0, -3);
    if (GENERIC.has(verb)) return verb;
    if (GENERIC.has(`${verb}e`)) return `${verb}e`;
  }
  // "testing", "shipping": the stem, so it meets "test" and "ship".
  if (word.length > 5 && word.endsWith("ing") && !word.endsWith("ring") && !word.endsWith("thing")) {
    const stem = word.slice(0, -3);
    return /([b-df-hj-np-tv-z])\1$/.test(stem) ? stem.slice(0, -1) : stem;
  }
  // "nextjs" and "nodejs" are names too: no plural ends in "js".
  if (NOT_PLURAL.has(word) || word.endsWith("js")) return word;
  return word.length > 3 && word.endsWith("s") && !word.endsWith("ss") && !word.endsWith("us") ? word.slice(0, -1) : word;
}

/** One-letter words and stop words are never searched. */
const searchable = (word: string) => word.length > 1 && !STOP.has(word);

/** Lowercase, with accents off and full-width letters folded, so "résumé" is one word and not two halves of one. */
const plain = (text: string) => text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function tokens(text: string): string[] {
  return plain(text)
    .split(/[^a-z0-9]+/)
    .filter(searchable)
    .map(normalize);
}

/**
 * Words people type that the skill titles say differently. Only the request is
 * expanded, so a skill's own wording is never diluted.
 */
const SYNONYMS: Record<string, string[]> = {
  font: ["typeface", "typography", "type"],
  typography: ["font", "typeface", "type"],
  login: ["auth", "sign", "session"],
  signin: ["auth", "login", "sign"],
  signup: ["sign", "auth", "onboarding"],
  ugly: ["generic", "hierarchy", "design"],
  generic: ["ai", "tell", "anti-generic"],
  ai: ["tell", "generic"],
  slow: ["performance", "profile", "query"],
  speed: ["performance", "slow"],
  crash: ["error", "debug"],
  broken: ["bug", "debug", "error"],
  ci: ["github", "action", "pipeline"],
  payment: ["stripe", "checkout", "pay"],
  bug: ["debug", "reproduce", "cause", "regression"],
  fail: ["failure", "ci", "pipeline"],
  clean: ["refactor", "tidy"],
  cleanup: ["refactor", "tidy"],
  document: ["docs", "reference", "readme"],
  documentation: ["docs", "reference", "readme"],
  refactor: ["safely", "behavior"],
};

// Verbs that show up in almost every request and almost every title. They
// still count, but a skill should win on the subject of the request, not on
// sharing the word "fix".
const GENERIC = new Set(["fix", "make", "add", "build", "pick", "choose", "improve", "update", "change", "create", "set", "get", "use", "new", "page", "app", "write", "file", "module", "run", "running", "try", "trying", "work", "working", "thing", "now", "ok", "okay", "say", "said", "tell", "told", "part", "allowed", "allow", "never", "always", "more", "open", "swarm", "see", "harder", "already", "please", "place", "places", "stuff", "things", "all",
  "need", "want", "help", "like", "let", "lets", "able", "look", "give", "show", "know", "put", "take", "keep", "got", "way", "good", "better", "best", "nice",
  "today", "tonight", "tomorrow", "gonna", "gotta", "wanna", "hi", "hey", "hello", "thanks"]);

/** What a generic verb or an idiom is worth: it can tip a tie, never carry a match. */
const FILLER_WEIGHT = 0.3;
/** A synonym widens the net at half weight, so a word the user typed outranks one Tact guessed they meant. */
const SYNONYM_WEIGHT = 0.5;

/** Words that say nothing about the job: the product's own name, said in requests to it. */
const IGNORED = new Set(["tact"]);

/** "next" names the framework only beside its other words; "do it next" is about order, not Next.js. */
const NEXT_FRAMEWORK = /\bnext(?:\s*\.)?\s*js\b|\bnext\s+(?:app|apps|config|build|dev|router|server|image|font|middleware|proxy|route|routes|project|site)\b|\bapp router\b/i;

/** "go" is the language in "a Go service" and "written in Go", not in "go through the code" or "let's go". */
const GO_LANGUAGE = /\bgolang\b|^\s*go\s*$|\b(?:in|using) go\b|\bgo\s+(?:service|server|api|module|modules|http|backend|cli|package|program|binary|project|app|routine|routines|concurrency)\b/i;

/** A count, a day or a year says nothing about the job. An HTTP status does. */
const isCount = (term: string) => /^\d+$/.test(term) && !/^[45]\d\d$/.test(term);

/**
 * Verb and particle pairs that say how to work, not what on: "lock in" is
 * focus, not a database lock, and "ship it" is not postage. Read word by word
 * the particle fell away as a stop word and the bare verb found skills about
 * locks, levels and shipping. Read as one phrase, the pair meets a skill only
 * where the skill says the same pair.
 */
const IDIOM_FORMS: [phrase: string, forms: string[]][] = [
  ["lock in", ["lock", "locks", "locked", "locking"]],
  ["dial in", ["dial", "dials", "dialed", "dialled", "dialing", "dialling"]],
  ["zero in", ["zero", "zeros", "zeroes", "zeroed", "zeroing"]],
  ["level up", ["level", "levels", "leveled", "levelled", "leveling", "levelling"]],
  ["ship it", ["ship", "ships", "shipped", "shipping"]],
  ["wrap up", ["wrap", "wraps", "wrapped", "wrapping"]],
  ["check in", ["check", "checks", "checked", "checking"]],
  ["log in", ["log", "logs", "logged", "logging"]],
];
const IDIOMS = new Map(IDIOM_FORMS.flatMap(([phrase, forms]) => forms.map((form) => [form, phrase] as const)));

/** A pair that has a one-word name is read as that word: "log in" and "log into" are a login, not a log file. */
const ONE_WORD: Record<string, string> = { "log in": "login" };

/** What stands between the verb and its particle: "lock it in", "wrap this up". */
const OBJECTS = new Set(["it", "this", "that", "them", "these", "those"]);

/**
 * "A Redis lock in production" is a lock and "a dial in the header" is a
 * dial: the noun sits inside a noun phrase, with a determiner or a name
 * before it and after the "in". Only these forms read that way.
 */
const NOUN_FORMS = new Set(["lock", "locks", "locking", "dial", "dials", "zero", "zeros", "zeroes", "check", "checks", "log", "logs", "logging"]);
const DETERMINERS = new Set(["a", "an", "the", "this", "that", "these", "those", "my", "our", "your", "its", "their", "no", "each", "every", "any", "one"]);

/** Punctuation that ends a clause. An idiom never spans it, and the words on its two sides are not side by side. The dot in "next.js" ends nothing. */
const CLAUSE_END = /[,;!?()\r\n\u2013\u2014\u3001\u3002]|[.:]\s|\s-+\s/;

interface Spoken {
  word: string;
  /** True for the first word of the text and of each clause. */
  opens: boolean;
}

/** A text's words in order, lowercased, nothing dropped, each knowing whether it starts a clause. */
function spoken(text: string): Spoken[] {
  const list: Spoken[] = [];
  let opens = true;
  // The capture keeps the separators: words sit at the even places, what lies between them at the odd ones.
  plain(text)
    .split(/([^a-z0-9]+)/)
    .forEach((part, index) => {
      if (index % 2 === 1) opens = opens || CLAUSE_END.test(part);
      else if (part) {
        list.push({ word: part, opens });
        opens = false;
      }
    });
  return list;
}

/** A word a noun phrase starts or ends with: a determiner, or a word that names something. */
const inNounPhrase = (word: string | undefined) =>
  word !== undefined && (DETERMINERS.has(word) || (searchable(word) && !GENERIC.has(normalize(word)) && !IGNORED.has(word)));

/**
 * A text's words with each idiom lifted out as one phrase. `words` keeps the
 * order, with null where an idiom stood or a clause ended, so the words on
 * either side do not count as typed side by side.
 */
function liftIdioms(text: string): { words: (string | null)[]; idioms: string[] } {
  const list = spoken(text);
  const words: (string | null)[] = [];
  const idioms: string[] = [];
  for (let index = 0; index < list.length; index += 1) {
    const { word, opens } = list[index];
    if (opens) words.push(null);
    const phrase = IDIOMS.get(word);
    if (phrase) {
      const particle = phrase.slice(phrase.indexOf(" ") + 1);
      // "lock it in", "wrap it up": the same idiom around its object.
      const reach = particle !== "it" && OBJECTS.has(list[index + 1]?.word) ? 2 : 1;
      const tail = list.slice(index + 1, index + 1 + reach);
      const last = tail[reach - 1]?.word;
      const met = last === particle || (last === "into" && Object.hasOwn(ONE_WORD, phrase));
      const complete = met && tail.every((entry) => !entry.opens);
      const after = list[index + reach + 1];
      const noun = NOUN_FORMS.has(word) && reach === 1 && inNounPhrase(opens ? undefined : list[index - 1]?.word) && inNounPhrase(after?.opens ? undefined : after?.word);
      if (complete && !noun) {
        if (Object.hasOwn(ONE_WORD, phrase)) words.push(ONE_WORD[phrase]);
        else {
          idioms.push(phrase);
          words.push(null);
        }
        index += reach;
        continue;
      }
    }
    words.push(word);
  }
  return { words, idioms };
}

export interface QueryTerm {
  term: string;
  /** 1 for a word the request is about, less for a generic verb, an idiom or a synonym. */
  weight: number;
  /** An idiom: two words that match only side by side, as the skill wrote them. */
  idiom?: true;
  /** For a word the user typed: the words Tact takes to mean the same. */
  also?: string[];
}

/** A request read once, ready to score against any number of skills. */
export interface SkillQuery {
  terms: QueryTerm[];
  /** Words typed side by side, stop words aside, at least one of them at full weight. */
  pairs: [string, string][];
  /** How many different full-weight words the request has: the things it is about. */
  full: number;
}

/** A longer request is read up to this many different words and pairs, so one search stays cheap whatever is sent. */
const MAX_QUERY_TERMS = 400;

/**
 * Read a request into weighted words. `ignore` is text whose words say nothing
 * here, such as the name of the project the request was made in.
 */
export function readSkillQuery(query: string, ignore = ""): SkillQuery {
  const framework = NEXT_FRAMEWORK.test(query);
  const golang = GO_LANGUAGE.test(query);
  // "list it on product hunt" is a launch. "A list in React" and "the issues listed in TODO.md" are not.
  // "not saving context" is about keeping things, not daylight saving time.
  const saved = /\bdaylight\b/i.test(query) ? query : query.replace(/\bsaving\b/gi, "save");
  const listed = saved.replace(/\b(?:list(?:ing)?\s+(?:it|tact|us|this)|(?:get|getting|be)\s+listed)\s+(?:on|in)\b/gi, "launch directory submit");
  const { words, idioms } = liftIdioms(listed.replace(/\bnextjs\b/gi, "next js"));
  const skipped = new Set([...IGNORED, ...tokens(ignore)]);

  // The request's own words in order. A stop word leaves no gap; an idiom and the end of a clause do.
  const typed: (string | null)[] = [];
  for (const word of words) {
    if (word === null) typed.push(null);
    else if (searchable(word)) {
      const term = normalize(word);
      if (!skipped.has(term) && (framework || term !== "next") && (golang || term !== "go")) typed.push(term);
    }
  }

  const weights = new Map<string, QueryTerm>();
  for (const term of typed) {
    if (term === null || weights.has(term) || weights.size >= MAX_QUERY_TERMS) continue;
    const also = Object.hasOwn(SYNONYMS, term) ? SYNONYMS[term].map(normalize) : undefined;
    weights.set(term, { term, weight: GENERIC.has(term) || isCount(term) ? FILLER_WEIGHT : 1, ...(also ? { also } : {}) });
  }
  const own = [...weights.values()];
  // A synonym the user typed as well stands for itself: "login auth" is not two things because one title says "auth".
  for (const entry of own) if (entry.also) entry.also = entry.also.filter((term) => !weights.has(term));
  for (const phrase of idioms) weights.set(phrase, { term: phrase, weight: FILLER_WEIGHT, idiom: true });
  for (const term of own.flatMap((entry) => entry.also ?? [])) {
    if (!weights.has(term)) weights.set(term, { term, weight: SYNONYM_WEIGHT });
  }

  const pairs = new Map<string, [string, string]>();
  typed.forEach((term, index) => {
    const next = typed[index + 1];
    if (term === null || next === null || next === undefined || term === next || pairs.size >= MAX_QUERY_TERMS) return;
    const [first, second] = [weights.get(term), weights.get(next)];
    if (first && second && (first.weight === 1 || second.weight === 1)) pairs.set(`${term} ${next}`, [term, next]);
  });

  const full = own.filter((entry) => entry.weight === 1).length;
  return { terms: [...weights.values()], pairs: [...pairs.values()], full };
}

export interface SkillStats {
  wins: number;
  losses: number;
}

export interface RankedSkill {
  skill: Skill;
  score: number;
  /** How many different full-weight words of the request the title or the trigger says. A synonym is Tact's guess, so it counts only in the title. */
  matched: number;
  /** True when two words typed side by side are side by side in the title or the trigger. */
  phrase: boolean;
  /** Laplace-smoothed share of reported successes; 0.5 when nobody has reported yet. */
  success_rate: number;
  uses: number;
}

export function successRate(stats: SkillStats | undefined): number {
  const wins = stats?.wins ?? 0;
  const losses = stats?.losses ?? 0;
  return (wins + 1) / (wins + losses + 2);
}

const VENDORS = new Set([
  "vercel", "railway", "netlify", "render", "fly", "heroku", "aws", "gcp", "azure", "cloudflare", "docker", "kubernetes",
  "django", "rails", "laravel", "prisma", "drizzle", "supabase", "firebase", "postgres", "mysql", "mongodb", "redis",
  "stripe", "paddle", "lemon", "resend", "sendgrid", "clerk", "auth0", "playwright", "cypress", "jest", "vitest", "pytest",
  "github", "gitlab", "sentry", "posthog", "expo", "flutter", "svelte", "sveltekit", "vue", "nuxt", "astro", "remix",
]);

const MIN_MATCH = 2.5;

/** Imported skills rank a little below Tact's own on equal matches, until outcomes say otherwise. */
const IMPORTED_WEIGHT = 0.7;

/**
 * What one word of the request is worth by the best place the skill says it:
 * the title, the start of a title word, the trigger ("when"), or anywhere
 * else. A trigger that matches beats a step that happens to share the word.
 */
const TITLE_POINTS = 3;
const TITLE_PREFIX_POINTS = 2;
const WHEN_POINTS = 2;
const BODY_POINTS = 1;
/** A title word the skill says again further down is worth this much more. */
const REPEAT_POINTS = 1;

/**
 * A request about two things or more is not answered by a skill that meets
 * one of them: "lock the deal" is not a database lock. Such a match is
 * squeezed under this ceiling, which is below the 4 that run.ts treats as a
 * strong match. The squeeze keeps the order of the scores it shrinks: 4.5
 * lands near 2.7 and 9 near 3.2.
 */
const LONE_MATCH_CEILING = 3.9;
const LONE_MATCH_HALFWAY = 2;

/** The parts of a skill that search reads. A user's saved skill has them as well. */
export interface SkillText {
  id: string;
  title: string;
  when: string;
  steps: string[];
  tools: string[];
  category?: string;
  kinds?: string[];
}

interface SkillWords {
  title: Set<string>;
  titleList: string[];
  when: Set<string>;
  whenList: string[];
  /** Every searched word outside the title: the trigger, the steps, the tools, the id, the category and the job kinds. */
  body: Set<string>;
  /** Idioms the skill itself says, by where. Most skills say none. */
  idioms: { title: Set<string>; when: Set<string>; body: Set<string> } | null;
}

function wordsOf(skill: SkillText): SkillWords {
  const titleList = tokens(skill.title);
  const whenList = tokens(skill.when);
  const rest = `${skill.steps.join(" ")} ${skill.tools.join(" ")} ${skill.id} ${skill.category ?? ""} ${(skill.kinds ?? []).join(" ")}`;
  const said = { title: new Set(liftIdioms(skill.title).idioms), when: new Set(liftIdioms(skill.when).idioms), body: new Set(liftIdioms(rest).idioms) };
  return {
    title: new Set(titleList),
    titleList,
    when: new Set(whenList),
    whenList,
    body: new Set([...whenList, ...tokens(rest)]),
    idioms: said.title.size + said.when.size + said.body.size > 0 ? said : null,
  };
}

/** Each library skill's words, worked out once: search runs on every start over thousands of skills. */
const INDEX = new Map<string, SkillWords>();
function indexOf(skill: Skill): SkillWords {
  let entry = INDEX.get(skill.id);
  if (!entry) {
    entry = wordsOf(skill);
    INDEX.set(skill.id, entry);
  }
  return entry;
}

/** Where a skill says one word of the request. */
export type MatchPlace = "title" | "title_prefix" | "when" | "body";

export interface TermMatch {
  term: string;
  weight: number;
  /** Empty when the skill does not say the word. */
  where: MatchPlace[];
}

/** How one skill's words meet a request, before its source and its track record are weighed in. */
export interface SkillMatch {
  points: number;
  matched: number;
  phrase: boolean;
}

/** "deploy" and "deployment", "document" and "documentation": one word with an ending. Shorter stems meet by accident ("art", "article"). */
const sameFamily = (a: string, b: string) => Math.min(a.length, b.length) >= 5 && sharesStart(a, b);

/** One word starts with the other. A two-letter start is chance: "ad" is not "address", "ab" is not "about". */
const sharesStart = (a: string, b: string) => Math.min(a.length, b.length) >= 3 && (a.startsWith(b) || b.startsWith(a));

const sideBySide = (list: string[], first: string, second: string) => list.some((word, index) => word === first && list[index + 1] === second);

function matchWords(query: SkillQuery, entry: SkillWords, detail?: TermMatch[]): SkillMatch {
  let points = 0;
  let matched = 0;
  for (const { term, weight, idiom, also } of query.terms) {
    const inTitle = idiom ? !!entry.idioms?.title.has(term) : entry.title.has(term);
    const nearTitle = !inTitle && !idiom && entry.titleList.some((word) => sharesStart(word, term));
    const inWhen = idiom ? !!entry.idioms?.when.has(term) : entry.when.has(term);
    const inBody = !inWhen && (idiom ? !!entry.idioms?.body.has(term) : entry.body.has(term));
    if (inTitle) points += TITLE_POINTS * weight;
    else if (nearTitle) points += TITLE_PREFIX_POINTS * weight;
    if (inTitle || nearTitle) points += inWhen || inBody ? REPEAT_POINTS * weight : 0;
    else if (inWhen) points += WHEN_POINTS * weight;
    else if (inBody) points += BODY_POINTS * weight;
    if (weight === 1 && (inTitle || inWhen || (nearTitle && entry.titleList.some((word) => sameFamily(word, term))) || !!also?.some((word) => entry.title.has(word)))) matched += 1;
    if (detail) {
      const where: MatchPlace[] = [];
      if (inTitle) where.push("title");
      if (nearTitle) where.push("title_prefix");
      if (inWhen) where.push("when");
      if (inBody) where.push("body");
      detail.push({ term, weight, where });
    }
  }
  const phrase = query.pairs.some(
    ([first, second]) =>
      (entry.title.has(first) && entry.title.has(second) && sideBySide(entry.titleList, first, second)) ||
      (entry.when.has(first) && entry.when.has(second) && sideBySide(entry.whenList, first, second)),
  );
  return { points, matched, phrase };
}

/** Match a skill that is not in the library, such as one a user saved, the way the library is matched. */
export function scoreSkillText(query: SkillQuery, skill: SkillText): SkillMatch {
  return matchWords(query, wordsOf(skill));
}

/** Hold a match on one word of a longer request under the strong threshold. Every other score passes through. */
export function squeezeLoneMatch(score: number, query: SkillQuery, match: SkillMatch): number {
  const lone = query.full >= 2 && match.matched < 2 && !match.phrase;
  return lone ? (LONE_MATCH_CEILING * score) / (score + LONE_MATCH_HALFWAY) : score;
}

/** A library skill's score before the squeeze: its words, then its vendor and its source. A track record multiplies it. */
function relevance(skill: Skill, entry: SkillWords, query: SkillQuery, match: SkillMatch): number {
  let score = match.points;
  // A skill for one vendor fits a request that names it. "Deploy to
  // production" wants the general deploy check, not the Vercel one.
  if (entry.titleList.some((word) => VENDORS.has(word) && !query.terms.some(({ term }) => term === word))) score *= 0.7;
  if (skill.source === "imported") score *= IMPORTED_WEIGHT;
  // Playbooks are the most general; prefer them on ties over per-section notes.
  if (skill.source === "playbook") score += 0.5;
  return score;
}

const ORDER = new Map(SKILLS.map((skill, index) => [skill.id, index]));

/**
 * The skills that match a request, best first. A blank request lists the
 * library. A request with no word search can read (only filler words, emoji or
 * a script it does not index) matches nothing, so the list is empty and not
 * the first few skills passed off as answers.
 */
export function searchSkills(
  query: string,
  options: { category?: string; limit?: number; stats?: Record<string, SkillStats> } = {},
): RankedSkill[] {
  const request = readSkillQuery(query);
  const asked = query.trim() !== "";
  const limit = options.limit ?? 8;
  const ranked: (RankedSkill & { fit: number })[] = [];
  for (const skill of SKILLS) {
    if (options.category && skill.category !== options.category) continue;
    const entry = indexOf(skill);
    const match = matchWords(request, entry);
    if (asked && match.points === 0) continue;
    const stats = options.stats?.[skill.id];
    const rate = successRate(stats);
    const fit = relevance(skill, entry, request, match);
    ranked.push({
      skill,
      fit,
      score: squeezeLoneMatch(fit * (0.5 + rate), request, match),
      matched: match.matched,
      phrase: match.phrase,
      success_rate: Math.round(rate * 100) / 100,
      uses: (stats?.wins ?? 0) + (stats?.losses ?? 0),
    });
  }
  // Ties go to the skill listed first: the hand-written playbooks come before
  // the packs, and they are the ones with a track record.
  ranked.sort((a, b) => b.score - a.score || ORDER.get(a.skill.id)! - ORDER.get(b.skill.id)!);
  if (ranked.length === 0) return [];
  // Both cuts read what the words say. The squeeze would pull a weak tail up,
  // and a poor track record should rank a skill lower, not hide it.
  const best = ranked[0].fit;
  // A query made only of filler matches everything a little: below this, nothing really matched.
  if (asked && best < MIN_MATCH) return [];
  // Drop weak tail matches: a skill that shares one incidental word with the
  // query is noise next to one that matches the title.
  const floor = asked ? best * 0.4 : 0;
  return ranked
    .filter((entry) => entry.fit >= floor)
    .slice(0, limit)
    .map(({ skill, score, matched, phrase, success_rate, uses }) => ({ skill, score, matched, phrase, success_rate, uses }));
}

/** Why a skill scored what it did for a request: each word, its weight and where the skill says it. */
export interface MatchExplanation {
  /** The score searchSkills gives the skill before any track record. 0 when the skill says no word of the request. */
  score: number;
  matched: number;
  phrase: boolean;
  /** The request's words, then its idioms, then the synonyms Tact added. */
  terms: TermMatch[];
}

/** Explain one library skill's match to a request, for tests and for tuning. An id the library does not have explains as no match. */
export function explainMatch(query: string, skillId: string): MatchExplanation {
  const request = readSkillQuery(query);
  const skill = getSkill(skillId);
  if (!skill) return { score: 0, matched: 0, phrase: false, terms: request.terms.map(({ term, weight }) => ({ term, weight, where: [] })) };
  const entry = indexOf(skill);
  const terms: TermMatch[] = [];
  const match = matchWords(request, entry, terms);
  const score = match.points === 0 ? 0 : squeezeLoneMatch(relevance(skill, entry, request, match), request, match);
  return { score, matched: match.matched, phrase: match.phrase, terms };
}

/** How many library skills say a word in the title or the trigger. */
export function saidBy(): Map<string, number> {
  const said = new Map<string, number>();
  for (const skill of SKILLS) {
    const entry = indexOf(skill);
    for (const word of new Set([...entry.title, ...entry.when])) said.set(word, (said.get(word) ?? 0) + 1);
  }
  return said;
}
