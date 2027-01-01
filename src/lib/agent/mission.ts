import { tellsOfABug } from "./bug-report";
import { wantsDraft } from "../prompts/optimize";
import { z } from "zod";
import { ValidationError } from "../errors";
import { getSkill, searchSkills, type SkillStats } from "./skills";
import { proofProblem } from "./proof";

/**
 * Mission mode: Tact plans a job as a short list of concrete steps and hands
 * the agent one step at a time. Page work (build, redesign, improve, brand,
 * copy, launch) and coding work (bugfix, feature, refactor, test, review,
 * docs, ops) each have their own plan. Each step names what to do, which tools
 * to use, which skills to read and how to check it. When the agent reports the
 * outcome, the reply is the next instruction, so the agent re-prompts itself
 * until the mission is complete, retries a failed step once with a different
 * approach, and stops to ask the user only when it is blocked.
 *
 * Stateless: the mission travels as a compact token the agent passes back, so
 * it works on serverless hosts and never stores the user's goal.
 */

/** Coding work: jobs done in a codebase or on a running system rather than on a page. */
export const CODE_KINDS = ["bugfix", "feature", "refactor", "test", "review", "docs", "ops"] as const;
export type CodeKind = (typeof CODE_KINDS)[number];

export const MISSION_KINDS = ["build", "redesign", "improve", "brand", "copy", "launch", "marketing", "goal", "research", "general", ...CODE_KINDS] as const;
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
   * verdict that is not regressed or mixed. "proof": only with one line naming
   * the command that was run and what it printed.
   */
  gate?: "grade" | "no_regression" | "proof" | "metric";
}

export const GATE_MIN_GRADE = "B";
/** Length limits for evidence.proof. Shorter than the minimum cannot name a command and its result. */
export const PROOF_MIN_LENGTH = 8;
export const PROOF_MAX_LENGTH = 300;
const GRADE_ORDER = ["F", "D", "C", "B", "A"] as const;
/** Fix-and-recheck rounds a gate allows before it hands over to the user. */
export const GATE_ATTEMPTS = 3;
/** Times a step may be reported done without the evidence its gate asks for, before the mission stops and asks the user. */
export const UNPROVEN_TRIES = 3;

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
  do: "Fix every follow-up you found before you report; never end with next steps or things to fix next. Then write the final report: what changed, how you verified it, only what truly needs the user (with the exact action), and links.",
  tools: [],
  check: "The report fits on one screen and every claim has evidence.",
  skills: ["agent.report"],
  fallback: "List changes and evidence as short bullet lists, plus anything that needs the user.",
};

const CODE_REPORT_STEP: StepTemplate = {
  id: "report",
  do: "Fix the follow-ups you found that belong to this job before you report; never end with next steps or things to fix next. Then write the final report: what changed and in which files, the proof (the command you ran and what it printed), anything outside the request you noticed and left alone, and only what truly needs the user.",
  tools: [],
  check: "Every claim has a command result behind it, and nothing outside the request was changed without being listed.",
  skills: ["agent.report", "agent.scope", "agent.finish"],
  fallback: "List changes and proof as short bullet lists, plus anything that needs the user.",
};

/**
 * Plans for coding work. Each has exactly one proof gate: the step where the
 * agent must run something and say what it printed before it may call the
 * work done.
 */
