import { z } from "zod";
import { ValidationError } from "../errors";
import { getSkill, searchSkills, type SkillStats } from "./skills";

/**
 * Mission mode: Tact plans a job as a short list of concrete steps and hands
 * the agent one step at a time. Each step names what to do, which tools to
 * use, which skills to read and how to check it. When the agent reports the
 * outcome, the reply is the next instruction, so the agent re-prompts itself
 * until the mission is complete, retries a failed step once with a different
 * approach, and stops to ask the user only when it is blocked.
 *
 * Stateless: the mission travels as a compact token the agent passes back, so
 * it works on serverless hosts and never stores the user's goal.
 */

export const MISSION_KINDS = ["build", "redesign", "improve", "brand", "copy", "launch", "research", "general"] as const;
export type MissionKind = (typeof MISSION_KINDS)[number];

interface StepTemplate {
  id: string;
  do: string;
  tools: string[];
  check: string;
  skills: string[];
  /** Shown on a retry: a different way to get the same result. */
  fallback: string;
  /**
   * A quality gate. "grade": the step completes only with an audit_page grade
   * of B or better as evidence. "no_regression": only with a verify_fix
   * verdict that is not regressed or mixed.
   */
  gate?: "grade" | "no_regression";
}

export const GATE_MIN_GRADE = "B";
const GRADE_ORDER = ["F", "D", "C", "B", "A"] as const;
/** Fix-and-recheck rounds a gate allows before it hands over to the user. */
export const GATE_ATTEMPTS = 3;

const RESEARCH_STEP: StepTemplate = {
  id: "research",
  do: "Read the suggested skills for this goal. If the job needs a capability you do not have (a database, payments, design files, email), call find_mcp_servers and note which server would help.",
  tools: ["find_skills", "get_skill", "find_mcp_servers"],
  check: "You can name the skills you will follow and any missing capability.",
  skills: ["agent.mission", "research.mcp"],
  fallback: "Search skills with fewer, plainer words (the page type or the problem), and skip MCP research if nothing is missing.",
};

const VERIFY_STEP: StepTemplate = {
  id: "verify",
  do: "Verify the result: run the build or tests, run audit_page on the page, and confirm any outside fact you stated with check_sources.",
  tools: ["audit_page", "check_sources"],
  check: "Evidence for each claim of success: a command result, an audit grade, or a confirmed source.",
  skills: ["agent.verify", "research.sources"],
  fallback: "Verify the one thing the user cares about most first (the page loads and the main button works), then the rest.",
};

const REPORT_STEP: StepTemplate = {
  id: "report",
  do: "Write the final report: what changed, how you verified it, what is left for the user (with the exact action), and links.",
  tools: [],
  check: "The report fits on one screen and every claim has evidence.",
  skills: ["agent.report"],
  fallback: "List changes, evidence and open items as three short bullet lists.",
};

