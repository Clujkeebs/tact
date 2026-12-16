#!/usr/bin/env node
/**
 * Writes ROADMAP.md: the 500 ideas, ranked by (expected MRR + user reach) / effort.
 *
 * Each idea gets three scores from 1 to 5: MRR (how directly it earns or keeps
 * paying users), reach (how many users touch it) and effort (how much work).
 * They are judgment, set per section with per-idea overrides below, not
 * measurements: nothing here claims a revenue number. Shipped ideas name where
 * they live in the code. Run: node scripts/roadmap.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";

const ideas = JSON.parse(readFileSync(new URL("./data/ideas.json", import.meta.url), "utf8"));

/** Section defaults: [mrr, reach, effort]. */
const SECTION = {
  "INTAKE: OPTIMIZE EVERY PROMPT BEFORE THE AI SEES IT": [3, 5, 2],
  "USER VOCABULARY AND PERSONALIZATION": [4, 4, 2],
  "OPTIMIZE MEANS A NUMBER MOVED": [4, 3, 3],
  "NEVER-DONE LOOP AND PROACTIVE AGENTS": [4, 4, 3],
  "TALKING TO THE USER": [2, 5, 1],
  "NO CLUTTER": [3, 4, 2],
  "CONTEXT AND TOKENS": [3, 5, 3],
  "MEMORY AND LEARNING": [4, 4, 3],
  SKILLS: [3, 4, 3],
  "DESIGN QUALITY": [3, 3, 3],
  "AGENT MANAGEMENT AND ORCHESTRATION": [3, 3, 4],
  "SAFETY AND GUARDS": [2, 4, 2],
  "EVALS AND PROOF": [2, 2, 2],
  "GROWTH AND DISTRIBUTION": [4, 4, 2],
  "MONEY FEATURES": [5, 2, 2],
  INTEGRATIONS: [3, 3, 3],
  "FOR THE FOUNDER'S OWN USE (DOGFOOD)": [2, 1, 1],
  "WILD IDEAS": [2, 2, 4],
  "LEARNING WHO THE USER IS": [4, 4, 3],
  "SELLER AND SMALL BUSINESS OPS": [3, 2, 3],
};

/** Per-idea overrides where the section default is clearly wrong: n -> [mrr, reach, effort]. */
const OVERRIDE = {
  3: [3, 5, 1], 6: [2, 4, 1], 12: [3, 4, 1], 13: [3, 4, 1], 14: [4, 5, 1], 15: [4, 4, 1], 24: [2, 4, 1],
  16: [3, 5, 4], 18: [2, 4, 3], 19: [2, 3, 4], 20: [3, 3, 4], 25: [4, 4, 3],
  28: [5, 4, 2], 37: [4, 4, 3], 38: [3, 5, 1], 43: [3, 4, 1], 44: [3, 3, 2], 45: [5, 2, 4], 50: [3, 3, 3],
  51: [4, 3, 2], 59: [3, 3, 1], 69: [4, 2, 3], 70: [3, 2, 3], 71: [3, 2, 4], 74: [3, 2, 2],
  90: [4, 3, 4], 91: [4, 4, 2], 93: [3, 4, 2], 94: [3, 4, 2], 100: [4, 3, 4],
  102: [2, 5, 1], 105: [2, 5, 1], 119: [2, 4, 2], 120: [2, 3, 2],
  127: [2, 4, 1], 128: [2, 4, 1], 134: [2, 4, 1], 135: [2, 3, 2], 139: [3, 5, 1], 143: [3, 4, 1],
  153: [2, 4, 3], 155: [3, 4, 5], 159: [4, 5, 2], 160: [3, 4, 4], 171: [3, 4, 2], 174: [4, 4, 1], 175: [4, 4, 3],
  177: [3, 5, 2], 180: [3, 4, 1], 181: [3, 4, 1], 182: [2, 5, 1], 183: [3, 5, 1], 186: [2, 4, 2], 187: [4, 3, 3], 188: [3, 3, 5],
  190: [4, 4, 1], 191: [3, 4, 1], 196: [3, 4, 4], 197: [3, 4, 5], 199: [3, 4, 2],
  201: [4, 5, 2], 202: [4, 4, 1], 206: [5, 3, 5], 207: [4, 3, 4], 215: [2, 3, 1], 216: [3, 3, 3],
  226: [3, 3, 1], 246: [4, 3, 4], 251: [4, 5, 4], 254: [4, 3, 3], 255: [4, 3, 4], 259: [2, 3, 2],
  283: [3, 4, 3], 284: [2, 4, 2], 294: [2, 4, 2],
  301: [2, 3, 1], 302: [2, 2, 2], 303: [4, 4, 3], 318: [2, 3, 1], 319: [2, 4, 1],
  327: [5, 5, 2], 329: [5, 5, 2], 330: [4, 5, 1], 331: [4, 4, 1], 332: [4, 5, 2], 333: [4, 5, 1], 334: [4, 4, 2],
  349: [5, 5, 2], 351: [5, 4, 1], 352: [5, 3, 3], 353: [5, 2, 2], 354: [4, 2, 1], 357: [5, 1, 5], 358: [5, 2, 4],
  359: [4, 1, 5], 363: [4, 3, 1], 364: [5, 3, 1], 365: [4, 2, 2], 366: [4, 4, 1], 367: [4, 2, 3],
  376: [4, 4, 3], 381: [4, 3, 3], 397: [3, 3, 1], 398: [3, 3, 1],
  409: [3, 1, 1], 416: [2, 2, 1], 425: [3, 1, 1],
  435: [5, 3, 5], 436: [3, 4, 3], 450: [5, 3, 5],
  451: [4, 5, 2], 452: [4, 4, 2], 453: [4, 4, 2], 469: [3, 4, 1],
};