const CODE_PLANS: Record<CodeKind, StepTemplate[]> = {
  bugfix: [
    {
      id: "reproduce",
      do: "Reproduce the failure: find the shortest command or steps that show it, run them, and keep the exact output (message, exit code). If it does not fail for you, find what differs from where it was reported before you change any code.",
      tools: [],
      check: "Running the reproduction shows the failure, and you can paste its output.",
      skills: ["debug.reproduce", "debug.read-the-error", "debug.works-locally"],
      fallback: "Run the single failing test or request on its own with the reported input, and compare versions and environment variables with the report.",
    },
    {
      id: "cause",
      do: "Find the cause. Read the code path from the input to the failure, state the cause in one sentence (X happens because Y), and check one prediction that must hold if the sentence is right. Do not change code yet.",
      tools: [],
      check: "The cause names a line of code or a config value, and the prediction held.",
      skills: ["debug.cause-first", "debug.one-variable", "debug.bisect"],
      fallback: "If reading does not show it, bisect to the change that introduced it, or cut the input down until the failure disappears.",
    },
    {
      id: "failing_test",
      do: "Write a test that captures the bug: it sets up the failing input and asserts the right result. Run it and confirm it fails for the cause you named.",
      tools: [],
      check: "The new test fails before any fix, and for the right reason (not a typo or an import error).",
      skills: ["test.regression-first", "debug.minimal-case"],
      fallback: "If this layer has no test runner, save the reproduction as a script that exits non-zero on the bug and use that as the test. Say so in the note.",
    },
    {
      id: "fix",
      do: "Make the smallest change that removes the cause. Touch only the lines the cause explains: no refactors, no formatting, no unrelated edits.",
      tools: [],
      check: "The cause explains every changed line, and the new test now passes.",
      skills: ["code.minimal-diff", "agent.scope", "agent.two-strikes"],
      fallback: "Undo the attempt, read the cause again, and fix it where the wrong value is produced rather than where it shows up.",
    },
    {
      id: "prove",
      do: "Prove it: run the new test and the project's full suite (plus type check and lint if the project has them), then run the original reproduction again and see it pass.",
      tools: [],
      check: "The new test and the existing suite pass, and the reproduction no longer fails.",
      skills: ["test.run-the-right-ones", "agent.verify", "review.self"],
      fallback: "If the full suite cannot run here, run every test file that covers the changed code and say which checks were not run.",
      gate: "proof",
    },
    CODE_REPORT_STEP,
  ],
  feature: [
    {
      id: "context",
      do: "Read before you write: find how the codebase already does the nearest similar thing (where it lives, naming, error handling, tests), and read the docs for the installed version of every library you will call. Do not rely on memory for APIs.",
      tools: [],
      check: "You can name the existing example you will follow and the installed version of each library you will use.",
      skills: ["code.read-first", "agent.installed-docs", "code.dependencies"],
      fallback: "Search the repo for one existing route, component or test of the same kind and copy its structure.",
    },
    {
      id: "accept",
      do: "Write the acceptance checks first: 3 to 6 statements of the form given X, when Y, then Z, with one failure case and one boundary case, each tied to a test or a command. If something only the user can decide is missing, ask it now, once.",
      tools: ["review_plan"],
      check: "Each acceptance check can be run by a command or a test.",
      skills: ["code.acceptance-first", "code.edge-cases", "agent.ask-once"],
      fallback: "Write the one check that proves the main path, and list the cases you are leaving out.",
    },
    {
      id: "slice",
      do: "Build the smallest slice that works end to end: one path a user can complete, through every layer, following the pattern you found. Then widen it to the remaining acceptance checks one at a time.",
      tools: [],
      check: "One real request or click goes through every layer and returns the right result.",
      skills: ["code.smallest-slice", "code.errors", "code.types", "agent.scope"],
      fallback: "Cut scope: hard-code what is not essential, get one path working, then replace the hard-coded parts.",
    },
    {
      id: "tests",
      do: "Turn each acceptance check into a test, including the failure and boundary cases, and run them until all pass.",
      tools: [],
      check: "Every acceptance check has a test, and each test fails when its behaviour is broken on purpose.",
      skills: ["test.behaviour", "test.boundaries", "test.isolate"],
      fallback: "Cover the main path and one failure case with tests, and list the untested checks in the note.",
    },
    {
      id: "prove",
      do: "Prove it runs, not just compiles: start the app or call the code for real and exercise the new path, then run the full suite, type check, lint and build the way CI does.",
      tools: [],
      check: "You saw the feature work in a running system, and the full checks pass.",
      skills: ["test.run-the-right-ones", "agent.verify", "review.self"],
      fallback: "If the app cannot run here, call the new code from a script with real inputs and say which checks were not run.",
      gate: "proof",
    },
    CODE_REPORT_STEP,
  ],
  refactor: [
    {
      id: "pin",
      do: "Pin behaviour before you touch anything: run the tests and confirm they pass, then add tests for any behaviour you rely on that has none. If the goal is speed, also record a baseline with a command you can run again.",
      tools: [],
      check: "The pinning tests pass on the untouched code, and you kept the result.",
      skills: ["test.characterize", "code.measure-first", "git.branch-hygiene"],
      fallback: "If the code is hard to test, record its output for a set of real inputs and compare against that after each change.",
    },
    {
      id: "change",
      do: "Make one mechanical change at a time (rename, extract, move, inline, delete dead code) and run the tests after each. Commit or checkpoint every passing step.",
      tools: [],
      check: "The tests passed after every change, and each step is small enough to undo on its own.",
      skills: ["code.refactor-safely", "agent.small-steps", "git.small-commits"],
      fallback: "Go back to the last passing state and take a smaller step.",
    },
    {
      id: "scope",
      do: "Read the whole diff. Confirm it changes structure only: no behaviour change, no drive-by fixes, no formatting sweeps. Move anything else you found into a list for the report.",
      tools: [],
      check: "The refactor explains every changed line, and public behaviour and interfaces are the same unless the task asked otherwise.",
      skills: ["review.self", "agent.scope"],
      fallback: "Split the diff: keep the mechanical changes and turn the rest into notes.",
    },
    {
      id: "prove",
      do: "Prove nothing changed: run the pinning tests and the full suite, type check, lint and build. If the goal was speed, run the baseline command again and compare.",
      tools: [],
      check: "The same tests that passed before pass on the refactored code, along with the full checks.",
      skills: ["test.run-the-right-ones", "agent.verify"],
      fallback: "If the full suite cannot run here, run every test file that covers the changed code and say which checks were not run.",
      gate: "proof",
    },
    CODE_REPORT_STEP,
  ],
  test: [
    {
      id: "survey",
      do: "Find how this project tests: the test command, the runner, where tests live and one good existing test to copy. Run the current suite (with coverage if the project has it) and list the behaviours of the target code that have no test.",
      tools: [],
      check: "You know the exact test command and can list the untested behaviours you will cover.",
      skills: ["code.read-first", "test.coverage-gaps", "test.run-the-right-ones"],
      fallback: "Read the project's scripts and CI config for the test command, and list behaviours by reading the branches in the code.",
    },
    {
      id: "cases",
      do: "List the cases before you write any: the main behaviour, each boundary (empty, one, many, the limit), each error path, ranked by risk. Name each as a sentence about behaviour.",
      tools: [],
      check: "Each case names an input and the result a caller can observe.",
      skills: ["test.behaviour", "test.boundaries", "code.edge-cases"],
      fallback: "Write down the three cases whose failure would cost the most.",
    },
    {
      id: "write",
      do: "Write the tests in the project's style, one behaviour per test, each with its own data. Fake only the edges (network, clock, payments).",
      tools: [],
      check: "The tests pass alone, together and in a different order.",
      skills: ["test.isolate", "test.fakes", "test.characterize"],
      fallback: "Start with one test that passes, then add cases one at a time.",
    },
    {
      id: "prove",
      do: "Prove the tests test something: break each behaviour on purpose and see the right test fail, restore the code, then run the full suite.",
      tools: [],
      check: "Each new test failed when its behaviour was broken, and the full suite passes on the restored code.",
      skills: ["review.tests-in-diff", "debug.flaky", "agent.verify"],
      fallback: "Break at least one behaviour per test file, and list any test you could not check this way.",
      gate: "proof",
    },
    CODE_REPORT_STEP,
  ],
  review: [
    {
      id: "intent",
      do: "Read the intent before the diff: the description, the linked issue and the tests. Write one sentence on what the change is meant to do. Check out the change and run its tests if you can.",
      tools: [],
      check: "You can state what the change is for and whether its tests pass for you.",
      skills: ["review.read-intent"],
      fallback: "If there is no description, infer the intent from the tests and commit messages, and say that you inferred it.",
    },
    {
      id: "correctness",
      do: "Review for correctness first: trace each changed path with a real input, an empty one and a failing one. Check limits, missing values, error handling, changed defaults and every caller of a changed function.",
      tools: [],
      check: "Each correctness finding names the file, the line and the input that breaks it.",
      skills: ["review.correctness", "review.tests-in-diff"],
      fallback: "Review the riskiest file in full (money, auth, data writes) before you skim the rest.",
    },
    {
      id: "security",
      do: "Then security: follow every user-controlled value to where it is used, check each new route for authentication and ownership, and search the diff for secrets, personal data in logs and new dependencies.",
      tools: [],
      check: "Each security finding names the line and the input an attacker would send, or you can say which checks found nothing.",
      skills: ["review.security", "security.secrets"],
      fallback: "Check only the entry points the diff adds or changes, and say that the rest was not covered.",
    },
    {
      id: "clarity",
      do: "Then clarity: names, dead code, duplicated logic, and comments or docs the change made stale. Mark these as nits unless they hide a bug.",
      tools: [],
      check: "Clarity notes are kept apart from correctness and security findings and carry a lower severity.",
      skills: ["docs.comments", "docs.sync"],
      fallback: "Skip anything a linter or formatter would catch.",
    },
    {
      id: "confirm",
      do: "Back the findings with something you ran: the change's test suite, and for each blocker a command, a failing test or a traced input that shows it. Drop or downgrade anything you cannot support.",
      tools: [],
      check: "Every blocker has a reproduction or a quoted line, and you know whether the test suite passes on the change.",
      skills: ["review.findings", "agent.verify"],
      fallback: "If the code cannot run here, quote the exact lines behind each finding and say in the note that the review was read-only.",
      gate: "proof",
    },
    {
      id: "report",
      do: "Write the review: one sentence on what the change does, then the findings, most severe first, each with a severity, the file and line, what goes wrong and a suggested change. Say plainly whether anything blocks merging.",
      tools: [],
      check: "Every finding has a file, a line and a severity, and blockers come first.",
      skills: ["review.findings", "agent.report", "agent.finish"],
      fallback: "Give the blockers in full and the rest as one line each.",
    },
  ],
  docs: [
    {
      id: "audience",
      do: "Decide who the doc is for and what they must be able to do after reading it. Read the code, the scripts and the existing docs, so that everything you write comes from the repo and not from memory.",
      tools: [],
      check: "You can name the reader, their task and the source file behind each fact you will state.",
      skills: ["code.read-first", "docs.quickstart", "docs.reference"],
      fallback: "Write for a new contributor who is setting the project up for the first time.",
    },
    {
      id: "write",
      do: "Write or update the doc: lead with what the reader does, show each command with its expected output, and delete anything that is no longer true. Update every other place that mentions what changed.",
      tools: [],
      check: "Each instruction is a command or a concrete action, and a search for the old names finds no stale mention.",
      skills: ["docs.readme", "docs.sync", "docs.comments", "copy.scannable"],
      fallback: "Correct the one section the request names, and list the other stale sections in the note.",
    },
    {
      id: "prove",
      do: "Prove the doc is true: run every command and code sample in it, in order, from a clean state where you can. Check that linked pages and file paths exist, and confirm any outside fact with check_sources.",
      tools: ["check_sources"],
      check: "Every command and sample ran as written and printed what the doc says.",
      skills: ["docs.examples", "agent.verify", "research.sources"],
      fallback: "Run the commands that change nothing first, and mark in the doc any sample you could not run.",
      gate: "proof",
    },
    CODE_REPORT_STEP,
  ],
  ops: [
    {
      id: "state",
      do: "Check the current state from the system itself: which environment your tools point at, what is deployed or configured now, and what changed recently. Save the values you are about to change.",
      tools: [],
      check: "You can state the target environment and the current value, with the command that showed them.",
      skills: ["ops.current-state", "deploy.env"],
      fallback: "If you cannot reach the live system, ask the user for the environment name and the current value, once.",
    },
    {
      id: "rollback",
      do: "Plan the rollback before the change: the exact command or click that restores the current state, and the signal that would trigger it. If a step cannot be undone (dropping data, rotating a key), take a backup, check that it restores, and get the user's go-ahead first.",
      tools: ["review_plan"],
      check: "The rollback is written down and its precondition is verified, or the user approved a step that cannot be undone.",
      skills: ["deploy.rollback", "ops.irreversible", "ops.migrations"],
      fallback: "Make the change additive (the new value beside the old one), so that rolling back is switching back.",
    },
    {
      id: "change",
      do: "Change one thing: a single deploy, variable, migration or config edit, on the named environment only. Keep the exact command and its output.",
      tools: [],
      check: "One change was applied, and you have the command and what it printed.",
      skills: ["ops.one-change", "ops.env-vars", "ops.upgrade", "deploy.preview"],
      fallback: "Apply it to a preview or staging environment first, verify there, then repeat on production.",
    },
    {
      id: "verify",
      do: "Verify in the running system: confirm the live system shows the change (version, value read, schema), call the health check and one real user path, and read the first minutes of logs for new errors. If it is wrong, run the rollback and confirm the old state is back.",
      tools: [],
      check: "The running system reports the new state and the main path works when you call it.",
      skills: ["ops.deploy-verify", "deploy.health", "launch.monitoring"],
      fallback: "Check the one signal that proves the change is live (the version or the value read by the app), then the rest.",
      gate: "proof",
    },
    CODE_REPORT_STEP,
  ],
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
      do: "Build the page with the returned tokens and markup (or create_project + update_project to build it in Tact Studio while the user watches). Mobile first, semantic HTML. Apply design_page.discovery for indexing, direct answers and evidence. Verify audit_page.discovery and check private pages stay private.",
      tools: ["create_project", "update_project", "export_project"],
      check: "The page renders at 375px and 1440px with no horizontal scroll and one h1.",
      skills: ["mobile.first", "a11y.semantics", "motion.entrance"],
      fallback: "Review the project brief and use create_project with a blank page kind, then patch approved content.",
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
      fallback: "Keep the brand name in plain type until your mark passes design_logo's review. Tact does not supply a logo.",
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
  goal: [
    {
      id: "sources",
      do: "Research before acting: read at least 20 independent, recent sources (articles, docs, threads, transcripts of videos) on how people reach this goal, with your web tools. For each, note its date, who wrote it, and the claims it makes.",
      tools: ["check_sources"],
      check: "At least 20 sources are listed with date, author and claims, and none is older than the field moves.",
      skills: ["goal.research-sweep"],
      fallback: "Read the 10 most recent and most cited sources you can reach and say the sample is small.",
    },
    {
      id: "consensus",
      do: "Build the consensus: group the claims, count how many independent sources back each one, and list where they disagree and why. Keep only what three or more sources agree on as the base of the plan.",
      tools: ["check_sources"],
      check: "A table of claims with the number of sources behind each, and the disagreements named.",
      skills: ["goal.consensus"],
      fallback: "Keep the five claims with the most independent support.",
    },
    {
      id: "strategy",
      do: "Write the strategy as rules with numbers: what to do, when, how much, and the stop rules (the loss, cost or time that ends it). Name the one number that says it is working. Save it with remember.",
      tools: ["review_plan", "remember"],
      check: "Every rule has a number, there is a stop rule and one success measure, and review_plan raised no blocker.",
      skills: ["goal.strategy-rules"],
      fallback: "Start with the simplest rule set the consensus supports and the tightest stop rule.",
    },
    {
      id: "access",
      do: "Get access and limits: use connected tools first, and ask the user for everything under gather.ask in one message (accounts, sign-ins, budget, limits). Keep preparing while you wait.",
      tools: [],
      check: "Every account is connected or named once in a single message, and the user set the budget and limits.",
      skills: ["marketing.channel-access"],
      fallback: "Do everything that needs no account: a paper run, a simulation or a draft.",
    },
    {
      id: "run",
      do: "Run it small first (paper, test mode or one small unit), inside the user's limits, logging every action with its reason. Scale only after the small run meets the success measure and the user says yes to the bigger size.",
      tools: ["save_checkpoint"],
      check: "Every action is logged with its reason and result, and no limit was crossed.",
      skills: ["goal.run-log"],
      fallback: "Run the paper or test version only and report what it shows.",
      gate: "proof",
    },
    {
      id: "review",
      do: "Measure against the success number. If it is short, find why from the log (which rule lost, which assumption broke), research that cause, change one rule, save the lesson with remember, and run the next round. Keep looping until the goal is met or a stop rule ends it.",
      tools: ["remember", "save_checkpoint"],
      check: "The result is measured against the success number, and either the goal is met, a stop rule ended it, or the next round is running with one changed rule.",
      skills: ["goal.review-adjust"],
      fallback: "Write down the result, the most likely cause, and the one change for the next round.",
    },
    REPORT_STEP,
  ],
  marketing: [
    {
      id: "access",
      do: "Define the audience, offer and goal. Pick one requested channel and a measurable action. Inspect authorized read-only reports or supplied data for a baseline, time window and denominator.",
      tools: [],
      check: "The brief names a conversion, baseline or missing data, and a comparison window.",
      skills: ["marketing.channel-plan"],
      fallback: "Label assumptions. Work from supplied figures or propose a measurement plan without claiming results.",
    },
    {
      id: "position",
      do: "Write one promise for that audience backed by a fact the user can substantiate.",
      tools: ["optimize_copy"],
      check: "The offer addresses a specific need and each claim has support.",
      skills: ["marketing.positioning", "copy.no-fake-proof"],
      fallback: "Mark unsupported claims for review.",
    },
    {
      id: "content",
      do: "Draft two variants for the selected channel. Change one variable, keep the call to action fixed and propose distinct campaign tags.",
      tools: ["optimize_copy"],
      check: "Each variant maps to the same conversion and a distinct tracking label.",
      skills: ["marketing.utm-links"],
      fallback: "Provide drafts only.",
    },
    {
      id: "publish",
      do: "Only for requested writes, obtain explicit approval of the exact content, destination, schedule and spend limit. Check for duplicates and an available authorized tool before acting. Verify status with the provider.",
      tools: [],
      check: "Report each item as draft, blocked, scheduled, published or delivered only as supported by provider evidence. A queue ID does not prove delivery.",
      skills: ["marketing.batch-approval"],
      fallback: "Stop at drafts without approval or tools. If status is uncertain, read it back before retrying.",
      gate: "proof",
    },
    {
      id: "measure",
      do: "Read authorized reports for the same period and attribution window. Compare conversions per visit and cost per conversion. Recommend one change.",
      tools: [],
      check: "Show counts, denominators and source. Mark missing or zero denominators unavailable.",
      skills: ["analytics.events"],
      fallback: "Give a measurement date and report missing evidence.",
    },
    {
      ...REPORT_STEP,
      do: "Report drafts, approvals, confirmed actions and unknown delivery states separately. Include the measurement window.",
    },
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
      do: "Answer the question with sources, limitations and uncertainty. For a decision recommend one option and explain tradeoffs. Do not install anything without approval.",
      tools: [],
      check: "The conclusion cites its sources.",
      skills: ["agent.report"],
      fallback: "Present the top two options side by side and let the user choose.",
    },
  ],
  general: [
    RESEARCH_STEP,
    {
      id: "plan",
      do: "Define what success looks like. Use the supplied criteria and any plan.reviews. Ask only if a missing criterion changes the result. Plan up to five actions with checks.",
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
    {
      ...VERIFY_STEP,
      do: "Compare each result with its success criterion. Apply any plan.reviews and separate observed results from assumptions.",
      tools: [],
      check: "Every claim has evidence or is explicitly unverified.",
      fallback: "Identify what could not be checked and why.",
    },
    {
      ...REPORT_STEP,
      do: "Deliver the requested result with supporting evidence and limitations. Keep any follow-up within authorized scope.",
    },
  ],
  ...CODE_PLANS,
};