const PLANS: Record<MissionKind, StepTemplate[]> = {
  build: [
    RESEARCH_STEP,
    {
      id: "brief",
      do: "Write a brief from what the user said: product, audience, the one goal of the page, tone, and any proof they gave. Do not invent proof.",
      tools: [],
      check: "The brief names product, audience, goal and tone, and lists only proof the user supplied.",
      skills: ["brand.brief", "conversion.one-goal", "copy.no-fake-proof"],
      fallback: "Use the user's own words for each field and mark unknowns as TODO instead of guessing.",
    },
    {
      id: "design",
      do: "Call design_page with the brief to get layout, fonts, palette, spacing and section classes. Try variation 1 or 2 if the first look does not fit the tone.",
      tools: ["design_page", "get_layout_patterns"],
      check: "You have CSS variables, the section order and a font pair, and the palette passes contrast.",
      skills: ["design.layout-pattern", "design.looks", "design.palette-roles"],
      fallback: "Call get_layout_patterns for the section order and pick_fonts + pick_colors separately.",
    },
    {
      id: "copy",
      do: "Call optimize_copy for the headline, subhead and call to action. Write the rest of the sections from the brief.",
      tools: ["optimize_copy"],
      check: "The headline names an outcome, the button starts with a verb, and nothing is invented.",
      skills: ["copy.headline", "copy.cta", "copy.no-fake-proof"],
      fallback: "Write three headline options yourself from the brief's outcome and pick the clearest.",
    },
    {
      id: "build",
      do: "Build the page with the returned tokens and markup (or create_project + update_project to build it in Tact Studio while the user watches). Mobile first, semantic HTML.",
      tools: ["create_project", "update_project", "export_project"],
      check: "The page renders at 375px and 1440px with no horizontal scroll and one h1.",
      skills: ["mobile.first", "a11y.semantics", "motion.entrance"],
      fallback: "Start from list_templates and create_project with the closest template, then patch content.",
    },
    VERIFY_STEP,
    {
      id: "fix",
      do: "Fix the top findings from audit_page in priority order, then call verify_fix against the previous version. Follow meta.reprompt.",
      tools: ["audit_page", "verify_fix"],
      check: "verify_fix shows no regressions and the grade is A or B.",
      skills: ["conversion.audit-loop", "agent.small-steps", "agent.stop-rule"],
      fallback: "Fix only the single highest-severity finding, verify, then continue.",
      gate: "grade",
    },
    REPORT_STEP,
  ],
  redesign: [
    RESEARCH_STEP,
    {
      id: "baseline",
      do: "Run audit_page on the current page to record a baseline grade and its top problems.",
      tools: ["audit_page"],
      check: "You have the baseline grade and the top five findings.",
      skills: ["conversion.audit-loop"],
      fallback: "If the URL cannot be fetched, ask the user for the HTML or a reachable URL.",
    },
    {
      id: "remix",
      do: "Call remix_site with the URL (only for pages the user owns or may use) and a mood, to rebuild it as an editable project in a new style. If the user names a site whose look they like, pass it as reference_url: only its design traits are borrowed. If you have an image tool, generate the returned image_briefs and set images.hero and images.detail with update_project.",
      tools: ["remix_site", "update_project"],
      check: "The project keeps the headline, calls to action and real content, in the new style.",
      skills: ["design.looks", "design.visual-hierarchy"],
      fallback: "Call design_page with a brief written from the old page and rebuild the sections by hand.",
    },
    {
      id: "copy",
      do: "Tighten the headline, subhead and call to action with optimize_copy.",
      tools: ["optimize_copy"],
      check: "The new headline is clearer than the old one and invents nothing.",
      skills: ["copy.headline", "copy.cta"],
      fallback: "Keep the old copy and only fix clarity problems the audit found.",
    },
    VERIFY_STEP,
    {
      id: "compare",
      do: "Call verify_fix comparing the old page with the new one and fix any regression.",
      tools: ["verify_fix"],
      check: "The new grade is at least the baseline and no finding got worse.",
      skills: ["agent.verify"],
      fallback: "Compare the two audit_page results by hand, finding by finding.",
      gate: "no_regression",
    },
    REPORT_STEP,
  ],
  improve: [
    {
      id: "audit",
      do: "Run audit_page on the page and read meta.reprompt for the prioritised fixes.",
      tools: ["audit_page"],
      check: "You have the grade and at most five findings in priority order.",
      skills: ["conversion.audit-loop"],
      fallback: "If the URL is unreachable, audit the HTML instead.",
    },
    RESEARCH_STEP,
    {
      id: "fix",
      do: "Fix the findings one at a time, highest severity first. Read the matching skill for each (find_skills with the finding title).",
      tools: ["find_skills", "get_skill"],
      check: "Each fix meets its finding's acceptance check.",
      skills: ["agent.small-steps", "design.contrast-pass", "perf.lcp", "a11y.semantics"],
      fallback: "Skip a finding you cannot fix after two tries and note it for the report.",
    },
    {
      id: "verify",
      do: "Call verify_fix with the previous version and the new one. Follow its reprompt status: done, retry, revert or escalate.",
      tools: ["verify_fix"],
      check: "Status is done, or you stopped at the attempt budget with a summary.",
      skills: ["agent.verify", "agent.stop-rule"],
      fallback: "Re-run audit_page and compare the findings by hand.",
      gate: "grade",
    },
    REPORT_STEP,
  ],
  brand: [
    RESEARCH_STEP,
    {
      id: "brief",
      do: "Write the brand brief: audience, promise, three personality words, one competitor to differ from.",
      tools: [],
      check: "All four fields are filled from the user's words.",
      skills: ["brand.brief"],
      fallback: "Ask the user the one field you cannot infer, and fill the rest.",
    },
    {
      id: "system",
      do: "Call design_page with the brief for fonts, palette and tokens; compare variations 0-2 and pick one.",
      tools: ["design_page", "pick_fonts", "pick_colors"],
      check: "Chosen look recorded with its variation number, contrast AA or better.",
      skills: ["design.looks", "design.font-pairing", "design.contrast-pass"],
      fallback: "Use pick_fonts and pick_colors directly with the personality words as the mood.",
    },
    {
      id: "logo",
      do: "Call design_logo with the name and mood, draw a mark from its brief, and send it back as mark_svg until the review passes.",
      tools: ["design_logo"],
      check: "design_logo review passes every gate and the logo is legible as a favicon.",
      skills: ["brand.logo"],
      fallback: "Use the wordmark concept design_logo returns until a custom mark is made.",
    },
    {
      id: "creatives",
      do: "Call make_creatives so social and ad images match the system.",
      tools: ["make_creatives"],
      check: "Creatives use the same palette and type as the site.",
      skills: ["brand.creatives", "seo.og-card"],
      fallback: "Make only the 1200x630 social card for now.",
    },
    REPORT_STEP,
  ],
  copy: [
    RESEARCH_STEP,
    {
      id: "inputs",
      do: "Collect the facts: product, audience, outcome, real proof, and any phrases customers used.",
      tools: [],
      check: "Every claim you plan to make traces to something the user said.",
      skills: ["research.user-words", "copy.no-fake-proof"],
      fallback: "Write from the existing page and mark missing facts as TODO.",
    },
    {
      id: "write",
      do: "Call optimize_copy for headline, subhead and CTA variants; write features as benefits and FAQs from objections.",
      tools: ["optimize_copy"],
      check: "Headline names an outcome; CTA starts with a verb; FAQs answer real objections.",
      skills: ["copy.headline", "copy.subhead", "copy.cta", "copy.features-benefits", "copy.faq"],
      fallback: "Write three variants per element yourself and pick by clarity.",
    },
    {
      id: "check",
      do: "Read the copy against the voice rules and confirm any outside fact with check_sources.",
      tools: ["check_sources"],
      check: "No unverified facts, no invented proof, one consistent voice.",
      skills: ["copy.voice", "research.sources"],
      fallback: "Remove any claim you cannot verify.",
    },
    REPORT_STEP,
  ],
  launch: [
    RESEARCH_STEP,
    {
      id: "checklist",
      do: "Run the launch checklist: domain and HTTPS, analytics with consent, social card, 404 page, forms, payments in test then live, error monitoring, health check.",
      tools: ["audit_page"],
      check: "Each item is checked with evidence or listed as a blocker.",
      skills: ["launch.checklist", "launch.payments", "deploy.health", "launch.monitoring"],
      fallback: "Do the items that block revenue first: payments, signup, then the rest.",
    },
    {
      id: "quality",
      do: "Run audit_page on the main pages and fix anything critical.",
      tools: ["audit_page", "verify_fix"],
      check: "No critical findings on the homepage, pricing and signup.",
      skills: ["conversion.audit-loop", "perf.lcp", "seo.title-meta"],
      fallback: "Audit only the homepage and fix critical findings.",
      gate: "grade",
    },
    {
      id: "announce",
      do: "Draft the announcement and launch creatives that match the page.",
      tools: ["make_creatives", "optimize_copy"],
      check: "Announcement headline matches the page headline.",
      skills: ["launch.announce", "growth.product-hunt"],
      fallback: "Draft a three-line announcement with the link.",
    },
    REPORT_STEP,
  ],
  research: [
    {
      id: "question",
      do: "Write the research question and what a good answer must include (criteria).",
      tools: [],
      check: "The question is specific and the criteria are listed.",
      skills: ["research.compare-tools"],
      fallback: "Restate the user's request as one question.",
    },
    {
      id: "search",
      do: "Search: find_mcp_servers for integrations, find_skills for playbooks, and the web tools you have for everything else. Collect primary sources.",
      tools: ["find_mcp_servers", "find_skills"],
      check: "At least two independent primary sources, or a registry entry, per finding.",
      skills: ["research.mcp", "research.sources"],
      fallback: "Narrow the query to one capability or one product name.",
    },
    {
      id: "verify",
      do: "Call check_sources with each URL and the exact quote you rely on. Drop or flag anything not confirmed.",
      tools: ["check_sources"],
      check: "Every finding you keep is confirmed or clearly marked unverified.",
      skills: ["research.sources"],
      fallback: "Find a different primary source for each unconfirmed claim.",
    },
    {
      id: "recommend",
      do: "Recommend one option with the reasons and sources; list the runners-up in one line each. Do not connect or install anything without the user's go-ahead.",
      tools: [],
      check: "The recommendation cites its sources.",
      skills: ["agent.report"],
      fallback: "Present the top two options side by side and let the user choose.",
    },
  ],
  general: [
    RESEARCH_STEP,
    {
      id: "plan",
      do: "Break the goal into at most five concrete actions, each with a check you can run yourself.",
      tools: [],
      check: "Every action has a check.",
      skills: ["agent.small-steps"],
      fallback: "Write only the next action and its check.",
    },
    {
      id: "execute",
      do: "Do the actions in order, one at a time, verifying each before the next.",
      tools: [],
      check: "Each action passed its check.",
      skills: ["agent.small-steps", "agent.checkpoint"],
      fallback: "Do the smallest action that moves the goal and verify it.",
    },
    VERIFY_STEP,
    REPORT_STEP,
  ],
};

