import { LAYOUT_PATTERNS } from "@/data/layout-patterns";
import { AGENTWORK_SKILLS } from "./skills-agentwork";
import { HANDWRITTEN_SKILLS } from "./skills-handwritten";
import { PACK_AGENT_OPS_SKILLS } from "./skills-pack-agent-ops";
import { PACK_BACKEND_DATA_SKILLS } from "./skills-pack-backend-data";
import { PACK_DESIGN_FOUNDATIONS_SKILLS } from "./skills-pack-design-foundations";
import { PACK_DESIGN_SCREENS_SKILLS } from "./skills-pack-design-screens";
import { PACK_DEVOPS_SKILLS } from "./skills-pack-devops";
import { PACK_FRONTEND_SKILLS } from "./skills-pack-frontend";
import { PACK_QUALITY_SKILLS } from "./skills-pack-quality";
import { PACK_SECURITY_PAYMENTS_SKILLS } from "./skills-pack-security-payments";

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
  source: "playbook" | "layout_pattern" | "section";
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
  ...parseHandwritten(PACK_BACKEND_DATA_SKILLS),
  ...parseHandwritten(PACK_DESIGN_FOUNDATIONS_SKILLS),
  ...parseHandwritten(PACK_DESIGN_SCREENS_SKILLS),
  ...parseHandwritten(PACK_DEVOPS_SKILLS),
  ...parseHandwritten(PACK_FRONTEND_SKILLS),
  ...parseHandwritten(PACK_QUALITY_SKILLS),
  ...parseHandwritten(PACK_SECURITY_PAYMENTS_SKILLS),
  ...patternSkills(),
]);

const BY_ID = new Map(SKILLS.map((skill) => [skill.id, skill]));

export function getSkill(id: string): Skill | null {
  return BY_ID.get(id) ?? null;
}

export function skillCategories(): { category: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const skill of SKILLS) counts.set(skill.category, (counts.get(skill.category) ?? 0) + 1);
  return [...counts.entries()].map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count);
}

const STOP = new Set(["a", "an", "the", "and", "or", "for", "to", "of", "in", "on", "with", "my", "is", "it", "that", "this", "how", "do", "i", "me", "make", "page"]);

const SPELLING: Record<string, string> = { colour: "color", colours: "color", grey: "gray", optimise: "optimize", behaviour: "behavior" };

/** "fonts" and "font" are the same word to a reader; so are "colour" and "color". */
function normalize(token: string): string {
  const word = SPELLING[token] ?? token;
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
};

function queryTerms(query: string): string[] {
  const base = tokens(query);
  const extra = base.flatMap((term) => SYNONYMS[term] ?? []).map(normalize);
  return [...new Set([...base, ...extra])];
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

export function searchSkills(
  query: string,
  options: { category?: string; limit?: number; stats?: Record<string, SkillStats> } = {},
): RankedSkill[] {
  const terms = queryTerms(query);
  const limit = options.limit ?? 8;
  const ranked: RankedSkill[] = [];
  for (const skill of SKILLS) {
    if (options.category && skill.category !== options.category) continue;
    const title = tokens(skill.title);
    const body = tokens(`${skill.when} ${skill.steps.join(" ")} ${skill.tools.join(" ")} ${skill.id} ${skill.category}`);
    let score = 0;
    for (const term of terms) {
      if (title.includes(term)) score += 3;
      else if (title.some((word) => word.startsWith(term) || term.startsWith(word))) score += 2;
      if (body.includes(term)) score += 1;
    }
    if (terms.length > 0 && score === 0) continue;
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
  ranked.sort((a, b) => b.score - a.score || a.skill.id.localeCompare(b.skill.id));
  // Drop weak tail matches: a skill that shares one incidental word with the
  // query is noise next to one that matches the title.
  const floor = terms.length > 0 && ranked.length > 0 ? ranked[0].score * 0.4 : 0;
  return ranked.filter((entry) => entry.score >= floor).slice(0, limit);
}