// ---------------------------------------------------------------- classification

interface KindRule {
  kind: MissionKind;
  /** Tested against the whole request, or against its opening words when lead is set. */
  when: Pick<RegExp, "test">;
  /** Every one of these must also match somewhere in the request. */
  and?: RegExp[];
  /** The rule steps aside when this matches anywhere in the request. */
  unless?: RegExp;
  /** Match only at the start, after polite openers are removed: the first verb states the intent. */
  lead?: boolean;
}

function anyOf(...patterns: RegExp[]): RegExp {
  return new RegExp(patterns.map((pattern) => pattern.source).join("|"));
}

/**
 * Words that mark page and design work. A request that uses them stays with
 * the page kinds unless it names a code problem outright ("bug", "crash").
 */
const DESIGN_WORDS =
  /\b(landing|pages?|sites?|website|homepage|waitlist|pricing|portfolio|shop|storefront|hero|headline|tagline|cta|copy|logo|brand|branding|palette|contrast|typography|fonts?|colou?rs?|spacing|layouts?|sections?|conversion|seo|accessib\w*)\b/;
/** Narrower: the request is about a page or site as a whole, so putting it live is a launch. */
const PAGE_WORDS = /\b(landing|pages?|sites?|website|homepage|waitlist|portfolio|shop|storefront)\b/;
/** Things that only exist in a codebase. */
const CODE_WORDS =
  /\b(code|codebase|functions?|methods?|class(es)?|modules?|api|endpoints?|quer(y|ies)|sql|database|db|schema|server|backend|scripts?|cli|components?|hooks?|handlers?|middleware|services?|workers?|parser|types?|repo|repository|files?|cache|bundle|the build|build (time|step)|tests?|ci|lint\w*|typecheck|error (handling|messages?)|validation|logging)\b/;
/** Things a request can ask for that make it a feature rather than a page. */
const CODE_OBJECTS =
  /\b(api|endpoints?|route handler|functions?|class(es)?|modules?|cli|scripts?|components?|hooks?|middleware|webhooks?|schema|workers?|parser|library|packages?|sdk|services?|backend|commands?|bot|plugins?|extensions?|server|util(s|ity|ities)?|helpers?|types?)\b/;
const MCP_WORDS = /\b(mcp|connectors?)\b/;
const DESIGN_OR_MCP = anyOf(DESIGN_WORDS, MCP_WORDS);

const DEPLOY_WORDS = /\b(deploy\w*|redeploy\w*)\b/;
const OPS_WORDS =
  /\b(roll ?backs?|env|environment variables?|secrets?|migrations?|migrate (the |our |my )?(database|db|schema|data)|ci|ci\/cd|containeri[sz]\w+|infrastructure|dns|ssl|tls|cron( ?jobs?)?|backups?|staging)\b/;
/** Ops words that also turn up in page requests ("upgrade the hero"), so they need the design guard. */
const OPS_LOOSE_WORDS = /\b(config|configs|configure|configuration|upgrade|upgrading|bump|dependenc(y|ies)|pipelines?|provision\w*)\b/;
const OPS_ANY = anyOf(DEPLOY_WORDS, OPS_WORDS, OPS_LOOSE_WORDS);