const KIND_KEYWORDS: [MissionKind, RegExp][] = [
  ["research", /\b(mcp|integration|integrate|connector|research|compare|which tool|find (a|an) (tool|server|library)|evaluate)\b/],
  ["launch", /\b(launch|go live|ship it|release|deploy)\b/],
  ["improve", /\b(audit|fix|improve|optimi[sz]e|conversion|speed up|faster|accessib|score|seo)\b/],
  ["redesign", /\b(redesign|remix|refresh|restyle|revamp|modernise|modernize)\b/],
  ["brand", /\b(brand|logo|identity|creatives?|ads?|social card|palette|style guide)\b/],
  ["copy", /\b(copy|headline|rewrite|wording|tagline|messaging|cta text)\b/],
  ["build", /\b(build|create|make|landing|page|site|website|waitlist|pricing|portfolio|store|shop)\b/],
];

export function classifyGoal(goal: string): MissionKind {
  const text = goal.toLowerCase();
  for (const [kind, pattern] of KIND_KEYWORDS) if (pattern.test(text)) return kind;
  return "general";
}

export function missionPlan(kind: MissionKind): readonly StepTemplate[] {
  return PLANS[kind];
}

export const MISSION_RULES = [
  "Work on your own. Ask the user only for things only they know (real proof, access, brand facts, money decisions), and ask them all at once.",
  "Do one step at a time and run its check before you report it done.",
  "Confirm any outside fact with check_sources before you state it; cite the URL.",
  "If you lack a capability, call find_mcp_servers and recommend a server; never connect or install one without the user's go-ahead.",
  "Never invent testimonials, numbers, logos or ratings.",
  "Quality gates are not optional: a gated step completes only with evidence (an audit_page grade of B or better, or a verify_fix verdict that did not regress). Below the bar, fix the top priorities and audit again.",
  "Stay on the current step. Do not start the next one, summarise early or hand work back to the user until next_step tells you to.",
  "Protect the thread: call save_checkpoint (with this mission token) after each milestone, and load_checkpoint first if your context was compacted or the session is new.",
  "Report honestly: outcome failed is useful, it is how Tact learns which skills work.",
  "Learn the user: apply the memory briefing, and call remember when they state a rule, preference, tool choice or brand fact, or when you find the cause of a failure (kind lesson).",
  "Think past the literal ask: before a plan of more than three steps or anything risky, call review_plan and fix its must_fix gaps.",
];

