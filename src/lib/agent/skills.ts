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
import IMPORTED from "@/data/imported-skills.json";

/**
 * The skills library an agent gets when it connects Tact.
 *
 * Five sources, all real content:
 * - hand-written playbooks for pages and products (skills-handwritten.ts);
 * - hand-written playbooks for coding work and for working as an agent (skills-agentwork.ts);
 * - eight deeper packs (skills-pack-*.ts): design foundations, screens and
 *   components, frontend, backend and data, testing and quality, devops,
 *   security and payments, and agent work and product;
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
  /** Where an imported skill came from: repo, file, license and a link. See THIRD_PARTY.md. */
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

const STOP = new Set(["a", "an", "the", "and", "or", "for", "to", "of", "in", "on", "with", "my", "is", "it", "that", "this", "how", "do", "i", "me", "make", "page", "you", "your", "are", "be", "was", "were", "we", "our", "us", "so", "at", "by", "as", "but", "if", "be", "can", "should", "will", "just", "about"]);

const SPELLING: Record<string, string> = { colour: "color", colours: "color", grey: "gray", optimise: "optimize", behaviour: "behavior" };

/** "fonts" and "font" are the same word to a reader; so are "colour" and "color". */
function normalize(token: string): string {
  const word = SPELLING[token] ?? token;
  // "fixing", "improving", "running": the stem, so it meets "fix", "improve" and "run".
  if (word.length > 5 && word.endsWith("ing") && !word.endsWith("ring") && !word.endsWith("thing")) {
    const stem = word.slice(0, -3);
    return /([b-df-hj-np-tv-z])\1$/.test(stem) ? stem.slice(0, -1) : stem;
  }
  return word.length > 3 && word.endsWith("s") && !word.endsWith("ss") && !word.endsWith("us") ? word.slice(0, -1) : word;
}

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 1 && !STOP.has(token))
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
const GENERIC = new Set(["fix", "make", "add", "build", "improve", "update", "change", "create", "set", "get", "use", "new", "page", "app", "write", "file", "module", "run", "running", "try", "trying", "work", "working", "thing", "now", "ok", "okay", "say", "said", "tell", "told", "part", "allowed", "allow", "never", "always", "more", "open", "swarm", "see", "harder", "already", "please", "place", "places", "stuff", "things", "all"]);

interface QueryTerm {
  term: string;
  weight: number;
}

/** Words that say nothing about the job: the product's own name, said in requests to it. */
const IGNORED = new Set(["tact"]);

/** "next" names the framework only beside its other words; "do it next" is about order, not Next.js. */
const NEXT_FRAMEWORK = /\bnext\s*\.?\s*js\b|\bnextjs\b|\bnext\s+(app|apps|config|build|dev|router|server|image|font|middleware|proxy|route|routes|project|site)\b|\bapp router\b/i;

function queryTerms(query: string): QueryTerm[] {
  const framework = NEXT_FRAMEWORK.test(query);
  // "list it on product hunt" is a launch, not a list on screen.
  // "not saving context" is about keeping things, not daylight saving time.
  const saved = /\bdaylight\b/i.test(query) ? query : query.replace(/\bsaving\b/gi, "save");
  const listed = saved.replace(/\b(?:get |be )?list(?:ed|ing)?\s+(?:it\s+|tact\s+|us\s+|this\s+)?(?:on|in)\b/gi, "launch directory submit");
  const base = tokens(listed.replace(/\bnextjs\b/gi, "next js")).filter((term) => !IGNORED.has(term) && (framework || term !== "next"));
  const weights = new Map<string, number>();
  for (const term of base) weights.set(term, GENERIC.has(term) ? 0.3 : 1);
  // Synonyms widen the net at half weight, so a word the user actually typed
  // outranks one Tact guessed they meant.
  for (const term of base.flatMap((word) => SYNONYMS[word] ?? []).map(normalize)) {
    if (!weights.has(term)) weights.set(term, 0.5);
  }
  return [...weights].map(([term, weight]) => ({ term, weight }));
}

export interface SkillStats {
  wins: number;
  losses: number;
}

export interface RankedSkill {
  skill: Skill;
  score: number;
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

/** Each skill's words, worked out once: search runs on every start over thousands of skills. */
const INDEX = new Map<string, { title: Set<string>; titleList: string[]; body: Set<string> }>();
function indexOf(skill: Skill) {
  let entry = INDEX.get(skill.id);
  if (!entry) {
    const titleList = tokens(skill.title);
    entry = {
      title: new Set(titleList),
      titleList,
      body: new Set(tokens(`${skill.when} ${skill.steps.join(" ")} ${skill.tools.join(" ")} ${skill.id} ${skill.category} ${(skill.kinds ?? []).join(" ")}`)),
    };
    INDEX.set(skill.id, entry);
  }
  return entry;
}

const ORDER = new Map(SKILLS.map((skill, index) => [skill.id, index]));

export function searchSkills(
  query: string,
  options: { category?: string; limit?: number; stats?: Record<string, SkillStats> } = {},
): RankedSkill[] {
  const terms = queryTerms(query);
  const limit = options.limit ?? 8;
  const ranked: RankedSkill[] = [];
  for (const skill of SKILLS) {
    if (options.category && skill.category !== options.category) continue;
    const { title, titleList, body } = indexOf(skill);
    let score = 0;
    for (const { term, weight } of terms) {
      if (title.has(term)) score += 3 * weight;
      else if (titleList.some((word) => word.startsWith(term) || term.startsWith(word))) score += 2 * weight;
      if (body.has(term)) score += weight;
    }
    if (terms.length > 0 && score === 0) continue;
    // A skill for one vendor fits a request that names it. "Deploy to
    // production" wants the general deploy check, not the Vercel one.
    if (titleList.some((word) => VENDORS.has(word) && !terms.some(({ term }) => term === word))) score *= 0.7;
    if (skill.source === "imported") score *= IMPORTED_WEIGHT;
    // Playbooks are the most general; prefer them on ties over per-section notes.
    if (skill.source === "playbook") score += 0.5;
    const stats = options.stats?.[skill.id];
    const rate = successRate(stats);
    ranked.push({
      skill,
      score: score * (0.5 + rate),
      success_rate: Math.round(rate * 100) / 100,
      uses: (stats?.wins ?? 0) + (stats?.losses ?? 0),
    });
  }
  // Ties go to the skill listed first: the hand-written playbooks come before
  // the packs, and they are the ones with a track record.
  ranked.sort((a, b) => b.score - a.score || ORDER.get(a.skill.id)! - ORDER.get(b.skill.id)!);
  // Drop weak tail matches: a skill that shares one incidental word with the
  // query is noise next to one that matches the title.
  const floor = terms.length > 0 && ranked.length > 0 ? ranked[0].score * 0.4 : 0;
  // A query made only of filler matches everything a little: below this, nothing really matched.
  if (terms.length > 0 && ranked.length > 0 && ranked[0].score < MIN_MATCH) return [];
  return ranked.filter((entry) => entry.score >= floor).slice(0, limit);
}