/** Unmistakable signs of a defect. These win even when the request is about a page. */
const BUG_HARD = anyOf(
  /\b(bugs?|bugfix|hotfix|crash\w*|stack ?traces?|traceback|segfault\w*|failing|fails|debug\w*|not working|stopped working|memory leaks?|race conditions?|deadlocks?|infinite loop)\b/,
  /\b(doesn'?t|does not|won'?t|will not|isn'?t|is not|aren'?t|are not|can'?t|cannot) (work|build|compile|start|run|load|connect|deploy|install)\w*\b/,
  /\b(getting|gives?|giving|returns?|returning|throws?|throwing|raises?|seeing)\s+(?:\w+\s+){0,3}?(errors?|exceptions?)\b/,
  /\b\w*(error|exception):/,
);
/** What a person sees when something is broken. Naming the page it happens on does not make it design work. */
/** "Write an error message for a declined card", "names for a podcast about failed startups": the trouble is the subject of the piece. */
const WORDS_ABOUT = /^\W*(?:(?:please|can you|could you|help me)\s+)*(?:write|draft|come up with|create|make|suggest|brainstorm)\s+(?:me\s+)?(?:an?\s+|some\s+|the\s+)?(?:\w+\s+){0,3}(?:messages?|names?|decks?|outlines?|posts?|emails?|stor(?:y|ies)|poems?|articles?|essays?|slogans?)\b/;

const BUG_SEEN = anyOf(
  /\b(does|do|did) nothing\b|\bnothing happens\b|\bstuck (on|at|in|loading)\b/,
  /\b(throws?|throwing|returns?|returning|gives?|giving|shows?|showing|getting)\s+(me\s+)?(an?\s+)?((http\s+)?[45]\d\d\b|blank\b|empty (page|screen|file|list|response)\b)/,
  /\b(saves?|downloads?|exports?|sends?|creates?)\s+an?\s+(empty|blank|corrupt\w*|broken)\b/,
  /\b(doesn'?t|does not|won'?t|will not) (open|close|save|submit|send|show up|appear|respond|update|download|upload|play|scroll|log (me |us )?in)\b/,
  /\b(isn'?t|is not|aren'?t|are not) (sending|saving|loading|showing( up)?|appearing|responding|updating|submitting|opening)\b/,
  /\b(images?|buttons?|links?|forms?|pages?|emails?|videos?|fonts?|icons?|menus?|tabs?|notifications?)\b[^.!?]{0,40}\bdon'?t (load|work|open|save|send|show|appear|play|arrive|respond)\b/,
);
/** "Add a retry when the page returns a 500" asks for a new thing. */
const ASKS_FOR_NEW = /^\W*(?:(?:please|can you|could you)\s+)?(?:add|build|create|make|write|design|implement|generate)\b/;
/** Softer signs: a defect only when the request is not about how a page looks or reads. */
const BUG_SOFT =
  /\b(fix(es|ed|ing)?|broken|breaks|errors?|exceptions?|regressions?|failed|failures?|flaky|hangs?|hanging|freez\w+|time(s|d)? ?out|timeouts?|timing out|leak\w*|slow|wrong|incorrect|unexpected\w*|troubleshoot\w*|diagnos\w+|repair)\b/;

const TEST_LEAD =
  /^(write|add|create|generate|make)\s+(?:(?!(?:for|to|of|in|on|with|about|that|which|when)\b)[\w/'-]+\s+){0,5}tests?\b(?!\s+(mode|data|accounts?|users?|env\w*|keys?|cards?|plans?|drive)\b)/;
const TEST_WORDS =
  /\b((test|code|branch|line) coverage|(increase|raise|improve|boost|more|better)\s+(?:\w+\s+){0,2}coverage|coverage (report|threshold|gaps?)|(unit|integration|e2e|end[- ]to[- ]end|snapshot|smoke|regression)[- ]tests?|test (suite|cases?)|tdd)\b/;
/** With these, a request that mentions tests is about tests that misbehave, not about writing them. */
const TEST_TROUBLE = /\b(fix(es|ed|ing)?|failing|fails?|failed|broken|flaky|crash\w*|slow|speed up|faster|hang\w*|time ?out|timing out|debug\w*|errors?|run|rerun|running)\b/;
const DOCS_WORDS = anyOf(
  /\b(docs|documentation|docstrings?|jsdoc|changelog|release notes|code comments?|runbook|migration guide|upgrade guide|contributing guide|api reference)\b/,
  /\bdocument (the|this|that|our|my|how|each|every|all)\b/,
);
const REFACTOR_WORDS = /\b(clean up|tidy up|tidy|simplify|restructure|reorgani[sz]e|modulari[sz]e|decouple|untangle)\b/;
const PERF_WORDS = /\b(optimi[sz]\w*|speed up|faster|performance|latency)\b/;

/** "Make it look better" is about something that exists: improve it, do not build another. */
const LOOKS_BETTER =
  /\b(looks? (a (bit|little|lot) |much |way |even )?(better|nicer|cleaner|sharper|good|great|polished|professional)|(better|nicer)[- ]looking|prettier)\b/;
const POLISH_WORDS = /\b(polish(ed|ing)?|spruce up|touch up|tidy( up)?|clean up)\b/;
/** Requests about something a person sees, even when no page is named. */
const SCREEN_WORDS = /\b(apps?|ui|ux|onboarding|dashboard|screens?|design|flows?|forms?|checkout|signup|sign-up|look|feel|visual\w*)\b/;
/** "Make it better", "make onboarding simpler": change something that exists. */
const MAKE_BETTER = /\bmake\b[^.]{0,40}\b(better|faster|smoother|simpler|easier|stronger|clearer|good|great)\b/;
/** The request asks for a new thing, whatever else it says about how it should look. */
const NEW_THING = /\b(build|create|generate|scaffold|design|make) (me |us )?(a|an|another|new|some)\b/;

const LEAD_ADD = /^(add|implement|support|introduce|enable|set ?up|wire up|hook up)\b/;
const LEAD_MAKE = /^(build|create|make|write|generate|scaffold)\b/;
const LEAD_CHANGE = /^(improve|extend|update|change|modify|rework)\b/;
const LEAD_MOVE = /^(rewrite|convert|port|migrate|replace|remove|delete|drop|move|switch|rename|extract|inline|consolidate)\b/;

/**
 * First match wins. Coding kinds come first with narrow patterns that step
 * aside for page and design requests, so the original kinds keep everything
 * they had. Within the coding kinds the opening verb outranks nouns found
 * later in the sentence: "add retry when the request fails" is a feature.
 */
/** "Think of features: deal finding, crypto trading" names topics to build for; it is not an order to trade. */
const GOAL_UNLESS = new RegExp(`${PAGE_WORDS.source}|\\b(?:think of|come up with|brainstorm|add|build|write|create|make|design|list|more)\\b[^.!?]{0,160}\\b(?:features?|skills?|skill packs?|tools?|templates?|ideas|guides?|prompts?|rules)\\b`, PAGE_WORDS.flags);
/**
 * "Fix the page cache", "fix the script that sends pages to the printer": what is broken is a working part, and the
 * page is only where it sits or what it handles. The part must be the thing named right after the verb.
 */
const FIX_A_PART = new RegExp(
  "^(?:fix|debug|repair|troubleshoot|diagnose)\\s+(?:(?!(?:that|which|so|when|where|from|on|in|for|of|to|at|by|after|before|with|because|and|or|but)\\b)[\\w/'-]+\\s+){0,5}?" +
    "(?:code|scripts?|functions?|queries|query|api|endpoints?|webhooks?|cron(?: ?jobs?)?|jobs?|workers?|queues?|cache|caching|pings?|redirects?|counters?|rate limit(?:er|s|ing)?|middleware|parsers?|crawlers?|scrapers?|imports?|exports?|importer|exporter|uploads?|downloads?|sync|log ?in|sessions?|pagination|search|filters?|validation|tests?|builds?|migrations?|backend|server|database)" +
    "(?=\\s*(?:$|[.,;:!?]|(?:that|which|so|when|where|from|on|in|for|of|to|at|by|after|before|with|because)\\b))",
);
/** With one of these the request is also about how the page looks, reads or ranks. */
const HOW_IT_LOOKS = /\b(?:redesign\w*|restyl\w*|polish\w*|looks?|looking|ugly|layouts?|spacing|colou?rs?|fonts?|typography|contrast|accessib\w*|seo|conversions?|copy|headlines?|rankings?)\b/;
const KIND_KEYWORDS: KindRule[] = [
  // "My vibecoded app looks AI-built": make what exists look and convert like a real product.
  {
    kind: "redesign",
    when: /\b(vibe ?cod\w*|ai[- ](built|generated|made)|looks? (like )?(a )?(template|generic|ai|cheap|amateur)|look (like )?(a )?(real|professional|premium|legit) (product|app|site|company)|look professional|humani[sz]e)\b/,
    unless: /\b(bug|error|crash|broken|fails?|test|deploy)\b/,
  },
  { kind: "review", when: /\b(code review|pr review)\b/ },
  {
    kind: "review",
    when: /\b(review|critique|look over)\b/,
    and: [/\b(prs?|pull requests?|merge requests?|diffs?|patch(es)?|commits?|branch(es)?|changes|changeset|code|codebase|repo|repository)\b/],
  },
  { kind: "review", when: /\baudit\b/, and: [/\b(code|codebase|repo|repository|dependencies|prs?|pull requests?|diffs?)\b/] },
  { kind: "test", lead: true, when: TEST_LEAD, unless: /\b(a\/?b|split)[- ]tests?\b/ },
  { kind: "docs", when: /\breadme\b/ },
  { kind: "docs", when: DOCS_WORDS, unless: anyOf(PAGE_WORDS, /\bgoogle docs\b/) },
  { kind: "test", when: TEST_WORDS, unless: TEST_TROUBLE },
  { kind: "refactor", when: /\b(refactor\w*|tech(nical)? debt|dead code|dedup\w+|duplicated? code)\b/ },
  { kind: "bugfix", lead: true, when: /^(add|implement|create|write|make|apply)\b[^.]{0,20}\b(fix|hotfix|workaround)\b/ },
  { kind: "bugfix", lead: true, when: /^(fix|debug|repair|troubleshoot|diagnose)\b/, unless: DESIGN_WORDS },
  { kind: "bugfix", lead: true, when: FIX_A_PART, unless: HOW_IT_LOOKS },
  { kind: "refactor", lead: true, when: /^(cleanup|clean up|tidy( up)?|simplify|restructure|reorgani[sz]e)\b/, unless: DESIGN_WORDS },
  { kind: "ops", lead: true, when: /^(deploy|redeploy|roll ?back|provision|configure|upgrade|bump|rotate)\b/, unless: DESIGN_WORDS },
  { kind: "ops", lead: true, when: anyOf(LEAD_ADD, LEAD_MAKE, LEAD_CHANGE, LEAD_MOVE), and: [OPS_ANY], unless: DESIGN_OR_MCP },
  { kind: "refactor", lead: true, when: /^(optimi[sz]e|speed up|profile)\b/, and: [CODE_WORDS], unless: DESIGN_WORDS },
  { kind: "refactor", lead: true, when: anyOf(LEAD_CHANGE, /^make\b/), and: [PERF_WORDS, CODE_WORDS], unless: DESIGN_WORDS },
  { kind: "refactor", lead: true, when: LEAD_MOVE, and: [CODE_WORDS], unless: DESIGN_WORDS },
  { kind: "refactor", lead: true, when: /^rename\b[^.!?]*\b(?:everywhere|across the (?:app|project|code\w*|repo)|model|variable|props?|field|column|routes?|constant|interface|enum|folder|identifier)\b/ },
  { kind: "feature", lead: true, when: LEAD_ADD, unless: DESIGN_OR_MCP },
  { kind: "feature", lead: true, when: LEAD_MAKE, and: [CODE_OBJECTS], unless: DESIGN_OR_MCP },
  { kind: "feature", lead: true, when: LEAD_CHANGE, and: [CODE_WORDS], unless: DESIGN_WORDS },
  { kind: "bugfix", when: BUG_HARD, unless: WORDS_ABOUT },
  { kind: "bugfix", when: BUG_SEEN, unless: ASKS_FOR_NEW },
  { kind: "bugfix", when: { test: tellsOfABug } },
  // "Make it so I can use X in Claude Duet": a capability to add to the product, not a page to audit.
  { kind: "feature", when: /\b(make it so|so (that )?(i|we|you|people|users) can (use|run)|(work|works|run|runs) (perfectly |right )?(in|inside|with) (claude|chatgpt|cursor|duet|codex|windsurf))\b/, unless: anyOf(DESIGN_WORDS, SCREEN_WORDS) },
  // "Make it so tact mcp can design cli things": a capability for the product, even when it names design or MCP. A named page stays a page job.
  { kind: "feature", when: /\bmake it so\b[^.]{0,40}\b(can|could|will|does|works?)\b/, unless: PAGE_WORDS },
  { kind: "marketing", when: /\b(?:campaigns?|ad spend|paid ads|email funnel|marketing analytics|cost per acquisition|roas)\b/, unless: PAGE_WORDS },
  { kind: "research", when: /\b(mcp|integration|integrate|connector|research|compare|which tool|find (a|an) (tool|server|library)|evaluate|literature review|systematic review|research report)\b/ },
  // An outcome to reach, not a thing to build: research, consensus, rules, access, run small, review and loop.
  { kind: "goal", when: /\b(trad(e|ing) (crypto|stocks?|memecoins?|meme coins?|options|forex|for me)|(crypto|memecoin|meme coin|stock|options|forex) trading|make (me )?money|earn (me )?(money|\$?\d)|(get|reach|hit) (\d[\d,k]*|my first \d*) ?(\w+ )?(users|customers|followers|subscribers|sales|signups|dollars|\$)|grow (it|my \w+|the \w+) to \d|passive income|side income)\b/, unless: GOAL_UNLESS },
  // "I need marketing done", "promote it", "get users": the marketing plan (brief, positioning, content, approved writes, measurement), unless a page is being built.
  // "Give me a post about the launch" asks for words to post, not for the launch itself.
  { kind: "marketing", when: /\b(write|give me|draft|make|need)\b[^.]{0,30}\b(post|tweet|thread|announcement|caption|newsletter)s?\b|\b(tweet|x post|linkedin post|social post)s?\b/ },
  // "Promote this branch to production" moves code. "Promote my bakery" is marketing.
  { kind: "ops", when: /\bpromot(?:e|es|ing) [^.]{0,40}\bto (?:the )?(?:prod|production|staging|live|preview|main)\b/ },
  { kind: "marketing", when: /\b(marketing|market (it|this)|promot(e|es|ing|ion)|get (users|customers|signups|the word out)|grow (the )?(audience|user base)|go viral)\b/, unless: PAGE_WORDS },
  { kind: "launch", when: /\b(launch|go live|ship it)\b/, unless: /\blaunch (?:the |my |a |an )?(?:(?:dev|local|test|preview) )?(?:server|browser|simulator|emulator|terminal|debugger|container|shell)\b/ },
  { kind: "bugfix", when: BUG_SOFT, unless: anyOf(DESIGN_WORDS, WORDS_ABOUT) },
  { kind: "ops", when: DEPLOY_WORDS, unless: PAGE_WORDS },
  { kind: "ops", when: OPS_WORDS },
  { kind: "ops", when: OPS_LOOSE_WORDS, unless: DESIGN_WORDS },
  { kind: "refactor", when: REFACTOR_WORDS, unless: DESIGN_WORDS },
  { kind: "refactor", when: PERF_WORDS, and: [CODE_WORDS], unless: DESIGN_WORDS },
  { kind: "launch", when: /\b(release|deploy)\b/ },
  // "Improve tact", "make the product better" with nothing about a page or screen: work on the product's code, not a page audit.
  { kind: "feature", when: anyOf(/\bimprov(e|es|ed|ing|ement|ements)\b/, MAKE_BETTER), unless: anyOf(DESIGN_WORDS, SCREEN_WORDS, LOOKS_BETTER) },
  { kind: "improve", when: /\b(audit(s|ed|ing)?|fix(es|ed|ing)?|improv(e|es|ed|ing|ement|ements)|optimi[sz](e|es|ed|ing)|conversion|speed up|faster|accessib|score|seo)\b/ },
  // "Make tact better" is about something that exists, not a new build.
  { kind: "improve", when: MAKE_BETTER, unless: NEW_THING },
  { kind: "redesign", when: /\b(redesign|remix|refresh|restyle|revamp|modernise|modernize)\b/ },
  { kind: "brand", when: /\b(brand|logo|identity|creatives?|ads?|social card|palette|style guide)\b/ },
  { kind: "copy", when: /\b(copy|headline|rewrite|wording|tagline|messaging|cta text)\b/ },
  { kind: "improve", when: LOOKS_BETTER, unless: NEW_THING },
  { kind: "improve", when: POLISH_WORDS, and: [DESIGN_WORDS], unless: NEW_THING },
  { kind: "build", when: /\b(build|create|make|landing|page|site|website|waitlist|pricing|portfolio|store|shop)\b/ },
  { kind: "feature", when: /\b(add|adding|implement\w*|introduce)\b/, unless: DESIGN_OR_MCP },
];

const OPENERS =
  /^(?:please|pls|kindly|hey|hi|hello|ok|okay|so|now|next|then|also|and|just|quickly|tact|try to|try and|try|can you|could you|would you|will you|can we|could we|i need you to|i want you to|i'd like you to|i would like you to|i need to|i want to|i'd like to|i would like to|we need to|we should|we want to|we have to|you should|you need to|let's|lets|let us|help me to|help me|go ahead and|time to|need to|want to)[\s,:]+/;

/** The lowercased request without greetings and "can you", so that it starts at its verb. */
export function leadText(text: string): string {
  let rest = text.replace(/^[^a-z0-9]+/, "");
  for (let round = 0; round < 4; round += 1) {
    const next = rest.replace(OPENERS, "");
    if (next === rest) break;
    rest = next;
  }
  return rest;
}

/**
 * "mb i asked the chat the wrong questions. keep cooking": an opening apology
 * is about the user's own slip, not a bug or a complaint. Drop that sentence
 * so its words ("wrong", "i asked") do not set the kind or read as frustration.
 */
export function withoutApology(text: string): string {
  const rest = text.replace(/^\s*(?:mb|my bad|sorry|soz|oops|whoops|my mistake|nvm|never ?mind|ignore that|wrong chat)\b[^.!?\n]*[.!?\n]+\s*/i, "");
  return rest.trim() ? rest : text;
}

export function classifyGoal(goal: string): MissionKind {
  const text = withoutApology(goal).toLowerCase().replace(/[‘’]/g, "'");
  const lead = leadText(text);
  for (const rule of KIND_KEYWORDS) {
    if (!rule.when.test(rule.lead ? lead : text)) continue;
    if (rule.and?.some((pattern) => !pattern.test(text))) continue;
    if (rule.unless?.test(text)) continue;
    return rule.kind;
  }
  return "general";
}

/**
 * "Make it better" on anything that is not a page: a number has to move.
 * Measure it (or set up tracking first), make one change, measure again and
 * report before and after. On a loop the agent takes the next move and goes again.
 */
const METRIC_PLAN: StepTemplate[] = [
  {
    id: "baseline",
    do: "Measure the baseline of the key number (contract.success_metric). If nothing measures it yet, set up tracking first (a script, a log line, a timer), then take the first reading.",
    tools: [],
    check: "You have the number, its unit and exactly how you measured it, so the same command gives the after.",
    skills: ["agent.verify"],
    fallback: "Measure the closest number you can get today (a timed run of the main flow) and say it is a stand-in.",
  },
  {
    id: "rank",
    do: "List the changes that could move the number, rank them by value divided by effort, and take the top one.",
    tools: [],
    check: "One change chosen, with the reason it should move the number.",
    skills: ["agent.small-steps"],
    fallback: "Take the change that removes the slowest or most broken part of the main flow.",
  },
  {
    id: "change",
    do: "Make the change, smallest version that can move the number, and run the tests and build.",
    tools: [],
    check: "The change is in and nothing that worked before is broken.",
    skills: ["agent.small-steps", "agent.scope"],
    fallback: "Revert and take the next move on the list.",
  },
  {
    id: "remeasure",
    do: "Measure again exactly as for the baseline and report evidence.metric with name, before and after. A number that did not move is reported as unchanged, never as done.",
    tools: [],
    check: "Before and after come from the same measurement.",
    skills: ["agent.verify"],
    fallback: "Take three readings and use the median.",
    gate: "metric",
  },
  {
    id: "report",
    do: "Report in three lines: what changed with the number (before to after), the proof, and what needs the user. If the user asked you to keep going, take the next move from rank instead of stopping.",
    tools: [],
    check: "The report names the number before and after.",
    skills: ["agent.report"],
    fallback: "Give the before and after and the command that measured them.",
  },
];

const REVIEW_STEPS: StepTemplate[] = [
  {
    id: "review_scope",
    do: "Review the requirements against the actual result. Trace every requested behavior and constraint to a working example. Look for an omitted case.",
    check: "In note, name the requirement you checked and what happened. Report a gap as failed with a reproducible example.",
    tools: [],
    skills: ["review.read-intent", "review.correctness"],
    fallback: "Compare the original request with the smallest working example.",
  },
  {
    id: "review_edges",
    do: "Check for regressions independently. Exercise a boundary or failure path and check a previously working behavior. Do not rely on the first review.",
    check: "In note, name the extra case and its result. Report a regression as failed with expected and actual behavior.",
    tools: [],
    skills: ["test.boundaries", "review.tests-in-diff"],
    fallback: "Run a nearby existing test and one realistic negative case.",
  },
];

const REPAIR: StepTemplate = {
  id: "repair",
  do: "Reproduce the finding and make a focused fix. Add a regression check and describe the change in note. The next step requires fresh verification.",
  check: "The reported case now works, and the fix stays inside the original scope.",
  tools: [],
  skills: ["code.smallest-slice", "test.behaviour"],
  fallback: "Reduce the failing case to one input and isolate which assumption was wrong.",
};

export const reviewOption = z.boolean().optional().describe("Add two read-only reviews and a bounded repair loop before reporting. Automatic on complex coding work. Set false for the standard plan.");

export function needsReview(goal: string, kind: MissionKind, measured: boolean) {
  const complex = /\b(?:swarm|multiple agents|sub[ -]?agents|agent team|(?:large|mega|complex|multi[- ]file|cross[- ]service) (?:coding |software )?(?:project|migration|refactor|change)|monorepo|end[- ]to[- ]end implementation)\b/i;
  const requested = /\b(?:independent review|second (?:pair of eyes|opinion)|review (?:and|then) (?:fix|iterate|repeat)|review it|keep(?:s)? reviewing|auto[- ]?re[- ]?prompt\w*)\b/i;
  const layers = [
    /\b(?:migration|database|schema|postgres|sqlite)\b/i,
    /\b(?:api|backend|server|endpoint)\b/i,
    /\b(?:ui|frontend|client|dashboard)\b/i,
    /\b(?:queue|worker|cron|pipeline)\b/i,
  ].filter(pattern => pattern.test(goal)).length;
  const coding = measured || CODE_KINDS.includes(kind as CodeKind);
  return requested.test(goal) || (coding && (complex.test(goal) || layers >= 3));
}

const DRAFT_PLAN: StepTemplate[] = [
  {
    id: "audience", do: "Identify the requested channel, audience, dates and a verified product example from context.",
    tools: ["recall"], check: "Each claim has support or has been removed.", skills: ["marketing.positioning", "copy.no-fake-proof"],
    fallback: "Use the demonstrated product behaviour as the example.",
  },
  {
    id: "draft", do: "Write distinct, ready-to-copy drafts only for the requested channels. Leave them unpublished and unscheduled.",
    tools: ["optimize_copy", "make_creatives"], check: "Each draft fits its channel and has a clear purpose.", skills: ["marketing.social-posts"],
    fallback: "Start with a concrete example and one invitation to try it.",
  },
  {
    id: "report", do: "Verify links, dates and length, then return the drafts with any suggested timing. Stop there.",
    tools: [], check: "The user has the exact copy and nothing was posted or scheduled.", skills: ["copy.no-fake-proof"],
    fallback: "Remove unconfirmed claims and flag any missing link.",
  },
];

/** The most asks a mission steps through, and the longest a job line is kept in its token. */
export const MISSION_JOBS_MAX = 12;
export const MISSION_JOB_CHARS = 80;

/**
 * A message with several asks runs one step per ask. Each ask completes only
 * with proof, so none is skipped, summarised away or left for "next time".
 */
function jobsPlan(jobs: string[], later = 0): StepTemplate[] {
  const total = jobs.length;
  return [
    {
      id: "scope",
      do: `Read all ${total} jobs of this mission before starting any (they are the job steps below, in the user's words). For each, write one line: what done looks like and the check that will prove it. List everything only the user can give for any of them (logins, keys, approvals, decisions), ask for all of it in one message, and start on the first job without waiting for the answer.`,
      tools: ["review_plan"],
      check: "Every job has a done line and a check, and everything only the user can give was asked for once.",
      skills: ["agent.ask-once", "code.read-first", "agent.scope"],
      fallback: "Write the done line for the first three jobs, start, and write the rest when you reach them.",
    },
    ...jobs.map((job, index): StepTemplate => ({
      id: `job${index + 1}`,
      do: `Job ${index + 1} of ${total}: ${job.replace(/[.\s]+$/, "")}${job.endsWith("…") ? ` (its full wording is job ${index + 1} of the list start returned)` : ""}. Do the whole job now: read what exists, make the change and run its check. Do not start another job, summarise or hand back until this one passes. If only the user can unblock it (a login, a payment, an approval, a decision), call next_step with outcome "blocked" and a note saying exactly what they must do: the mission moves on to the next job and the request stays on their waiting list until they do it.`,
      tools: [],
      check: `Job ${index + 1} does what was asked: you ran its check and saw the result.`,
      skills: [],
      fallback: "Cut the job to the smallest version that still does what was asked, finish that, and name what you left out in the note.",
      gate: "proof",
    })),
    {
      id: "sweep",
      do: `Go back through the user's original message sentence by sentence and tick each ask against what you did. Do anything you missed now, however small.${later > 0 ? ` The user asked for ${later} more ${later === 1 ? "thing" : "things"} after the ${jobs.length} jobs (they follow the jobs in optimized_prompt and are held in asks): do each of them now, each with its own check.` : ""} Then run the full checks once more (tests, type check, lint and build, or the live check for work that is not code).`,
      tools: [],
      check: "Every ask is done with proof, or is named as blocked with exactly what the user must do.",
      skills: ["agent.verify", "review.self"],
      fallback: "List each ask with done, partly done or blocked beside it, and finish the partly done ones.",
      gate: "proof",
    },
    {
      ...CODE_REPORT_STEP,
      do: `Write one report for all ${total} jobs: each job on one line with what changed and its proof, then anything blocked and exactly what the user must do to unblock it. Fix follow-ups you found before you report; never end with next steps.`,
      check: "Every job appears once with its proof or its blocker.",
    },
  ];
}

type PlanOptions = { k: MissionKind; draft?: 1; o?: 1; r?: 1; j?: string[]; l?: number };
function planOf(state: PlanOptions): StepTemplate[] {
  const base = state.j?.length ? jobsPlan(state.j, state.l) : state.draft ? DRAFT_PLAN : state.o ? METRIC_PLAN : PLANS[state.k];
  if (!state.r) return base;
  const report = base.findIndex(step => step.id === "report");
  const at = report < 0 ? base.length : report;
  return [...base.slice(0, at), ...REVIEW_STEPS, ...base.slice(at)];
}

export function missionPlan(kind: MissionKind, measured = false, reviewed = false, draft = false): readonly StepTemplate[] {
  return planOf({ k: kind, draft: draft ? 1 : undefined, o: measured ? 1 : undefined, r: reviewed ? 1 : undefined });
}

export const MISSION_RULES = [
  "Work on your own. Ask the user only for things only they know (real proof, access, brand facts, money decisions), and ask them all at once.",
  "Before a large step record one change, exclusions, rough budget and check. Run the original check. On failure stop and rescope. Re-review changes to the test or target.",
  "Confirm any outside fact with check_sources before you state it; cite the URL.",
  "If you lack a capability, call find_mcp_servers and recommend a server; never connect or install one without the user's go-ahead.",
  "Never invent testimonials, numbers, logos or ratings.",
  "Quality gates are not optional: a gated step completes only with evidence (an audit_page grade of B or better, a verify_fix verdict that did not regress, or on coding work evidence.proof: the command you ran and what it printed). Below the bar, pause and narrow scope before any approved fix and recheck.",
  "Stay on the current step. Do not start the next one, summarise early or hand work back to the user until next_step tells you to.",
  "When allowed, use save_checkpoint once at a milestone or stop with the mission token, result, dead end and next step. Resume via load_checkpoint. Start a fresh brief when the task changes.",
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
  // Optional fields keep existing m1 tokens on their original plan.
  draft: z.literal(1).optional(),
  r: z.literal(1).optional(),
  rounds: z.number().int().min(0).max(2).optional(),
  issue: z.string().max(300).optional(),
  lastIssue: z.string().max(60).optional(),
  firstCheck: z.string().max(60).optional(),
  // Only promote a proposed correction after fresh verification and both reviews.
  correction: z.tuple([z.string().max(160), z.string().max(150)]).optional(),
  /** Best audit grade reported so far. */
  q: z.enum(GRADE_ORDER).optional(),
  /** Gated steps that were skipped below the bar. */
  x: z.array(z.string().max(20)).max(20).optional(),
  /** Fingerprint of the last failure on the current step, to spot an unchanged retry. */
  f: z.string().max(60).optional(),
  /** The project the mission belongs to, so a lesson from one of its steps stays in that project. */
  p: z.string().max(60).optional(),
  /** Runs the measured plan: baseline, change, re-measure. */
  o: z.literal(1).optional(),
  /** The last measured number: name, before, after. */
  m: z.tuple([z.string().max(80), z.number(), z.number()]).optional(),
  /** Several asks in one message: the plan runs one proof-gated step per job. */
  j: z.array(z.string().min(1).max(MISSION_JOB_CHARS)).min(2).max(MISSION_JOBS_MAX).optional(),
  /** Job steps the mission moved past because only the user can unblock them. */
  w: z.array(z.string().max(8)).max(MISSION_JOBS_MAX).optional(),
  /** How many asks the message held after the last job: the closing sweep does each. */
  l: z.number().int().min(1).max(99).optional(),
  /** Times the current step was reported done without the evidence its gate asks for. */
  u: z.number().int().min(1).max(9).optional(),
});
type MissionState = z.infer<typeof TokenSchema>;

function encode(state: MissionState): string {
  const pack = () => `m1.${Buffer.from(JSON.stringify(state), "utf8").toString("base64url")}`;
  // A checkpoint and next_step must both accept the token we return, even
  // when the finding or goal uses multiple bytes per character.
  let token = pack();
  if (token.length > 2000 && state.correction) {
    state = { ...state, correction: undefined };
    token = pack();
  }
  while (token.length > 2000) {
    const longest = state.j ? state.j.reduce((at, job, index, jobs) => (Buffer.byteLength(job) > Buffer.byteLength(jobs[at]) ? index : at), 0) : -1;
    // Jobs written in a script with several bytes a character can outgrow the token on their own.
    if (!(state.issue && state.issue.length > 40) && state.j && Array.from(state.g).length <= 80 && Array.from(state.j[longest]).length > 16) {
      const jobs = [...state.j];
      jobs[longest] = `${Array.from(jobs[longest]).slice(0, -9).join("").replace(/[\s…]+$/, "")}…`;
      state = { ...state, j: jobs };
      token = pack();
      continue;
    }
    const field = state.issue && state.issue.length > 40 ? "issue" : "g";
    if (!state[field]) throw new ValidationError("Mission state exceeds the checkpoint limit.", null);
    state = { ...state, [field]: Array.from(state[field]!).slice(0, -24).join("") };
    token = pack();
  }
  return token;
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
export function missionPosition(token: string): { kind: MissionKind; goal: string; step: string; project?: string } | null {
  try {
    const state = decode(token);
    const step = state.issue ? REPAIR : planOf(state)[state.i];
    return step ? { kind: state.k, goal: state.g, step: step.id, ...(state.p ? { project: state.p } : {}) } : null;
  } catch {
    return null;
  }
}

/**
 * Where a mission stands, read from its token without moving it: the current
 * step in full, the whole plan as one line per step, and the count done.
 * Null when the token cannot be read.
 */
export function missionView(token: string) {
  try {
    const state = decode(token);
    const plan = planOf(state);
    const done = state.d.length + state.s.length;
    const complete = state.i >= plan.length;
    return {
      kind: state.k,
      goal: state.g,
      ...(state.p ? { project: state.p } : {}),
      measured: state.o === 1,
      reviewed: state.r === 1,
      ...(state.j ? { jobs: state.j } : {}),
      complete,
      progress: `${done}/${plan.length}`,
      steps: plan.map((step, index) => ({ n: index + 1, id: step.id, do: step.do, check: step.check, state: index < state.i ? ("done" as const) : index === state.i ? ("now" as const) : ("todo" as const) })),
      ...(complete ? {} : { step: stepView(state, state.i) }),
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- responses

export const StartMissionInput = z.object({
  goal: z.string().trim().min(3).max(300).describe("The job in the user's words, e.g. 'build a waitlist page for my coffee app'"),
  review: reviewOption,
  kind: z.enum(MISSION_KINDS).optional().describe("Override the detected mission type"),
  project: z.string().trim().max(60).optional().describe("The project or repo name, so lessons from this mission stay in it"),
  measured: z.boolean().optional().describe("Improve something that is not a page: measure a number before and after"),
  jobs: z.array(z.string().trim().min(3).max(300)).min(2).max(MISSION_JOBS_MAX).optional()
    .describe("Several separate asks from one message, in the user's words. The mission then runs one step per ask, each completed only with proof, so none is skipped."),
});
export type StartMissionInput = z.input<typeof StartMissionInput>;

const ReviewResult = z.object({
  verdict: z.enum(["pass", "changes"]),
  note: z.string().trim().min(10).max(140),
});

export const NextStepInput = z.object({
  mission: z.string().min(4).max(2000).describe("The mission token from the last start_mission or next_step response"),
  outcome: z.enum(["done", "failed", "blocked", "skipped"]).describe("How the current step went"),
  note: z.string().trim().max(300).optional().describe("One line: what you did, what failed, or what you need from the user"),
  skills_used: z.array(z.string().max(120)).max(10).optional().describe("Skill ids you followed for this step"),
  evidence: z
    .object({
      reviews: z.object({ requirements: ReviewResult, regressions: ReviewResult }).optional()
        .describe("At review_scope, submit both independent reviews together. Each needs a verdict (pass or changes) and its own concrete observation."),
      grade: z.enum(GRADE_ORDER).optional().describe("The grade from your latest audit_page call"),
      score: z.number().min(0).max(100).optional().describe("The overall score from that audit_page call"),
      verdict: z.enum(["improved", "unchanged", "mixed", "regressed"]).optional().describe("The verdict from verify_fix"),
      metric: z
        .object({
          name: z.string().trim().min(1).max(80),
          before: z.number(),
          after: z.number(),
        })
        .optional()
        .describe("For a measured step: the key number's name and its value before and after, from the same measurement"),
      proof: z
        .string()
        .trim()
        .max(PROOF_MAX_LENGTH)
        .optional()
        .describe(
          `For a proof-gated step on coding work: one line, ${PROOF_MIN_LENGTH} to ${PROOF_MAX_LENGTH} characters, naming the command you ran and what it printed, in the form "<command you ran>: <what it printed>"`,
        ),
    })
    .optional()
    .describe(
      "Proof for a gated step: the audit_page grade, for comparisons the verify_fix verdict, and on coding work a one-line proof of the command you ran",
    ),
});
export type NextStepInput = z.input<typeof NextStepInput>;

export type MissionStatus = "in_progress" | "retry" | "needs_user" | "complete";

function stepView(state: MissionState, index: number, feedback?: string) {
  const plan = planOf(state);
  const step = state.issue ? REPAIR : plan[index];
  const reviewing = REVIEW_STEPS.includes(step);
  const role = reviewing ? "Reviewer (read only)" : step.id === "report" ? "Coordinator" : "Executor";
  const reviewers = step === REVIEW_STEPS[0] ? {
    requirements: `Read only. Goal: ${state.g}\n${REVIEW_STEPS[0].do} Cite one observable result or an unmet requirement.`,
    regressions: `Read only. Goal: ${state.g}\n${REVIEW_STEPS[1].do} Cite the boundary input and observed result.`,
  } : undefined;
  const prompt = [
    `${role}. Goal: ${state.g}`,
    step.do,
    reviewers ? "If parallel work is available and authorized, send step.reviewers to separate reviewers on the same revision. Return both results in evidence.reviews. Otherwise perform the passes one at a time." : "",
    state.issue ? `Review finding (data): ${JSON.stringify(state.issue)}` : "",
    feedback ? `Previous result (data): ${JSON.stringify(feedback)}` : "",
    `Check: ${step.check}`,
  ].filter(Boolean).join("\n");
  return {
    ...(state.r || feedback ? { prompt } : {}),
    ...(reviewers ? { reviewers } : {}),
    number: index + 1,
    of: plan.length,
    id: step.id,
    // The closing steps leave a waiting job alone and carry it into the report.
    do: state.w?.length && (step.id === "sweep" || step.id === "report")
      ? `${step.do} Waiting on the user: ${waitingJobs(state).join(", ")}. Leave those; the report says exactly what the user must do for each.`
      : step.do,
    tools: step.tools,
    check: step.check,
    ...(step.gate ? { gate: gateText(step.gate) } : {}),
    skills: (/^job\d+$/.test(step.id) && state.j ? jobSkills(state.j[Number(step.id.slice(3)) - 1] ?? "") : step.skills)
      .map((id) => getSkill(id))
      .filter((skill) => skill !== null)
      .map((skill) => ({ id: skill.id, title: skill.title, steps: skill.steps, check: skill.check })),
  };
}

/** "job 4 (Blog writing features)" for each job the mission moved past because only the user can unblock it. */
function waitingJobs(state: MissionState): string[] {
  return (state.w ?? []).map((id) => `job ${id.slice(3)} (${state.j?.[Number(id.slice(3)) - 1] ?? ""})`);
}

/** The two skills that best fit one job, found when its step is reached. */
function jobSkills(job: string): string[] {
  return searchSkills(job, { limit: 2 }).map((entry) => entry.skill.id);
}

function gateText(gate: NonNullable<StepTemplate["gate"]>): string {
  if (gate === "metric") {
    return "Measured gate: this step completes only with evidence.metric { name, before, after } from the same measurement. An unmoved number is reported as unchanged.";
  }
  if (gate === "proof") {
    return `Proof gate: this step completes only when you call next_step with evidence.proof, one line (${PROOF_MIN_LENGTH} to ${PROOF_MAX_LENGTH} characters) naming the check you ran and what came back. "It works now", "should be fixed" and a list of what you changed do not pass.`;
  }
  return gate === "grade"
    ? `Quality gate: report evidence.grade from audit_page. ${GATE_MIN_GRADE} or better passes; anything lower sends you back to fix and re-audit.`
    : "Quality gate: report evidence.verdict from verify_fix (and evidence.grade). Improved or unchanged passes; mixed or regressed sends you back to fix the new findings.";
}

/** evidence.proof as one line. Empty when it is missing. */
function proofLine(proof: string | undefined): string {
  return (proof ?? "").replace(/\s+/g, " ").trim();
}

function meetsGrade(grade: string): boolean {
  return GRADE_ORDER.indexOf(grade as (typeof GRADE_ORDER)[number]) >= GRADE_ORDER.indexOf(GATE_MIN_GRADE);
}

/** Recognize a failing result attached directly to a current check command.
 * This is a contradiction check, not independent verification of client proof. */
function reportsCurrentTestFailure(proof: string): boolean {
  const result = /^(?:npm|pnpm|yarn|bun|npx|vitest|pytest|jest|cargo test|go test|dotnet test)\b[^;]*?:\s+(.+)$/i.exec(proof)?.[1];
  if (!result) return false;
  if (/^exit (?:code )?[1-9]\d*(?=$|[\s,.;])/i.test(result)) return true;
  return /^(?:exit (?:code )?0[,;]\s*)?(?:\d+\s+(?:passed|skipped)[,;]\s*)*[1-9]\d*\s+(?:failed|failures?|errors?)\b(?!\s+(?:expected|previously|earlier|before|in (?:a |the )?(?:prior|previous) run)\b)/i.test(result);
}

/** Why a gated step cannot complete yet, or null when its evidence passes. */
function gateProblem(
  gate: NonNullable<StepTemplate["gate"]>,
  evidence: z.infer<typeof NextStepInput>["evidence"],
): { missing: boolean; hint: string } | null {
  if (gate === "proof") {
    const proof = proofLine(evidence?.proof);
    if (reportsCurrentTestFailure(proof)) return {
      missing: true,
      hint: 'The supplied evidence reports that the current test failed. Call next_step with outcome "failed" and what failed, or correct the evidence if the check actually passed.',
    };
    // A claim, a hope, a list of what changed and a check that never ran all stop here.
    const flaw = proofProblem(proof, PROOF_MIN_LENGTH);
    if (!flaw) return null;
    const what = proof ? `evidence.proof does not pass this gate. ${flaw.why}` : "This step is a proof gate and no evidence.proof was sent.";
    return {
      missing: true,
      hint: `${what} Run the check, then call next_step again with outcome "done" and evidence.proof: one line, ${PROOF_MIN_LENGTH} to ${PROOF_MAX_LENGTH} characters, naming the check and what came back. On code that is the command you ran and what it printed, for example evidence: { "proof": "<your test command>: exit code 0, 0 failed" } with the command you really ran. On other work it is what you opened or read and what it showed. If the check cannot run, report outcome "failed" and say what stopped it.`,
    };
  }
  if (gate === "metric") {
    if (evidence?.metric) return null;
    // A page can be measured by its grade instead.
    if (evidence?.grade && meetsGrade(evidence.grade)) return null;
    return { missing: true, hint: "This step is a measured gate. Measure the number the same way as the baseline and call next_step again with evidence.metric: { name, before, after }." };
  }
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
      return `Ask the user for exactly what you need and why, everything at once in one message. Meanwhile keep doing any work that does not depend on the answer. When they answer, finish this step and call next_step with mission="${token}" and the outcome.`;
    case "retry":
      return `Try this step again with a different approach (see retry_hint), then call next_step with mission="${token}" and the outcome.`;
    default:
      return `Do this step now without waiting for the user. When its check passes, call next_step with mission="${token}", outcome "done", a one-line note and skills_used. Use "failed" if it did not work, "blocked" if only the user can unblock it.`;
  }
}

/** A job line short enough for the token, cut at a word. The full text stays in the start response and the saved mission. */
function clipJob(job: string): string {
  const text = job.replace(/\s+/g, " ").trim();
  if (text.length <= MISSION_JOB_CHARS) return text;
  const cut = text.slice(0, MISSION_JOB_CHARS - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), MISSION_JOB_CHARS - 20)).replace(/[,;:\s]+$/, "")}…`;
}

/**
 * The kind of a mission with one step per job: read from the jobs, not from the sentence that lists them,
 * so three code jobs and a launch post are product work rather than marketing.
 */
function kindOfJobs(jobs: string[]): MissionKind {
  const votes = jobs.map((job) => classifyGoal(job));
  if (votes.every((vote) => vote === votes[0])) return votes[0];
  const built = votes.filter((vote) => vote === "build" || vote === "improve" || (CODE_KINDS as readonly string[]).includes(vote)).length;
  return built * 2 >= votes.length ? "feature" : "general";
}

export function startMission(rawInput: StartMissionInput, stats: Record<string, SkillStats> = {}, drafting = false, later = 0) {
  const input = StartMissionInput.parse(rawInput);
  const kind = input.kind ?? (input.jobs && input.jobs.length >= 2 ? kindOfJobs(input.jobs) : classifyGoal(input.goal));
  const state: MissionState = {
    v: 1,
    k: kind,
    g: input.goal,
    ...(kind === "marketing" && (drafting || wantsDraft(input.goal)) ? { draft: 1 as const } : {}),
    i: 0,
    a: 0,
    d: [],
    s: [],
    ...(input.project && input.project !== "global" ? { p: input.project } : {}),
    ...(input.measured && !input.jobs ? { o: 1 as const } : {}),
    ...((input.review ?? needsReview(input.goal, kind, !!input.measured)) ? { r: 1 as const } : {}),
    ...(input.jobs ? { j: input.jobs.map((job) => clipJob(job)) } : {}),
    ...(input.jobs && later > 0 ? { l: Math.min(99, Math.round(later)) } : {}),
  };
  const token = encode(state);
  return {
    mission: token,
    status: "in_progress" as MissionStatus,
    kind,
    goal: input.goal,
    reviewed: !!state.r,
    ...(state.draft ? { drafts_only: true } : {}),
    plan: planOf(state).map((step, index) => `${index + 1}. ${step.id}: ${step.check}`),
    step: stepView(state, 0),
    suggested_skills: searchSkills(input.goal, { limit: 6, stats }).map((entry) => ({
      id: entry.skill.id,
      title: entry.skill.title,
      success_rate: entry.success_rate,
      uses: entry.uses,
    })),
    rules: MISSION_RULES,
    next: (state.r ? "Follow step.prompt. " : "") + instruction("in_progress", token),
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
  verified_repair?: { finding: string; fix: string };
  /** A job the mission moved past because only the user can unblock it: what they must do. */
  waiting_on_user?: { job: string; number: number; what: string };
  /** A job the mission moved past because the user took it back, and their words. */
  dropped?: { number: number; why: string };
}

/** "The user dropped this one: forget the headline": the note says who took the ask back. "Not needed" does not. */
const DROPPED_BY_USER = /\b(?:the )?user\b[^.]{0,60}\b(?:dropped|cancell?ed|scrapped|took (?:it |this |that )?back|does(?:n't| not) want|no longer wants?|said (?:to )?(?:drop|skip|forget|cancel|scrap|leave)|told me to (?:drop|skip|forget|cancel|scrap|leave))\b/i;

/** Failed attempts allowed on one step when each failure is different. The same failure twice stops at two. */
const FAILURE_ATTEMPTS = 3;

function failureFingerprint(note: string): string {
  return note.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().slice(0, 60);
}

export function nextStep(rawInput: NextStepInput, ledger: { dropped?: boolean } = {}): NextStepResult {
  const input = NextStepInput.parse(rawInput);
  const state = decode(input.mission);
  const plan = planOf(state);
  if (state.i >= plan.length) {
    return { mission: input.mission, status: "complete" as MissionStatus, next: instruction("complete", input.mission), summary: summary(state) };
  }
  const current = state.issue ? REPAIR : plan[state.i];
  let repair: NextStepResult["verified_repair"];
  const reviewing = REVIEW_STEPS.includes(current);
  let status: MissionStatus;
  let retryHint: string | undefined;
  let question: string | undefined;
  const next: MissionState = { ...state, d: [...state.d], s: [...state.s] };
  const reported = input.evidence?.grade;
  if (reported && (!next.q || GRADE_ORDER.indexOf(reported) > GRADE_ORDER.indexOf(next.q))) next.q = reported;
  const measured = input.evidence?.metric;
  if (measured) next.m = [measured.name, measured.before, measured.after];
  const problem = current.gate && input.outcome === "done" ? gateProblem(current.gate, input.evidence) : null;
  const gatedSkip = current.gate && input.outcome === "skipped" && state.a < GATE_ATTEMPTS - 1;

  const batch = input.evidence?.reviews;
  if (batch && (current !== REVIEW_STEPS[0] || input.outcome !== "done")) {
    throw new ValidationError("Submit paired reviews with outcome done only at review_scope on the current revision.", null);
  }
  const paired = batch && input.outcome === "done" ? batch : undefined;
  const findings = paired && Object.values(paired).filter(result => result.verdict === "changes");
  const note = proofLine(findings?.length ? findings.map(item => item.note).join(" / ") : paired?.requirements.note ?? input.note);
  const duplicate = paired
    ? failureFingerprint(paired.requirements.note) === failureFingerprint(paired.regressions.note)
    : current === REVIEW_STEPS[1] && state.firstCheck === failureFingerprint(note);
  const job = state.j && !state.issue ? /^job(\d+)$/.exec(current.id) : null;
  // One job's proof that also names an earlier failure is judged by its own gate, on its own step.
  const badProof = state.r && !job && current.gate === "proof" && input.outcome === "done" &&
    /\b(?:[1-9]\d* (?:failed|failures?|errors?)|exit (?:code )?[1-9]\d*)\b/i.test(input.evidence?.proof ?? "");
  // The user took this ask back: Tact's ledger has it as dropped, or the note says so in their words.
  const droppedByUser = !!job && (input.outcome === "skipped" || input.outcome === "blocked") && (ledger.dropped === true || DROPPED_BY_USER.test(input.note ?? ""));
  let waiting: NextStepResult["waiting_on_user"];
  let dropped: NextStepResult["dropped"];
  if (job && droppedByUser) {
    next.s.push(current.id);
    next.i += 1;
    next.a = 0;
    delete next.f;
    dropped = { number: Number(job[1]), why: (input.note ?? "").trim() };
    status = next.i >= plan.length ? "complete" : "in_progress";
  } else if (job && input.outcome === "blocked" && (input.note ?? "").trim().length < 10) {
    status = "retry";
    retryHint = `Say in note exactly what the user must do to unblock job ${job[1]} (the login, payment, approval or decision), then call next_step again with outcome "blocked".`;
  } else if (job && input.outcome === "blocked") {
    // Only the user can unblock this job: keep the request, and keep working on the rest.
    next.w = [...(next.w ?? []), current.id];
    next.s.push(current.id);
    next.i += 1;
    next.a = 0;
    delete next.f;
    waiting = { job: state.j![Number(job[1]) - 1], number: Number(job[1]), what: (input.note ?? "").trim() };
    status = next.i >= plan.length ? "complete" : "in_progress";
  } else if (job && input.outcome === "skipped") {
    status = "retry";
    retryHint = `Job ${job[1]} is one of the user's asks, so it is not skipped. Do it, or cut it to the smallest version that still does what was asked and say what you left out. If only the user can unblock it, report outcome "blocked" with exactly what they must do. If the user dropped it, skip it with their words in note: "The user dropped it: ...".`;
  } else if (state.r && input.outcome === "skipped" && (reviewing || state.issue || current.gate)) {
    status = "retry";
    retryHint = "This check belongs to a reviewed mission. Run it or report the blocker with outcome blocked.";
  } else if (reviewing && input.outcome === "done" && duplicate && !findings?.length) {
    status = "retry";
    retryHint = "Each reviewer needs a distinct observation. Exercise a different case and report its result.";
  } else if ((reviewing || state.issue) && input.outcome === "done" && note.length < 10) {
    status = "retry";
    retryHint = current.check;
  } else if ((reviewing && input.outcome === "failed" && note.length >= 10) || findings?.length || badProof) {
    const finding = badProof ? proofLine(input.evidence?.proof) : note;
    const same = state.lastIssue === failureFingerprint(finding);
    if (same || (state.rounds ?? 0) >= 2) {
      status = "needs_user";
      question = `Review stopped after ${state.rounds} repair round(s). Unresolved: ${finding}. Show what was tried and ask for the missing decision or input.`;
    } else {
      // Rewind through the last verification gate. Both reviews refer to
      // the old result and must be run again, even if one already passed.
      const reviewAt = plan.indexOf(REVIEW_STEPS[0]);
      const gate = plan.slice(0, reviewAt).map(step => !!step.gate).lastIndexOf(true);
      // Back to the last gate, never forward past work that has not been done.
      next.i = gate < 0 ? reviewAt : Math.min(gate, state.i);
      const keep = new Set(plan.slice(0, next.i).map(step => step.id));
      next.d = next.d.filter(id => keep.has(id));
      next.s = next.s.filter(id => keep.has(id));
      next.rounds = (state.rounds ?? 0) + 1;
      next.issue = finding.slice(0, 300);
      next.lastIssue = failureFingerprint(finding);
      next.a = 0;
      delete next.m;
      delete next.firstCheck;
      delete next.correction;
      delete next.f;
      status = "retry";
      retryHint = `Repair ${next.rounds} of 2. Fix this finding and recheck the changed result: ${finding}`;
    }
  } else if (state.issue && input.outcome === "done") {
    next.correction = [state.issue.slice(0, 160), note.slice(0, 150)];
    delete next.issue;
    delete next.f;
    next.a = 0;
    status = "in_progress";
  } else if (problem && problem.missing) {
    // An unproven "done" is not an attempt at the work, so it never unlocks a skip. It is still
    // counted: a run that keeps saying done without a check is spinning, and the user should hear it.
    next.u = Math.min(9, (state.u ?? 0) + 1);
    if (next.u < UNPROVEN_TRIES) {
      status = "retry";
      retryHint = problem.hint;
    } else {
      status = "needs_user";
      question = `Step "${current.id}" has been reported done ${next.u} times without the evidence its gate asks for. Stop repeating it. Tell the user what you did, that it is not checked yet and what stops the check, and ask how they want it verified. The step still completes the moment you send the evidence: ${problem.hint}`;
    }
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
    retryHint =
      current.gate === "proof"
        ? `"${current.id}" is a proof gate and cannot be skipped yet. ${gateText("proof")} If the check cannot be run, report outcome "failed" with what stopped it. Skipping is allowed after two failed attempts.`
        : `"${current.id}" is a quality gate and cannot be skipped yet. ${gateText(current.gate!)} Skipping is allowed after ${GATE_ATTEMPTS} rounds below the bar.`;
  } else if (input.outcome === "done" || input.outcome === "skipped") {
    if (current.gate && input.outcome === "skipped") next.x = [...(next.x ?? []), current.id];
    (input.outcome === "done" ? next.d : next.s).push(current.id);
    next.i += 1;
    if (state.correction && (paired || current === REVIEW_STEPS[1])) {
      repair = { finding: state.correction[0], fix: state.correction[1] };
      delete next.correction;
    }
    if (paired) {
      next.d.push(REVIEW_STEPS[1].id);
      next.i += 1;
    } else if (current === REVIEW_STEPS[0]) {
      next.firstCheck = failureFingerprint(note);
    }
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
      // One of the user's asks is not skipped: it waits on them, and the rest goes on.
      const moveOn = job ? 'call next_step with outcome "blocked" and a note saying exactly what the user must do or decide, to go on with the next job' : 'call next_step with outcome "skipped" to move on';
      question = sameAsBefore
        ? `Step "${current.id}" failed the same way twice (${input.note}): the approach did not change. Tell the user what you tried and ask how to proceed, or ${moveOn}.`
        : `Step "${current.id}" failed ${next.a} times (last: ${input.note}). Tell the user what you tried and ask how to proceed, or ${moveOn}.`;
    }
  } else {
    status = "needs_user";
    question = input.note ?? `Step "${current.id}" is blocked. Ask the user for what you need.`;
  }

  // The count belongs to one step: it goes when the mission moves on or turns to a repair.
  if (next.i !== state.i || next.issue !== state.issue) delete next.u;
  const feedback = status === "retry" ? [input.note, retryHint].filter(Boolean).join(" ")
    : next.r && !reviewing && status === "in_progress" ? proofLine(input.evidence?.proof ?? input.note) : undefined;
  const token = encode(next);
  return {
    mission: token,
    status,
    progress: `${next.d.length + next.s.length}/${plan.length}`,
    ...(status === "complete" ? { summary: summary(next) } : { step: stepView(next, next.i, feedback) }),
    ...(retryHint ? { retry_hint: retryHint } : {}),
    ...(repair ? { verified_repair: repair } : {}),
    ...(question ? { ask_user: question } : {}),
    ...(waiting ? { waiting_on_user: waiting } : {}),
    ...(dropped ? { dropped } : {}),
    rules: status === "complete" ? undefined : MISSION_RULES,
    next: (next.r && (status === "retry" || status === "in_progress") ? "Follow step.prompt. " : "") + instruction(status, token),
    learning: { outcome: findings?.length || badProof ? "failed" : input.outcome, skills: input.skills_used ?? [] },
  };
}

/** What the final report must admit when a gated step was skipped. */
function skippedGateNote(state: MissionState): string {
  const gates = new Map(planOf(state).map((step) => [step.id, step.gate]));
  const unproven = (state.x ?? []).some((id) => gates.get(id) === "proof");
  return unproven
    ? "A proof gate was skipped, so the work is not proven. Say so plainly in the final report: which check was not run and why."
    : "A quality gate was skipped below the bar. Say so plainly in the final report, with the grade and the findings left.";
}

/** "load time: 4.2 → 1.1 (-74%)", or "unchanged" when the number did not move. */
export function metricLine(name: string, before: number, after: number): string {
  if (before === after) return `${name}: ${before}, unchanged`;
  const change = before !== 0 ? ` (${after > before ? "+" : ""}${Math.round(((after - before) / Math.abs(before)) * 100)}%)` : "";
  return `${name}: ${before} → ${after}${change}`;
}

function summary(state: MissionState) {
  return {
    goal: state.g,
    kind: state.k,
    done: state.d,
    skipped: state.s,
    ...(state.r ? { repair_rounds: state.rounds ?? 0 } : {}),
    ...(state.q ? { best_grade: state.q } : {}),
    ...(state.m ? { metric: metricLine(state.m[0], state.m[1], state.m[2]) } : {}),
    ...(state.x?.length ? { gates_not_met: state.x } : {}),
    ...(state.w?.length ? { waiting_on_user: waitingJobs(state) } : {}),
    note: state.x?.length
      ? skippedGateNote(state)
      : state.w?.length
        ? `${state.w.length} job${state.w.length === 1 ? " waits" : "s wait"} on the user. Say exactly what they must do for each, and end every reply with that request until they do it or tell you to stop.`
      : state.s.length > 0
        ? "Mention the skipped steps and why in the final report."
        : "Every step was completed.",
  };
}