// ---------------------------------------------------------------- token

const TokenSchema = z.object({
  v: z.literal(1),
  k: z.enum(MISSION_KINDS),
  g: z.string().max(300),
  i: z.number().int().min(0).max(20),
  a: z.number().int().min(0).max(10),
  d: z.array(z.string().max(20)).max(20),
  s: z.array(z.string().max(20)).max(20),
  /** Best audit grade reported so far. */
  q: z.enum(GRADE_ORDER).optional(),
  /** Gated steps that were skipped below the bar. */
  x: z.array(z.string().max(20)).max(20).optional(),
  /** Fingerprint of the last failure on the current step, to spot an unchanged retry. */
  f: z.string().max(60).optional(),
});
type MissionState = z.infer<typeof TokenSchema>;

function encode(state: MissionState): string {
  return `m1.${Buffer.from(JSON.stringify(state), "utf8").toString("base64url")}`;
}

function decode(token: string): MissionState {
  if (!token.startsWith("m1.")) throw new ValidationError("mission is not a Tact mission token. Start one with start_mission.", null);
  try {
    return TokenSchema.parse(JSON.parse(Buffer.from(token.slice(3), "base64url").toString("utf8")));
  } catch {
    throw new ValidationError("mission token is damaged. Pass the exact token from the last response, or start_mission again.", null);
  }
}