/** Shipped ideas and where they live. Each built in this release has an eval in tests/evals.test.ts. */
const SHIPPED = {
  1: "intake.ts: every start returns a contract",
  2: "intake.ts compress(): long requests shortened, original kept",
  3: "intake.ts splitAsks(): contract.jobs (this release)",
  4: "intake.ts namedProject() and the most-active-project assumption",
  6: "intake.ts fixVoice(): \"tac\" / \"tagged MCP\" read as Tact (this release)",
  7: "intake.ts userVocab(): the user's own \"x means y\" words",
  9: "run.ts buildKnow(): rules, traps and matching memories on every start",
  11: "contract.real_goal and contract.success_metric",
  12: "intake.ts AGAIN: \"do it again\" reruns the last job (this release)",
  13: "run.ts: an open run of the same job is merged into the new one (this release)",
  14: "intake.ts standingRules(): \"from now on / never ...\" saved as a rule (this release)",
  15: "intake.ts userFeedback(): \"that was wrong\" kept as a lesson (this release)",
  22: "drive.ts guardsFor(): money, posts, messages and keys",
  23: "contract.original kept in the run log",
  24: "contract.sure plus contract.assumptions (this release)",
  26: "intake.ts DEFAULT_VOCAB: cook, lock in, continue, work, 100x, make it pop",
  28: "profile.ts: \"tune Tact for this place\" profile per user, project and client (this release)",
  36: "brand memories applied on every start",
  38: "profile.learned_this_week (this release)",
  39: "forget by id",
  42: "export_rules tool",
  43: "profile.maybe_stale: rules untouched for 30 days (this release)",
  53: "mission.ts METRIC_PLAN: baseline, change, remeasure",
  55: "finish refuses optimize done without metrics",
  56: "metricLine(): \"unchanged\" reported as such",
  58: "key numbers saved per project",
  61: "audit_page grade",
  64: "start.tokens and finish.tokens",
  76: "intake.ts opportunitiesFor()",
  78: "loop mode on continue / cook / work",
  79: "gather.ask and only_user_can asked once",
  80: "DRIVE: keep working while waiting",
  92: "save_checkpoint / load_checkpoint",
  97: "check-in for always-on clients",
  98: "Duet setup section on the site",
  101: "finish REPORT_SHAPE",
  102: "server instructions: report in at most three short parts",
  103: "server instructions: no recap, no next-steps list",
  106: "REPORT_SHAPE leads with what changed",
  104: "DRIVE: never end with next steps",
  117: "server instructions and copy rules",
  126: "one run log per account across clients",
  127: "checkin.ts tidyBoard(): stale runs closed",
  128: "checkin.ts tidyBoard(): duplicates merged",
  134: "run.ts OPEN_CAP: 7 open runs per project (this release)",
  139: "check_in.today: three lines (this release)",
  151: "start sends what applies; the rest is a call away",
  152: "one skill in full, the rest as titles",
  159: "tokens.saved per start",
  165: "checkpoints",
  167: "rankMemories(): matching memories only",
  174: "dashboard Recent runs: tokens saved across starts (this release)",
  171: "memory.ts creditLessons(): lessons pruned by outcome (this release)",
  176: "memory scopes; lessons never leak across projects",
  177: "memory.ts conflicts(): newer memory supersedes the older one (this release)",
  179: "finish records problems as lessons",
  180: "lessons credited when the run is verified, ranked first (this release)",
  181: "lessons shown six times without a verified run are pruned (this release)",
  182: "remember keeps the fuller wording (this release)",
  183: "remember reports what it superseded (this release)",
  184: "finish user_feedback saved verbatim",
  190: "per-account skill outcomes rank skills",
  191: "losses lower a skill's rank",
  193: "stack memories",
  201: "3,098 skills imported with attribution (this release, see THIRD_PARTY.md)",
  202: "success rate per skill, per account",
  203: "start picks the top skills",
  207: "user skills graded on real outcomes",
  210: "finish skill_draft",
  213: "searchSkills() with synonyms",
  215: "scripts/import-skills.mjs license check (this release)",
  226: "design gate grade B",
  228: "design memories per project",
  231: "ai-tells skills and audit",
  232: "pick_fonts and pick_colors",
  236: "optimize_copy",
  241: "design_logo",
  247: "remix_site",
  331: ".claude-plugin/marketplace.json: /plugin marketplace add clujkeebs/tact",
  271: "find_mcp_servers recommends, never installs",
  272: "setup and start",
  276: "guards on actions",
  277: "money guard",
  278: "keys guard",
  279: "yes guard for public posts",
  280: "yes guard for messages",
  285: "import license check (this release)",
  291: "no fake proof rule",
  300: "guard cases in tests/evals.test.ts",
  301: "tests/evals.test.ts",
  318: "slang intake evals",
  319: "lesson-scope evals",
  351: "Pro and Builder plans",
  366: "upgrade notes tied to real limits",
  397: "REST API",
  398: "bin/tact CLI",
};

/** Open ideas that are the founder's call or need their accounts: pricing, launches, directory submissions. */
const NEEDS_FOUNDER = new Set([327, 329, 330, 333, 334, 341, 342, 347, 354, 364, 369, 370, 371, 401, 402, 403, 404, 405, 406, 414, 419]);

const rows = ideas.map((idea) => {
  const [mrr, reach, effort] = OVERRIDE[idea.n] ?? SECTION[idea.section];
  const score = Math.round(((mrr + reach) / effort) * 100) / 100;
  return { ...idea, mrr, reach, effort, score, shipped: SHIPPED[idea.n] };
});
const ranked = [...rows].sort((a, b) => b.score - a.score || a.effort - b.effort || a.n - b.n);
const built = ranked.filter((row) => row.shipped?.includes("this release"));
const open = ranked.filter((row) => !row.shipped);
const pad = (value) => String(value);

const lines = [
  "# Roadmap",
  "",
  "The 500 ideas, ranked by (expected MRR + user reach) / effort. Each is scored 1 to 5 on MRR (how directly",
  "it earns or keeps paying users), reach (how many users touch it) and effort (how much work). The scores are",
  "judgment, written down in `scripts/roadmap.mjs` so they can be argued with; they are not measured revenue.",
  "",
  `Shipped: ${rows.filter((row) => row.shipped).length} of 500. Built in this release: ${built.length}, each with an eval in \`tests/evals.test.ts\`.`,
  "Regenerate with `node scripts/roadmap.mjs`.",
  "",
  "## Built in this release",
  "",
  "| # | Idea | Score | Where |",
  "|---|------|-------|-------|",
  ...built.map((row) => `| ${row.n} | ${row.idea} | ${row.score} | ${row.shipped.replace(" (this release)", "")} |`),
  "",
  "## Next, ranked",
  "",
  "The open ideas, best first. MRR, reach and effort are 1 to 5.",
  "",
  "| Rank | # | Idea | MRR | Reach | Effort | Score |",
  "|------|---|------|-----|-------|--------|-------|",
  ...open.map((row, index) => `| ${index + 1} | ${row.n} | ${row.idea}${NEEDS_FOUNDER.has(row.n) ? " (founder's call)" : ""} | ${row.mrr} | ${row.reach} | ${row.effort} | ${pad(row.score)} |`),
  "",
  "## Already shipped before this release",
  "",
  "| # | Idea | Where |",
  "|---|------|-------|",
  ...ranked.filter((row) => row.shipped && !row.shipped.includes("this release")).sort((a, b) => a.n - b.n).map((row) => `| ${row.n} | ${row.idea} | ${row.shipped} |`),
  "",
];
writeFileSync(new URL("../ROADMAP.md", import.meta.url), lines.join("\n"));
console.log(`built ${built.length}, shipped ${rows.filter((row) => row.shipped).length}, open ${open.length}`);
console.log("top open:", open.slice(0, 12).map((row) => `${row.n}(${row.score})`).join(" "));
console.log("built:", built.map((row) => `${row.n}(${row.score})`).join(" "));