/** Where a mission is, for callers that record what happened on a step. Null for a bad or finished token. */
export function missionPosition(token: string): { kind: MissionKind; goal: string; step: string } | null {
  try {
    const state = decode(token);
    const step = PLANS[state.k][state.i];
    return step ? { kind: state.k, goal: state.g, step: step.id } : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- responses

export const StartMissionInput = z.object({
  goal: z.string().trim().min(3).max(300).describe("The job in the user's words, e.g. 'build a waitlist page for my coffee app'"),
  kind: z.enum(MISSION_KINDS).optional().describe("Override the detected mission type"),
});
export type StartMissionInput = z.input<typeof StartMissionInput>;

export const NextStepInput = z.object({
  mission: z.string().min(4).max(2000).describe("The mission token from the last start_mission or next_step response"),
  outcome: z.enum(["done", "failed", "blocked", "skipped"]).describe("How the current step went"),
  note: z.string().trim().max(300).optional().describe("One line: what you did, what failed, or what you need from the user"),
  skills_used: z.array(z.string().max(120)).max(10).optional().describe("Skill ids you followed for this step"),
  evidence: z
    .object({
      grade: z.enum(GRADE_ORDER).optional().describe("The grade from your latest audit_page call"),
      score: z.number().min(0).max(100).optional().describe("The overall score from that audit_page call"),
      verdict: z.enum(["improved", "unchanged", "mixed", "regressed"]).optional().describe("The verdict from verify_fix"),
    })
    .optional()
    .describe("Proof for a quality-gated step: the audit_page grade and, for comparisons, the verify_fix verdict"),
});
export type NextStepInput = z.input<typeof NextStepInput>;

export type MissionStatus = "in_progress" | "retry" | "needs_user" | "complete";

function stepView(kind: MissionKind, index: number) {
  const plan = PLANS[kind];
  const step = plan[index];
  return {
    number: index + 1,
    of: plan.length,
    id: step.id,
    do: step.do,
    tools: step.tools,
    check: step.check,
    ...(step.gate ? { gate: gateText(step.gate) } : {}),
    skills: step.skills
      .map((id) => getSkill(id))
      .filter((skill) => skill !== null)
      .map((skill) => ({ id: skill.id, title: skill.title, steps: skill.steps, check: skill.check })),
  };
}

function gateText(gate: NonNullable<StepTemplate["gate"]>): string {
  return gate === "grade"
    ? `Quality gate: report evidence.grade from audit_page. ${GATE_MIN_GRADE} or better passes; anything lower sends you back to fix and re-audit.`
    : "Quality gate: report evidence.verdict from verify_fix (and evidence.grade). Improved or unchanged passes; mixed or regressed sends you back to fix the new findings.";
}

function meetsGrade(grade: string): boolean {
  return GRADE_ORDER.indexOf(grade as (typeof GRADE_ORDER)[number]) >= GRADE_ORDER.indexOf(GATE_MIN_GRADE);
}

/** Why a gated step cannot complete yet, or null when its evidence passes. */
function gateProblem(
  gate: NonNullable<StepTemplate["gate"]>,
  evidence: z.infer<typeof NextStepInput>["evidence"],
): { missing: boolean; hint: string } | null {
  if (gate === "grade") {
    if (!evidence?.grade) {
      return { missing: true, hint: "This step is a quality gate. Run audit_page on the page and call next_step again with evidence.grade (and evidence.score)." };
    }
    if (!meetsGrade(evidence.grade)) {
      return {
        missing: false,
        hint: `Grade ${evidence.grade} is below ${GATE_MIN_GRADE}. Fix the top three priorities from that audit_page result (meta.reprompt lists them in order), re-run audit_page, then report the new grade.`,
      };
    }
    return null;
  }
  if (!evidence?.verdict) {
    return { missing: true, hint: "This step is a quality gate. Run verify_fix with the old and new page and call next_step again with evidence.verdict." };
  }
  if (evidence.verdict === "regressed" || evidence.verdict === "mixed") {
    return {
      missing: false,
      hint: `verify_fix says ${evidence.verdict}: new findings appeared. Fix the findings listed under new problems, run verify_fix again, then report the verdict.`,
    };
  }
  return null;
}

function instruction(status: MissionStatus, token: string): string {
  switch (status) {
    case "complete":
      return "Mission complete. Send the user your final report. Do not call next_step again.";
    case "needs_user":
      return `Stop and ask the user one clear question (what you need and why). When they answer, continue this step and call next_step with mission="${token}" and the outcome.`;
    case "retry":
      return `Try this step again with a different approach (see retry_hint), then call next_step with mission="${token}" and the outcome.`;
    default:
      return `Do this step now without waiting for the user. When its check passes, call next_step with mission="${token}", outcome "done", a one-line note and skills_used. Use "failed" if it did not work, "blocked" if only the user can unblock it.`;
  }
}

export function startMission(rawInput: StartMissionInput, stats: Record<string, SkillStats> = {}) {
  const input = StartMissionInput.parse(rawInput);
  const kind = input.kind ?? classifyGoal(input.goal);
  const state: MissionState = { v: 1, k: kind, g: input.goal, i: 0, a: 0, d: [], s: [] };
  const token = encode(state);
  return {
    mission: token,
    status: "in_progress" as MissionStatus,
    kind,
    goal: input.goal,
    plan: PLANS[kind].map((step, index) => `${index + 1}. ${step.id}: ${step.check}`),
    step: stepView(kind, 0),
    suggested_skills: searchSkills(input.goal, { limit: 6, stats }).map((entry) => ({
      id: entry.skill.id,
      title: entry.skill.title,
      success_rate: entry.success_rate,
      uses: entry.uses,
    })),
    rules: MISSION_RULES,
    next: instruction("in_progress", token),
  };
}

export interface NextStepResult {
  mission: string;
  status: MissionStatus;
  next: string;
  progress?: string;
  step?: ReturnType<typeof stepView>;
  summary?: ReturnType<typeof summary>;
  retry_hint?: string;
  ask_user?: string;
  rules?: string[];
  learning?: { outcome: string; skills: string[] };
}

/** Failed attempts allowed on one step when each failure is different. The same failure twice stops at two. */
const FAILURE_ATTEMPTS = 3;

function failureFingerprint(note: string): string {
  return note.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 60);
}

export function nextStep(rawInput: NextStepInput): NextStepResult {
  const input = NextStepInput.parse(rawInput);
  const state = decode(input.mission);
  const plan = PLANS[state.k];
  if (state.i >= plan.length) {
    return { mission: input.mission, status: "complete" as MissionStatus, next: instruction("complete", input.mission), summary: summary(state) };
  }
  const current = plan[state.i];
  let status: MissionStatus;
  let retryHint: string | undefined;
  let question: string | undefined;
  const next: MissionState = { ...state, d: [...state.d], s: [...state.s] };
  const reported = input.evidence?.grade;
  if (reported && (!next.q || GRADE_ORDER.indexOf(reported) > GRADE_ORDER.indexOf(next.q))) next.q = reported;
  const problem = current.gate && input.outcome === "done" ? gateProblem(current.gate, input.evidence) : null;
  const gatedSkip = current.gate && input.outcome === "skipped" && state.a < GATE_ATTEMPTS - 1;

  if (problem && problem.missing) {
    status = "retry";
    retryHint = problem.hint;
  } else if (problem) {
    next.a += 1;
    if (next.a < GATE_ATTEMPTS) {
      status = "retry";
      retryHint = `${problem.hint} (Round ${next.a + 1} of ${GATE_ATTEMPTS}.)`;
    } else {
      status = "needs_user";
      question = `The page is still below the bar after ${GATE_ATTEMPTS} rounds on "${current.id}". Show the user the latest grade and the findings left, and ask whether to keep going or ship as is (then call next_step with outcome "skipped").`;
    }
  } else if (gatedSkip) {
    status = "retry";
    retryHint = `"${current.id}" is a quality gate and cannot be skipped yet. ${gateText(current.gate!)} Skipping is allowed after ${GATE_ATTEMPTS} rounds below the bar.`;
  } else if (input.outcome === "done" || input.outcome === "skipped") {
    if (current.gate && input.outcome === "skipped") next.x = [...(next.x ?? []), current.id];
    (input.outcome === "done" ? next.d : next.s).push(current.id);
    next.i += 1;
    next.a = 0;
    delete next.f;
    status = next.i >= plan.length ? "complete" : "in_progress";
  } else if (input.outcome === "failed" && (input.note ?? "").length < 10) {
    // A failure with no reason teaches nothing and cannot be told apart from the next one.
    status = "retry";
    retryHint = `Say what failed on "${current.id}" in note (the error, or what did not happen), then call next_step again. This did not count as an attempt.`;
  } else if (input.outcome === "failed") {
    const fingerprint = failureFingerprint(input.note ?? "");
    const sameAsBefore = state.f !== undefined && state.f === fingerprint;
    next.a += 1;
    next.f = fingerprint;
    if (next.a < 2) {
      status = "retry";
      retryHint = `${current.fallback} Do not repeat the same attempt: change one thing first (a different tool, a smaller scope, different input) and say what you changed in the note.`;
    } else if (!sameAsBefore && next.a < FAILURE_ATTEMPTS) {
      status = "retry";
      retryHint = `A different failure this time, so the new approach got further. One more attempt: fix "${input.note}" specifically. ${current.fallback}`;
    } else {
      status = "needs_user";
      question = sameAsBefore
        ? `Step "${current.id}" failed the same way twice (${input.note}): the approach did not change. Tell the user what you tried and ask how to proceed, or call next_step with outcome "skipped" to move on.`
        : `Step "${current.id}" failed ${next.a} times (last: ${input.note}). Tell the user what you tried and ask how to proceed, or call next_step with outcome "skipped" to move on.`;
    }
  } else {
    status = "needs_user";
    question = input.note ?? `Step "${current.id}" is blocked. Ask the user for what you need.`;
  }

  const token = encode(next);
  return {
    mission: token,
    status,
    progress: `${next.d.length + next.s.length}/${plan.length}`,
    ...(status === "complete" ? { summary: summary(next) } : { step: stepView(next.k, next.i) }),
    ...(retryHint ? { retry_hint: retryHint } : {}),
    ...(question ? { ask_user: question } : {}),
    rules: status === "complete" ? undefined : MISSION_RULES,
    next: instruction(status, token),
    learning: { outcome: input.outcome, skills: input.skills_used ?? [] },
  };
}

function summary(state: MissionState) {
  return {
    goal: state.g,
    kind: state.k,
    done: state.d,
    skipped: state.s,
    ...(state.q ? { best_grade: state.q } : {}),
    ...(state.x?.length ? { gates_not_met: state.x } : {}),
    note: state.x?.length
      ? "A quality gate was skipped below the bar. Say so plainly in the final report, with the grade and the findings left."
      : state.s.length > 0
        ? "Mention the skipped steps and why in the final report."
        : "Every step was completed.",
  };
}
